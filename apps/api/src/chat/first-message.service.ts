import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiCostsService } from '../ai/ai-costs.service.js';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService } from '../ai/ai.service.js';
import type { Env } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EntitlementsService, startOfIstDay } from '../subscriptions/entitlements.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { memoryFor } from './memory.service.js';
import { characterPrompt, dayMood } from './persona.js';
import { PLATFORM_GUARDRAILS } from './safety.js';

const EVERY_MS = 10 * 60_000;
const BATCH = 10;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Evenings in India, when people have time to answer. */
const FROM_HOUR = 18;
const TO_HOUR = 22;

/**
 * A companion they have talked to writes first: at most one message a day per user, only if the last one was answered,
 * only to people who chatted this week, and never to someone who turned it off.
 */
@Injectable()
export class FirstMessageService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FirstMessageService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly aiSettings: AiSettingsService,
    private readonly costs: AiCostsService,
    private readonly entitlements: EntitlementsService,
    private readonly subs: SubscriptionsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit() {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    this.timer = setInterval(() => {
      const hour = (Date.now() - startOfIstDay().getTime()) / HOUR_MS;
      if (hour >= FROM_HOUR && hour < TO_HOUR) void this.run().catch((e: unknown) => this.logger.error(String(e)));
    }, EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** One small batch. Returns how many messages were written. */
  async run(now = new Date()): Promise<number> {
    if (!this.ai.configured || !(await this.entitlements.settings()).companionsWriteFirst) return 0;
    const week = new Date(now.getTime() - 7 * DAY_MS);
    const due: Prisma.UserWhereInput = {
      allowPings: true,
      pingAnswered: true,
      ageConfirmedAt: { not: null },
      OR: [{ pingedAt: null }, { pingedAt: { lt: startOfIstDay(now) } }],
    };
    const chatSince = (since: Date): Prisma.ChatSessionWhereInput => ({ companion: { isActive: true }, messages: { some: { role: 'USER', createdAt: { gte: since } } } });
    const wroteSince = (since: Date): Prisma.UserWhereInput => ({ chatSessions: { some: chatSince(since) } });
    const users = await this.prisma.user.findMany({
      where: {
        AND: [
          due,
          wroteSince(week),
          { NOT: wroteSince(new Date(now.getTime() - 2 * HOUR_MS)) }, // they are here already
        ],
      },
      select: { id: true, chatSessions: { where: chatSince(week), select: { companionId: true } } },
      take: BATCH,
    });

    let written = 0;
    for (const u of users) {
      // Claim the user first, so two API instances can't both write.
      const claimed = await this.prisma.user.updateMany({ where: { AND: [{ id: u.id }, due] }, data: { pingedAt: now, pingAnswered: false } });
      if (!claimed.count) continue;
      try {
        if (await this.write(u.id, u.chatSessions[Math.floor(Math.random() * u.chatSessions.length)].companionId)) written++;
      } catch (e) {
        this.logger.warn(`first message failed: ${e instanceof Error ? e.message : String(e)}`);
        await this.prisma.user.update({ where: { id: u.id }, data: { pingAnswered: true } }); // try again tomorrow
      }
    }
    return written;
  }

  /** False when the budget that pays for it is used up. */
  private async write(userId: string, companionId: string): Promise<boolean> {
    const premium = await this.subs.isPremium(userId);
    if (!(await this.entitlements.hasBudget(userId, premium))) {
      await this.prisma.user.update({ where: { id: userId }, data: { pingAnswered: true } });
      return false;
    }
    const c = await this.prisma.companion.findUniqueOrThrow({ where: { id: companionId } });
    const session = await this.prisma.chatSession.upsert({ where: { userId_companionId: { userId, companionId } }, create: { userId, companionId }, update: {} });
    const memory = memoryFor(session, premium);
    const today = dayMood(c);
    const recent = await this.prisma.message.findMany({ where: { sessionId: session.id }, orderBy: { createdAt: 'desc' }, take: 8 });
    const history = recent
      .reverse()
      .map((m) => `${m.role === 'USER' ? 'User' : c.name}: ${m.content}`)
      .join('\n');
    const meter = this.costs.meter({ kind: 'FIRST_MESSAGE', paidBy: premium ? 'PREMIUM' : 'FREE', userId, companionId });
    const call = this.ai.complete(
      [
        { role: 'system', content: `${PLATFORM_GUARDRAILS}\n\n--- Your character ---\n${characterPrompt(c)}${memory ? `\n\n--- What you remember about them ---\n${memory}` : ''}` },
        {
          role: 'user',
          content: `${history ? `Your last messages with this user:\n${history}\n\n` : ''}It is evening and they are not online.${today ? ` Your day so far: ${today}.` : ''} Send them one short text (under 20 words) that makes them want to answer: something from your day, or about what you talked about. Flirty is fine, nothing explicit. Don't guilt them for being away. Write only the message.`,
        },
      ],
      { model: await this.aiSettings.chatModelFor(c), temperature: c.temperature, maxTokens: 80, onUsage: meter.add },
    );
    const text = await call.finally(meter.save);
    const content = text
      .replace(/\[\[.*?\]\]/g, '')
      .trim()
      .replace(/^["“]|["”]$/g, '');
    if (!content) throw new Error('empty message');
    await this.prisma.$transaction([
      this.prisma.message.create({ data: { sessionId: session.id, role: 'COMPANION', content } }),
      this.prisma.chatSession.update({ where: { id: session.id }, data: { unread: { increment: 1 } } }),
    ]);
    return true;
  }
}
