import { ConflictException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { AppError } from '../common/errors.js';
import { Prisma, type Subscription, type SubscriptionPlan } from '../generated/prisma/client.js';
import { PrismaService, type Tx } from '../prisma/prisma.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { addMonths, type PlanCode, toPlanView } from './pricing.js';
import { promoAppError, PromoService, type PromoError } from './promo.service.js';

/** Statuses that can still carry access (until currentPeriodEnd). */
const LIVE = ['ACTIVE', 'CANCELLED'] as const;

export interface Quote {
  plan: ReturnType<typeof toPlanView>;
  promo: { code: string; description: string; discountInr: number } | null;
  promoError: PromoError | null;
  dueTodayInr: number;
  intervalMonths: number;
}

export function toSubscriptionView(s: Subscription & { plan: SubscriptionPlan }, basePriceInr: number) {
  return {
    id: s.id,
    status: s.status,
    plan: toPlanView(s.plan, basePriceInr),
    provider: s.provider,
    firstChargeInr: s.firstChargeInr,
    currentPeriodStart: s.currentPeriodStart,
    currentPeriodEnd: s.currentPeriodEnd,
    createdAt: s.createdAt,
  };
}

/**
 * Premium = a one-time purchase of N months, paid through the same Cashfree order flow as
 * credit packs (PaymentsService.createPlanOrder → fulfil → activate). No auto-renewal:
 * access simply ends at currentPeriodEnd and the user can buy again.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly promos: PromoService,
  ) {}

  // ---------- Plans ----------

  async basePrice(db: PrismaService | Tx = this.prisma): Promise<number> {
    const s = await db.billingSettings.findUnique({ where: { id: 1 } });
    return s?.basePriceInr ?? 369;
  }

  /** Chat media settings (Premium allowance + default unlock prices). */
  async mediaBilling(db: PrismaService | Tx = this.prisma) {
    const s = await db.billingSettings.findUnique({ where: { id: 1 } });
    return {
      premiumMonthlyMedia: s?.premiumMonthlyMedia ?? 20,
      defaultImageUnlockPrice: s?.defaultImageUnlockPrice ?? 5,
      defaultVideoUnlockPrice: s?.defaultVideoUnlockPrice ?? 15,
    };
  }

  async updateMediaBilling(input: { premiumMonthlyMedia?: number; defaultImageUnlockPrice?: number; defaultVideoUnlockPrice?: number }) {
    await this.prisma.billingSettings.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input });
    return this.mediaBilling();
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
      intervalMonths: plan.intervalMonths,
    };
  }

  /**
   * Step 1 of a Premium purchase: checks plan, promo and existing Premium, then creates a
   * PENDING subscription with the price snapshot and reserves the promo. Earlier unpaid
   * checkouts of this user are closed (their promo slots freed). PaymentsService then opens
   * the Cashfree order for `firstChargeInr`.
   */
  async startPurchase(userId: string, planCode: PlanCode, promoCode?: string, provider = 'cashfree') {
    await this.expireStale(userId);
    if (await this.findLive(userId)) throw new AppError('ALREADY_SUBSCRIBED', 'You already have Premium. You can buy again when it ends.', HttpStatus.CONFLICT);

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
        data: { userId, planId: plan.id, provider, listPriceInr: q.plan.listPriceInr, firstChargeInr: q.dueTodayInr },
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
   * Starts the period, confirms the promo redemption. Idempotent (a purchase activates once).
   * If the user already has live Premium (e.g. paid twice in two tabs), the paid months are
   * added to the live one instead, so no payment is lost.
   * Pass `tx` to run inside the caller's transaction; the monthly credits are then granted
   * by the caller after commit (ensureMonthlyGrant).
   */
  async activate(subscriptionId: string, tx?: Tx) {
    const run = async (db: Tx) => {
      const sub = await db.subscription.findUniqueOrThrow({ where: { id: subscriptionId }, include: { plan: true } });
      if (sub.currentPeriodStart) return sub; // already activated once
      await this.promos.redeem(db, sub.id);
      const now = new Date();
      const live = await db.subscription.findFirst({
        where: { userId: sub.userId, id: { not: sub.id }, status: { in: [...LIVE] }, currentPeriodEnd: { gt: now } },
        include: { plan: true },
      });
      if (live) {
        await db.subscription.update({ where: { id: sub.id }, data: { status: 'EXPIRED', currentPeriodStart: now, currentPeriodEnd: now } });
        return db.subscription.update({
          where: { id: live.id },
          data: { currentPeriodEnd: addMonths(live.currentPeriodEnd!, sub.plan.intervalMonths) },
          include: { plan: true },
        });
      }
      return db.subscription.update({
        where: { id: sub.id },
        data: { status: 'ACTIVE', currentPeriodStart: now, currentPeriodEnd: addMonths(now, sub.plan.intervalMonths) },
        include: { plan: true },
      });
    };
    const sub = tx ? await run(tx) : await this.prisma.$transaction(run);
    if (!tx) await this.ensureMonthlyGrant(sub.userId);
    return sub;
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

  async isPremium(userId: string): Promise<boolean> {
    return (await this.findLive(userId)) !== null;
  }

  async getMine(userId: string) {
    const sub = await this.findLive(userId);
    return sub ? toSubscriptionView(sub, await this.basePrice()) : null;
  }

  /**
   * Start of the user's current Premium month (multi-month plans are split into
   * monthly slices, the same arithmetic as ensureMonthlyGrant). null = not Premium.
   */
  async currentMonthStart(userId: string, db: PrismaService | Tx = this.prisma): Promise<Date | null> {
    const sub = await db.subscription.findFirst({
      where: { userId, status: { in: [...LIVE] }, currentPeriodEnd: { gt: new Date() } },
      orderBy: { currentPeriodEnd: 'desc' },
    });
    if (!sub?.currentPeriodStart) return null;
    const now = new Date();
    let start = sub.currentPeriodStart;
    for (let m = 1; addMonths(sub.currentPeriodStart, m) <= now; m++) start = addMonths(sub.currentPeriodStart, m);
    return start;
  }

  /** Premium chat-media allowance for the current month; null when not Premium. */
  async mediaAllowance(userId: string, db: PrismaService | Tx = this.prisma) {
    const since = await this.currentMonthStart(userId, db);
    if (!since) return null;
    const [{ premiumMonthlyMedia: limit }, used] = await Promise.all([
      this.mediaBilling(db),
      db.chatMediaUnlock.count({ where: { userId, paidWith: 'ALLOWANCE', createdAt: { gte: since } } }),
    ]);
    return { limit, used, remaining: Math.max(0, limit - used) };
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
        data: { userId: user.id, planId: plan.id, provider: 'manual', listPriceInr: base * plan.intervalMonths, firstChargeInr: plan.priceInr },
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
    const updated = await this.prisma.subscription.update({
      where: { id },
      data: { status: 'EXPIRED', currentPeriodEnd: new Date() },
      include: { plan: true },
    });
    await this.promos.release(this.prisma, id);
    return toSubscriptionView(updated, await this.basePrice());
  }
}
