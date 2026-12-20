import { Injectable } from '@nestjs/common';
import type { AiSettings, Companion } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AiService } from './ai.service.js';

const CACHE_MS = 30_000;

export interface AiSettingsInput {
  chatModel?: string | null;
  crisisModel?: string | null;
  summaryModel?: string | null;
  imageModel?: string;
  videoModel?: string;
}

/**
 * Admin-selected models (singleton row `ai_settings`).
 * Resolution order for chat: companion.llmModel → settings.chatModel → env LLM_MODEL.
 */
@Injectable()
export class AiSettingsService {
  private cached: { value: AiSettings; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  async get(): Promise<AiSettings> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.value;
    const value = await this.prisma.aiSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
    this.cached = { value, at: Date.now() };
    return value;
  }

  async update(input: AiSettingsInput) {
    await this.prisma.aiSettings.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input });
    this.cached = null;
    return this.view();
  }

  /** Settings plus the env fallbacks, so the admin UI can show what "default" means. */
  async view() {
    const s = await this.get();
    return {
      chatModel: s.chatModel,
      crisisModel: s.crisisModel,
      summaryModel: s.summaryModel,
      imageModel: s.imageModel,
      videoModel: s.videoModel,
      envChatModel: this.ai.envModel ?? null,
      envSummaryModel: this.ai.envSummaryModel ?? null,
      updatedAt: s.updatedAt,
    };
  }

  /** undefined = let AiService fall back to env LLM_MODEL. */
  async chatModelFor(companion: Pick<Companion, 'llmModel'>): Promise<string | undefined> {
    if (companion.llmModel) return companion.llmModel;
    return (await this.get()).chatModel ?? undefined;
  }

  /** The models to try for a reply, best first. Someone in crisis gets the better model, with the usual one as a backup. */
  async replyModels(companion: Pick<Companion, 'llmModel'>, crisis: boolean): Promise<(string | undefined)[]> {
    const usual = await this.chatModelFor(companion);
    const special = crisis ? (await this.get()).crisisModel : null;
    return special && special !== usual ? [special, usual] : [usual];
  }

  async summaryModel(): Promise<string | undefined> {
    const s = await this.get();
    return s.summaryModel ?? this.ai.envSummaryModel ?? s.chatModel ?? undefined;
  }
}
