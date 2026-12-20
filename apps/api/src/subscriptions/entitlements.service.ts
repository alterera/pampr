import { HttpStatus, Injectable } from '@nestjs/common';
import { AiCostsService } from '../ai/ai-costs.service.js';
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
    private readonly costs: AiCostsService,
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
    const { limit, used, resetsAt } = await this.today(userId, premium);
    return { limit, used, remaining: Math.max(0, limit - used), resetsAt };
  }

  /**
   * Whether the AI budget that pays for this user still has room: their own purchase with Premium, or the one all free
   * users share each day. The limits keep normal use well below it; this catches the rest.
   */
  async hasBudget(userId: string, premium: boolean): Promise<boolean> {
    if (premium) {
      const live = await this.subs.findLive(userId);
      return !!live && (await this.costs.spent({ userId, paidBy: 'PREMIUM', since: live.currentPeriodStart! })) < live.aiBudgetInr;
    }
    const { freeDailyBudgetInr } = await this.prisma.billingSettings.findUniqueOrThrow({ where: { id: 1 }, select: { freeDailyBudgetInr: true } });
    return (await this.costs.spent({ paidBy: 'FREE', since: startOfIstDay() })) < freeDailyBudgetInr;
  }

  private async today(userId: string, premium?: boolean) {
    const today = startOfIstDay();
    const mine = { role: 'USER' as const, session: { userId } };
    const [s, isPremium, used, earlier] = await Promise.all([
      this.settings(),
      premium ?? this.subs.isPremium(userId),
      this.prisma.message.count({ where: { ...mine, createdAt: { gte: today } } }),
      this.prisma.message.findFirst({ where: { ...mine, createdAt: { lt: today } }, select: { id: true } }),
    ]);
    // A purchase that used up its budget goes on with the free number of messages until it ends.
    const spent = isPremium && !(await this.hasBudget(userId, true));
    const limit = spent ? Math.min(s.freeDailyMessages, s.premiumDailyMessages) : isPremium ? s.premiumDailyMessages : earlier ? s.freeDailyMessages : s.freeFirstDayMessages;
    return { limit, used, spent, resetsAt: new Date(today.getTime() + DAY_MS) };
  }

  /** Throws when today's messages are used up: 402 for free users, 429 with Premium. */
  async assertCanSend(userId: string, premium: boolean) {
    const a = await this.today(userId, premium);
    if (a.used < a.limit) {
      if (premium || (await this.hasBudget(userId, false))) return;
      throw new PremiumRequiredError('Free chat is full for today. It opens again at midnight, or go Premium to keep talking now.');
    }
    if (a.spent) {
      throw new AppError('FAIR_USE_LIMIT', `You’ve used all the messages this Premium includes, so you have ${a.limit} a day until it ends. Buying more time adds new ones.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    if (premium) {
      throw new AppError('FAIR_USE_LIMIT', `You’ve sent ${a.limit} messages today, which is the limit for one day. It resets at midnight.`, HttpStatus.TOO_MANY_REQUESTS);
    }
    throw new PremiumRequiredError('That’s all your free messages for today. Go Premium to keep talking.');
  }

  /** Chat photos/videos a free user can still open. */
  async freeMediaLeft(userId: string) {
    const [s, used] = await Promise.all([this.settings(), this.prisma.chatMediaUnlock.count({ where: { userId } })]);
    return Math.max(0, s.freeMediaTrial - used);
  }
}
