import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { AiCostsService } from '../ai/ai-costs.service.js';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService } from '../ai/ai.service.js';
import { AppError } from '../common/errors.js';
import { characterPrompt } from '../chat/persona.js';
import type { Companion, Post } from '../generated/prisma/client.js';
import { processBlurredPreview, processOriginal } from '../media/image-processor.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { startOfIstDay } from '../subscriptions/entitlements.service.js';
import type { UploadedImage } from './admin.service.js';
import type { postCreateSchema, postFromMediaSchema, postUpdateSchema } from './schemas.js';

const REVIEW_URL_TTL = 15 * 60;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const VIDEO_EXT: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

interface File {
  buffer: Buffer;
  contentType: string;
}

type NewPost = z.infer<typeof postFromMediaSchema> & Pick<Post, 'companionId' | 'mediaType' | 'description'> & { sourceMediaId?: string };

/** Admin side of posts and stories: upload, post from the library, schedule, approve, plan a week. */
@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly ai: AiService,
    private readonly aiSettings: AiSettingsService,
    private readonly costs: AiCostsService,
  ) {}

  /** A companion's posts, or every companion's, newest first. */
  async list(filter: { companionId?: string; from?: Date; to?: Date }) {
    const rows = await this.prisma.post.findMany({
      where: { companionId: filter.companionId, publishAt: { gte: filter.from, lt: filter.to } },
      orderBy: { publishAt: 'desc' },
      take: 300,
      include: { _count: { select: { likes: true } } },
    });
    const signed = await this.storage.signedUrls(rows.flatMap((p) => p.privateMediaPath ?? []), REVIEW_URL_TTL);
    return rows.map((p) => toAdminPostView(p, p.privateMediaPath ? signed.get(p.privateMediaPath) : undefined));
  }

  async create(companionId: string, input: z.infer<typeof postCreateSchema>, file: UploadedImage) {
    await this.companion(companionId);
    if (!file.mimetype.startsWith('image/')) {
      throw new AppError('INVALID_MEDIA', 'Upload videos to the library first, then post them from there.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    return this.store({ ...input, companionId, mediaType: 'IMAGE' }, await processOriginal(file.buffer), null);
  }

  /** Posts a photo or video from the companion's library (the library keeps its own copy). */
  async createFromMedia(mediaId: string, input: z.infer<typeof postFromMediaSchema>) {
    const m = await this.prisma.companionMedia.findUnique({ where: { id: mediaId } });
    if (!m?.privatePath || m.status !== 'READY') throw new NotFoundException({ code: 'NOT_FOUND', message: 'That media is not ready.' });
    const file = await this.storage.read({ privatePath: m.privatePath });
    const poster = m.type === 'VIDEO' && m.previewUrl ? await this.storage.read({ publicUrl: m.previewUrl }) : null;
    return this.store({ ...input, companionId: m.companionId, mediaType: m.type, description: m.caption, sourceMediaId: m.id }, file, poster);
  }

  async update(id: string, { visibility, ...data }: z.infer<typeof postUpdateSchema>) {
    const post = await this.find(id);
    let updated = await this.prisma.post.update({ where: { id }, data });
    // Free files are public and Premium ones private, so changing who sees a post moves its files.
    if (visibility && visibility !== post.visibility) {
      const file = await this.storage.read(post.privateMediaPath ? { privatePath: post.privateMediaPath } : { publicUrl: post.publicMediaUrl! });
      const placed = await this.place(post, visibility, file);
      updated = await this.prisma.post.update({ where: { id }, data: { visibility, ...placed } });
      await this.removeFiles({ ...post, posterUrl: null });
    }
    return this.view(updated);
  }

  async remove(id: string) {
    const post = await this.find(id);
    await this.prisma.post.delete({ where: { id } });
    await this.removeFiles(post);
    return { deleted: true };
  }

  /**
   * Drafts one post a day for the next 7 days from library items that were never posted, with captions in the
   * companion's voice. Drafts are Premium and stay hidden until an admin approves them.
   */
  async planWeek(companionId: string) {
    const c = await this.companion(companionId);
    const tomorrow = new Date(startOfIstDay().getTime() + DAY_MS);
    const taken = await this.prisma.post.findMany({ where: { companionId, kind: 'POST', publishAt: { gte: tomorrow } }, select: { publishAt: true } });
    const busy = new Set(taken.map((p) => startOfIstDay(p.publishAt).getTime()));
    const days = Array.from({ length: 7 }, (_, i) => tomorrow.getTime() + i * DAY_MS).filter((d) => !busy.has(d));
    if (!days.length) return { created: 0 };
    const media = await this.prisma.companionMedia.findMany({
      where: { companionId, status: 'READY', isLive: true, posts: { none: {} } },
      orderBy: { createdAt: 'asc' },
      take: days.length,
    });
    const captions = await this.captions(c, media.map((m) => m.caption));
    for (const [i, m] of media.entries()) {
      // Some time between 11:00 and 22:00 in India.
      const publishAt = new Date(days[i] + 11 * HOUR_MS + Math.floor(Math.random() * 11 * HOUR_MS));
      await this.createFromMedia(m.id, { kind: 'POST', visibility: 'PREMIUM', caption: captions[i] ?? '', publishAt, isApproved: false });
    }
    return { created: media.length };
  }

  /** One short caption per picture. If the LLM can't, they stay empty and the admin writes them. */
  private async captions(c: Companion, pictures: string[]): Promise<string[]> {
    if (!pictures.length || !this.ai.configured) return [];
    const meter = this.costs.meter({ kind: 'CAPTION', paidBy: 'ADMIN', companionId: c.id });
    const list = pictures.map((p, i) => `${i + 1}. ${p}`).join('\n');
    const text = await this.ai
      .complete(
        [
          { role: 'system', content: `You are ${c.name}.\n\n${characterPrompt(c)}` },
          {
            role: 'user',
            content: `Write the caption you would post under each of these photos of you on your social feed. Under 12 words each, natural and playful, no hashtags, not explicit. Answer with one caption per line, in order, nothing else.\n\n${list}`,
          },
        ],
        { model: await this.aiSettings.chatModelFor(c), temperature: 0.9, maxTokens: 60 * pictures.length, onUsage: meter.add },
      )
      .catch(() => '');
    await meter.save();
    const lines = text
      .split('\n')
      .map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim().replace(/^["“]|["”]$/g, ''))
      .filter(Boolean);
    return lines.length === pictures.length ? lines : [];
  }

  private async store(input: NewPost, file: File, poster: File | null) {
    const id = randomUUID();
    const placed = await this.place({ ...input, id }, input.visibility, file);
    const posterUrl = poster ? await this.storage.uploadPublic(`companions/${input.companionId}/posts/${id}-poster.webp`, poster.buffer, poster.contentType) : null;
    const data = { id, ...input, ...placed, posterUrl };
    try {
      return await this.view(await this.prisma.post.create({ data }));
    } catch (e) {
      await this.removeFiles(data);
      throw e;
    }
  }

  /** FREE: the original is public. PREMIUM: the original is private and only a blurred preview is public. */
  private async place(p: Pick<Post, 'id' | 'companionId' | 'mediaType'>, visibility: Post['visibility'], file: File) {
    // A new name every time: files are cached forever, and the old ones are deleted after a move.
    const base = `companions/${p.companionId}/posts/${p.id}-${randomUUID().slice(0, 8)}`;
    const name = `${base}.${VIDEO_EXT[file.contentType] ?? 'webp'}`;
    if (visibility === 'FREE') return { publicMediaUrl: await this.storage.uploadPublic(name, file.buffer, file.contentType), privateMediaPath: null };
    const privateMediaPath = await this.storage.uploadPrivate(name, file.buffer, file.contentType);
    if (p.mediaType === 'VIDEO') return { publicMediaUrl: null, privateMediaPath }; // previewed by posterUrl
    const preview = await processBlurredPreview(file.buffer);
    return { publicMediaUrl: await this.storage.uploadPublic(`${base}-preview.webp`, preview.buffer, preview.contentType), privateMediaPath };
  }

  private removeFiles(p: Pick<Post, 'privateMediaPath' | 'publicMediaUrl' | 'posterUrl'>) {
    return this.storage
      .remove({ privatePaths: p.privateMediaPath ? [p.privateMediaPath] : [], publicUrls: [p.publicMediaUrl, p.posterUrl].filter((u) => u !== null) })
      .catch(() => undefined);
  }

  private async view(p: Post) {
    return toAdminPostView(p, p.privateMediaPath ? await this.storage.signedUrl(p.privateMediaPath, REVIEW_URL_TTL) : undefined);
  }

  private async find(id: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    return post;
  }

  private async companion(id: string) {
    const c = await this.prisma.companion.findUnique({ where: { id } });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    return c;
  }
}

export function toAdminPostView(p: Post & { _count?: { likes: number } }, signedUrl?: string) {
  return {
    id: p.id,
    companionId: p.companionId,
    kind: p.kind,
    mediaType: p.mediaType,
    caption: p.caption,
    visibility: p.visibility,
    previewUrl: p.posterUrl ?? p.publicMediaUrl,
    mediaUrl: signedUrl ?? p.publicMediaUrl,
    publishAt: p.publishAt,
    isApproved: p.isApproved,
    likeCount: p._count?.likes ?? 0,
  };
}
