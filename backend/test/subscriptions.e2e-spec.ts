import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AiService } from '../src/ai/ai.service.js';
import { PromoService, PROMO_FAIL_LIMIT } from '../src/subscriptions/promo.service.js';
import { SubscriptionProvider, type CreateSubscriptionInput } from '../src/subscriptions/subscription-provider.js';
import { SubscriptionsService } from '../src/subscriptions/subscriptions.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

/** Switchable provider: off = the real placeholder behaviour, on = records calls. */
class FakeProvider extends SubscriptionProvider {
  readonly name = 'cashfree';
  on = false;
  created: CreateSubscriptionInput[] = [];
  get configured() {
    return this.on;
  }
  get clientConfig() {
    return { mode: this.on ? ('sandbox' as const) : null };
  }
  async createSubscription(input: CreateSubscriptionInput) {
    this.created.push(input);
    return { providerSubscriptionId: `cf_${input.subscriptionId}`, sessionId: `sess_${input.subscriptionId}` };
  }
  async cancelSubscription() {}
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
  perMonthInr: number;
  discountPct: number;
}

describe('Subscriptions: plans, promo codes, entitlements', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const provider = new FakeProvider();
  let admin: string;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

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
      .send({ code, type: 'PERCENT', value: 10, planCodes: ['m1', 'm3', 'm6', 'm12'], ...body })
      .expect(201);
    return res.body.data as { id: string; code: string };
  }

  const quote = (token: string, planCode: string, promoCode?: string) =>
    http().post('/subscriptions/quote').set(auth(token)).send({ planCode, promoCode }).expect(200);

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(SubscriptionProvider).useValue(provider).overrideProvider(AiService).useValue(new FakeAi()));
    admin = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(admin)).expect(200);
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);
  beforeEach(() => {
    provider.on = false;
  });

  it('seeds four plans from the ₹369 base with derived, truthful discounts', async () => {
    const plans = (await http().get('/subscriptions/plans').expect(200)).body.data as Plan[];
    expect(plans.map((p) => p.code)).toEqual(['m12', 'm6', 'm3', 'm1']);
    const by = Object.fromEntries(plans.map((p) => [p.code, p]));
    expect(by.m1).toMatchObject({ priceInr: 369, listPriceInr: 369, discountPct: 0 });
    expect(by.m3).toMatchObject({ priceInr: 996, listPriceInr: 1107, perMonthInr: 332, discountPct: 10 });
    expect(by.m12).toMatchObject({ priceInr: 3099, listPriceInr: 4428, perMonthInr: 258, discountPct: 30 });
  });

  it('admin pricing: m1 follows the base, plans cannot exceed list price, non-admins are refused', async () => {
    const user = await newUser();
    await http().patch('/admin/plans/m6').set(auth(user.token)).send({ priceInr: 1500 }).expect(403);
    await http().patch('/admin/plans/m1').set(auth(admin)).send({ priceInr: 300 }).expect(422);
    await http().patch('/admin/plans/m6').set(auth(admin)).send({ priceInr: 369 * 6 + 1 }).expect(422);
    const m6 = await http().patch('/admin/plans/m6').set(auth(admin)).send({ priceInr: 1550 }).expect(200);
    expect(m6.body.data).toMatchObject({ priceInr: 1550, discountPct: 30 });

    // Lowering the base below what m12 costs is refused; a valid change syncs m1.
    await http().patch('/admin/billing').set(auth(admin)).send({ basePriceInr: 200 }).expect(422);
    await http().patch('/admin/billing').set(auth(admin)).send({ basePriceInr: 399 }).expect(200);
    const plans = (await http().get('/subscriptions/plans').expect(200)).body.data as Plan[];
    expect(plans.find((p) => p.code === 'm1')!.priceInr).toBe(399);
    await http().patch('/admin/billing').set(auth(admin)).send({ basePriceInr: 369 }).expect(200);
  });

  it('quote: percent with cap, flat, ₹1 floor; first payment only, renewal at plan price', async () => {
    const { token } = await newUser();
    const pct = await coupon({ type: 'PERCENT', value: 50, maxDiscountInr: 500 });
    const q1 = (await quote(token, 'm12', pct.code.toLowerCase())).body.data;
    expect(q1).toMatchObject({ promo: { code: pct.code, discountInr: 500 }, dueTodayInr: 2599, renewalPriceInr: 3099, promoError: null });

    const flat = await coupon({ type: 'FLAT', value: 100 });
    expect((await quote(token, 'm1', ` ${flat.code} `)).body.data).toMatchObject({ dueTodayInr: 269 });

    const huge = await coupon({ type: 'FLAT', value: 10_000 });
    expect((await quote(token, 'm1', huge.code)).body.data).toMatchObject({ dueTodayInr: 1, promo: { discountInr: 368 } });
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
    const yearly = await coupon({ planCodes: ['m12'] });
    expect(await err(yearly.code, 'm1')).toBe('PROMO_NOT_FOR_PLAN');
    expect(await err(yearly.code, 'm12')).toBeUndefined();

    // Someone who has had Premium before can't use a new-subscribers code.
    const vet = await newUser();
    const granted = (await http().post('/admin/subscriptions/grant').set(auth(admin)).send({ email: vet.email, planCode: 'm1' }).expect(201)).body.data;
    await http().post(`/admin/subscriptions/${granted.id}/revoke`).set(auth(admin)).expect(201);
    const fresh = await coupon({ newSubscribersOnly: true });
    expect((await quote(vet.token, 'm1', fresh.code)).body.data.promoError.code).toBe('PROMO_NEW_SUBSCRIBERS_ONLY');
    const anyone = await coupon({ newSubscribersOnly: false });
    expect((await quote(vet.token, 'm1', anyone.code)).body.data.promoError).toBeNull();
  });

  it('rate limit: repeated failed codes lock the user out of promo checks', async () => {
    const { token } = await newUser();
    const good = await coupon({});
    for (let i = 0; i < PROMO_FAIL_LIMIT; i++) await quote(token, 'm1', `BAD${i}X`);
    expect((await quote(token, 'm1', good.code)).body.data.promoError.code).toBe('PROMO_RATE_LIMITED');
    expect((await quote(token, 'm1')).body.data.promoError).toBeNull(); // plain quotes still work
  });

  it('checkout without a provider: runs the checks, answers 503, writes nothing', async () => {
    const { id, token } = await newUser();
    const c = await coupon({});
    await http().post('/subscriptions/checkout').set(auth(token)).send({ planCode: 'm12', promoCode: 'NOPE-NOT-REAL' }).expect(422);
    const res = await http().post('/subscriptions/checkout').set(auth(token)).send({ planCode: 'm12', promoCode: c.code }).expect(503);
    expect(res.body.error.code).toBe('SUBSCRIPTIONS_NOT_CONFIGURED');
    expect(await ctx.prisma.subscription.count({ where: { userId: id } })).toBe(0);
    expect(await ctx.prisma.couponRedemption.count({ where: { userId: id } })).toBe(0);
  });

  it('checkout with a provider: snapshots prices and reserves the code; per-user limit holds', async () => {
    provider.on = true;
    const { id, token } = await newUser();
    const c = await coupon({ type: 'FLAT', value: 99, perUserLimit: 1 });
    const r = (await http().post('/subscriptions/checkout').set(auth(token)).send({ planCode: 'm3', promoCode: c.code }).expect(201)).body.data;
    expect(r).toMatchObject({ dueTodayInr: 897, mode: 'sandbox' });
    expect(provider.created.at(-1)).toMatchObject({ firstChargePaise: 89_700, renewalPaise: 99_600, intervalMonths: 3 });
    const sub = await ctx.prisma.subscription.findUniqueOrThrow({ where: { id: r.subscriptionId } });
    expect(sub).toMatchObject({ status: 'PENDING', firstChargeInr: 897, renewalPriceInr: 996, couponId: c.id });

    // The reservation counts against the per-user limit while it's held.
    expect((await quote(token, 'm3', c.code)).body.data.promoError.code).toBe('PROMO_ALREADY_USED');

    // Payment confirmed (webhook path) → redeemed for good, Premium on.
    await ctx.app.get(SubscriptionsService).activate(sub.id);
    const red = await ctx.prisma.couponRedemption.findFirstOrThrow({ where: { userId: id } });
    expect(red.status).toBe('REDEEMED');
    expect((await http().get('/me').set(auth(token)).expect(200)).body.data.premium).toMatchObject({ planCode: 'm3' });
    await http().post('/subscriptions/checkout').set(auth(token)).send({ planCode: 'm1' }).expect(409);
  });

  it('global cap holds under parallel reservations', async () => {
    const c = await coupon({ maxRedemptions: 2 });
    const plan = await ctx.prisma.subscriptionPlan.findUniqueOrThrow({ where: { code: 'm1' } });
    const promos = ctx.app.get(PromoService);
    const users = await Promise.all(Array.from({ length: 5 }, () => newUser()));
    const results = await Promise.all(
      users.map((u) =>
        ctx.prisma
          .$transaction(async (tx) => {
            const sub = await tx.subscription.create({ data: { userId: u.id, planId: plan.id, provider: 'cashfree', listPriceInr: 369, firstChargeInr: 369, renewalPriceInr: 369 } });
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

  it('premium: chat is free, 100 tokens granted once per month, cancel keeps access', async () => {
    const { id, email, token } = await newUser();
    await http().post('/admin/subscriptions/grant').set(auth(admin)).send({ email, planCode: 'm12' }).expect(201);
    await http().post('/admin/subscriptions/grant').set(auth(admin)).send({ email, planCode: 'm1' }).expect(409);

    const me = (await http().get('/me').set(auth(token)).expect(200)).body.data;
    expect(me.creditBalance).toBe(100);
    expect(me.premium).toMatchObject({ planCode: 'm12', cancelAtPeriodEnd: false });
    await http().get('/me').set(auth(token)).expect(200);
    expect(await ctx.prisma.creditLedger.count({ where: { userId: id, type: 'SUBSCRIPTION_GRANT' } })).toBe(1);

    const companion = (
      await http()
        .post('/admin/companions')
        .set(auth(admin))
        .send({ name: 'Sub Test', age: 25, gender: 'Female', city: 'Pune', languages: ['English'], bio: 'b', systemPrompt: 's', welcomeMessage: 'w', icebreakers: ['a', 'b', 'c'] })
        .expect(201)
    ).body.data;
    const chat = await http().post(`/chat/${companion.id}/messages`).set(auth(token)).send({ content: 'hi', clientMessageId: randomUUID() }).buffer(true).parse((res, cb) => {
      let d = '';
      res.on('data', (c: Buffer) => (d += c.toString()));
      res.on('end', () => cb(null, d));
    });
    expect(chat.body as string).toContain('"charged":0');
    expect(await ctx.prisma.creditLedger.count({ where: { userId: id, type: 'MESSAGE_SPEND' } })).toBe(0);

    const cancelled = (await http().post('/subscriptions/cancel').set(auth(token)).expect(200)).body.data;
    expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelAtPeriodEnd: true });
    expect((await http().get('/subscriptions/me').set(auth(token)).expect(200)).body.data).toMatchObject({ status: 'CANCELLED' });
    await http().post('/subscriptions/cancel').set(auth(token)).expect(404);
  }, 60_000); // many round trips to the shared DB plus the simulated typing delay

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
