import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

describe('Foundation: auth and envelope', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  async function newUser(email = `${randomUUID()}@test.pampr`) {
    const id = randomUUID();
    const token = await signToken(id, email);
    const res = await http().get('/me').set('Cookie', token).expect(200);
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

    it('rejects missing session with error envelope', async () => {
      const res = await http().get('/me').expect(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects a cookie signed with the wrong secret', async () => {
      const token = await signToken(randomUUID(), `${randomUUID()}@test.pampr`, { secret: 'wrong-secret-wrong-secret-wrong-secret' });
      await http().get('/me').set('Cookie', token).expect(401);
    });

    it('rejects an expired session', async () => {
      const token = await signToken(randomUUID(), `${randomUUID()}@test.pampr`, { expiresInMs: -60_000 });
      await http().get('/me').set('Cookie', token).expect(401);
    });

    it('starts a new user as USER, with the first-day free messages', async () => {
      const { me } = await newUser();
      expect(me).toMatchObject({ role: 'USER', ageConfirmed: false, premium: null, messages: { limit: 40, used: 0, remaining: 40 } });
    });

    it('bootstraps ADMIN_EMAILS as ADMIN', async () => {
      const { me } = await newUser(TEST_ADMIN_EMAIL);
      expect(me.role).toBe('ADMIN');
    });

    it('confirm-age is idempotent', async () => {
      const { token } = await newUser();
      const a = await http().post('/me/confirm-age').set('Cookie', token).expect(200);
      const b = await http().post('/me/confirm-age').set('Cookie', token).expect(200);
      expect(a.body.data.ageConfirmed).toBe(true);
      expect(b.body.data.ageConfirmed).toBe(true);
    });
  });
});
