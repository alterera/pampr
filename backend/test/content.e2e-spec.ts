import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { WalletService } from '../src/wallet/wallet.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

const companionBody = {
  name: 'Test Aanya',
  age: 24,
  gender: 'Female',
  city: 'Mumbai',
  languages: ['Hinglish'],
  tags: ['Foodie'],
  bio: 'bio',
  systemPrompt: 'SECRET PROMPT',
  welcomeMessage: 'Hi!',
  icebreakers: ['a', 'b', 'c'],
};

describe('Content: companions, posts, unlocks, admin', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let wallet: WalletService;
  let adminToken: string;
  let companionId: string;
  let freePostId: string;
  let lockedPostId: string;
  let png: Buffer;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function newUser(opts: { ageConfirmed?: boolean } = {}) {
    const id = randomUUID();
    const token = await signToken(id, `${id}@test.pampr`);
    await http().get('/me').set(auth(token)).expect(200);
    if (opts.ageConfirmed !== false) await http().post('/me/confirm-age').set(auth(token)).expect(200);
    return { id, token };
  }

  async function upload(visibility: string, unlockPrice: number) {
    const res = await http()
      .post(`/admin/companions/${companionId}/posts`)
      .set(auth(adminToken))
      .field('caption', `${visibility} post`)
      .field('visibility', visibility)
      .field('unlockPrice', String(unlockPrice))
      .attach('file', png, { filename: 'p.png', contentType: 'image/png' });
    return res;
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    wallet = ctx.app.get(WalletService);
    png = await sharp({ create: { width: 300, height: 400, channels: 3, background: '#e91e63' } }).png().toBuffer();
    adminToken = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(adminToken)).expect(200);

    const c = await http().post('/admin/companions').set(auth(adminToken)).send(companionBody).expect(201);
    companionId = c.body.data.id;
    freePostId = (await upload('FREE', 0)).body.data.id;
    lockedPostId = (await upload('SOFT_LOCKED', 15)).body.data.id;
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  describe('admin', () => {
    it('non-admins get 403 on admin routes', async () => {
      const { token } = await newUser();
      const res = await http().get('/admin/companions').set(auth(token)).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects under-18 companions', async () => {
      const res = await http().post('/admin/companions').set(auth(adminToken)).send({ ...companionBody, age: 17 }).expect(422);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('rejects locked posts without a price, and non-image files', async () => {
      expect((await upload('HARD_LOCKED', 0)).status).toBe(422);
      const res = await http()
        .post(`/admin/companions/${companionId}/posts`)
        .set(auth(adminToken))
        .field('visibility', 'FREE')
        .attach('file', Buffer.from('not an image'), { filename: 'x.png', contentType: 'image/png' });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('INVALID_MEDIA');
    });

    it('locked post: original goes to PRIVATE bucket, only blurred preview is public', async () => {
      const keys = [...ctx.storage.objects.keys()].filter((k) => k.includes(lockedPostId));
      expect(keys.sort()).toEqual([
        `private/companions/${companionId}/posts/${lockedPostId}.webp`,
        `public/companions/${companionId}/posts/${lockedPostId}-preview.webp`,
      ]);
    });

    it('media generation endpoint is stubbed with 501', async () => {
      const res = await http().post('/media/generate').set(auth(adminToken)).expect(501);
      expect(res.body.error.code).toBe('NOT_IMPLEMENTED');
    });

    it('grants credits to a user by email (ledgered)', async () => {
      const { id } = await newUser();
      const res = await http().post('/admin/credits/grant').set(auth(adminToken)).send({ email: `${id}@test.pampr`, amount: 50 }).expect(201);
      expect(res.body.data.balance).toBe(50);
      expect(await ctx.prisma.creditLedger.count({ where: { userId: id, type: 'ADMIN_ADJUST' } })).toBe(1);
    });
  });

  describe('public + user views', () => {
    it('companion list is public and never leaks the system prompt', async () => {
      const res = await http().get('/companions').expect(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(JSON.stringify(res.body)).not.toContain('SECRET PROMPT');
      const one = await http().get(`/companions/${companionId}`).expect(200);
      expect(one.body.data).toMatchObject({ welcomeMessage: 'Hi!', icebreakers: ['a', 'b', 'c'] });
      expect(JSON.stringify(one.body)).not.toContain('SECRET PROMPT');
    });

    it('packages are public and match the locked prices', async () => {
      const res = await http().get('/packages').expect(200);
      expect(res.body.data.map((p: { name: string; priceInr: number; totalCredits: number }) => [p.name, p.priceInr, p.totalCredits])).toEqual([
        ['Starter', 69, 120],
        ['Popular', 99, 480],
        ['Value', 199, 1600],
        ['Whale', 499, 8400],
      ]);
    });

    it('posts: free has media, locked has only preview + price', async () => {
      const { token } = await newUser();
      const res = await http().get(`/companions/${companionId}/posts`).set(auth(token)).expect(200);
      const free = res.body.data.find((p: { id: string }) => p.id === freePostId);
      const locked = res.body.data.find((p: { id: string }) => p.id === lockedPostId);
      expect(free).toMatchObject({ locked: false, visibility: 'FREE' });
      expect(free.mediaUrl).toBeTruthy();
      expect(locked).toMatchObject({ locked: true, unlocked: false, unlockPrice: 15, mediaUrl: null });
      expect(locked.previewUrl).toContain('-preview.webp');
      expect(JSON.stringify(res.body)).not.toContain('media-private');
    });

    it('locked media endpoint refuses non-owners', async () => {
      const { token } = await newUser();
      const res = await http().get(`/posts/${lockedPostId}/media`).set(auth(token)).expect(404);
      expect(res.body.error.code).toBe('NOT_UNLOCKED');
    });
  });

  describe('unlock', () => {
    it('requires 18+ confirmation', async () => {
      const { token } = await newUser({ ageConfirmed: false });
      const res = await http().post(`/posts/${lockedPostId}/unlock`).set(auth(token)).expect(403);
      expect(res.body.error.code).toBe('AGE_CONFIRMATION_REQUIRED');
    });

    it('with 0 credits returns 402 INSUFFICIENT_CREDITS and records nothing', async () => {
      const { id, token } = await newUser();
      const res = await http().post(`/posts/${lockedPostId}/unlock`).set(auth(token)).expect(402);
      expect(res.body.error.code).toBe('INSUFFICIENT_CREDITS');
      expect(await ctx.prisma.postUnlock.count({ where: { userId: id } })).toBe(0);
    });

    it('charges once, returns signed URL, and is permanent + idempotent', async () => {
      const { id, token } = await newUser();
      await wallet.credit({ userId: id, amount: 40, type: 'ADMIN_ADJUST', idempotencyKey: `t:${randomUUID()}` });

      const first = await http().post(`/posts/${lockedPostId}/unlock`).set(auth(token)).expect(200);
      expect(first.body.data).toMatchObject({ alreadyUnlocked: false, charged: 15, balance: 25 });
      expect(first.body.data.post.mediaUrl).toContain('/signed/');

      const again = await http().post(`/posts/${lockedPostId}/unlock`).set(auth(token)).expect(200);
      expect(again.body.data).toMatchObject({ alreadyUnlocked: true, charged: 0, balance: 25 });

      const feed = await http().get(`/companions/${companionId}/posts`).set(auth(token)).expect(200);
      const p = feed.body.data.find((x: { id: string }) => x.id === lockedPostId);
      expect(p).toMatchObject({ locked: false, unlocked: true });
      expect(p.mediaUrl).toContain('/signed/');

      const media = await http().get(`/posts/${lockedPostId}/media`).set(auth(token)).expect(200);
      expect(media.body.data.expiresIn).toBe(60);
    });

    it('5 parallel unlock requests charge exactly once', async () => {
      const { id, token } = await newUser();
      await wallet.credit({ userId: id, amount: 100, type: 'ADMIN_ADJUST', idempotencyKey: `t:${randomUUID()}` });
      const results = await Promise.all(Array.from({ length: 5 }, () => http().post(`/posts/${lockedPostId}/unlock`).set(auth(token))));
      for (const r of results) expect([200, 409]).toContain(r.status);
      expect(await wallet.getBalance(id)).toBe(85);
      expect(await ctx.prisma.creditLedger.count({ where: { userId: id, type: 'POST_UNLOCK' } })).toBe(1);
    });

    it('storage failure while signing does not charge the user', async () => {
      const { id, token } = await newUser();
      await wallet.credit({ userId: id, amount: 40, type: 'ADMIN_ADJUST', idempotencyKey: `t:${randomUUID()}` });
      ctx.storage.failSigning = true;
      try {
        await http().post(`/posts/${lockedPostId}/unlock`).set(auth(token)).expect(500);
      } finally {
        ctx.storage.failSigning = false;
      }
      expect(await wallet.getBalance(id)).toBe(40);
      expect(await ctx.prisma.postUnlock.count({ where: { userId: id } })).toBe(0);
    });
  });
});
