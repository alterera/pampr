import type { AdminOverview } from '@pampr/contracts';
import { Injectable } from '@nestjs/common';
import { AiCostsService } from '../ai/ai-costs.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { startOfIstDay } from '../subscriptions/entitlements.service.js';

const DAY_MS = 86_400_000;

/** The numbers on the first admin page, counted live. */
@Injectable()
export class OverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly costs: AiCostsService,
  ) {}

  async get(now = new Date()): Promise<AdminOverview> {
    const week = new Date(now.getTime() - 7 * DAY_MS);
    // Today and the 29 days before it, as on the costs page.
    const month = new Date(startOfIstDay(now).getTime() - 29 * DAY_MS);
    const { user, message, subscription, paymentOrder, report, post, companionMedia } = this.prisma;
    // Premium only: the old coin orders have no subscription.
    const paid = { status: 'PAID' as const, subscriptionId: { not: null } };
    const [total, new7d, active7d, today, last7d, active, sales, payers, reports, postsToApprove, mediaDrafts, spentInr, billing] = await Promise.all([
      user.count(),
      user.count({ where: { createdAt: { gte: week } } }),
      user.count({ where: { chatSessions: { some: { messages: { some: { role: 'USER', createdAt: { gte: week } } } } } } }),
      message.count({ where: { role: 'USER', createdAt: { gte: startOfIstDay(now) } } }),
      message.count({ where: { role: 'USER', createdAt: { gte: week } } }),
      subscription.groupBy({ by: ['userId'], where: { status: { in: ['ACTIVE', 'CANCELLED'] }, currentPeriodEnd: { gt: now } } }),
      paymentOrder.aggregate({ where: { ...paid, createdAt: { gte: month } }, _count: true, _sum: { amountPaise: true } }),
      paymentOrder.groupBy({ by: ['userId'], where: paid }),
      report.count({ where: { resolvedAt: null } }),
      post.count({ where: { isApproved: false } }),
      companionMedia.count({ where: { isLive: false, status: 'READY' } }),
      this.costs.spent({ paidBy: 'FREE', since: startOfIstDay(now) }),
      this.prisma.billingSettings.findUniqueOrThrow({ where: { id: 1 }, select: { freeDailyBudgetInr: true } }),
    ]);
    return {
      users: { total, new7d, active7d },
      messages: { today, last7d },
      premium: { active: active.length, sales30d: sales._count, revenue30dInr: Math.round((sales._sum.amountPaise ?? 0) / 100), payingUsers: payers.length },
      todo: { reports, postsToApprove, mediaDrafts },
      freeBudget: { spentInr, budgetInr: billing.freeDailyBudgetInr },
    };
  }
}
