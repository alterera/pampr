import { Injectable, Logger } from '@nestjs/common';
import type { AiCostKind, AiCostPayer } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NanoGptCatalogService } from './nanogpt-catalog.service.js';
import type { AiUsage } from './usage.js';

const RATE_CACHE_MS = 60_000;
/** Used until the live price list has loaded, in USD per million tokens. An unknown model counts as an expensive one. */
const KNOWN: Record<string, { prompt: number; completion: number }> = { 'z-ai/glm-5.3-flash-uncensored': { prompt: 0.2, completion: 0.8 } };
const UNKNOWN = { prompt: 1.4, completion: 4.4 };

export interface CostOwner {
  kind: AiCostKind;
  paidBy: AiCostPayer;
  userId?: string;
  companionId?: string;
}

/** Collects what one piece of work used. `save` is called once at the end, also when the work failed. */
export interface CostMeter {
  add: (usage: AiUsage) => void;
  save: () => Promise<void>;
}

/** Writes down what every AI call costs in rupees. Limits and profit are worked out from these rows. */
@Injectable()
export class AiCostsService {
  private readonly logger = new Logger(AiCostsService.name);
  private rate: { usdInr: number; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: NanoGptCatalogService,
  ) {}

  meter(owner: CostOwner): CostMeter {
    let used: AiUsage[] = [];
    return {
      add: (u) => void used.push(u),
      save: async () => {
        const rows = used;
        used = [];
        if (rows.length) await this.write(owner, rows);
      },
    };
  }

  /** A photo or video: the price is known, there are no tokens. */
  media(owner: CostOwner, model: string, costUsd: number) {
    return this.write(owner, [{ model, promptTokens: 0, completionTokens: 0, costUsd }], true);
  }

  /** Rupees spent on AI since a moment, for one user or for everyone in a group. */
  async spent(where: { userId?: string; paidBy: AiCostPayer; since: Date }): Promise<number> {
    const { _sum } = await this.prisma.aiCost.aggregate({ where: { userId: where.userId, paidBy: where.paidBy, createdAt: { gte: where.since } }, _sum: { costMicros: true } });
    return (_sum.costMicros ?? 0) / 1e6;
  }

  /** After an admin changes the dollar rate. */
  forgetRate() {
    this.rate = null;
  }

  /** Losing a cost row must never lose someone's reply, so problems are only logged. */
  private async write({ kind, paidBy, userId, companionId }: CostOwner, rows: AiUsage[], estimated = false) {
    try {
      const usdInr = await this.usdInr();
      await this.prisma.aiCost.createMany({
        data: rows.map((u) => ({
          kind,
          paidBy,
          userId,
          companionId,
          model: u.model,
          promptTokens: u.promptTokens,
          completionTokens: u.completionTokens,
          costMicros: Math.round((u.costUsd ?? this.estimate(u)) * usdInr * 1e6),
          estimated: estimated || u.costUsd === null,
        })),
      });
    } catch (e) {
      this.logger.error(`AI cost not saved (${kind}): ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private estimate(u: AiUsage): number {
    const price = this.catalog.textPrice(u.model) ?? KNOWN[u.model] ?? UNKNOWN;
    return (u.promptTokens * price.prompt + u.completionTokens * price.completion) / 1e6;
  }

  private async usdInr(): Promise<number> {
    if (!this.rate || Date.now() - this.rate.at > RATE_CACHE_MS) {
      const s = await this.prisma.billingSettings.findUniqueOrThrow({ where: { id: 1 }, select: { usdInr: true } });
      this.rate = { usdInr: s.usdInr, at: Date.now() };
    }
    return this.rate.usdInr;
  }
}
