import { HttpStatus, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { AiCostsService } from '../ai/ai-costs.service.js';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService } from '../ai/ai.service.js';
import { NanoGptCatalogService } from '../ai/nanogpt-catalog.service.js';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import type { Companion, CompanionMedia } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { processBlurredPreview, processOriginal } from './image-processor.js';
import { assertSafePrompt } from './prompt-guard.js';

const IMAGE_TIMEOUT_MS = 180_000;
const POLL_EVERY_MS = 20_000;
/** A video job that hasn't finished after this long is marked FAILED. */
const STUCK_AFTER_MS = 30 * 60_000;
/** NanoGPT fetches the source image from this signed URL. */
const SOURCE_URL_TTL = 15 * 60;

export interface GenerateImagesInput {
  prompt: string;
  model?: string;
  n: number;
  size?: string;
  caption?: string;
  tags?: string[];
}

export interface GenerateVideoInput {
  sourceMediaId: string;
  prompt: string;
  model?: string;
  duration: number;
  resolution?: string;
  caption?: string;
  tags?: string[];
}

interface VideoStatus {
  data?: {
    status?: string;
    output?: { video?: { url?: string } };
    error?: unknown;
    userFriendlyError?: string;
    isNSFWError?: boolean;
  };
}

/**
 * NanoGPT image + video generation for companion media libraries.
 * Images are synchronous (POST /api/v1/images, returns b64_json or url).
 * Videos are async jobs (POST /api/generate-video → poll /api/video/status).
 * Everything lands as a DRAFT (isLive=false) for admin review.
 */
@Injectable()
export class MediaGenerationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaGenerationService.name);
  private timer: NodeJS.Timeout | null = null;
  private readonly refreshing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly ai: AiService,
    private readonly aiSettings: AiSettingsService,
    private readonly costs: AiCostsService,
    private readonly catalog: NanoGptCatalogService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit() {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    this.timer = setInterval(() => void this.pollPending(), POLL_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ---------- Images ----------

  async generateImages(companion: Companion, input: GenerateImagesInput): Promise<CompanionMedia[]> {
    assertSafePrompt(input.prompt);
    this.ai.assertConfigured();
    const model = input.model || (await this.aiSettings.get()).imageModel;
    const reference = companion.referenceSheetUrl || companion.profilePhotoUrl || null;

    const json = await this.call<{ data?: { b64_json?: string; url?: string }[] }>(
      `${this.ai.providerOrigin}/api/v1/images`,
      {
        model,
        prompt: input.prompt,
        n: input.n,
        ...(input.size ? { size: input.size } : {}),
        ...(reference ? { input_references: [reference] } : {}),
      },
      IMAGE_TIMEOUT_MS,
    );
    const outputs = json.data ?? [];
    if (!outputs.length) throw providerError('NanoGPT returned no images.');
    await this.costs.media({ kind: 'IMAGE', paidBy: 'ADMIN', companionId: companion.id }, model, this.catalog.imagePrice(model, input.size) * outputs.length);

    const created: CompanionMedia[] = [];
    for (const out of outputs) {
      const buf = out.b64_json ? Buffer.from(out.b64_json, 'base64') : out.url ? await download(out.url) : null;
      if (!buf) continue;
      const id = randomUUID();
      const stored = await this.storeImage(companion.id, id, buf);
      created.push(
        await this.prisma.companionMedia.create({
          data: {
            id,
            companionId: companion.id,
            type: 'IMAGE',
            source: 'GENERATED',
            status: 'READY',
            caption: input.caption ?? '',
            tags: input.tags ?? [],
            prompt: input.prompt,
            model,
            ...stored,
          },
        }),
      );
    }
    return created;
  }

  /** Original → private bucket, blurred preview → public bucket. */
  async storeImage(companionId: string, id: string, input: Buffer) {
    const base = `companions/${companionId}/media/${id}`;
    const original = await processOriginal(input);
    const preview = await processBlurredPreview(input);
    const privatePath = await this.storage.uploadPrivate(`${base}.webp`, original.buffer, original.contentType);
    const previewUrl = await this.storage.uploadPublic(`${base}-preview.webp`, preview.buffer, preview.contentType);
    return { privatePath, previewUrl };
  }

  // ---------- Videos ----------

  async startVideo(companion: Companion, input: GenerateVideoInput): Promise<CompanionMedia> {
    assertSafePrompt(input.prompt);
    this.ai.assertConfigured();
    const source = await this.prisma.companionMedia.findFirst({
      where: { id: input.sourceMediaId, companionId: companion.id, type: 'IMAGE', status: 'READY' },
    });
    if (!source?.privatePath && !source?.publicUrl) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Pick a ready photo from this companion’s library as the video’s first frame.' });
    const model = input.model || (await this.aiSettings.get()).videoModel;

    const sourceUrl = source.privatePath ? await this.storage.signedUrl(source.privatePath, SOURCE_URL_TTL) : source.publicUrl!;
    const job = await this.call<{ runId?: string; id?: string }>(
      `${this.ai.providerOrigin}/api/generate-video`,
      {
        model,
        prompt: input.prompt,
        imageUrl: sourceUrl,
        duration: String(input.duration),
        ...(input.resolution ? { resolution: input.resolution } : {}),
      },
      60_000,
    );
    const runId = job.runId ?? job.id;
    if (!runId) throw providerError('NanoGPT did not return a job id.');
    await this.costs.media({ kind: 'VIDEO', paidBy: 'ADMIN', companionId: companion.id }, model, this.catalog.videoPrice(model, input.duration, input.resolution));

    // Poster for the locked bubble: a fresh blurred copy of the first frame.
    const id = randomUUID();
    let previewUrl: string | null = null;
    try {
      const preview = await processBlurredPreview(await download(sourceUrl));
      previewUrl = await this.storage.uploadPublic(`companions/${companion.id}/media/${id}-preview.webp`, preview.buffer, preview.contentType);
    } catch (e) {
      this.logger.warn(`video poster failed: ${String(e)}`);
    }

    return this.prisma.companionMedia.create({
      data: {
        id,
        companionId: companion.id,
        type: 'VIDEO',
        source: 'GENERATED',
        status: 'GENERATING',
        caption: input.caption ?? source.caption,
        tags: input.tags ?? source.tags,
        prompt: input.prompt,
        model,
        providerJobId: runId,
        sourceMediaId: source.id,
        previewUrl,
      },
    });
  }

  /** Background sweep over every running video job. */
  async pollPending() {
    try {
      const rows = await this.prisma.companionMedia.findMany({ where: { status: 'GENERATING' }, take: 20 });
      for (const row of rows) await this.refresh(row);
    } catch (e) {
      this.logger.warn(`video poll failed: ${String(e)}`);
    }
  }

  /** Checks one job at the provider and finalises it. Returns the (possibly updated) row. */
  async refresh(row: CompanionMedia): Promise<CompanionMedia> {
    if (row.status !== 'GENERATING' || !row.providerJobId || this.refreshing.has(row.id)) return row;
    this.refreshing.add(row.id);
    try {
      if (Date.now() - row.createdAt.getTime() > STUCK_AFTER_MS) {
        return await this.fail(row, 'Timed out waiting for the video. Try again.');
      }
      const res = await fetch(`${this.ai.providerOrigin}/api/video/status?requestId=${encodeURIComponent(row.providerJobId)}`, {
        headers: this.ai.authHeaders(),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        this.logger.warn(`video status ${row.id}: HTTP ${res.status}`);
        return row;
      }
      const data = ((await res.json()) as VideoStatus).data ?? {};
      const status = (data.status ?? '').toUpperCase();
      if (status === 'COMPLETED') {
        const url = data.output?.video?.url;
        if (!url) return await this.fail(row, 'The provider finished but returned no video.');
        const buf = await download(url, 120_000);
        const privatePath = await this.storage.uploadPrivate(`companions/${row.companionId}/media/${row.id}.mp4`, buf, 'video/mp4');
        return await this.prisma.companionMedia.update({ where: { id: row.id }, data: { status: 'READY', privatePath, error: null } });
      }
      if (status === 'FAILED' || status === 'CANCELED' || status === 'CANCELLED') {
        const msg = data.userFriendlyError || (typeof data.error === 'string' ? data.error : null) || `Video ${status.toLowerCase()}.`;
        return await this.fail(row, data.isNSFWError ? `Blocked by the model’s content filter: ${msg}` : msg);
      }
      return row; // IN_QUEUE / IN_PROGRESS / pending
    } catch (e) {
      this.logger.warn(`video refresh ${row.id} failed: ${String(e)}`);
      return row;
    } finally {
      this.refreshing.delete(row.id);
    }
  }

  private fail(row: CompanionMedia, error: string) {
    return this.prisma.companionMedia.update({ where: { id: row.id }, data: { status: 'FAILED', error: error.slice(0, 500) } });
  }

  private async call<T>(url: string, body: unknown, timeoutMs: number): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { ...this.ai.authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      throw providerError(e instanceof Error ? e.message : String(e));
    }
    const text = await res.text();
    if (!res.ok) {
      let message = text.slice(0, 300);
      try {
        const j = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
        message = (typeof j.error === 'string' ? j.error : j.error?.message) ?? j.message ?? message;
      } catch {
        /* keep raw text */
      }
      throw providerError(`HTTP ${res.status}: ${message}`);
    }
    return JSON.parse(text) as T;
  }
}

async function download(url: string, timeoutMs = 60_000): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw providerError(`download failed (HTTP ${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

function providerError(detail: string) {
  return new AppError('GENERATION_FAILED', `NanoGPT: ${detail}`, HttpStatus.BAD_GATEWAY);
}
