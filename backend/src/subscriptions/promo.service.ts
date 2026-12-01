import { HttpStatus, Injectable } from '@nestjs/common';
import type { Coupon, SubscriptionPlan } from '../generated/prisma/client.js';
import { AppError } from '../common/errors.js';
import { PrismaService, type Tx } from '../prisma/prisma.service.js';
import { RateLimitService } from '../redis/rate-limit.service.js';
import { couponDiscount, normalizeCode } from './pricing.js';

/** How long a pending checkout holds a coupon slot. */
export const RESERVATION_MS = 15 * 60 * 1000;
/** Failed promo attempts allowed per user per window (brute-force guard). */
export const PROMO_FAIL_LIMIT = 10;
export const PROMO_FAIL_WINDOW_SEC = 10 * 60;

export type PromoErrorCode =
  | 'PROMO_INVALID'
  | 'PROMO_EXPIRED'
  | 'PROMO_NOT_FOR_PLAN'
  | 'PROMO_ALREADY_USED'
  | 'PROMO_LIMIT_REACHED'
  | 'PROMO_NEW_SUBSCRIBERS_ONLY'
  | 'PROMO_RATE_LIMITED';

export interface PromoError {
  code: PromoErrorCode;
  message: string;
}

export type PromoResult = { ok: true; coupon: Coupon; discountInr: number } | { ok: false; error: PromoError };

const MESSAGES: Record<PromoErrorCode, string> = {
  PROMO_INVALID: 'This promo code isn’t valid.',
  PROMO_EXPIRED: 'This promo code has expired.',
  PROMO_NOT_FOR_PLAN: 'This promo code doesn’t apply to the selected plan.',
  PROMO_ALREADY_USED: 'You’ve already used this promo code.',
  PROMO_LIMIT_REACHED: 'This promo code has reached its usage limit.',
  PROMO_NEW_SUBSCRIBERS_ONLY: 'This promo code is for new subscribers only.',
  PROMO_RATE_LIMITED: 'Too many promo code attempts. Please try again in a few minutes.',
};

const fail = (code: PromoErrorCode): PromoResult => ({ ok: false, error: { code, message: MESSAGES[code] } });

export function promoAppError(e: PromoError): AppError {
  const status = e.code === 'PROMO_RATE_LIMITED' ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.UNPROCESSABLE_ENTITY;
  return new AppError(e.code, e.message, status);
}

/**
 * Promo-code policy. Every rule is enforced here, server-side:
 * validity window, plan restriction, per-user limit, global cap, new-subscribers-only,
 * a failed-attempt rate limit, and row-locked reservations so parallel checkouts
 * cannot both take the last slot. Discounts apply to the first charge only.
 */
@Injectable()
export class PromoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: RateLimitService,
  ) {}

  /**
   * Checks a code for a user + plan without reserving anything. Guess-like failures
   * (invalid / expired) count toward the rate limit; re-quoting a real code on another
   * plan (not-for-plan, already used) does not, so switching plans can't lock anyone out.
   */
  async evaluate(userId: string, rawCode: string, plan: SubscriptionPlan): Promise<PromoResult> {
    const key = `promo:${userId}`;
    if ((await this.limits.count(key)) >= PROMO_FAIL_LIMIT) return fail('PROMO_RATE_LIMITED');
    const result = await this.check(this.prisma, userId, rawCode, plan);
    if (!result.ok && (result.error.code === 'PROMO_INVALID' || result.error.code === 'PROMO_EXPIRED')) {
      await this.limits.hit(key, PROMO_FAIL_WINDOW_SEC);
    }
    return result;
  }

  /**
   * Re-checks under a row lock on the coupon and records a RESERVED redemption.
   * Must run inside the transaction that creates the pending subscription.
   */
  async reserve(tx: Tx, userId: string, rawCode: string, plan: SubscriptionPlan, subscriptionId: string): Promise<PromoResult> {
    const code = normalizeCode(rawCode);
    await tx.$queryRaw`SELECT "id" FROM "coupons" WHERE "code" = ${code} FOR UPDATE`;
    const result = await this.check(tx, userId, code, plan);
    if (!result.ok) return result;
    await tx.couponRedemption.create({
      data: {
        couponId: result.coupon.id,
        userId,
        subscriptionId,
        discountInr: result.discountInr,
        reservedUntil: new Date(Date.now() + RESERVATION_MS),
      },
    });
    return result;
  }

  /** Payment succeeded: the reservation becomes a redemption for good. */
  redeem(tx: Tx, subscriptionId: string) {
    return tx.couponRedemption.updateMany({ where: { subscriptionId, status: 'RESERVED' }, data: { status: 'REDEEMED' } });
  }

  /** Payment failed or was abandoned: free the slot. */
  release(db: PrismaService | Tx, subscriptionId: string) {
    return db.couponRedemption.updateMany({ where: { subscriptionId, status: 'RESERVED' }, data: { status: 'RELEASED' } });
  }

  private async check(db: PrismaService | Tx, userId: string, rawCode: string, plan: SubscriptionPlan): Promise<PromoResult> {
    const code = normalizeCode(rawCode);
    if (!/^[A-Z0-9-]{4,24}$/.test(code)) return fail('PROMO_INVALID');
    const coupon = await db.coupon.findUnique({ where: { code } });
    const now = new Date();
    // Unknown, inactive and not-yet-started all look the same, so codes can't be probed.
    if (!coupon || !coupon.isActive || (coupon.startsAt && coupon.startsAt > now)) return fail('PROMO_INVALID');
    if (coupon.expiresAt && coupon.expiresAt <= now) return fail('PROMO_EXPIRED');
    if (!coupon.planCodes.includes(plan.code)) return fail('PROMO_NOT_FOR_PLAN');

    if (coupon.newSubscribersOnly) {
      const before = await db.subscription.count({ where: { userId, currentPeriodStart: { not: null } } });
      if (before > 0) return fail('PROMO_NEW_SUBSCRIBERS_ONLY');
    }

    // Held slots: redeemed, or reserved by a checkout that hasn't timed out.
    const held = { OR: [{ status: 'REDEEMED' as const }, { status: 'RESERVED' as const, reservedUntil: { gt: now } }] };
    const mine = await db.couponRedemption.count({ where: { couponId: coupon.id, userId, ...held } });
    if (mine >= coupon.perUserLimit) return fail('PROMO_ALREADY_USED');
    if (coupon.maxRedemptions != null) {
      const total = await db.couponRedemption.count({ where: { couponId: coupon.id, ...held } });
      if (total >= coupon.maxRedemptions) return fail('PROMO_LIMIT_REACHED');
    }

    const discountInr = couponDiscount(coupon, plan.priceInr);
    if (discountInr <= 0) return fail('PROMO_NOT_FOR_PLAN');
    return { ok: true, coupon, discountInr };
  }
}
