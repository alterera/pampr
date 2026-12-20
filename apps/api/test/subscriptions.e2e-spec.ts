import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AiService } from '../src/ai/ai.service.js';
import { PromoService, PROMO_FAIL_LIMIT } from '../src/subscriptions/promo.service.js';
import { PaymentProvider, type CreateOrderInput, type ProviderPayment } from '../src/payments/payment-provider.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

/** Switchable Cashfree stand-in: off = keys missing (503), on = records orders; `paid` fakes a successful payment. */
class FakeProvider extends PaymentProvider {
  readonly name = 'cashfree';
  on = false;
  created: CreateOrderInput[] = [];
  paid = new Map<string, ProviderPayment>();
  get configured() {
    return this.on;
  }
  get clientConfig() {
    return { mode: 'sandbox' as const };
  }
  async createOrder(input: CreateOrderInput) {
    this.created.push(input);
    return { paymentSessionId: `session_${input.orderId}` };
  }
  async getSuccessfulPayment(orderId: string) {
    return this.paid.get(orderId) ?? null;
  }
  parseWebhook() {
    return null;
  }
}

interface PlanOrder {
  orderId: string;
  paymentSessionId: string;
  amountPaise: number;
  planCode: string;
  months: number;
  mode: string;
}

class FakeAi {
  configured = true;
  assertConfigured() {}
  get summaryModel() {
    return 'test/summary';
  }
  async *stream() {
    yield 'Hi!';
  }
  async complete() {
    return '';
  }
}

interface Plan {
  code: string;
  intervalMonths: number;
  priceInr: number;
  listPriceInr: number;
  perDayInr: number;
  discountPct: number;
}

describe('Subscriptions: plans, promo codes, entitlements', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const provider = new FakeProvider();
  let admin: string;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Cookie: t });

  async function newUser() {
    const id = randomUUID();
    const email = `${id}@test.pampr`;
    const token = await signToken(id, email);
    await http().get('/me').set(auth(token)).expect(200);
    await http().post('/me/confirm-age').set(auth(token)).expect(200);
    return { id, email, token };
  }

  async function coupon(body: Record<string, unknown>) {
    const code = `T${randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
    const res = await http()
      .post('/admin/coupons')
      .set(auth(admin))
      .send({ code, type: 'PERCENT', value: 10, planCodes: ['d7', 'm1', 'm3'], ...body })
      .expect(201);
    return res.body.data as { id: string; code: string };
  }

  const quote = (token: string, planCode: string, promoCode?: string) =>
    http().post('/subscriptions/quote').set(auth(token)).send({ planCode, promoCode }).expect(200);

  const checkout = async (token: string, planCode: string, promoCode?: string) =>
    (await http().post('/subscriptions/checkout').set(auth(token)).send({ planCode, promoCode }).expect(201)).body.data as PlanOrder;

  /** Cashfree reports the order paid, then the browser asks the server to verify. */
  async function pay(token: string, o: PlanOrder) {
    provider.paid.set(o.orderId, { paymentId: `cf_${randomUUID().slice(0, 8)}`, amountPaise: o.amountPaise });
    return (await http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }).expect(200)).body.data;
  }

  const subFor = async (orderId: string) => {
    const row = await ctx.prisma.paymentOrder.findUniqueOrThrow({ where: { providerOrderId: orderId } });
    return ctx.prisma.subscription.findUniqueOrThrow({ where: { id: row.subscriptionId! } });
  };

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(PaymentProvider).useValue(provider).overrideProvider(AiService).useValue(new FakeAi()));
    admin = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(admin)).expect(200);
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);
  beforeEach(() => {
    provider.on = false;
  });

  it('seeds three plans, with discounts measured against the 1-month price', async () => {
    const plans = (await http().get('/subscriptions/plans').expect(200)).body.data as Plan[];
    expect(plans.map((p) => p.code)).toEqual(['d7', 'm1', 'm3']);
    const by = Object.fromEntries(plans.map((p) => [p.code, p]));
    expect(by.d7).toMatchObject({ label: '7 days', durationDays: 7, priceInr: 99, discountPct: 0 });
    expect(by.m1).toMatchObject({ durationDays: 30, priceInr: 299, listPriceInr: 299, perDayInr: 10, discountPct: 0 });
    expect(by.m3).toMatchObject({ durationDays: 90, priceInr: 699, listPriceInr: 897, perDayInr: 8, discountPct: 22 });
  });

  it('admin: prices and daily limits can be changed, non-admins are refused', async () => {
    const user = await newUser();
    await http().patch('/admin/plans/m3').set(auth(user.token)).send({ priceInr: 1 }).expect(403);
    await http().patch('/admin/billing').set(auth(user.token)).send({ freeDailyMessages: 999 }).expect(403);
    await http().patch('/admin/plans/m3').set(auth(admin)).send({ priceInr: 0 }).expect(422);
    expect((await http().patch('/admin/plans/m3').set(auth(admin)).send({ priceInr: 799 }).expect(200)).body.data).toMatchObject({ priceInr: 799, discountPct: 10 });
    await http().patch('/admin/plans/m3').set(auth(admin)).send({ priceInr: 699 }).expect(200);

    await http().patch('/admin/billing').set(auth(admin)).send({ premiumDailyMessages: 0 }).expect(422);
    const limits = (await http().patch('/admin/billing').set(auth(admin)).send({ freeFirstDayMessages: 5 }).expect(200)).body.data;
    expect(limits).toEqual({ freeFirstDayMessages: 5, freeDailyMessages: 10, premiumDailyMessages: 500, freeMediaTrial: 1, companionsWriteFirst: true });
    expect((await http().get('/me').set(auth(user.token)).expect(200)).body.data.messages.limit).toBe(5);
    await http().patch('/admin/billing').set(auth(admin)).send({ freeFirstDayMessages: 40 }).expect(200);
  });

  it('a discount lowers the AI budget with it, shows that before paying, and buying again adds budget', async () => {
    const { id, token } = await newUser();
    const code = (await coupon({ type: 'PERCENT', value: 50, newSubscribersOnly: false })).code;
    expect((await quote(token, 'm1')).body.data).toMatchObject({ includedMessages: 3500, plan: { messages: 3500 } });
    const q = (await quote(token, 'm1', code)).body.data;
    expect(q.dueTodayInr).toBe(150);
    expect(q.includedMessages).toBe(2508); // ₹112.87 at ₹0.045 each

    provider.on = true;
    const first = await checkout(token, 'm1', code);
    await pay(token, first);
    const half = await subFor(first.orderId);
    expect(half.messages).toBe(2508);
    expect(half.aiBudgetInr).toBeCloseTo((225 * 150) / 299, 5);
    await pay(token, await checkout(token, 'd7'));
    const live = await ctx.prisma.subscription.findFirstOrThrow({ where: { userId: id, status: 'ACTIVE' } });
    expect(live.aiBudgetInr).toBeCloseTo((225 * 150) / 299 + 70, 5);
    expect(live.messages).toBe(3508);
  });

  it('quote: percent with cap, flat, ₹1 floor', async () => {
    const { token } = await newUser();
    const pct = await coupon({ type: 'PERCENT', value: 50, maxDiscountInr: 200 });
    const q1 = (await quote(token, 'm3', pct.code.toLowerCase())).body.data;
    expect(q1).toMatchObject({ promo: { code: pct.code, discountInr: 200 }, dueTodayInr: 499, promoError: null });

    const flat = await coupon({ type: 'FLAT', value: 100 });
    expect((await quote(token, 'm1', ` ${flat.code} `)).body.data).toMatchObject({ dueTodayInr: 199 });

    const huge = await coupon({ type: 'FLAT', value: 10_000 });
    expect((await quote(token, 'm1', huge.code)).body.data).toMatchObject({ dueTodayInr: 1, promo: { discountInr: 298 } });
  });

  it('promo rules: unknown, inactive, expired, wrong plan, new subscribers only', async () => {
    const { token } = await newUser();
    const err = async (code: string, plan = 'm1') => (await quote(token, plan, code)).body.data.promoError?.code as string | undefined;

    expect(await err('NOPE-NOT-REAL')).toBe('PROMO_INVALID');
    const inactive = await coupon({ isActive: false });
    expect(await err(inactive.code)).toBe('PROMO_INVALID');
    const future = await coupon({ startsAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect(await err(future.code)).toBe('PROMO_INVALID');
    const expired = await coupon({ expiresAt: new Date(Date.now() - 1000).toISOString() });
    expect(await err(expired.code)).toBe('PROMO_EXPIRED');
    const longest = await coupon({ planCodes: ['m3'] });
    expect(await err(longest.code, 'm1')).toBe('PROMO_NOT_FOR_PLAN');
    expect(await err(longest.code, 'm3')).toBeUndefined();

    // Someone who has had Premium before can't use a new-subscribers code.
    const vet = await newUser();
    const granted = (await http().post('/admin/subscriptions/grant').set(auth(admin)).send({ email: vet.email, planCode: 'm1' }).expect(201)).body.data;
    await http().post(`/admin/subscriptions/${granted.id}/revoke`).set(auth(admin)).expect(201);
    const fresh = await coupon({ newSubscribersOnly: true });
    expect((await quote(vet.token, 'm1', fresh.code)).body.data.promoError.code).toBe('PROMO_NEW_SUBSCRIBERS_ONLY');
    const anyone = await coupon({ newSubscribersOnly: false });
    expect((await quote(vet.token, 'm1', anyone.code)).body.data.promoError).toBeNull();
  }, 60_000);

  it('rate limit: repeated failed codes lock the user out of promo checks', async () => {
    const { token } = await newUser();
    const good = await coupon({});
    for (let i = 0; i < PROMO_FAIL_LIMIT; i++) await quote(token, 'm1', `BAD${i}X`);
    expect((await quote(token, 'm1', good.code)).body.data.promoError.code).toBe('PROMO_RATE_LIMITED');
    expect((await quote(token, 'm1')).body.data.promoError).toBeNull(); // plain quotes still work
  });

  it('checkout without Cashfree keys: answers 503 and writes nothing', async () => {
    const { id, token } = await newUser();
    const c = await coupon({});
    const res = await http().post('/subscriptions/checkout').set(auth(token)).send({ planCode: 'm3', promoCode: c.code }).expect(503);
    expect(res.body.error.code).toBe('PAYMENTS_NOT_CONFIGURED');
    expect((await http().get('/subscriptions/config').expect(200)).body.data).toMatchObject({ enabled: false });
    expect(await ctx.prisma.subscription.count({ where: { userId: id } })).toBe(0);
    expect(await ctx.prisma.couponRedemption.count({ where: { userId: id } })).toBe(0);
  });

  it('one-time purchase: Cashfree order for the promo price; paying activates Premium for the paid days, once', async () => {
    provider.on = true;
    const { id, token } = await newUser();
    await http().post('/subscriptions/checkout').set(auth(token)).send({ planCode: 'm12', promoCode: 'NOPE-NOT-REAL' }).expect(422);
    const c = await coupon({ type: 'FLAT', value: 99, perUserLimit: 1 });
    const o = await checkout(token, 'm3', c.code);
    expect(o).toMatchObject({ amountPaise: 60_000, planCode: 'm3', durationDays: 90, mode: 'sandbox', paymentSessionId: `session_${o.orderId}` });
    expect(provider.created.at(-1)).toMatchObject({ orderId: o.orderId, amountPaise: 60_000, returnUrl: 'http://localhost:3000/payment/return?order_id={order_id}' });
    const sub = await subFor(o.orderId);
    expect(sub).toMatchObject({ status: 'PENDING', firstChargeInr: 600, couponId: c.id, provider: 'cashfree' });

    // The reservation counts against the per-user limit while it's held.
    expect((await quote(token, 'm3', c.code)).body.data.promoError.code).toBe('PROMO_ALREADY_USED');

    // Not paid yet → nothing changes.
    const pending = (await http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }).expect(200)).body.data;
    expect(pending).toMatchObject({ paid: false });
    expect((await http().get('/me').set(auth(token)).expect(200)).body.data.premium).toBeNull();

    // Paid → Premium for 90 days, promo redeemed.
    expect(await pay(token, o)).toMatchObject({ paid: true, alreadyPaid: false });
    const active = await subFor(o.orderId);
    expect(active.status).toBe('ACTIVE');
    const days = (active.currentPeriodEnd!.getTime() - active.currentPeriodStart!.getTime()) / 86_400_000;
    expect(days).toBe(90);
    expect((await ctx.prisma.couponRedemption.findFirstOrThrow({ where: { userId: id } })).status).toBe('REDEEMED');
    const me = (await http().get('/me').set(auth(token)).expect(200)).body.data;
    expect(me.premium).toEqual({ planCode: 'm3', until: active.currentPeriodEnd!.toISOString() });

    // Verify again: idempotent. Buying more while Premium is live adds the days.
    expect((await http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }).expect(200)).body.data).toMatchObject({ paid: true, alreadyPaid: true });
    await pay(token, await checkout(token, 'd7'));
    const extended = (await http().get('/me').set(auth(token)).expect(200)).body.data.premium.until as string;
    expect((new Date(extended).getTime() - active.currentPeriodEnd!.getTime()) / 86_400_000).toBe(7);
    // No auto-renewal, so nothing to cancel.
    await http().post('/subscriptions/cancel').set(auth(token)).expect(404);
  }, 90_000);

  it('a new checkout closes the unpaid one and frees its promo; a late payment for both extends Premium instead of losing money', async () => {
    provider.on = true;
    const { id, token } = await newUser();
    const c = await coupon({ perUserLimit: 1 });
    const first = await checkout(token, 'm1', c.code);
    const second = await checkout(token, 'm1', c.code); // allowed: the first reservation was released
    expect((await subFor(first.orderId)).status).toBe('EXPIRED');
    expect(await ctx.prisma.couponRedemption.count({ where: { userId: id, status: 'RESERVED' } })).toBe(1);

    // The user paid the first (closed) one anyway, then the second: both count.
    await pay(token, first);
    await pay(token, second);
    const live = await ctx.prisma.subscription.findMany({ where: { userId: id, status: 'ACTIVE' } });
    expect(live).toHaveLength(1);
    const days = (live[0].currentPeriodEnd!.getTime() - live[0].currentPeriodStart!.getTime()) / 86_400_000;
    expect(days).toBe(60);
  }, 90_000);

  it('global cap holds under parallel reservations', async () => {
    const c = await coupon({ maxRedemptions: 2 });
    const plan = await ctx.prisma.subscriptionPlan.findUniqueOrThrow({ where: { code: 'm1' } });
    const promos = ctx.app.get(PromoService);
    const users = await Promise.all(Array.from({ length: 5 }, () => newUser()));
    const results = await Promise.all(
      users.map((u) =>
        ctx.prisma
          .$transaction(async (tx) => {
            const sub = await tx.subscription.create({ data: { userId: u.id, planId: plan.id, provider: 'cashfree', listPriceInr: 299, firstChargeInr: 299, messages: 3500, aiBudgetInr: 225 } });
            const r = await promos.reserve(tx, u.id, c.code, plan, sub.id);
            if (!r.ok) throw new Error(r.error.code);
            return true;
          })
          .catch(() => false),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(2);
    expect(await ctx.prisma.couponRedemption.count({ where: { couponId: c.id } })).toBe(2);
  }, 60_000);

  it('admin grant: Premium right away with the fair-use limit; a second grant is refused', async () => {
    const { email, token } = await newUser();
    await http().post('/admin/subscriptions/grant').set(auth(admin)).send({ email, planCode: 'm3' }).expect(201);
    await http().post('/admin/subscriptions/grant').set(auth(admin)).send({ email, planCode: 'm1' }).expect(409);
    const me = (await http().get('/me').set(auth(token)).expect(200)).body.data;
    expect(me).toMatchObject({ premium: { planCode: 'm3' }, messages: { limit: 500, remaining: 500, includedLeft: null } });
    expect((await http().get('/subscriptions/me').set(auth(token)).expect(200)).body.data).toMatchObject({ status: 'ACTIVE', provider: 'manual' });
  });

  it('admin coupons: duplicate codes refused, code normalised, redemptions listed', async () => {
    const c = await coupon({});
    await http().post('/admin/coupons').set(auth(admin)).send({ code: c.code.toLowerCase(), type: 'FLAT', value: 5, planCodes: ['m1'] }).expect(409);
    await http().post('/admin/coupons').set(auth(admin)).send({ code: 'ab', type: 'FLAT', value: 5, planCodes: ['m1'] }).expect(422);
    await http().post('/admin/coupons').set(auth(admin)).send({ code: 'PCT-OVER', type: 'PERCENT', value: 150, planCodes: ['m1'] }).expect(422);
    await http().post('/admin/coupons').set(auth(admin)).send({ code: 'NO-PLANS', type: 'FLAT', value: 5, planCodes: [] }).expect(422);
    const off = await http().patch(`/admin/coupons/${c.id}`).set(auth(admin)).send({ isActive: false }).expect(200);
    expect(off.body.data.isActive).toBe(false);
    const list = (await http().get('/admin/coupons').set(auth(admin)).expect(200)).body.data as { code: string }[];
    expect(list.some((x) => x.code === c.code)).toBe(true);
    await http().get(`/admin/coupons/${c.id}/redemptions`).set(auth(admin)).expect(200);
  });
});
