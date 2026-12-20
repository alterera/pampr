import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

const base = {
  age: 24,
  gender: 'Female',
  city: 'Mumbai',
  languages: ['Hinglish'],
  tags: [],
  bio: 'bio',
  systemPrompt: 'SECRET',
  welcomeMessage: 'Hi!',
  icebreakers: ['a', 'b', 'c'],
};

interface Cat {
  id: string;
  slug: string;
  name: string;
  companionCount: number;
  isActive?: boolean;
}

describe('Categories: the filters on Home', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let adminToken: string;
  let cats: Record<string, Cat>;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Cookie: t });

  beforeAll(async () => {
    ctx = await createTestApp();
    adminToken = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(adminToken)).expect(200);
    const list = (await http().get('/admin/categories').set(auth(adminToken)).expect(200)).body.data as Cat[];
    cats = Object.fromEntries(list.map((c) => [c.slug, c]));
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  it('the migration seeds starter moods', () => {
    expect(Object.keys(cats)).toEqual(expect.arrayContaining(['caring', 'flirty', 'bold', 'romantic', 'deep', 'night', 'adventure']));
  });

  it('admin assigns categories on create, replaces them on update, and rejects unknown ids', async () => {
    const created = await http()
      .post('/admin/companions')
      .set(auth(adminToken))
      .send({ ...base, name: 'Cat Riya', categoryIds: [cats.caring.id, cats.flirty.id] })
      .expect(201);
    const id = created.body.data.id as string;
    expect(created.body.data.categoryIds.sort()).toEqual([cats.caring.id, cats.flirty.id].sort());

    const updated = await http()
      .patch(`/admin/companions/${id}`)
      .set(auth(adminToken))
      .send({ categoryIds: [cats.bold.id] })
      .expect(200);
    expect(updated.body.data.categoryIds).toEqual([cats.bold.id]);

    // Updating other fields leaves categories untouched.
    const renamed = await http().patch(`/admin/companions/${id}`).set(auth(adminToken)).send({ bio: 'new bio' }).expect(200);
    expect(renamed.body.data.categoryIds).toEqual([cats.bold.id]);

    await http()
      .patch(`/admin/companions/${id}`)
      .set(auth(adminToken))
      .send({ categoryIds: [randomUUID()] })
      .expect(422);
    expect((await http().get(`/admin/companions/${id}`).set(auth(adminToken)).expect(200)).body.data.categoryIds).toEqual([cats.bold.id]);
  });

  it('public API: cards carry categories, ?category= filters, counts ignore inactive companions', async () => {
    const a = (
      await http()
        .post('/admin/companions')
        .set(auth(adminToken))
        .send({ ...base, name: 'Cat Meera', categoryIds: [cats.night.id] })
        .expect(201)
    ).body.data;
    const hidden = (
      await http()
        .post('/admin/companions')
        .set(auth(adminToken))
        .send({ ...base, name: 'Cat Hidden', isActive: false, categoryIds: [cats.night.id] })
        .expect(201)
    ).body.data;

    const nightOwls = (await http().get('/companions?category=night').expect(200)).body.data as { id: string; categories: { slug: string }[] }[];
    expect(nightOwls.map((c) => c.id)).toEqual([a.id]);
    expect(nightOwls[0].categories).toEqual([{ slug: 'night', name: 'Night owls' }]);
    expect(JSON.stringify(nightOwls)).not.toContain('SECRET');
    expect(nightOwls.map((c) => c.id)).not.toContain(hidden.id);

    const all = (await http().get('/companions').expect(200)).body.data as { id: string }[];
    expect(all.length).toBeGreaterThanOrEqual(2);
    expect((await http().get('/companions?category=nope').expect(200)).body.data).toEqual([]);
    await http().get('/companions?category=Bad%20Slug!').expect(422);

    const pub = (await http().get('/categories').expect(200)).body.data as Cat[];
    expect(pub.find((c) => c.slug === 'night')?.companionCount).toBe(1);
    expect(pub[0]).not.toHaveProperty('isActive');
  });

  it('inactive categories disappear from pills, filters and cards', async () => {
    const c = (await http().post('/admin/categories').set(auth(adminToken)).send({ name: 'Temp', slug: 'temp' }).expect(201)).body.data as Cat;
    await http()
      .post('/admin/companions')
      .set(auth(adminToken))
      .send({ ...base, name: 'Cat Temp', categoryIds: [c.id] })
      .expect(201);
    expect((await http().get('/companions?category=temp').expect(200)).body.data).toHaveLength(1);

    await http().patch(`/admin/categories/${c.id}`).set(auth(adminToken)).send({ isActive: false }).expect(200);
    expect(((await http().get('/categories').expect(200)).body.data as Cat[]).map((x) => x.slug)).not.toContain('temp');
    expect((await http().get('/companions?category=temp').expect(200)).body.data).toEqual([]);
    const cards = (await http().get('/companions').expect(200)).body.data as { name: string; categories: { slug: string }[] }[];
    expect(cards.find((x) => x.name === 'Cat Temp')?.categories).toEqual([]);
  });

  it('category admin: validation, duplicates, and admin-only access', async () => {
    await http().post('/admin/categories').set(auth(adminToken)).send({ name: 'Bad', slug: 'Bad Slug' }).expect(422);
    const dup = await http().post('/admin/categories').set(auth(adminToken)).send({ name: 'Caring', slug: 'caring-2' }).expect(409);
    expect(dup.body.error.code).toBe('CONFLICT');

    const id = randomUUID();
    const userToken = await signToken(id, `${id}@test.pampr`);
    await http().get('/me').set(auth(userToken)).expect(200);
    await http().get('/admin/categories').set(auth(userToken)).expect(403);
    await http().post('/admin/categories').set(auth(userToken)).send({ name: 'X', slug: 'x' }).expect(403);
  });
});
