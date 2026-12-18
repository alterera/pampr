-- Premium becomes a one-time Cashfree order (same gateway flow as credit packs), no auto-renewal.

-- Payment orders can now pay for a Premium purchase instead of a credit pack.
ALTER TABLE "payment_orders" ALTER COLUMN "packageId" DROP NOT NULL;
ALTER TABLE "payment_orders" ADD COLUMN "subscriptionId" UUID;
CREATE UNIQUE INDEX "payment_orders_subscriptionId_key" ON "payment_orders"("subscriptionId");
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_one_target" CHECK (("packageId" IS NULL) <> ("subscriptionId" IS NULL));

-- Recurring-billing leftovers (Cashfree Subscriptions was never wired).
DROP INDEX IF EXISTS "subscription_plans_providerPlanId_key";
ALTER TABLE "subscription_plans" DROP COLUMN "providerPlanId";
DROP INDEX IF EXISTS "subscriptions_providerSubscriptionId_key";
ALTER TABLE "subscriptions" DROP COLUMN "providerSubscriptionId";
ALTER TABLE "subscriptions" DROP COLUMN "renewalPriceInr";
ALTER TABLE "subscriptions" DROP COLUMN "cancelAtPeriodEnd";
