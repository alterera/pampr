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
  situation: 'She kept a seat for you.',
  story: 'You met at a wedding.',
  relationship: 'The wedding guest',
  systemPrompt: 'SECRET PROMPT',
  welcomeMessage: 'Hi!',
  icebreakers: ['a', 'b', 'c'],
};

describe('Content: companions, profile photos, admin', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let adminToken: string;
  let companionId: string;
  let openId: string;
  let chatOnlyId: string;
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

  const patch = (id: string, body: object) => http().patch(`/admin/media/${id}`).set(auth(adminToken)).send(body);
  const keys = (id: string) => [...ctx.storage.objects.keys()].filter((k) => k.includes(id)).sort();
  const original = expect.stringMatching(/^private\/.*\.webp$/);
  const open = expect.stringMatching(/^public\/.*-open-.*\.webp$/);
  const preview = expect.stringMatching(/^public\/.*-preview\.webp$/);

  const upload = (caption: string, file = png) =>
    http().post(`/admin/companions/${companionId}/media`).set(auth(adminToken)).field('caption', caption).attach('file', file, { filename: 'p.png', contentType: 'image/png' });

  beforeAll(async () => {
    ctx = await createTestApp();
    png = await sharp({ create: { width: 300, height: 400, channels: 3, background: '#e91e63' } })
      .png()
      .toBuffer();
    adminToken = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(adminToken)).expect(200);

    const c = await http().post('/admin/companions').set(auth(adminToken)).send(companionBody).expect(201);
    companionId = c.body.data.id;
    openId = (await upload('on the balcony').expect(201)).body.data.id;
    chatOnlyId = (await upload('red saree').expect(201)).body.data.id;
    await patch(openId, { isLive: true, onProfile: true }).expect(200);
    await patch(chatOnlyId, { isLive: true }).expect(200);
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  describe('admin', () => {
    it('non-admins get 403 on admin routes', async () => {
      const { token } = await newUser();
      const res = await http().get('/admin/companions').set(auth(token)).expect(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects under-18 companions', async () => {
      const res = await http()
        .post('/admin/companions')
        .set(auth(adminToken))
        .send({ ...companionBody, age: 17 })
        .expect(422);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    });

    it('rejects files that are not images or videos', async () => {
      const res = await upload('x', Buffer.from('not an image')).expect(422);
      expect(res.body.error.code).toBe('INVALID_MEDIA');
    });

    it('a chat photo keeps its original private; putting it on the profile adds an open copy, taking it off removes that copy', async () => {
      expect(keys(chatOnlyId)).toEqual([original, preview]);
      const { id } = (await upload('by the window').expect(201)).body.data;
      expect((await patch(id, { onProfile: true }).expect(200)).body.data).toMatchObject({ onProfile: true, isLive: false });
      expect(keys(id)).toEqual([original, open, preview]);
      expect((await patch(id, { onProfile: false }).expect(200)).body.data.onProfile).toBe(false);
      expect(keys(id)).toEqual([original, preview]);
      await patch(id, { onProfile: true }).expect(200);
      await http().delete(`/admin/media/${id}`).set(auth(adminToken)).expect(200);
      expect(keys(id)).toEqual([]);
    });

    it('an old free post has only an open file: taking it off the profile stores a private original first', async () => {
      const id = randomUUID();
      const publicUrl = await ctx.storage.uploadPublic(`companions/${companionId}/posts/${id}.webp`, png, 'image/webp');
      await ctx.prisma.companionMedia.create({ data: { id, companionId, type: 'IMAGE', source: 'UPLOAD', status: 'READY', caption: 'old post', publicUrl } });
      await patch(id, { onProfile: false }).expect(200);
      expect(keys(id)).toEqual([original, preview]);
    });

    it('explicit photos never go on the profile', async () => {
      const { id } = (await upload('bedroom').expect(201)).body.data;
      expect((await patch(id, { tags: ['Explicit'], onProfile: true }).expect(422)).body.error.code).toBe('EXPLICIT_ON_PROFILE');
      await patch(id, { onProfile: true }).expect(200);
      await patch(id, { tags: ['explicit'] }).expect(422);
      await patch(id, { tags: ['explicit'], onProfile: false }).expect(200);
    });
  });

  describe('public + user views', () => {
    it('companion list is public and never leaks the system prompt', async () => {
      const res = await http().get('/companions').expect(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(JSON.stringify(res.body)).not.toContain('SECRET PROMPT');
      const one = await http().get(`/companions/${companionId}`).expect(200);
      expect(one.body.data).toMatchObject({
        welcomeMessage: 'Hi!',
        icebreakers: ['a', 'b', 'c'],
        situation: 'She kept a seat for you.',
        story: 'You met at a wedding.',
        relationship: 'The wedding guest',
      });
      expect(res.body.data.find((c: { id: string }) => c.id === companionId).situation).toBe('She kept a seat for you.');
      expect(JSON.stringify(one.body)).not.toContain('SECRET PROMPT');
    });

    it('profile photos: the open ones, and only a number for the rest, Premium or not', async () => {
      const { id, token } = await newUser();
      const photos = async () => (await http().get(`/companions/${companionId}/photos`).set(auth(token)).expect(200)).body.data;
      const seen = await photos();
      expect(seen).toMatchObject({ photos: [{ id: openId, type: 'IMAGE', caption: 'on the balcony' }], inChat: 1 });
      expect(JSON.stringify(seen)).not.toMatch(/private|red saree/);
      await http()
        .post('/admin/subscriptions/grant')
        .set(auth(adminToken))
        .send({ email: `${id}@test.pampr`, planCode: 'm1' })
        .expect(201);
      expect(await photos()).toEqual(seen);
      await http().get(`/chat/media/${chatOnlyId}/url`).set(auth(token)).expect(404);
    });

    it('profile photos need the 18+ confirmation, and the feed is gone', async () => {
      const { token } = await newUser({ ageConfirmed: false });
      const res = await http().get(`/companions/${companionId}/photos`).set(auth(token)).expect(403);
      expect(res.body.error.code).toBe('AGE_CONFIRMATION_REQUIRED');
      for (const path of ['/feed', '/stories', `/companions/${companionId}/posts`]) await http().get(path).set(auth(token)).expect(404);
    });
  });
});
