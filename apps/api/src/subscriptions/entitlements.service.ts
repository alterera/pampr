import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError, PremiumRequiredError } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SubscriptionsService } from './subscriptions.service.js';

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 3_600_000;

/** Midnight in India, where nearly all users are. */
export function startOfIstDay(now = new Date()): Date {
  return new Date(Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS);
}

export interface LimitSettings {
  freeFirstDayMessages: number;
  freeDailyMessages: number;
  premiumDailyMessages: number;
  freeMediaTrial: number;
  companionsWriteFirst: boolean;
}

/** What a user may do right now: daily messages, and free tries of chat media. */
@Injectable()
export class EntitlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subs: SubscriptionsService,
  ) {}

  async settings(): Promise<LimitSettings> {
    const s = await this.prisma.billingSettings.findUniqueOrThrow({ where: { id: 1 } }); // row created by migration
    return {
      freeFirstDayMessages: s.freeFirstDayMessages,
      freeDailyMessages: s.freeDailyMessages,
      premiumDailyMessages: s.premiumDailyMessages,
      freeMediaTrial: s.freeMediaTrial,
      companionsWriteFirst: s.companionsWriteFirst,
    };
  }

  async updateSettings(input: Partial<LimitSettings>) {
    await this.prisma.billingSettings.update({ where: { id: 1 }, data: input });
    return this.settings();
  }

  /** Messages sent today, out of what the user may send. The first day of chatting has its own limit. */
  async messageAllowance(userId: string, premium?: boolean) {
    const today = startOfIstDay();
    const mine = { role: 'USER' as const, session: { userId } };
    const [s, isPremium, used, earlier] = await Promise.all([
      this.settings(),
      premium ?? this.subs.isPremium(userId),
      this.prisma.message.count({ where: { ...mine, createdAt: { gte: today } } }),
      this.prisma.message.findFirst({ where: { ...mine, createdAt: { lt: today } }, select: { id: true } }),
    ]);
    const limit = isPremium ? s.premiumDailyMessages : earlier ? s.freeDailyMessages : s.freeFirstDayMessages;
    return { limit, used, remaining: Math.max(0, limit - used), resetsAt: new Date(today.getTime() + DAY_MS) };
  }

  /** Throws when today's messages are used up: 402 for free users, 429 for Premium fair use. */
  async assertCanSend(userId: string, premium: boolean) {
    const a = await this.messageAllowance(userId, premium);
    if (a.remaining > 0) return;
    if (premium) {
      throw new AppError('FAIR_USE_LIMIT', `You’ve sent ${a.limit} messages today, which is the daily limit. It resets at midnight.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    throw new PremiumRequiredError('That’s all your free messages for today. Go Premium to keep talking.');
  }

  /** Chat photos/videos a free user can still open. */
  async freeMediaLeft(userId: string) {
    const [s, used] = await Promise.all([this.settings(), this.prisma.chatMediaUnlock.count({ where: { userId } })]);
    return Math.max(0, s.freeMediaTrial - used);
  }
}
