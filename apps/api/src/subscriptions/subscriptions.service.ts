import { ConflictException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { AppError } from '../common/errors.js';
import { Prisma, type Subscription, type SubscriptionPlan } from '../generated/prisma/client.js';
import { PrismaService, type Tx } from '../prisma/prisma.service.js';
import { TokensService } from '../tokens/tokens.service.js';
import { addDays, budgetFor, messagesFor, netInr, PLAN_LABELS, type PlanCode, tokensFor, toPlanView } from './pricing.js';
import { promoAppError, PromoService, type PromoError } from './promo.service.js';

/** Statuses that can still carry access (until currentPeriodEnd). */
const LIVE = ['ACTIVE', 'CANCELLED'] as const;

export interface Quote {
  plan: ReturnType<typeof toPlanView>;
  promo: { code: string; description: string; discountInr: number } | null;
  promoError: PromoError | null;
  dueTodayInr: number;
  durationDays: number;
  /** Messages this purchase includes. Fewer than the plan's when a code makes the price too low to cover them. */
  includedMessages: number;
  /** Tokens this purchase includes. */
  includedTokens: number;
}

export function toSubscriptionView(s: Subscription & { plan: SubscriptionPlan }, month: SubscriptionPlan) {
  return {
    id: s.id,
    status: s.status,
    plan: toPlanView(s.plan, month),
    provider: s.provider,
    firstChargeInr: s.firstChargeInr,
    currentPeriodStart: s.currentPeriodStart,
    currentPeriodEnd: s.currentPeriodEnd,
    createdAt: s.createdAt,
  };
}

/**
 * Premium = a one-time purchase of N days, paid with a Cashfree order
 * (PaymentsService.createPlanOrder → fulfil → activate). No auto-renewal:
 * access simply ends at currentPeriodEnd and the user can buy again.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly promos: PromoService,
    private readonly tokens: TokensService,
  ) {}

  // ---------- Plans ----------

  /** The 1-month plan: what the other plans' discounts are measured against. */
  private month() {
    return this.prisma.subscriptionPlan.findUniqueOrThrow({ where: { code: 'm1' } });
  }

  async listPlans(includeInactive = false) {
    const [month, plans] = await Promise.all([this.month(), this.prisma.subscriptionPlan.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { sortOrder: 'asc' } })]);
    return plans.map((p) => toPlanView(p, month));
  }

  private async findPlan(code: string, activeOnly = true) {
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code } });
    if (!plan || (activeOnly && !plan.isActive)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Plan not found.' });
    return plan;
  }

  // ---------- Quote & checkout ----------

  /** Server-side price for a plan + optional promo. A bad promo is reported, not thrown, so the page still shows totals. */
  async quote(userId: string, planCode: PlanCode, promoCode?: string): Promise<Quote> {
    const plan = await this.findPlan(planCode);
    const month = await this.month();
    let promo: Quote['promo'] = null;
    let promoError: PromoError | null = null;
    if (promoCode) {
      const r = await this.promos.evaluate(userId, promoCode, plan);
      if (r.ok) promo = { code: r.coupon.code, description: r.coupon.description, discountInr: r.discountInr };
      else promoError = r.error;
    }
    const dueTodayInr = plan.priceInr - (promo?.discountInr ?? 0);
    return {
      plan: toPlanView(plan, month),
      promo,
      promoError,
      dueTodayInr,
      durationDays: plan.durationDays,
      includedMessages: messagesFor(plan, dueTodayInr, (await this.billing()).messageCostInr),
      includedTokens: tokensFor(plan, dueTodayInr),
    };
  }

  private billing() {
    return this.prisma.billingSettings.findUniqueOrThrow({ where: { id: 1 } });
  }

  /**
   * Step 1 of a Premium purchase: checks plan and promo, then creates a
   * PENDING subscription with the price snapshot and reserves the promo. Earlier unpaid
   * checkouts of this user are closed (their promo slots freed). PaymentsService then opens
   * the Cashfree order for `firstChargeInr`.
   */
  async startPurchase(userId: string, planCode: PlanCode, promoCode?: string, provider = 'cashfree') {
    await this.expireStale(userId);

    // Close earlier unpaid checkouts first, so retrying with the same promo isn't "already used".
    // (A late payment for a closed one still activates: see activate().)
    await this.prisma.$transaction(async (tx) => {
      const stale = await tx.subscription.findMany({ where: { userId, status: 'PENDING' }, select: { id: true } });
      for (const s of stale) await this.promos.release(tx, s.id);
      if (stale.length) await tx.subscription.updateMany({ where: { id: { in: stale.map((s) => s.id) } }, data: { status: 'EXPIRED' } });
    });

    const q = await this.quote(userId, planCode, promoCode);
    if (q.promoError) throw promoAppError(q.promoError);
    const plan = await this.findPlan(planCode);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.subscription.create({
        data: {
          userId,
          planId: plan.id,
          provider,
          listPriceInr: q.plan.listPriceInr,
          firstChargeInr: q.dueTodayInr,
          messages: q.includedMessages,
          aiBudgetInr: budgetFor(plan, q.dueTodayInr),
          tokens: q.includedTokens,
        },
        include: { plan: true },
      });
      if (promoCode) {
        const r = await this.promos.reserve(tx, userId, promoCode, plan, created.id);
        if (!r.ok) throw promoAppError(r.error); // rolls back the subscription row
        await tx.subscription.update({ where: { id: created.id }, data: { couponId: r.coupon.id } });
      }
      return created;
    });
  }

  /** The Cashfree order could not be created: close the checkout and free the promo. */
  async abandonPurchase(subscriptionId: string) {
    await this.prisma.subscription.updateMany({ where: { id: subscriptionId, status: 'PENDING' }, data: { status: 'EXPIRED' } });
    await this.promos.release(this.prisma, subscriptionId);
  }

  /**
   * The one path that turns Premium on: paid Cashfree orders and admin grants both call it.
   * Starts the period, gives the tokens, confirms the promo redemption. Idempotent (a purchase activates once).
   * If the user already has live Premium, the paid days, messages and AI budget are added to it.
   * Pass `tx` to run inside the caller's transaction.
   */
  async activate(subscriptionId: string, tx?: Tx) {
    const run = async (db: Tx) => {
      const sub = await db.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, include: { plan: true } });
      if (sub.currentPeriodStart) return sub; // already activated once
      await this.promos.redeem(db, sub.id);
      if (sub.tokens > 0) {
        await this.tokens.change(db, sub.userId, sub.tokens, { reason: 'PREMIUM', note: `With Premium, ${PLAN_LABELS[sub.plan.code as PlanCode]}`, key: `sub:${sub.id}` });
      }
      const now = new Date();
      const live = await db.subscription.findFirst({
        where: { userId: sub.userId, id: { not: sub.id }, status: { in: [...LIVE] }, currentPeriodEnd: { gt: now } },
        include: { plan: true },
      });
      if (live) {
        await db.subscription.update({ where: { id: sub.id }, data: { status: 'EXPIRED', currentPeriodStart: now, currentPeriodEnd: now } });
        // Messages sent after the old ones ran out don't come off the new ones.
        const used = await this.messagesSent(live, db);
        return db.subscription.update({
          where: { id: live.id },
          data: { currentPeriodEnd: addDays(live.currentPeriodEnd!, sub.plan.durationDays), messages: Math.max(live.messages, used) + sub.messages, aiBudgetInr: { increment: sub.aiBudgetInr } },
          include: { plan: true },
        });
      }
      return db.subscription.update({
        where: { id: sub.id },
        data: { status: 'ACTIVE', currentPeriodStart: now, currentPeriodEnd: addDays(now, sub.plan.durationDays) },
        include: { plan: true },
      });
    };
    return tx ? run(tx) : this.prisma.$transaction(run);
  }

  // ---------- The user's subscription ----------

  /** Live = paid with time left (ACTIVE, or legacy CANCELLED rows). */
  findLive(userId: string) {
    return this.prisma.subscription.findFirst({
      where: { userId, status: { in: [...LIVE] }, currentPeriodEnd: { gt: new Date() } },
      include: { plan: true },
      orderBy: { currentPeriodEnd: 'desc' },
    });
  }

  /** Messages sent since this Premium started. */
  messagesSent(sub: Pick<Subscription, 'userId' | 'currentPeriodStart'>, db: Tx = this.prisma) {
    return db.message.count({ where: { role: 'USER', session: { userId: sub.userId }, createdAt: { gte: sub.currentPeriodStart! } } });
  }

  async isPremium(userId: string): Promise<boolean> {
    return (await this.findLive(userId)) !== null;
  }

  async getMine(userId: string) {
    const sub = await this.findLive(userId);
    return sub ? toSubscriptionView(sub, await this.month()) : null;
  }

  /** Compact entitlement summary for /me. */
  async premiumSummary(userId: string) {
    const sub = await this.findLive(userId);
    return sub ? { planCode: sub.plan.code as PlanCode, until: sub.currentPeriodEnd! } : null;
  }

  /** Marks finished periods EXPIRED so the one-live-subscription index stays accurate. */
  async expireStale(userId: string) {
    await this.prisma.subscription.updateMany({
      where: { userId, status: { in: [...LIVE] }, currentPeriodEnd: { lte: new Date() } },
      data: { status: 'EXPIRED' },
    });
  }

  // ---------- Admin ----------

  async updatePlan(code: string, input: { priceInr?: number; messages?: number; tokens?: number; aiBudgetInr?: number; isActive?: boolean; badge?: string | null }) {
    const plan = await this.findPlan(code, false);
    const billing = await this.billing();
    const { priceInr, messages, aiBudgetInr } = { ...plan, ...input };
    const net = netInr(priceInr, billing);
    const needed = messages * billing.messageCostInr;
    if (needed > aiBudgetInr) {
      throw new AppError(
        'BUDGET_TOO_LOW',
        `${messages.toLocaleString('en-IN')} messages cost about ₹${Math.ceil(needed)}, but the AI budget is ₹${aiBudgetInr}. Include fewer, or raise the budget.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (aiBudgetInr > net) {
      throw new AppError('BUDGET_TOO_HIGH', `After tax and fees you keep about ₹${Math.floor(net)}, so the AI budget has to be lower than that.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const updated = await this.prisma.subscriptionPlan.update({ where: { id: plan.id }, data: input });
    return toPlanView(updated, await this.month());
  }

  async listForAdmin(email?: string) {
    const [month, rows] = await Promise.all([
      this.month(),
      this.prisma.subscription.findMany({
        where: email ? { user: { email: { contains: email.toLowerCase(), mode: 'insensitive' } } } : {},
        include: { plan: true, user: { select: { email: true, tokens: true } }, coupon: { select: { code: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return rows.map((s) => ({ ...toSubscriptionView(s, month), userEmail: s.user.email, userTokens: s.user.tokens, couponCode: s.coupon?.code ?? null }));
  }

  /** Manual Premium (support, testing). Goes through activate() like a real payment would. */
  async grantManual(email: string, planCode: PlanCode) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'No user with that email. They must sign in once first.' });
    await this.expireStale(user.id);
    if (await this.findLive(user.id)) throw new ConflictException({ code: 'ALREADY_SUBSCRIBED', message: 'That user already has Premium.' });
    const plan = await this.findPlan(planCode, false);
    const month = await this.month();
    try {
      const sub = await this.prisma.subscription.create({
        data: {
          userId: user.id,
          planId: plan.id,
          provider: 'manual',
          listPriceInr: toPlanView(plan, month).listPriceInr,
          firstChargeInr: plan.priceInr,
          messages: plan.messages,
          aiBudgetInr: plan.aiBudgetInr,
          tokens: plan.tokens,
        },
      });
      const active = await this.activate(sub.id);
      return toSubscriptionView(active, month);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException({ code: 'ALREADY_SUBSCRIBED', message: 'That user already has Premium.' });
      }
      throw e;
    }
  }

  async revoke(id: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Subscription not found.' });
    const updated = await this.prisma.subscription.update({
      where: { id },
      data: { status: 'EXPIRED', currentPeriodEnd: new Date() },
      include: { plan: true },
    });
    await this.promos.release(this.prisma, id);
    return toSubscriptionView(updated, await this.month());
  }
}
