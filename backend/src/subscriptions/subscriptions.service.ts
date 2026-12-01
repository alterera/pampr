import { ConflictException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { Prisma, type Subscription, type SubscriptionPlan } from '../generated/prisma/client.js';
import { PrismaService, type Tx } from '../prisma/prisma.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { addMonths, type PlanCode, toPlanView } from './pricing.js';
import { promoAppError, PromoService, type PromoError } from './promo.service.js';
import { SubscriptionProvider } from './subscription-provider.js';

/** Statuses that can still carry access (until currentPeriodEnd). */
const LIVE = ['ACTIVE', 'CANCELLED'] as const;

export interface Quote {
  plan: ReturnType<typeof toPlanView>;
  promo: { code: string; description: string; discountInr: number } | null;
  promoError: PromoError | null;
  dueTodayInr: number;
  renewalPriceInr: number;
  intervalMonths: number;
}

export function toSubscriptionView(s: Subscription & { plan: SubscriptionPlan }, basePriceInr: number) {
  return {
    id: s.id,
    status: s.status,
    plan: toPlanView(s.plan, basePriceInr),
    provider: s.provider,
    firstChargeInr: s.firstChargeInr,
    renewalPriceInr: s.renewalPriceInr,
    currentPeriodStart: s.currentPeriodStart,
    currentPeriodEnd: s.currentPeriodEnd,
    cancelAtPeriodEnd: s.cancelAtPeriodEnd,
    createdAt: s.createdAt,
  };
}

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly promos: PromoService,
    private readonly provider: SubscriptionProvider,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // ---------- Plans ----------

  async basePrice(db: PrismaService | Tx = this.prisma): Promise<number> {
    const s = await db.billingSettings.findUnique({ where: { id: 1 } });
    return s?.basePriceInr ?? 369;
  }

  async listPlans(includeInactive = false) {
    const [base, plans] = await Promise.all([
      this.basePrice(),
      this.prisma.subscriptionPlan.findMany({ where: includeInactive ? {} : { isActive: true }, orderBy: { sortOrder: 'asc' } }),
    ]);
    return plans.map((p) => toPlanView(p, base));
  }

  private async findPlan(code: string, activeOnly = true) {
    const plan = await this.prisma.subscriptionPlan.findUnique({ where: { code } });
    if (!plan || (activeOnly && !plan.isActive)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Plan not found.' });
    return plan;
  }

  publicConfig() {
    return { enabled: this.provider.configured, ...this.provider.clientConfig };
  }

  // ---------- Quote & checkout ----------

  /** Server-side price for a plan + optional promo. A bad promo is reported, not thrown, so the page still shows totals. */
  async quote(userId: string, planCode: PlanCode, promoCode?: string): Promise<Quote> {
    const plan = await this.findPlan(planCode);
    const base = await this.basePrice();
    let promo: Quote['promo'] = null;
    let promoError: PromoError | null = null;
    if (promoCode) {
      const r = await this.promos.evaluate(userId, promoCode, plan);
      if (r.ok) promo = { code: r.coupon.code, description: r.coupon.description, discountInr: r.discountInr };
      else promoError = r.error;
    }
    return {
      plan: toPlanView(plan, base),
      promo,
      promoError,
      dueTodayInr: plan.priceInr - (promo?.discountInr ?? 0),
      renewalPriceInr: plan.priceInr,
      intervalMonths: plan.intervalMonths,
    };
  }

  /**
   * Starts a subscription. Every check runs first (plan, promo, existing subscription);
   * with no provider configured it then answers 503 without writing anything.
   */
  async checkout(user: { id: string; email: string }, planCode: PlanCode, promoCode?: string) {
    await this.expireStale(user.id);
    if (await this.findLive(user.id)) throw new AppError('ALREADY_SUBSCRIBED', 'You already have an active Premium subscription.', HttpStatus.CONFLICT);

    const q = await this.quote(user.id, planCode, promoCode);
    if (q.promoError) throw promoAppError(q.promoError);
    if (!this.provider.configured) {
      throw new AppError('SUBSCRIPTIONS_NOT_CONFIGURED', 'Subscription checkout opens soon.', HttpStatus.SERVICE_UNAVAILABLE);
    }

    const plan = await this.findPlan(planCode);
    const sub = await this.prisma.$transaction(async (tx) => {
      const created = await tx.subscription.create({
        data: {
          userId: user.id,
          planId: plan.id,
          provider: this.provider.name,
          listPriceInr: q.plan.listPriceInr,
          firstChargeInr: q.dueTodayInr,
          renewalPriceInr: plan.priceInr,
        },
      });
      if (promoCode) {
        const r = await this.promos.reserve(tx, user.id, promoCode, plan, created.id);
        if (!r.ok) throw promoAppError(r.error); // rolls back the subscription row
        await tx.subscription.update({ where: { id: created.id }, data: { couponId: r.coupon.id } });
      }
      return created;
    });

    try {
      const appUrl = this.config.get('APP_URL', { infer: true }).replace(/\/+$/, '');
      const r = await this.provider.createSubscription({
        subscriptionId: sub.id,
        providerPlanId: plan.providerPlanId,
        intervalMonths: plan.intervalMonths,
        firstChargePaise: sub.firstChargeInr * 100,
        renewalPaise: sub.renewalPriceInr * 100,
        customerId: `u_${user.id.replace(/-/g, '')}`,
        customerEmail: user.email,
        returnUrl: `${appUrl}/payment/return?subscription_id=${sub.id}`,
      });
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { providerSubscriptionId: r.providerSubscriptionId } });
      return { subscriptionId: sub.id, sessionId: r.sessionId, ...this.provider.clientConfig, dueTodayInr: sub.firstChargeInr };
    } catch (e) {
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'EXPIRED' } });
      await this.promos.release(this.prisma, sub.id);
      throw e;
    }
  }

  /**
   * The one path that turns a subscription on: future Cashfree webhooks and admin grants
   * both call it. Starts the period, confirms the promo redemption, grants this month's credits.
   */
  async activate(subscriptionId: string, tx?: Tx) {
    const run = async (db: Tx) => {
      const sub = await db.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, include: { plan: true } });
      if (sub.status === 'ACTIVE') return sub;
      const start = new Date();
      await this.promos.redeem(db, sub.id);
      return db.subscription.update({
        where: { id: sub.id },
        data: { status: 'ACTIVE', currentPeriodStart: start, currentPeriodEnd: addMonths(start, sub.plan.intervalMonths) },
        include: { plan: true },
      });
    };
    const sub = tx ? await run(tx) : await this.prisma.$transaction(run);
    if (!tx) await this.ensureMonthlyGrant(sub.userId);
    return sub;
  }

  // ---------- The user's subscription ----------

  /** Live = active or cancelled-but-paid-up, with time left. */
  findLive(userId: string) {
    return this.prisma.subscription.findFirst({
      where: { userId, status: { in: [...LIVE] }, currentPeriodEnd: { gt: new Date() } },
      include: { plan: true },
      orderBy: { currentPeriodEnd: 'desc' },
    });
  }

  async isPremium(userId: string): Promise<boolean> {
    return (await this.findLive(userId)) !== null;
  }

  async getMine(userId: string) {
    const sub = await this.findLive(userId);
    return sub ? toSubscriptionView(sub, await this.basePrice()) : null;
  }

  /** Compact entitlement summary for /me. */
  async premiumSummary(userId: string) {
    const sub = await this.findLive(userId);
    return sub ? { planCode: sub.plan.code, until: sub.currentPeriodEnd!, cancelAtPeriodEnd: sub.cancelAtPeriodEnd } : null;
  }

  /** Stops renewals. Access continues until the end of the paid period. */
  async cancel(userId: string) {
    const sub = await this.findLive(userId);
    if (!sub || sub.status !== 'ACTIVE') throw new NotFoundException({ code: 'NOT_FOUND', message: 'No active subscription to cancel.' });
    if (sub.provider === this.provider.name && sub.providerSubscriptionId && this.provider.configured) {
      await this.provider.cancelSubscription(sub.providerSubscriptionId);
    }
    const updated = await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { status: 'CANCELLED', cancelAtPeriodEnd: true },
      include: { plan: true },
    });
    return toSubscriptionView(updated, await this.basePrice());
  }

  /** Marks finished periods EXPIRED so the one-live-subscription index stays accurate. */
  async expireStale(userId: string) {
    await this.prisma.subscription.updateMany({
      where: { userId, status: { in: [...LIVE] }, currentPeriodEnd: { lte: new Date() } },
      data: { status: 'EXPIRED' },
    });
  }

  /**
   * Grants the plan's monthly credits for every month of the current period that has started.
   * Lazy (runs on /me) and idempotent: the ledger key is unique per subscription, period and month.
   * Returns how many credits were added now.
   */
  async ensureMonthlyGrant(userId: string): Promise<number> {
    const sub = await this.findLive(userId);
    if (!sub?.currentPeriodStart || sub.plan.monthlyCredits <= 0) return 0;
    const now = new Date();
    const period = sub.currentPeriodStart.toISOString();
    const keys: { key: string; month: number }[] = [];
    for (let m = 0; m < sub.plan.intervalMonths && addMonths(sub.currentPeriodStart, m) <= now; m++) {
      keys.push({ key: `sub:${sub.id}:${period}:m${m}`, month: m });
    }
    const done = new Set(
      (await this.prisma.creditLedger.findMany({ where: { idempotencyKey: { in: keys.map((k) => k.key) } }, select: { idempotencyKey: true } })).map(
        (r) => r.idempotencyKey,
      ),
    );
    let added = 0;
    for (const k of keys) {
      if (done.has(k.key)) continue;
      const r = await this.wallet.credit({
        userId,
        amount: sub.plan.monthlyCredits,
        type: 'SUBSCRIPTION_GRANT',
        idempotencyKey: k.key,
        refType: 'subscription',
        refId: sub.id,
      });
      if (!r.replayed) added += sub.plan.monthlyCredits;
    }
    return added;
  }

  // ---------- Admin ----------

  async updateBasePrice(basePriceInr: number) {
    return this.prisma.$transaction(async (tx) => {
      const plans = await tx.subscriptionPlan.findMany();
      const tooHigh = plans.filter((p) => p.intervalMonths > 1 && p.priceInr > basePriceInr * p.intervalMonths);
      if (tooHigh.length) {
        throw new AppError(
          'PLAN_ABOVE_LIST_PRICE',
          `Lower these plans first, they would cost more than ${basePriceInr} × months: ${tooHigh.map((p) => p.code).join(', ')}.`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      await tx.billingSettings.upsert({ where: { id: 1 }, create: { id: 1, basePriceInr }, update: { basePriceInr } });
      await tx.subscriptionPlan.updateMany({ where: { intervalMonths: 1 }, data: { priceInr: basePriceInr } });
      return { basePriceInr };
    });
  }

  async updatePlan(code: string, input: { priceInr?: number; isActive?: boolean; badge?: string | null }) {
    const plan = await this.findPlan(code, false);
    const base = await this.basePrice();
    if (input.priceInr !== undefined) {
      if (plan.intervalMonths === 1) {
        throw new AppError('PLAN_PRICE_LOCKED', 'The 1-month price is the base price. Change it in Billing settings.', HttpStatus.UNPROCESSABLE_ENTITY);
      }
      const list = base * plan.intervalMonths;
      if (input.priceInr > list) {
        throw new AppError('PLAN_ABOVE_LIST_PRICE', `Price can’t exceed the list price of ₹${list} (₹${base} × ${plan.intervalMonths}).`, HttpStatus.UNPROCESSABLE_ENTITY);
      }
    }
    const updated = await this.prisma.subscriptionPlan.update({ where: { id: plan.id }, data: input });
    return toPlanView(updated, base);
  }

  async listForAdmin(email?: string) {
    const [base, rows] = await Promise.all([
      this.basePrice(),
      this.prisma.subscription.findMany({
        where: email ? { user: { email: { contains: email.toLowerCase(), mode: 'insensitive' } } } : {},
        include: { plan: true, user: { select: { email: true } }, coupon: { select: { code: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return rows.map((s) => ({ ...toSubscriptionView(s, base), userEmail: s.user.email, couponCode: s.coupon?.code ?? null }));
  }

  /** Manual Premium (support, testing). Goes through activate() like a real payment would. */
  async grantManual(email: string, planCode: PlanCode) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'No user with that email. They must sign in once first.' });
    await this.expireStale(user.id);
    if (await this.findLive(user.id)) throw new ConflictException({ code: 'ALREADY_SUBSCRIBED', message: 'That user already has Premium.' });
    const plan = await this.findPlan(planCode, false);
    const base = await this.basePrice();
    try {
      const sub = await this.prisma.subscription.create({
        data: { userId: user.id, planId: plan.id, provider: 'manual', listPriceInr: base * plan.intervalMonths, firstChargeInr: plan.priceInr, renewalPriceInr: plan.priceInr },
      });
      const active = await this.activate(sub.id);
      return toSubscriptionView(active, base);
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
    if (sub.provider === this.provider.name && sub.providerSubscriptionId && this.provider.configured) {
      await this.provider.cancelSubscription(sub.providerSubscriptionId).catch((e: unknown) => this.logger.error(`provider cancel failed: ${String(e)}`));
    }
    const updated = await this.prisma.subscription.update({
      where: { id },
      data: { status: 'EXPIRED', currentPeriodEnd: new Date(), cancelAtPeriodEnd: true },
      include: { plan: true },
    });
    await this.promos.release(this.prisma, id);
    return toSubscriptionView(updated, await this.basePrice());
  }
}
