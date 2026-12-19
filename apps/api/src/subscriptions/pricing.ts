import type { Coupon, SubscriptionPlan } from '../generated/prisma/client.js';

export const PLAN_CODES = ['d7', 'm1', 'm3'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/** Lowest amount any first charge can reach after a promo (₹). */
export const MIN_CHARGE_INR = 1;

const LABELS: Record<PlanCode, string> = { d7: '7 days', m1: '1 month', m3: '3 months' };

/**
 * Public view of a plan. "% off" compares it with buying the 1-month plan for the same number of days,
 * so it is always true, and it is 0 for anything that isn't cheaper per day.
 */
export function toPlanView(p: SubscriptionPlan, month: Pick<SubscriptionPlan, 'priceInr' | 'durationDays'>) {
  const code = p.code as PlanCode; // the DB only holds PLAN_CODES
  const listPriceInr = Math.max(p.priceInr, Math.round((month.priceInr / month.durationDays) * p.durationDays));
  return {
    code,
    label: LABELS[code],
    durationDays: p.durationDays,
    priceInr: p.priceInr,
    listPriceInr,
    perDayInr: Math.ceil(p.priceInr / p.durationDays),
    discountPct: Math.floor((1 - p.priceInr / listPriceInr) * 100),
    badge: p.badge,
    isActive: p.isActive,
  };
}
export type PlanView = ReturnType<typeof toPlanView>;

/** Discount a coupon gives on a price, never taking the charge below MIN_CHARGE_INR. */
export function couponDiscount(c: Pick<Coupon, 'type' | 'value' | 'maxDiscountInr'>, priceInr: number): number {
  let d = c.type === 'PERCENT' ? Math.floor((priceInr * c.value) / 100) : c.value;
  if (c.type === 'PERCENT' && c.maxDiscountInr != null) d = Math.min(d, c.maxDiscountInr);
  return Math.max(0, Math.min(d, priceInr - MIN_CHARGE_INR));
}

/** Codes are case- and whitespace-insensitive; stored uppercase. */
export const normalizeCode = (raw: string) => raw.replace(/\s+/g, '').toUpperCase();

export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);
