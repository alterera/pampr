import { z } from 'zod';
import { PLAN_CODES } from './pricing.js';

export const planCodeSchema = z.enum(PLAN_CODES);

const promoCode = z.string().trim().max(40).optional().transform((v) => (v ? v : undefined));

export const quoteSchema = z.object({ planCode: planCodeSchema, promoCode });
export const checkoutSchema = quoteSchema;

// ---------- Admin ----------

export const billingUpdateSchema = z.object({ basePriceInr: z.number().int().min(1).max(100_000) });

/** Chat media: Premium monthly allowance + default unlock prices for new library items. */
export const mediaBillingUpdateSchema = z
  .object({
    premiumMonthlyMedia: z.number().int().min(0).max(10_000),
    defaultImageUnlockPrice: z.number().int().min(0).max(10_000),
    defaultVideoUnlockPrice: z.number().int().min(0).max(10_000),
  })
  .partial();

export const planUpdateSchema = z
  .object({
    priceInr: z.number().int().min(1).max(1_200_000),
    isActive: z.boolean(),
    badge: z.string().trim().max(24).nullable().transform((v) => (v ? v : null)),
  })
  .partial();

const optionalDate = z.coerce.date().nullable().default(null);

export const couponCreateSchema = z.object({
  code: z
    .string()
    .transform((v) => v.replace(/\s+/g, '').toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, 'Use letters, numbers and single dashes').min(4).max(24)),
  description: z.string().trim().max(120).default(''),
  type: z.enum(['PERCENT', 'FLAT']),
  value: z.number().int().min(1).max(100_000),
  maxDiscountInr: z.number().int().min(1).max(100_000).nullable().default(null),
  planCodes: z.array(planCodeSchema).min(1, 'Pick at least one plan').max(PLAN_CODES.length).transform((v) => [...new Set(v)]),
  startsAt: optionalDate,
  expiresAt: optionalDate,
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().default(null),
  perUserLimit: z.number().int().min(1).max(100).default(1),
  newSubscribersOnly: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export const couponUpdateSchema = couponCreateSchema.omit({ code: true }).partial();

export const grantSubscriptionSchema = z.object({ email: z.string().trim().toLowerCase().email(), planCode: planCodeSchema });
