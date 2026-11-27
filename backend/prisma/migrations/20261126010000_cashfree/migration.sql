-- Payment gateway switched from Razorpay to Cashfree (no orders existed yet).
ALTER TABLE "payment_orders" ALTER COLUMN "provider" SET DEFAULT 'cashfree';
