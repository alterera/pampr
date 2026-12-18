import type { Coupon, SubscriptionPlan } from '../generated/prisma/client.js';

export const PLAN_CODES = ['m1', 'm3', 'm6', 'm12'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/** Lowest amount any first charge can reach after a promo (₹). */
export const MIN_CHARGE_INR = 1;

export const planLabel = (months: number) => (months === 1 ? '1 Month' : `${months} Months`);

/** Public view of a plan. Discount and per-month price are derived so the "% off" is always true. */
export function toPlanView(p: SubscriptionPlan, basePriceInr: number) {
  const listPriceInr = basePriceInr * p.intervalMonths;
  return {
    code: p.code as PlanCode, // the DB only holds PLAN_CODES
    label: planLabel(p.intervalMonths),
    intervalMonths: p.intervalMonths,
    priceInr: p.priceInr,
    listPriceInr,
    perMonthInr: Math.round(p.priceInr / p.intervalMonths),
    discountPct: Math.max(0, Math.round((1 - p.priceInr / listPriceInr) * 100)),
    badge: p.badge,
    monthlyCredits: p.monthlyCredits,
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

/** Adds calendar months in UTC, clamping to the last day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: Date, months: number): Date {
  const r = new Date(d);
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}
