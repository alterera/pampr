import type { Coupon, SubscriptionPlan } from '../generated/prisma/client.js';

export const PLAN_CODES = ['d7', 'm1', 'm3'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

/** Lowest amount any first charge can reach after a promo (₹). */
export const MIN_CHARGE_INR = 1;

export const PLAN_LABELS: Record<PlanCode, string> = { d7: '7 days', m1: '1 month', m3: '3 months' };

/**
 * Public view of a plan. "% off" compares it with buying the 1-month plan for the same number of days,
 * so it is always true, and it is 0 for anything that isn't cheaper per day.
 */
export function toPlanView(p: SubscriptionPlan, month: Pick<SubscriptionPlan, 'priceInr' | 'durationDays'>) {
  const code = p.code as PlanCode; // the DB only holds PLAN_CODES
  const listPriceInr = Math.max(p.priceInr, Math.round((month.priceInr / month.durationDays) * p.durationDays));
  return {
    code,
    label: PLAN_LABELS[code],
    durationDays: p.durationDays,
    messages: p.messages,
    tokens: p.tokens,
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

/** What is left of a payment: prices include GST, and Cashfree takes its fee (plus GST) from the full amount. */
export function netInr(priceInr: number, s: { gstPct: number; feePct: number }): number {
  const gst = 1 + s.gstPct / 100;
  return priceInr / gst - priceInr * (s.feePct / 100) * gst;
}

/** The AI a purchase may use shrinks with a discount, so no code can sell Premium at a loss. */
export const budgetFor = (plan: Pick<SubscriptionPlan, 'aiBudgetInr' | 'priceInr'>, paidInr: number) => plan.aiBudgetInr * Math.min(1, paidInr / plan.priceInr);

/** Messages a purchase includes: the plan's number, or fewer when a discount leaves less to pay for them. */
export const messagesFor = (plan: Pick<SubscriptionPlan, 'aiBudgetInr' | 'priceInr' | 'messages'>, paidInr: number, messageCostInr: number) =>
  Math.min(plan.messages, Math.floor(budgetFor(plan, paidInr) / messageCostInr));

/** Tokens a purchase includes: a discount takes the same share off them. */
export const tokensFor = (plan: Pick<SubscriptionPlan, 'tokens' | 'priceInr'>, paidInr: number) => Math.floor(plan.tokens * Math.min(1, paidInr / plan.priceInr));

/** Codes are case- and whitespace-insensitive; stored uppercase. */
export const normalizeCode = (raw: string) => raw.replace(/\s+/g, '').toUpperCase();

export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);
