-- What every AI call costs, so no plan can cost more to run than it brings in.
CREATE TYPE "AiCostKind" AS ENUM ('REPLY', 'MEMORY', 'FIRST_MESSAGE', 'IMAGE', 'VIDEO', 'CAPTION', 'TEST');
CREATE TYPE "AiCostPayer" AS ENUM ('PREMIUM', 'FREE', 'ADMIN');

CREATE TABLE "ai_costs" (
  "id" UUID NOT NULL,
  "kind" "AiCostKind" NOT NULL,
  "paidBy" "AiCostPayer" NOT NULL,
  "userId" UUID,
  "companionId" UUID,
  "model" TEXT NOT NULL,
  "promptTokens" INTEGER NOT NULL DEFAULT 0,
  "completionTokens" INTEGER NOT NULL DEFAULT 0,
  "costMicros" INTEGER NOT NULL,
  "estimated" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_costs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_costs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ai_costs_userId_paidBy_createdAt_idx" ON "ai_costs"("userId", "paidBy", "createdAt");
CREATE INDEX "ai_costs_paidBy_createdAt_idx" ON "ai_costs"("paidBy", "createdAt");
CREATE INDEX "ai_costs_createdAt_idx" ON "ai_costs"("createdAt");

-- The most AI one purchase may use, in rupees. Always less than what is left of the price after tax and fees.
ALTER TABLE "subscription_plans" ADD COLUMN "aiBudgetInr" DOUBLE PRECISION NOT NULL DEFAULT 0;
UPDATE "subscription_plans" SET "aiBudgetInr" = CASE "code" WHEN 'd7' THEN 70 WHEN 'm1' THEN 225 WHEN 'm3' THEN 565 ELSE 0 END;
ALTER TABLE "subscription_plans" ALTER COLUMN "aiBudgetInr" DROP DEFAULT;

-- Premium that is already running gets the budget of its plan, for as many days as it has.
ALTER TABLE "subscriptions" ADD COLUMN "aiBudgetInr" DOUBLE PRECISION NOT NULL DEFAULT 0;
UPDATE "subscriptions" s
SET "aiBudgetInr" = p."aiBudgetInr" * GREATEST(1, EXTRACT(EPOCH FROM (s."currentPeriodEnd" - s."currentPeriodStart")) / 86400.0 / p."durationDays")
FROM "subscription_plans" p
WHERE p."id" = s."planId" AND s."status" IN ('ACTIVE', 'CANCELLED') AND s."currentPeriodStart" IS NOT NULL AND s."currentPeriodEnd" IS NOT NULL;
UPDATE "subscriptions" s SET "aiBudgetInr" = p."aiBudgetInr" FROM "subscription_plans" p WHERE p."id" = s."planId" AND s."status" = 'PENDING';
ALTER TABLE "subscriptions" ALTER COLUMN "aiBudgetInr" DROP DEFAULT;

ALTER TABLE "billing_settings"
  ADD COLUMN "freeDailyBudgetInr" DOUBLE PRECISION NOT NULL DEFAULT 200,
  ADD COLUMN "messageCostInr" DOUBLE PRECISION NOT NULL DEFAULT 0.045,
  ADD COLUMN "usdInr" DOUBLE PRECISION NOT NULL DEFAULT 90,
  ADD COLUMN "gstPct" DOUBLE PRECISION NOT NULL DEFAULT 18,
  ADD COLUMN "feePct" DOUBLE PRECISION NOT NULL DEFAULT 2,
  ALTER COLUMN "premiumDailyMessages" SET DEFAULT 100;
UPDATE "billing_settings" SET "premiumDailyMessages" = 100 WHERE "premiumDailyMessages" = 300;
