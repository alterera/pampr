-- One way to pay: Premium (7 days, 1 month, 3 months). Credits, credit packs and unlock prices are gone.

-- Payment records stay. Old credit-pack orders keep their amount and status, and simply point at no subscription.
ALTER TABLE "payment_orders" DROP CONSTRAINT "payment_orders_one_target";
ALTER TABLE "payment_orders" DROP COLUMN "packageId", DROP COLUMN "credits";

DROP TABLE "credit_ledger";
DROP FUNCTION credit_ledger_immutable();
DROP TYPE "LedgerType";
DROP TABLE "credit_packages";
ALTER TABLE "users" DROP COLUMN "creditBalance";
ALTER TABLE "companions" DROP COLUMN "messageCost";

-- Posts are free or Premium.
DROP TABLE "post_unlocks";
ALTER TABLE "posts" DROP COLUMN "unlockPrice";
ALTER TYPE "PostVisibility" RENAME TO "PostVisibility_old";
CREATE TYPE "PostVisibility" AS ENUM ('FREE', 'PREMIUM');
ALTER TABLE "posts" ALTER COLUMN "visibility" TYPE "PostVisibility"
  USING (CASE WHEN "visibility"::text = 'FREE' THEN 'FREE' ELSE 'PREMIUM' END)::"PostVisibility";
DROP TYPE "PostVisibility_old";

-- Chat media: Premium opens everything. A row here = a free user spent a free try on that item.
ALTER TABLE "chat_media_unlocks" DROP COLUMN "paidWith", DROP COLUMN "credits";
DROP TYPE "MediaPaidWith";
ALTER TABLE "companion_media" DROP COLUMN "unlockPrice";

-- Daily message limits. Messages are counted per day, and a retried message is recognised by its client id.
ALTER TABLE "messages" ADD COLUMN "clientMessageId" UUID;
CREATE UNIQUE INDEX "messages_sessionId_clientMessageId_key" ON "messages"("sessionId", "clientMessageId");
ALTER TABLE "billing_settings"
  DROP COLUMN "basePriceInr",
  DROP COLUMN "premiumMonthlyMedia",
  DROP COLUMN "defaultImageUnlockPrice",
  DROP COLUMN "defaultVideoUnlockPrice",
  ADD COLUMN "freeFirstDayMessages" INTEGER NOT NULL DEFAULT 40,
  ADD COLUMN "freeDailyMessages" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN "premiumDailyMessages" INTEGER NOT NULL DEFAULT 300,
  ADD COLUMN "freeMediaTrial" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "billing_settings" ADD CONSTRAINT "billing_settings_limits"
  CHECK ("freeFirstDayMessages" >= 0 AND "freeDailyMessages" >= 0 AND "premiumDailyMessages" >= 1 AND "freeMediaTrial" >= 0);

-- Plans are measured in days. People on the old 6 and 12 month plans keep their end date.
ALTER TABLE "subscription_plans" ADD COLUMN "durationDays" INTEGER NOT NULL DEFAULT 30;
UPDATE "subscriptions" SET "planId" = (SELECT "id" FROM "subscription_plans" WHERE "code" = 'm3')
  WHERE "planId" IN (SELECT "id" FROM "subscription_plans" WHERE "code" IN ('m6', 'm12'));
DELETE FROM "subscription_plans" WHERE "code" IN ('m6', 'm12');
UPDATE "subscription_plans" SET "durationDays" = 30, "priceInr" = 299, "badge" = 'Most popular', "sortOrder" = 2, "isActive" = true WHERE "code" = 'm1';
UPDATE "subscription_plans" SET "durationDays" = 90, "priceInr" = 699, "badge" = 'Best value', "sortOrder" = 3, "isActive" = true WHERE "code" = 'm3';
ALTER TABLE "subscription_plans" DROP COLUMN "intervalMonths", DROP COLUMN "monthlyCredits";
ALTER TABLE "subscription_plans" ALTER COLUMN "durationDays" DROP DEFAULT;
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_duration" CHECK ("durationDays" >= 1);
INSERT INTO "subscription_plans" ("id", "code", "durationDays", "priceInr", "badge", "sortOrder")
  VALUES (gen_random_uuid(), 'd7', 7, 99, NULL, 1);

-- Promo codes that covered an old plan now cover the longest one.
UPDATE "coupons" SET "planCodes" = CASE
    WHEN "planCodes" && ARRAY['m1', 'm3'] THEN array_remove(array_remove("planCodes", 'm6'), 'm12')
    ELSE ARRAY['m3']
  END
  WHERE "planCodes" && ARRAY['m6', 'm12'];
