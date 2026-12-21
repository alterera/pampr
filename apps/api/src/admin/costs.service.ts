import type { AdminCosts, CostSettings } from '@pampr/contracts';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AiCostsService } from '../ai/ai-costs.service.js';
import { AppError } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { startOfIstDay } from '../subscriptions/entitlements.service.js';
import { netInr, PLAN_LABELS, type PlanCode } from '../subscriptions/pricing.js';

const DAY_MS = 86_400_000;
const round = (n: number) => Math.round(n * 100) / 100;

/** What comes in, what AI costs, and what is left. Rupees everywhere. */
@Injectable()
export class CostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly costs: AiCostsService,
  ) {}

  async settings(): Promise<CostSettings> {
    return this.prisma.billingSettings.findUniqueOrThrow({
      where: { id: 1 },
      select: { freeDailyBudgetInr: true, liveDailyBudgetInr: true, messageCostInr: true, usdInr: true, gstPct: true, feePct: true },
    });
  }

  async update(input: Partial<CostSettings>): Promise<CostSettings> {
    const next = { ...(await this.settings()), ...input };
    for (const p of await this.prisma.subscriptionPlan.findMany()) {
      const needed = p.messages * next.messageCostInr;
      if (needed > p.aiBudgetInr) {
        throw new AppError(
          'BUDGET_TOO_LOW',
          `At that cost, the ${p.messages.toLocaleString('en-IN')} messages of the ${PLAN_LABELS[p.code as PlanCode]} plan need ₹${Math.ceil(needed)}, but it may use ₹${p.aiBudgetInr} of AI. Change the plan first.`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      const net = netInr(p.priceInr, next);
      if (p.aiBudgetInr > net) {
        throw new AppError(
          'BUDGET_TOO_HIGH',
          `With these numbers you would keep ₹${Math.floor(net)} of the ${PLAN_LABELS[p.code as PlanCode]} plan, but it may use ₹${p.aiBudgetInr} of AI. Lower that first.`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
    }
    await this.prisma.billingSettings.update({ where: { id: 1 }, data: input });
    this.costs.forgetRate();
    return this.settings();
  }

  async report(days: number, now = new Date()): Promise<AdminCosts> {
    const today = startOfIstDay(now);
    const since = new Date(today.getTime() - (days - 1) * DAY_MS);
    const [settings, plans, freeToday, costDays, saleDays, kinds, users, perMessage] = await Promise.all([
      this.settings(),
      this.prisma.subscriptionPlan.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.costs.spent({ paidBy: 'FREE', since: today }),
      this.prisma.$queryRaw<{ day: string; inr: number }[]>`
        SELECT to_char("createdAt" + interval '330 minutes', 'YYYY-MM-DD') AS day, (SUM("costMicros") / 1e6)::float8 AS inr
        FROM "ai_costs" WHERE "createdAt" >= ${since} GROUP BY 1`,
      this.prisma.$queryRaw<{ day: string; inr: number; sales: number }[]>`
        SELECT to_char("createdAt" + interval '330 minutes', 'YYYY-MM-DD') AS day, (SUM("amountPaise") / 100.0)::float8 AS inr, COUNT(*)::int AS sales
        FROM "payment_orders" WHERE "status" = 'PAID' AND ("subscriptionId" IS NOT NULL OR "tokens" IS NOT NULL) AND "createdAt" >= ${since} GROUP BY 1`,
      this.prisma.aiCost.groupBy({ by: ['kind', 'paidBy'], where: { createdAt: { gte: since } }, _sum: { costMicros: true }, _count: true }),
      this.prisma.aiCost.groupBy({ by: ['userId'], where: { createdAt: { gte: since }, userId: { not: null } }, _sum: { costMicros: true }, orderBy: { _sum: { costMicros: 'desc' } }, take: 10 }),
      this.messageCost(new Date(now.getTime() - 7 * DAY_MS)),
    ]);

    const ids = users.map((u) => u.userId!);
    const [people, paid] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true } }),
      this.prisma.paymentOrder.groupBy({
        by: ['userId'],
        where: { userId: { in: ids }, status: 'PAID', OR: [{ subscriptionId: { not: null } }, { tokens: { not: null } }], createdAt: { gte: since } },
        _sum: { amountPaise: true },
      }),
    ]);

    const byDay = Array.from({ length: days }, (_, i) => {
      const day = new Date(since.getTime() + i * DAY_MS + 330 * 60_000).toISOString().slice(0, 10);
      const gross = saleDays.find((d) => d.day === day)?.inr ?? 0;
      return { day, receivedInr: round(netInr(gross, settings)), costInr: round(costDays.find((d) => d.day === day)?.inr ?? 0) };
    });
    const paidInr = saleDays.reduce((n, d) => n + d.inr, 0);
    const receivedInr = netInr(paidInr, settings);
    const costInr = costDays.reduce((n, d) => n + d.inr, 0);
    return {
      settings,
      messageCostInr: perMessage,
      freeToday: { spentInr: round(freeToday), budgetInr: settings.freeDailyBudgetInr },
      total: { paidInr: round(paidInr), receivedInr: round(receivedInr), costInr: round(costInr), profitInr: round(receivedInr - costInr), sales: saleDays.reduce((n, d) => n + d.sales, 0) },
      days: byDay,
      kinds: kinds.map((k) => ({ kind: k.kind, paidBy: k.paidBy, costInr: round((k._sum.costMicros ?? 0) / 1e6), count: k._count })).sort((a, b) => b.costInr - a.costInr),
      plans: plans.map((p) => ({
        code: p.code as PlanCode,
        label: PLAN_LABELS[p.code as PlanCode],
        priceInr: p.priceInr,
        receivedInr: round(netInr(p.priceInr, settings)),
        aiBudgetInr: p.aiBudgetInr,
        allMessagesInr: round(p.messages * settings.messageCostInr),
      })),
      users: users.map((u) => ({
        email: people.find((p) => p.id === u.userId)?.email ?? 'deleted',
        costInr: round((u._sum.costMicros ?? 0) / 1e6),
        receivedInr: round(netInr((paid.find((p) => p.userId === u.userId)?._sum.amountPaise ?? 0) / 100, settings)),
      })),
    };
  }

  /** What a message really cost lately, with the memory it needed. Null until there are enough to say. */
  private async messageCost(since: Date): Promise<number | null> {
    const [cost, replies] = await Promise.all([
      this.prisma.aiCost.aggregate({ where: { kind: { in: ['REPLY', 'MEMORY'] }, createdAt: { gte: since } }, _sum: { costMicros: true } }),
      this.prisma.message.count({ where: { role: 'USER', createdAt: { gte: since } } }),
    ]);
    const rows = await this.prisma.aiCost.count({ where: { kind: 'REPLY', createdAt: { gte: since } } });
    return Math.min(replies, rows) < 50 ? null : Math.round(((cost._sum.costMicros ?? 0) / 1e6 / rows) * 10_000) / 10_000;
  }
}
