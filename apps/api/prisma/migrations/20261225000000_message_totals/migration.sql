-- Premium includes a number of messages for the whole purchase, to use on any day, instead of a number a day.
ALTER TABLE "subscription_plans" ADD COLUMN "messages" INTEGER NOT NULL DEFAULT 0;
UPDATE "subscription_plans" SET "messages" = CASE "code" WHEN 'd7' THEN 1000 WHEN 'm1' THEN 3500 WHEN 'm3' THEN 9000 ELSE 0 END;
ALTER TABLE "subscription_plans" ALTER COLUMN "messages" DROP DEFAULT;

-- Running Premium gets the number of its plan, for as many days as it has.
ALTER TABLE "subscriptions" ADD COLUMN "messages" INTEGER NOT NULL DEFAULT 0;
UPDATE "subscriptions" s
SET "messages" = CEIL(p."messages" * GREATEST(1, EXTRACT(EPOCH FROM (s."currentPeriodEnd" - s."currentPeriodStart")) / 86400.0 / p."durationDays"))
FROM "subscription_plans" p
WHERE p."id" = s."planId" AND s."status" IN ('ACTIVE', 'CANCELLED') AND s."currentPeriodStart" IS NOT NULL AND s."currentPeriodEnd" IS NOT NULL;
-- Checkouts that were never paid: a late payment can still turn them on.
UPDATE "subscriptions" s SET "messages" = p."messages", "aiBudgetInr" = p."aiBudgetInr"
FROM "subscription_plans" p WHERE p."id" = s."planId" AND s."currentPeriodStart" IS NULL;
ALTER TABLE "subscriptions" ALTER COLUMN "messages" DROP DEFAULT;

-- The daily number now only stops bots.
ALTER TABLE "billing_settings" ALTER COLUMN "premiumDailyMessages" SET DEFAULT 500;
UPDATE "billing_settings" SET "premiumDailyMessages" = 500 WHERE "premiumDailyMessages" = 100;
