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

/** Premium hears how many messages are left once it is this share of the total. */
const SHOW_LEFT_BELOW = 0.2;

/** What a user may do right now: messages, and free tries of chat media. */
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

  /**
   * Messages sent today, out of what the user may send today. Free users have a number a day, and more on their first.
   * Premium has a total for the whole purchase; `includedLeft` says what is left of it once that gets low.
   */
  async messageAllowance(userId: string, premium?: boolean) {
    const { limit, used, resetsAt, left, included } = await this.today(userId, premium);
    return {
      limit,
      used,
      remaining: Math.max(0, Math.min(limit - used, left || Infinity)),
      resetsAt,
      includedLeft: left !== null && left <= included * SHOW_LEFT_BELOW ? left : null,
    };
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
    const [s, live, sentToday, earlier] = await Promise.all([
      this.settings(),
      premium === false ? null : this.subs.findLive(userId),
      this.prisma.message.count({ where: { ...mine, createdAt: { gte: today } } }),
      this.prisma.message.findFirst({ where: { ...mine, createdAt: { lt: today } }, select: { id: true } }),
    ]);
    const resetsAt = new Date(today.getTime() + DAY_MS);
    if (!live) return { limit: earlier ? s.freeDailyMessages : s.freeFirstDayMessages, used: sentToday, left: null, included: 0, resetsAt };

    const [sent, budget] = await Promise.all([this.subs.messagesSent(live), this.hasBudget(userId, true)]);
    const left = budget ? Math.max(0, live.messages - sent) : 0;
    if (left) return { limit: s.premiumDailyMessages, used: sentToday, left, included: live.messages, resetsAt };
    // Used up: on with the free number a day until it ends. Only messages after that point count towards it.
    return { limit: s.freeDailyMessages, used: budget ? Math.min(sentToday, sent - live.messages) : sentToday, left, included: live.messages, resetsAt };
  }

  /** Throws when today's messages are used up: 402 for free users, 429 with Premium. */
  async assertCanSend(userId: string, premium: boolean) {
    const a = await this.today(userId, premium);
    if (a.used < a.limit) {
      if (premium || (await this.hasBudget(userId, false))) return;
      throw new PremiumRequiredError('Free chat is full for today. It opens again at midnight, or go Premium to keep talking now.');
    }
    if (a.left === 0) {
      throw new AppError('FAIR_USE_LIMIT', `You’ve used all the messages in this Premium, so you have ${a.limit} a day until it ends. Adding time brings new ones.`, HttpStatus.TOO_MANY_REQUESTS);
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
