-- Premium subscriptions + promo codes (PAMPR_SUBSCRIPTION_PLAN.md).

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING', 'ACTIVE', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CouponType" AS ENUM ('PERCENT', 'FLAT');

-- CreateEnum
CREATE TYPE "RedemptionStatus" AS ENUM ('RESERVED', 'REDEEMED', 'RELEASED');

-- AlterEnum
ALTER TYPE "LedgerType" ADD VALUE 'SUBSCRIPTION_GRANT';

-- CreateTable
CREATE TABLE "billing_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "basePriceInr" INTEGER NOT NULL DEFAULT 369,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "intervalMonths" INTEGER NOT NULL,
    "priceInr" INTEGER NOT NULL,
    "monthlyCredits" INTEGER NOT NULL DEFAULT 100,
    "badge" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "providerPlanId" TEXT,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "providerSubscriptionId" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "listPriceInr" INTEGER NOT NULL,
    "firstChargeInr" INTEGER NOT NULL,
    "renewalPriceInr" INTEGER NOT NULL,
    "couponId" UUID,
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" "CouponType" NOT NULL,
    "value" INTEGER NOT NULL,
    "maxDiscountInr" INTEGER,
    "planCodes" TEXT[],
    "startsAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "maxRedemptions" INTEGER,
    "perUserLimit" INTEGER NOT NULL DEFAULT 1,
    "newSubscribersOnly" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon_redemptions" (
    "id" UUID NOT NULL,
    "couponId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "status" "RedemptionStatus" NOT NULL DEFAULT 'RESERVED',
    "discountInr" INTEGER NOT NULL,
    "reservedUntil" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_code_key" ON "subscription_plans"("code");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_providerPlanId_key" ON "subscription_plans"("providerPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_providerSubscriptionId_key" ON "subscriptions"("providerSubscriptionId");

-- CreateIndex
CREATE INDEX "subscriptions_userId_status_idx" ON "subscriptions"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "coupon_redemptions_couponId_status_idx" ON "coupon_redemptions"("couponId", "status");

-- CreateIndex
CREATE INDEX "coupon_redemptions_userId_couponId_idx" ON "coupon_redemptions"("userId", "couponId");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_planId_fkey" FOREIGN KEY ("planId") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "coupons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Integrity rules the API also enforces.
ALTER TABLE "billing_settings" ADD CONSTRAINT "billing_settings_singleton" CHECK ("id" = 1);
ALTER TABLE "billing_settings" ADD CONSTRAINT "billing_settings_base_positive" CHECK ("basePriceInr" >= 1);
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_price_positive" CHECK ("priceInr" >= 1);
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_interval" CHECK ("intervalMonths" IN (1, 3, 6, 12));
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_amounts_positive" CHECK ("firstChargeInr" >= 1 AND "renewalPriceInr" >= 1 AND "listPriceInr" >= 1);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_code_format" CHECK ("code" ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$' AND length("code") BETWEEN 4 AND 24);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_value_range" CHECK (("type" = 'PERCENT' AND "value" BETWEEN 1 AND 100) OR ("type" = 'FLAT' AND "value" >= 1));
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_limits_positive" CHECK ("perUserLimit" >= 1 AND ("maxRedemptions" IS NULL OR "maxRedemptions" >= 1));
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_has_plans" CHECK (cardinality("planCodes") >= 1);

-- One live (pending/active/cancelled-but-not-expired) subscription per user.
CREATE UNIQUE INDEX "subscriptions_one_live_per_user" ON "subscriptions"("userId") WHERE "status" IN ('ACTIVE', 'CANCELLED');

-- Same posture as every other table: RLS on, no policies (only the API reads these).
ALTER TABLE "billing_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscription_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "coupons" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "coupon_redemptions" ENABLE ROW LEVEL SECURITY;

-- Base price ₹369/month; 3/6/12-month prices are starting points for admin to tune.
INSERT INTO "billing_settings" ("id", "basePriceInr", "updatedAt") VALUES (1, 369, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING;
INSERT INTO "subscription_plans" ("id", "code", "intervalMonths", "priceInr", "badge", "sortOrder") VALUES
  (gen_random_uuid(), 'm12', 12, 3099, 'Best Value', 1),
  (gen_random_uuid(), 'm6', 6, 1882, NULL, 2),
  (gen_random_uuid(), 'm3', 3, 996, NULL, 3),
  (gen_random_uuid(), 'm1', 1, 369, NULL, 4)
ON CONFLICT DO NOTHING;
