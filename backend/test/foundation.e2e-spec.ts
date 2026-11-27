import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { WalletService } from '../src/wallet/wallet.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

describe('Foundation: auth, envelope, wallet', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let wallet: WalletService;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
    wallet = ctx.app.get(WalletService);
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  async function newUser(email = `${randomUUID()}@test.pampr`) {
    const id = randomUUID();
    const token = await signToken(id, email);
    const res = await http().get('/me').set('Authorization', `Bearer ${token}`).expect(200);
    return { id, token, me: res.body.data };
  }

  describe('auth + response shape', () => {
    it('public root route returns API info', async () => {
      const res = await http().get('/').expect(200);
      expect(res.body.data).toMatchObject({ name: 'Pampr API', status: 'ok' });
    });

    it('public health route wraps data', async () => {
      const res = await http().get('/health').expect(200);
      expect(res.body).toEqual({ data: { status: 'ok' } });
    });

    it('rejects missing token with error envelope', async () => {
      const res = await http().get('/me').expect(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects token signed with wrong secret', async () => {
      const token = await signToken(randomUUID(), 'x@test.pampr', { secret: 'wrong-secret-wrong-secret-wrong-secret' });
      await http().get('/me').set('Authorization', `Bearer ${token}`).expect(401);
    });

    it('rejects expired token', async () => {
      const token = await signToken(randomUUID(), 'x@test.pampr', { expiresIn: '-1m' });
      await http().get('/me').set('Authorization', `Bearer ${token}`).expect(401);
    });

    it('creates user on first sign-in with 0 credits and USER role', async () => {
      const { me } = await newUser();
      expect(me).toMatchObject({ role: 'USER', creditBalance: 0, ageConfirmed: false });
    });

    it('bootstraps ADMIN_EMAILS as ADMIN', async () => {
      const { me } = await newUser(TEST_ADMIN_EMAIL);
      expect(me.role).toBe('ADMIN');
    });

    it('confirm-age is idempotent', async () => {
      const { token } = await newUser();
      const a = await http().post('/me/confirm-age').set('Authorization', `Bearer ${token}`).expect(200);
      const b = await http().post('/me/confirm-age').set('Authorization', `Bearer ${token}`).expect(200);
      expect(a.body.data.ageConfirmed).toBe(true);
      expect(b.body.data.ageConfirmed).toBe(true);
    });
  });

  describe('wallet', () => {
    it('credits and exposes balance + ledger', async () => {
      const { id, token } = await newUser();
      await wallet.credit({ userId: id, amount: 120, type: 'PURCHASE', idempotencyKey: `t:${randomUUID()}` });
      const bal = await http().get('/wallet').set('Authorization', `Bearer ${token}`).expect(200);
      expect(bal.body.data.balance).toBe(120);
      const led = await http().get('/wallet/ledger').set('Authorization', `Bearer ${token}`).expect(200);
      expect(led.body.data.items).toHaveLength(1);
      expect(led.body.data.items[0]).toMatchObject({ type: 'PURCHASE', amount: 120, balanceAfter: 120 });
    });

    it('insufficient credits throws INSUFFICIENT_CREDITS and changes nothing', async () => {
      const { id } = await newUser();
      await expect(
        wallet.debit({ userId: id, amount: 1, type: 'MESSAGE_SPEND', idempotencyKey: `t:${randomUUID()}` }),
      ).rejects.toMatchObject({ code: 'INSUFFICIENT_CREDITS' });
      expect(await wallet.getBalance(id)).toBe(0);
      expect(await ctx.prisma.creditLedger.count({ where: { userId: id } })).toBe(0);
    });

    it('20 concurrent 1-credit debits on a 3-credit balance: exactly 3 succeed', async () => {
      const { id } = await newUser();
      await wallet.credit({ userId: id, amount: 3, type: 'ADMIN_ADJUST', idempotencyKey: `t:${randomUUID()}` });
      const results = await Promise.allSettled(
        Array.from({ length: 20 }, () =>
          wallet.debit({ userId: id, amount: 1, type: 'MESSAGE_SPEND', idempotencyKey: `t:${randomUUID()}` }),
        ),
      );
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
      for (const r of results) {
        if (r.status === 'rejected') expect(r.reason).toMatchObject({ code: 'INSUFFICIENT_CREDITS' });
      }
      expect(await wallet.getBalance(id)).toBe(0);
      const sum = await ctx.prisma.creditLedger.aggregate({ where: { userId: id }, _sum: { amount: true } });
      expect(sum._sum.amount).toBe(0); // ledger agrees with cached balance
    }, 30_000);

    it('same idempotency key applied 10x concurrently credits once', async () => {
      const { id } = await newUser();
      const key = `payment:${randomUUID()}`;
      const results = await Promise.all(
        Array.from({ length: 10 }, () => wallet.credit({ userId: id, amount: 480, type: 'PURCHASE', idempotencyKey: key })),
      );
      expect(results.filter((r) => !r.replayed)).toHaveLength(1);
      expect(await wallet.getBalance(id)).toBe(480);
      expect(await ctx.prisma.creditLedger.count({ where: { userId: id } })).toBe(1);
    }, 30_000);

    it('rejects non-positive and fractional amounts', async () => {
      const { id } = await newUser();
      for (const amount of [0, -5, 1.5]) {
        await expect(
          wallet.credit({ userId: id, amount, type: 'ADMIN_ADJUST', idempotencyKey: `t:${randomUUID()}` }),
        ).rejects.toThrow();
      }
    });
  });
});
