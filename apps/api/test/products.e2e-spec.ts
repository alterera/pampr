import request from 'supertest';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { PaymentProvider, type CreateOrderInput, type ProviderPayment } from '../src/payments/payment-provider.js';
import { MIN_VIEWS_FOR_RANKING } from '../src/products/series.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

class FakeProvider extends PaymentProvider {
  readonly name = 'cashfree';
  readonly configured = true;
  readonly clientConfig = { mode: 'sandbox' as const };
  created: CreateOrderInput[] = [];
  paid = new Map<string, ProviderPayment>();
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

describe('Tokens, private content, series, Discover and Home', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let admin: string;
  let aanya: string;
  let kabir: string;
  let picture: Buffer;
  const pay = new FakeProvider();
  const http = () => request(ctx.app.getHttpServer());
  const get = async (path: string, cookie: string, status = 200) => (await http().get(path).set({ Cookie: cookie }).expect(status)).body;
  const post = async (path: string, cookie: string, body: object = {}, status = 200) => (await http().post(path).set({ Cookie: cookie }).send(body).expect(status)).body;
  const patch = async (path: string, cookie: string, body: object, status = 200) => (await http().patch(path).set({ Cookie: cookie }).send(body).expect(status)).body;

  async function newUser(interestedIn: 'WOMEN' | 'MEN' | 'EVERYONE' = 'WOMEN') {
    const id = randomUUID();
    const email = `${id}@test.pampr`;
    const cookie = await signToken(id, email);
    await post('/me/confirm-age', cookie);
    await patch('/me', cookie, { interestedIn });
    return { id, email, cookie };
  }
  const premium = async (plan = 'd7') => {
    const user = await newUser();
    await post('/admin/subscriptions/grant', admin, { email: user.email, planCode: plan }, 201);
    return user;
  };
  const balance = async (cookie: string) => (await get('/me', cookie)).data.tokens as number;

  async function image(): Promise<string> {
    return (await http().post('/admin/files').set({ Cookie: admin }).attach('file', picture, { filename: 'a.png', contentType: 'image/png' }).expect(201)).body.data.id;
  }
  async function video(seconds = 42): Promise<string> {
    const { data } = await post('/admin/files/start', admin, { type: 'video/mp4', size: 200_000_000 });
    await http().post(`/admin/files/${data.id}/finish`).set({ Cookie: admin }).field('seconds', String(seconds)).attach('file', picture, { filename: 'p.png', contentType: 'image/png' }).expect(200);
    return data.id;
  }
  async function pack(priceTokens: number, companionId = aanya, title = 'Rainy night') {
    const { data } = await post('/admin/packs', admin, { companionId, title, priceTokens }, 201);
    await post(`/admin/packs/${data.id}/items`, admin, { fileId: await image() }, 201);
    await post(`/admin/packs/${data.id}/items`, admin, { fileId: await video() }, 201);
    await patch(`/admin/packs/${data.id}`, admin, { isLive: true });
    return data.id as string;
  }
  async function series(title: string, episodes = 2, companionIds = [aanya]) {
    const { data } = await post('/admin/series', admin, { title, coverId: await image(), companionIds }, 201);
    let full = data;
    for (let i = 0; i < episodes; i++) full = (await post(`/admin/series/${data.id}/episodes`, admin, { fileId: await video(), title: `Part ${i + 1}` }, 201)).data;
    for (const e of full.episodes) await patch(`/admin/episodes/${e.id}`, admin, { isLive: true });
    await patch(`/admin/series/${data.id}`, admin, { isLive: true });
    return { id: data.id as string, episodes: full.episodes.map((e: { id: string }) => e.id) as string[] };
  }
  const companion = async (name: string, gender: string) =>
    (
      await ctx.prisma.companion.create({
        data: {
          name,
          age: 24,
          gender,
          city: 'Delhi',
          languages: ['Hindi'],
          tags: [],
          bio: 'Hi',
          systemPrompt: 'x',
          welcomeMessage: 'hey',
          icebreakers: ['a', 'b', 'c'],
          profilePhotoUrl: 'https://media.test/p.webp',
          coverPhotoUrl: '',
        },
      })
    ).id;

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(PaymentProvider).useValue(pay));
    admin = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await post('/me/confirm-age', admin);
    picture = await sharp({ create: { width: 600, height: 800, channels: 3, background: '#a33' } })
      .png()
      .toBuffer();
    aanya = await companion('Aanya', 'Female');
    kabir = await companion('Kabir', 'Male');
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  describe('tokens', () => {
    it('come with every Premium purchase, once, and show in the history', async () => {
      const user = await newUser();
      expect(await balance(user.cookie)).toBe(0);
      const order = (await post('/subscriptions/checkout', user.cookie, { planCode: 'd7' }, 201)).data;
      expect(await balance(user.cookie)).toBe(0);
      pay.paid.set(order.orderId, { paymentId: 'p1', amountPaise: order.amountPaise });
      await Promise.all([1, 2, 3].map(() => http().post('/payments/verify').set({ Cookie: user.cookie }).send({ orderId: order.orderId })));
      expect(await balance(user.cookie)).toBe(69);
      const { data } = await get('/tokens', user.cookie);
      expect(data.history).toHaveLength(1);
      expect(data.history[0]).toMatchObject({ amount: 69, reason: 'PREMIUM' });
      expect(data.packs.map((p: { tokens: number; priceInr: number }) => [p.tokens, p.priceInr])).toEqual([
        [100, 99],
        [250, 229],
        [600, 499],
      ]);
    });

    it('a promo code lowers them in step, and the quote says so first', async () => {
      await post('/admin/coupons', admin, { code: 'HALF50', type: 'PERCENT', value: 50, planCodes: ['m1'] }, 201);
      const user = await newUser();
      const quote = (await post('/subscriptions/quote', user.cookie, { planCode: 'm1', promoCode: 'HALF50' })).data;
      const expected = Math.floor(350 * (quote.dueTodayInr / 299));
      expect(expected).toBeLessThan(200);
      expect(quote.includedTokens).toBe(expected);
      const order = (await post('/subscriptions/checkout', user.cookie, { planCode: 'm1', promoCode: 'HALF50' }, 201)).data;
      pay.paid.set(order.orderId, { paymentId: 'p2', amountPaise: order.amountPaise });
      await post('/payments/verify', user.cookie, { orderId: order.orderId });
      expect(await balance(user.cookie)).toBe(expected);
    });

    it('only Premium members can buy more, and a paid order counts once', async () => {
      const free = await newUser();
      const { data } = await get('/tokens', free.cookie);
      const big = data.packs[2];
      expect((await post('/tokens/checkout', free.cookie, { packId: big.id }, 402)).error.code).toBe('PREMIUM_REQUIRED');

      const user = await premium();
      const order = (await post('/tokens/checkout', user.cookie, { packId: big.id }, 201)).data;
      expect(order).toMatchObject({ amountPaise: 49_900, tokens: 600 });
      expect((await post('/payments/verify', user.cookie, { orderId: order.orderId })).data).toEqual({ paid: false, alreadyPaid: false, tokens: 600 });
      pay.paid.set(order.orderId, { paymentId: 'p3', amountPaise: order.amountPaise });
      const answers = await Promise.all([1, 2, 3].map(() => http().post('/payments/verify').set({ Cookie: user.cookie }).send({ orderId: order.orderId })));
      expect(answers.filter((a) => a.body.data.alreadyPaid === false)).toHaveLength(1);
      expect(await balance(user.cookie)).toBe(69 + 600);
      expect((await get('/admin/overview', admin)).data.premium.revenue30dInr).toBeGreaterThanOrEqual(499);
    });

    it('admins change prices, give tokens and take them back, never below zero', async () => {
      const made = (await post('/admin/token-packs', admin, { tokens: 1500, priceInr: 999 }, 201)).data;
      await patch(`/admin/token-packs/${made.id}`, admin, { isActive: false });
      const user = await premium();
      expect((await get('/tokens', user.cookie)).data.packs).toHaveLength(3);
      await post('/tokens/checkout', user.cookie, { packId: made.id }, 404);
      expect((await post('/admin/tokens', admin, { email: user.email, amount: 31, note: 'Sorry for the wait' }, 201)).data.balance).toBe(100);
      await post('/admin/tokens', admin, { email: user.email, amount: -101 }, 409);
      expect((await post('/admin/tokens', admin, { email: user.email, amount: -100 }, 201)).data.balance).toBe(0);
      expect((await get('/tokens', user.cookie)).data.history.map((h: { amount: number }) => h.amount)).toEqual([-100, 31, 69]);
      await post('/admin/tokens', user.cookie, { email: user.email, amount: 5 }, 403);
    });
  });

  describe('private content', () => {
    let id: string;
    beforeAll(async () => {
      id = await pack(69);
    });

    it('shows only a blurred cover, the counts and the price until it is bought', async () => {
      const user = await newUser();
      const [card] = (await get('/packs', user.cookie)).data;
      expect(card).toMatchObject({ id, photos: 1, videos: 1, priceTokens: 69, owned: false });
      expect(card.coverUrl).toContain('blur');
      const page = await get(`/packs/${id}`, user.cookie);
      expect(page.data.items.every((i: { url: string | null; previewUrl: string }) => i.url === null && i.previewUrl.includes('blur'))).toBe(true);
      const files = await ctx.prisma.mediaFile.findMany({ where: { packItem: { packId: id } } });
      for (const f of files) for (const path of [f.path, f.posterPath]) if (path) expect(JSON.stringify(page)).not.toContain(path);
      expect((await post(`/packs/${id}/unlock`, user.cookie, { price: 69 }, 402)).error.code).toBe('PREMIUM_REQUIRED');
    });

    it('a double tap pays once, and it stays theirs after Premium ends', async () => {
      const user = await premium();
      const answers = await Promise.all([1, 2, 3, 4].map(() => http().post(`/packs/${id}/unlock`).set({ Cookie: user.cookie }).send({ price: 69 })));
      expect(answers.map((a) => a.status)).toEqual([200, 200, 200, 200]);
      expect(answers[0].body.data.tokens).toBe(0);
      expect(answers[0].body.data.pack.items[1].url).toContain('files/');
      expect(await balance(user.cookie)).toBe(0);

      await ctx.prisma.subscription.updateMany({ where: { userId: user.id }, data: { currentPeriodEnd: new Date(Date.now() - 1000) } });
      expect((await get(`/packs/${id}`, user.cookie)).data.owned).toBe(true);
      expect((await get('/packs?mine=1', user.cookie)).data).toHaveLength(1);
    });

    it('never charges a price they did not see, nor more than they have', async () => {
      const user = await premium();
      expect((await post(`/packs/${id}/unlock`, user.cookie, { price: 60 }, 409)).error.code).toBe('PRICE_CHANGED');
      const dear = await pack(250, aanya, 'Weekend away');
      expect((await post(`/packs/${dear}/unlock`, user.cookie, { price: 250 }, 402)).error.code).toBe('NOT_ENOUGH_TOKENS');
      expect(await balance(user.cookie)).toBe(69);
      expect((await get(`/packs/${dear}`, user.cookie)).data.owned).toBe(false);
    });

    it('a sold pack can be hidden but not deleted or emptied, and buyers keep it', async () => {
      const buyer = await premium();
      await post(`/packs/${id}/unlock`, buyer.cookie, { price: 69 });
      const [row] = (await get('/admin/packs', admin)).data.filter((p: { id: string }) => p.id === id);
      expect(row.soldCount).toBeGreaterThan(0);
      expect((await http().delete(`/admin/packs/${id}`).set({ Cookie: admin }).expect(409)).body.error.code).toBe('ALREADY_SOLD');
      await http().delete(`/admin/pack-items/${row.items[0].id}`).set({ Cookie: admin }).expect(409);
      await patch(`/admin/packs/${id}`, admin, { isLive: false });
      const other = await newUser();
      await get(`/packs/${id}`, other.cookie, 404);
      expect((await get(`/packs/${id}`, buyer.cookie)).data.owned).toBe(true);
      await patch(`/admin/packs/${id}`, admin, { isLive: true });
    });

    it('an empty pack cannot go on sale, and an unsold one takes its files along', async () => {
      const { data } = await post('/admin/packs', admin, { companionId: aanya, title: 'Empty', priceTokens: 80 }, 201);
      await patch(`/admin/packs/${data.id}`, admin, { isLive: true }, 422);
      const fileId = await image();
      await post(`/admin/packs/${data.id}/items`, admin, { fileId }, 201);
      await post(`/admin/packs/${data.id}/items`, admin, { fileId }, 422); // a file belongs to one thing
      const file = await ctx.prisma.mediaFile.findUniqueOrThrow({ where: { id: fileId } });
      expect(ctx.storage.objects.has(`private/${file.path}`)).toBe(true);
      await http().delete(`/admin/packs/${data.id}`).set({ Cookie: admin }).expect(200);
      expect(await ctx.prisma.mediaFile.count({ where: { id: fileId } })).toBe(0);
      expect(ctx.storage.objects.has(`private/${file.path}`)).toBe(false);
    });
  });

  describe('series', () => {
    it('the first episode is free, the rest come with Premium', async () => {
      const s = await series('Monsoon');
      const free = await newUser();
      const page = (await get(`/series/${s.id}`, free.cookie)).data;
      expect(page.episodes.map((e: { url: string | null }) => e.url !== null)).toEqual([true, false]);
      expect(page.episodes[1].posterUrl).toBeTruthy();
      const member = await premium();
      expect((await get(`/series/${s.id}`, member.cookie)).data.episodes.every((e: { url: string | null }) => e.url)).toBe(true);

      // Views: once per person, and only of what they may watch.
      for (const e of [s.episodes[0], s.episodes[0], s.episodes[1]]) await post(`/episodes/${e}/watched`, free.cookie);
      expect(await ctx.prisma.episodeView.count({ where: { userId: free.id } })).toBe(1);
      expect((await get(`/series/${s.id}`, free.cookie)).data.episodes[0].watched).toBe(true);
    });

    it('is a top 10 only once real people watched enough', async () => {
      const quiet = await series('Quiet');
      const loved = await series('Loved');
      await post('/admin/order', admin, { kind: 'series', ids: [quiet.id, loved.id] });
      const user = await newUser();
      const before = (await get('/home', user.cookie)).data.shorts;
      expect(before.ranked).toBe(false);
      expect(before.series.findIndex((s: { id: string }) => s.id === quiet.id)).toBeLessThan(before.series.findIndex((s: { id: string }) => s.id === loved.id));

      const people = Array.from({ length: MIN_VIEWS_FOR_RANKING }, () => randomUUID());
      await ctx.prisma.user.createMany({ data: people.map((id) => ({ id, email: `${id}@test.pampr` })) });
      await ctx.prisma.episodeView.createMany({ data: people.map((userId) => ({ userId, episodeId: loved.episodes[0] })) });
      const after = (await get('/home', user.cookie)).data.shorts;
      expect(after.ranked).toBe(true);
      expect(after.series[0].id).toBe(loved.id);
    });

    it('needs a published episode to go live', async () => {
      const { data } = await post('/admin/series', admin, { title: 'Nothing yet', coverId: await image(), companionIds: [aanya] }, 201);
      await patch(`/admin/series/${data.id}`, admin, { isLive: true }, 422);
      await post('/admin/series', admin, { title: 'No cast', coverId: await image(), companionIds: [] }, 422);
    });
  });

  describe('Home, Discover, search and notifications', () => {
    it('banners follow their dates and can only lead into the app', async () => {
      const banner = { title: 'New', button: 'Watch', href: '/shorts', isLive: true };
      await post('/admin/banners', admin, { ...banner, fileId: await image(), href: 'https://evil.example' }, 422);
      await post('/admin/banners', admin, { ...banner, fileId: await image(), href: '//evil.example' }, 422);
      const { data } = await post('/admin/banners', admin, { ...banner, fileId: await image(), startsAt: new Date(Date.now() + 86_400_000) }, 201);
      const user = await newUser();
      expect((await get('/home', user.cookie)).data.banners).toHaveLength(0);
      await patch(`/admin/banners/${data.id}`, admin, { startsAt: null });
      expect((await get('/home', user.cookie)).data.banners[0]).toMatchObject({ title: 'New', href: '/shorts' });
      await patch(`/admin/banners/${data.id}`, admin, { endsAt: new Date(Date.now() - 1000) });
      expect((await get('/home', user.cookie)).data.banners).toHaveLength(0);
    });

    it('shows what they like: a clip opens a chat, a series or a pack', async () => {
      const [s] = (await get('/admin/series', admin)).data.filter((x: { isLive: boolean }) => x.isLive);
      await post('/admin/clips', admin, { companionId: aanya, fileId: await video(), seriesId: s.id, isLive: true }, 201);
      await post('/admin/clips', admin, { companionId: kabir, fileId: await video(), isLive: true }, 201);
      await post('/admin/clips', admin, { companionId: aanya, fileId: await video(), seriesId: s.id, packId: randomUUID() }, 422);
      await post('/admin/clips', admin, { companionId: aanya, fileId: await image() }, 422); // not a video
      const women = await newUser();
      expect((await get('/clips', women.cookie)).data.map((c: { opens: object }) => c.opens)).toEqual([{ kind: 'SERIES', id: s.id }]);
      const men = await newUser('MEN');
      expect((await get('/clips', men.cookie)).data.map((c: { opens: object }) => c.opens)).toEqual([{ kind: 'CHAT', id: kabir }]);
      expect((await get('/packs', men.cookie)).data).toHaveLength(0);
    });

    it('cards say what else there is, and the picks come first', async () => {
      await post('/admin/order', admin, { kind: 'featured', ids: [kabir] });
      const cards = (await http().get('/companions').expect(200)).body.data;
      expect(cards[0].id).toBe(kabir);
      expect(cards[0].offers).toEqual({ series: null, pack: null, live: null });
      expect(cards.find((c: { id: string }) => c.id === aanya).offers).toMatchObject({ series: expect.any(String), pack: expect.any(String), live: null });
      await post('/admin/order', admin, { kind: 'featured', ids: [] });
      expect((await http().get('/companions').expect(200)).body.data[0].id).toBe(aanya);
    });

    it('finds characters, series and packs by name', async () => {
      const user = await newUser();
      const found = (await get('/search?q=aanya', user.cookie)).data;
      expect(found.companions).toHaveLength(1);
      expect(found.series.length).toBeGreaterThan(0);
      expect(found.packs.length).toBeGreaterThan(0);
      expect((await get('/search?q=kabir', user.cookie)).data.companions).toHaveLength(1);
      expect((await get('/search?q=monsoon', user.cookie)).data.series).toHaveLength(1);
      await get('/search?q=', user.cookie, 422);
    });

    it('tells them about new episodes and packs since they joined, until they looked', async () => {
      const user = await newUser();
      expect((await get('/me', user.cookie)).data.notifications).toBe(0);
      const s = await series('Fresh', 3);
      await pack(99, aanya, 'Fresh pack');
      await pack(99, kabir, 'Not for them');
      const list = (await get('/notifications', user.cookie)).data;
      expect(list.map((n: { kind: string; title: string }) => [n.kind, n.title])).toEqual([
        ['PACK', 'New private content from Aanya'],
        ['EPISODE', '3 new episodes of Fresh'],
      ]);
      expect(list[1].href).toBe(`/shorts/${s.id}`);
      expect((await get('/me', user.cookie)).data.notifications).toBe(2);
      await post('/notifications/seen', user.cookie);
      expect((await get('/me', user.cookie)).data.notifications).toBe(0);
      expect((await get('/notifications', user.cookie)).data).toHaveLength(2);
    });

    it('needs a signed-in adult, and an admin for the admin side', async () => {
      await http().get('/home').expect(401);
      const id = randomUUID();
      const unconfirmed = await signToken(id, `${id}@test.pampr`);
      for (const path of ['/home', '/clips', '/packs', '/series', '/live', '/search?q=a']) expect((await get(path, unconfirmed, 403)).error.code).toBe('AGE_CONFIRMATION_REQUIRED');
      const user = await newUser();
      for (const path of ['banners', 'packs', 'series', 'clips', 'live', 'token-packs']) await get(`/admin/${path}`, user.cookie, 403);
      await post('/admin/files/start', user.cookie, { type: 'video/mp4', size: 10 }, 403);
    });
  });

  it('a file from a series, a clip or an own pack can be reported, nothing else', async () => {
    const user = await newUser();
    const [s] = (await get('/admin/series', admin)).data.filter((x: { isLive: boolean }) => x.isLive);
    const fileId = s.episodes[0].file.id;
    await post('/reports', user.cookie, { companionId: aanya, fileId, reason: 'ILLEGAL' }, 201);
    await post('/reports', user.cookie, { companionId: kabir, fileId, reason: 'ILLEGAL' }, 404);
    const [p] = (await get('/admin/packs', admin)).data;
    await post('/reports', user.cookie, { companionId: p.companion.id, fileId: p.items[0].file.id, reason: 'ILLEGAL' }, 404);
    const [report] = (await get('/admin/reports', admin)).data;
    expect(report.media).toMatchObject({ type: 'VIDEO', url: expect.any(String) });
  });
});
