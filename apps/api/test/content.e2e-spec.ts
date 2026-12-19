import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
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

describe('Content: companions, posts, Premium, admin', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let adminToken: string;
  let companionId: string;
  let freePostId: string;
  let lockedPostId: string;
  let png: Buffer;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Cookie: t });

  async function newUser(opts: { ageConfirmed?: boolean } = {}) {
    const id = randomUUID();
    const token = await signToken(id, `${id}@test.pampr`);
    await http().get('/me').set(auth(token)).expect(200);
    if (opts.ageConfirmed !== false) await http().post('/me/confirm-age').set(auth(token)).expect(200);
    return { id, token };
  }

  async function upload(visibility: string) {
    const res = await http()
      .post(`/admin/companions/${companionId}/posts`)
      .set(auth(adminToken))
      .field('caption', `${visibility} post`)
      .field('visibility', visibility)
      .attach('file', png, { filename: 'p.png', contentType: 'image/png' });
    return res;
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    png = await sharp({ create: { width: 300, height: 400, channels: 3, background: '#e91e63' } }).png().toBuffer();
    adminToken = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(adminToken)).expect(200);

    const c = await http().post('/admin/companions').set(auth(adminToken)).send(companionBody).expect(201);
    companionId = c.body.data.id;
    freePostId = (await upload('FREE')).body.data.id;
    lockedPostId = (await upload('PREMIUM')).body.data.id;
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

    it('rejects unknown visibility, and non-image files', async () => {
      expect((await upload('SOFT_LOCKED')).status).toBe(422);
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

    it('posts: free has media, Premium has only a blurred preview', async () => {
      const { token } = await newUser();
      const res = await http().get(`/companions/${companionId}/posts`).set(auth(token)).expect(200);
      const free = res.body.data.find((p: { id: string }) => p.id === freePostId);
      const locked = res.body.data.find((p: { id: string }) => p.id === lockedPostId);
      expect(free).toMatchObject({ locked: false, visibility: 'FREE' });
      expect(free.mediaUrl).toBeTruthy();
      expect(locked).toMatchObject({ locked: true, visibility: 'PREMIUM', mediaUrl: null });
      expect(locked.previewUrl).toContain('-preview.webp');
      expect(JSON.stringify(res.body)).not.toContain('media-private');
    });

    it('Premium media: 402 without Premium, signed for a minute with it', async () => {
      const { id, token } = await newUser();
      expect((await http().get(`/posts/${lockedPostId}/media`).set(auth(token)).expect(402)).body.error.code).toBe('PREMIUM_REQUIRED');

      await http().post('/admin/subscriptions/grant').set(auth(adminToken)).send({ email: `${id}@test.pampr`, planCode: 'm1' }).expect(201);
      const feed = await http().get(`/companions/${companionId}/posts`).set(auth(token)).expect(200);
      const p = feed.body.data.find((x: { id: string }) => x.id === lockedPostId);
      expect(p.locked).toBe(false);
      expect(p.mediaUrl).toContain('/signed/');
      expect((await http().get(`/posts/${lockedPostId}/media`).set(auth(token)).expect(200)).body.data.expiresIn).toBe(60);
    });

    it('posts need the 18+ confirmation', async () => {
      const { token } = await newUser({ ageConfirmed: false });
      const res = await http().get(`/companions/${companionId}/posts`).set(auth(token)).expect(403);
      expect(res.body.error.code).toBe('AGE_CONFIRMATION_REQUIRED');
    });
  });
});
