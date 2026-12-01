# Pampr Premium: subscriptions and promo codes

Status: backend and frontend are **built**. The only stub is **Cashfree recurring checkout**:
`POST /subscriptions/checkout` runs every check, then answers 503 `SUBSCRIPTIONS_NOT_CONFIGURED`.
Admins can grant Premium by hand, so entitlements can be tested end to end today.

## 1. Pricing
- `billing_settings.basePriceInr` (default ₹369) is the 1-month price. Admin edits it in
  Admin → Billing, and the `m1` plan always follows it.
- There are four plans (`m1`, `m3`, `m6`, `m12`), created by migration `20261201000000_subscriptions`.
  Admin sets the charged price of m3, m6 and m12. The rule is `1 ≤ price ≤ base × months`.
- Starting prices: m3 ₹996 (10% off), m6 ₹1,882 (15%), m12 ₹3,099 (30%, "Best Value").
- Discount % and per-month price are computed from the prices, never stored, so the "% off" shown
  is always true.
- A subscription stores its prices (`listPriceInr`, `firstChargeInr`, `renewalPriceInr`) when it
  starts. Later price edits never change what an existing subscriber pays.

## 2. Promo codes: rules
All rules are enforced in `backend/src/subscriptions/promo.service.ts`.

| Rule | How |
|---|---|
| First payment only | The discount applies to `firstChargeInr`. Renewals charge `renewalPriceInr`. |
| Plan restriction | `coupon.planCodes`. Admin picks any of 1/3/6/12 months. |
| Validity window | `startsAt` / `expiresAt`. Before the start date a code reads as "invalid". |
| Per-user limit | `perUserLimit` (default 1). Counts redeemed uses plus reserved ones that haven't timed out. |
| Global cap | `maxRedemptions`. Checked under `SELECT … FOR UPDATE` on the coupon row, so parallel checkouts can't overshoot it. |
| New subscribers only | Default on. Rejects anyone who ever had a subscription period start. |
| Reserve → redeem | Checkout holds a slot for 15 minutes (`RESERVED`). Payment marks it `REDEEMED`; failure or revoke marks it `RELEASED`. Expired holds stop counting. |
| Brute-force guard | 10 invalid or expired attempts per user per 10 minutes, then `PROMO_RATE_LIMITED` (429). Counted in Redis (`RateLimitService`), with an in-process fallback. |
| No probing | Unknown, paused and not-yet-started codes all return the same `PROMO_INVALID`. |
| Price floor | A first charge never goes below ₹1. Percentage codes can be capped with `maxDiscountInr`. |
| Server prices only | The client never sends amounts. The server recomputes the quote at checkout. |

## 3. Entitlements
- **Unlimited messages:** `ChatService` skips the balance check and the debit for Premium users and
  returns `charged: 0`.
- **100 tokens/month:** `SubscriptionsService.ensureMonthlyGrant` runs on `GET /me` and
  `GET /subscriptions/me`. It credits `SUBSCRIPTION_GRANT` once for each month of the paid period
  that has started. The ledger key is `sub:{id}:{periodStart}:m{n}`, so it is idempotent and needs
  no cron.
- **`/me.premium`:** `{ planCode, until, cancelAtPeriodEnd } | null`.
- **Cancel:** sets `CANCELLED` and `cancelAtPeriodEnd`. Access lasts until `currentPeriodEnd`.
- **Coming soon:** 18+ images, 18+ videos and live actions. They're listed on `/pricing` with a
  "Coming soon" tag. Gate them on `isPremium()` when they ship.

## 4. API
User endpoints:
- `GET /subscriptions/plans` (public)
- `GET /subscriptions/config` (public)
- `POST /subscriptions/quote` with `{planCode, promoCode?}`. Promo problems come back in
  `promoError`.
- `POST /subscriptions/checkout` (requires age confirmation)
- `GET /subscriptions/me`
- `POST /subscriptions/cancel`

Admin endpoints (`backend/src/admin/billing.controller.ts`):
- `GET` / `PATCH /admin/billing`
- `GET /admin/plans` and `PATCH /admin/plans/:code`
- `GET` / `POST /admin/coupons`, `PATCH /admin/coupons/:id` and `GET /admin/coupons/:id/redemptions`
- `GET /admin/subscriptions?email=`, `POST /admin/subscriptions/grant` and
  `POST /admin/subscriptions/:id/revoke`

## 5. Remaining work: Cashfree Subscriptions
Check every endpoint and event name against the current Cashfree docs.
1. Implement `SubscriptionProvider` (`backend/src/subscriptions/subscription-provider.ts`) as
   `CashfreeSubscriptionProvider` and swap it in `subscriptions.module.ts`. This needs plan creation
   (store `subscription_plans.providerPlanId`), subscription creation with a first charge that
   differs from the renewal amount, and cancel.
2. On the frontend, `/pricing` `checkout()` gets `sessionId` back and opens the Cashfree
   subscription checkout through `lib/cashfree.ts`. `/payment/return?subscription_id=` must confirm
   with the server.
3. Webhooks:
   - Mandate active / first payment success → `SubscriptionsService.activate(id)`.
   - Renewal success → move the period forward. Add a `subscription_payments` table for the audit.
   - Failure or mandate cancelled → `promos.release` and expire.
4. Confirm UPI Autopay yearly frequency is enabled on the account. RBI pre-debit notices are handled
   by Cashfree.

## 6. Before launch
- `STATEMENT_DESCRIPTOR` in `frontend/lib/plans.ts` ('ALTERERA') must match the Cashfree account.
- `SOCIAL_PROOF` and `REVIEWS` in `frontend/lib/plans.ts` are placeholders. Replace them with real
  figures and reviews. Invented numbers and reviews break consumer-protection rules and Cashfree's
  merchant terms.
- Terms page (landing/): auto-renewal, cancellation, refunds, and how promo codes work.
