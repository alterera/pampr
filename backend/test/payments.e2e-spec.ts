import request from 'supertest';
import { createHmac, randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { CashfreeProvider } from '../src/payments/cashfree.provider.js';
import { PaymentProvider, type CreateOrderInput, type ProviderPayment } from '../src/payments/payment-provider.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { createTestApp, signToken } from './helpers/test-app.js';

const KEYS: Record<string, string | undefined> = {
  CASHFREE_APP_ID: 'TEST_APP_ID',
  CASHFREE_SECRET_KEY: 'cfsk_test_secret_for_e2e',
  CASHFREE_ENV: 'sandbox',
};

/** Real Cashfree webhook-signature logic; only the two network calls are faked. */
class TestCashfree extends CashfreeProvider {
  created: CreateOrderInput[] = [];
  paid = new Map<string, ProviderPayment>();
  constructor() {
    super({ get: (k: string) => KEYS[k] } as unknown as ConfigService<never, true>);
  }
  override async createOrder(input: CreateOrderInput) {
    this.created.push(input);
    return { paymentSessionId: `session_${input.orderId}` };
  }
  override async getSuccessfulPayment(orderId: string) {
    return this.paid.get(orderId) ?? null;
  }
}

function signedWebhook(body: object, secret = KEYS.CASHFREE_SECRET_KEY!) {
  const raw = JSON.stringify(body);
  const ts = String(Math.floor(Date.now() / 1000));
  return { raw, ts, sig: createHmac('sha256', secret).update(ts + raw).digest('base64') };
}

describe('Payments: Cashfree orders, verify, webhook', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let wallet: WalletService;
  const cf = new TestCashfree();
  let popular: { id: string; priceInr: number; totalCredits: number };
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function newUser() {
    const id = randomUUID();
    const token = await signToken(id, `${id}@test.pampr`);
    await http().get('/me').set(auth(token)).expect(200);
    await http().post('/me/confirm-age').set(auth(token)).expect(200);
    return { id, token };
  }

  async function order(token: string) {
    return (await http().post('/payments/create-order').set(auth(token)).send({ packageId: popular.id }).expect(201)).body.data as {
      orderId: string;
      paymentSessionId: string;
      amountPaise: number;
      credits: number;
      mode: string;
    };
  }

  function webhook(type: string, orderId: string, paymentId: string, amountRupees: number, secret?: string) {
    const { raw, ts, sig } = signedWebhook(
      {
        type,
        event_time: new Date().toISOString(),
        data: {
          order: { order_id: orderId, order_amount: amountRupees, order_currency: 'INR' },
          payment: { cf_payment_id: paymentId, payment_status: type === 'PAYMENT_SUCCESS_WEBHOOK' ? 'SUCCESS' : 'FAILED', payment_amount: amountRupees },
        },
      },
      secret,
    );
    return http().post('/payments/webhook').set('Content-Type', 'application/json').set('x-webhook-signature', sig).set('x-webhook-timestamp', ts).send(raw);
  }

  const purchases = (userId: string) => ctx.prisma.creditLedger.count({ where: { userId, type: 'PURCHASE' } });

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(PaymentProvider).useValue(cf));
    wallet = ctx.app.get(WalletService);
    const pkgs = (await http().get('/packages').expect(200)).body.data as { id: string; name: string; priceInr: number; totalCredits: number }[];
    popular = pkgs.find((p) => p.name === 'Popular') ?? pkgs[0];
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  it('create-order: Cashfree order with a credits snapshot, session id for the browser, no secrets', async () => {
    const { id, token } = await newUser();
    const o = await order(token);
    expect(o).toMatchObject({ amountPaise: popular.priceInr * 100, credits: popular.totalCredits, mode: 'sandbox', paymentSessionId: `session_${o.orderId}` });
    expect(o.orderId).toMatch(/^[A-Za-z0-9_-]{3,45}$/);
    expect(JSON.stringify(o)).not.toContain(KEYS.CASHFREE_SECRET_KEY);
    const sent = cf.created.at(-1)!;
    expect(sent).toMatchObject({ orderId: o.orderId, amountPaise: popular.priceInr * 100, customerEmail: `${id}@test.pampr` });
    expect(sent.returnUrl).toBe('http://localhost:3000/payment/return?order_id={order_id}');
    expect(sent.customerId).toMatch(/^[A-Za-z0-9_-]+$/);
    const row = await ctx.prisma.paymentOrder.findUnique({ where: { providerOrderId: o.orderId } });
    expect(row).toMatchObject({ userId: id, provider: 'cashfree', status: 'CREATED', credits: popular.totalCredits });
  });

  it('verify: not paid yet → { paid: false }; once Cashfree reports SUCCESS → credits once', async () => {
    const { id, token } = await newUser();
    const o = await order(token);
    const pending = await http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }).expect(200);
    expect(pending.body.data).toMatchObject({ paid: false, balance: 0 });

    cf.paid.set(o.orderId, { paymentId: `cf_${randomUUID().slice(0, 8)}`, amountPaise: o.amountPaise });
    const ok = await http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }).expect(200);
    expect(ok.body.data).toMatchObject({ paid: true, credited: popular.totalCredits, balance: popular.totalCredits, alreadyPaid: false });
    const again = await http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }).expect(200);
    expect(again.body.data).toMatchObject({ paid: true, credited: 0, alreadyPaid: true });
    expect(await purchases(id)).toBe(1);
  });

  it('a signed webhook credits once, even when Cashfree redelivers it 10 times', async () => {
    const { id, token } = await newUser();
    const o = await order(token);
    const pay = `cf_${randomUUID().slice(0, 10)}`;
    for (let i = 0; i < 10; i++) {
      const r = await webhook('PAYMENT_SUCCESS_WEBHOOK', o.orderId, pay, popular.priceInr).expect(200);
      expect(r.body.received).toBe(true);
    }
    expect(await wallet.getBalance(id)).toBe(popular.totalCredits);
    expect(await purchases(id)).toBe(1);
    expect((await ctx.prisma.paymentOrder.findUnique({ where: { providerOrderId: o.orderId } }))?.status).toBe('PAID');
  });

  it('verify + webhook racing each other credit exactly once', async () => {
    const { id, token } = await newUser();
    const o = await order(token);
    const pay = `cf_${randomUUID().slice(0, 10)}`;
    cf.paid.set(o.orderId, { paymentId: pay, amountPaise: o.amountPaise });
    const results = await Promise.all([
      http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }),
      webhook('PAYMENT_SUCCESS_WEBHOOK', o.orderId, pay, popular.priceInr),
      http().post('/payments/verify').set(auth(token)).send({ orderId: o.orderId }),
      webhook('PAYMENT_SUCCESS_WEBHOOK', o.orderId, pay, popular.priceInr),
    ]);
    for (const r of results) expect(r.status).toBe(200);
    expect(await wallet.getBalance(id)).toBe(popular.totalCredits);
    expect(await purchases(id)).toBe(1);
  });

  it('rejects bad or missing signatures and does not credit', async () => {
    const { id, token } = await newUser();
    const o = await order(token);
    const res = await webhook('PAYMENT_SUCCESS_WEBHOOK', o.orderId, 'cf_forged', popular.priceInr, 'wrong-secret').expect(400);
    expect(res.body.error.code).toBe('INVALID_SIGNATURE');
    await http().post('/payments/webhook').set('Content-Type', 'application/json').send('{"type":"PAYMENT_SUCCESS_WEBHOOK"}').expect(400);
    expect(await wallet.getBalance(id)).toBe(0);
  });

  it('a wrong amount credits nothing; unknown event types are acknowledged', async () => {
    const { id, token } = await newUser();
    const o = await order(token);
    const r = await webhook('PAYMENT_SUCCESS_WEBHOOK', o.orderId, `cf_${randomUUID().slice(0, 10)}`, 1).expect(200);
    expect(r.body.result).toBe('AMOUNT_MISMATCH');
    expect(await wallet.getBalance(id)).toBe(0);
    const ig = await webhook('REFUND_STATUS_WEBHOOK', o.orderId, 'cf_y', popular.priceInr).expect(200);
    expect(ig.body.result).toBe('IGNORED');
  });

  it('a failed / dropped payment marks the order FAILED; a later success still credits', async () => {
    const { id, token } = await newUser();
    const o = await order(token);
    await webhook('PAYMENT_USER_DROPPED_WEBHOOK', o.orderId, 'cf_drop', popular.priceInr).expect(200);
    expect((await ctx.prisma.paymentOrder.findUnique({ where: { providerOrderId: o.orderId } }))?.status).toBe('FAILED');
    await webhook('PAYMENT_SUCCESS_WEBHOOK', o.orderId, `cf_${randomUUID().slice(0, 10)}`, popular.priceInr).expect(200);
    expect(await wallet.getBalance(id)).toBe(popular.totalCredits);
  });

  it("users cannot verify someone else's order", async () => {
    const a = await newUser();
    const b = await newUser();
    const o = await order(a.token);
    cf.paid.set(o.orderId, { paymentId: 'cf_other', amountPaise: o.amountPaise });
    await http().post('/payments/verify').set(auth(b.token)).send({ orderId: o.orderId }).expect(404);
    expect(await wallet.getBalance(b.id)).toBe(0);
    await http().post('/payments/verify').set(auth(b.token)).send({ orderId: 'bad id!' }).expect(422);
  });

  it('without keys: config says disabled and create-order is 503 PAYMENTS_NOT_CONFIGURED', async () => {
    const { token } = await newUser();
    expect((await http().get('/payments/config').expect(200)).body.data).toMatchObject({ enabled: true, provider: 'cashfree', mode: 'sandbox' });
    const saved = KEYS.CASHFREE_SECRET_KEY;
    KEYS.CASHFREE_SECRET_KEY = undefined;
    try {
      expect((await http().get('/payments/config').expect(200)).body.data).toMatchObject({ enabled: false, mode: null });
      const res = await http().post('/payments/create-order').set(auth(token)).send({ packageId: popular.id }).expect(503);
      expect(res.body.error.code).toBe('PAYMENTS_NOT_CONFIGURED');
    } finally {
      KEYS.CASHFREE_SECRET_KEY = saved;
    }
  });
});
