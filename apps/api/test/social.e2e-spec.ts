import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { AiService, type ChatMessage } from '../src/ai/ai.service.js';
import { FirstMessageService } from '../src/chat/first-message.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

class FakeAi {
  configured = true;
  envModel = 'test/model';
  envSummaryModel = undefined;
  asked: ChatMessage[][] = [];
  answer = 'Chai without you is just hot water';
  assertConfigured() {}
  async *stream(messages: ChatMessage[]) {
    this.asked.push(messages);
    yield 'haha ';
    yield 'thanks!';
  }
  async complete(messages: ChatMessage[]) {
    this.asked.push(messages);
    return this.answer;
  }
}

const DAY = 86_400_000;
const companionBody = {
  name: 'Social Riya',
  age: 25,
  gender: 'Female',
  city: 'Delhi',
  languages: ['Hinglish'],
  bio: 'bio',
  systemPrompt: 'persona',
  welcomeMessage: 'Hey!',
  icebreakers: ['a', 'b', 'c'],
};

describe('Social: follow, feed, stories, likes, replies, planning, first messages, reports', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const ai = new FakeAi();
  let admin: string;
  let png: Buffer;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Cookie: t });

  async function newUser() {
    const id = randomUUID();
    const token = await signToken(id, `${id}@test.pampr`);
    await http().post('/me/confirm-age').set(auth(token)).expect(200);
    return { id, email: `${id}@test.pampr`, token };
  }
  const newCompanion = async () => (await http().post('/admin/companions').set(auth(admin)).send(companionBody).expect(201)).body.data.id as string;
  const follow = (token: string, id: string) => http().put(`/companions/${id}/follow`).set(auth(token)).expect(200);
  const get = async (token: string, path: string) => (await http().get(path).set(auth(token)).expect(200)).body.data;

  async function post(companionId: string, fields: Record<string, string> = {}) {
    const req = http().post(`/admin/companions/${companionId}/posts`).set(auth(admin));
    for (const [k, v] of Object.entries({ visibility: 'FREE', caption: 'hello', description: 'mirror selfie', ...fields })) req.field(k, v);
    return (await req.attach('file', png, { filename: 'p.png', contentType: 'image/png' }).expect(201)).body.data as { id: string };
  }

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(AiService).useValue(ai));
    admin = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    png = await sharp({ create: { width: 60, height: 80, channels: 3, background: '#e91e63' } }).png().toBuffer();
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  it('first visit: /me says nothing picked yet; the choice is saved', async () => {
    const { token } = await newUser();
    expect(await get(token, '/me')).toMatchObject({ interestedIn: null, allowPings: true, following: [], unread: 0 });
    await http().patch('/me').set(auth(token)).send({ interestedIn: 'CATS' }).expect(422);
    expect((await http().patch('/me').set(auth(token)).send({ interestedIn: 'WOMEN', allowPings: false }).expect(200)).body.data).toMatchObject({ interestedIn: 'WOMEN', allowPings: false });
  });

  it('feed: only followed companions, newest first, in pages, without drafts or future posts', async () => {
    const { token } = await newUser();
    const [a, b] = [await newCompanion(), await newCompanion()];
    for (let i = 0; i < 12; i++) await post(a, { publishAt: new Date(Date.now() - (i + 1) * 60_000).toISOString(), caption: `a${i}` });
    await post(b);
    await post(a, { publishAt: new Date(Date.now() + DAY).toISOString(), caption: 'tomorrow' });
    const draft = await post(a, { caption: 'draft' });
    await http().patch(`/admin/posts/${draft.id}`).set(auth(admin)).send({ isApproved: false }).expect(200);

    expect((await get(token, '/feed')).items).toEqual([]);
    await follow(token, a);
    await follow(token, a); // idempotent
    const p1 = await get(token, '/feed');
    expect(p1.items.map((p: { caption: string }) => p.caption)).toEqual(Array.from({ length: 10 }, (_, i) => `a${i}`));
    expect(p1.items[0]).toMatchObject({ companion: { id: a, name: 'Social Riya' }, alt: 'mirror selfie', liked: false, likeCount: null });
    const p2 = await get(token, `/feed?cursor=${encodeURIComponent(p1.nextCursor)}`);
    expect(p2.items.map((p: { caption: string }) => p.caption)).toEqual(['a10', 'a11']);
    expect(p2.nextCursor).toBeNull();
    await http().get('/feed?cursor=nonsense').set(auth(token)).expect(422);

    expect((await get(token, `/companions/${a}`)).postCount).toBe(12);
    await http().get(`/posts/${draft.id}/media`).set(auth(token)).expect(404);
    await http().delete(`/companions/${a}/follow`).set(auth(token)).expect(200);
    expect((await get(token, '/feed')).items).toEqual([]);
  }, 30_000);

  it('likes: one per user, and the real count shows once there are ten', async () => {
    const c = await newCompanion();
    const { id } = await post(c);
    const users = await Promise.all(Array.from({ length: 10 }, () => newUser()));
    await Promise.all(users.slice(0, 9).map((u) => http().put(`/posts/${id}/like`).set(auth(u.token)).expect(200)));
    await http().put(`/posts/${id}/like`).set(auth(users[0].token)).expect(200);
    const view = async (u: { token: string }) => (await get(u.token, `/companions/${c}/posts`)).items[0];
    expect(await view(users[0])).toMatchObject({ liked: true, likeCount: null });
    await http().put(`/posts/${id}/like`).set(auth(users[9].token)).expect(200);
    expect(await view(users[9])).toMatchObject({ liked: true, likeCount: 10 });
    await http().delete(`/posts/${id}/like`).set(auth(users[9].token)).expect(200);
    expect(await view(users[9])).toMatchObject({ liked: false, likeCount: null });
  }, 30_000);

  it('stories: 24 hours, grouped by companion; Premium ones stay locked and say nothing about the photo', async () => {
    const { token } = await newUser();
    const c = await newCompanion();
    await follow(token, c);
    const at = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    await post(c, { kind: 'STORY', caption: 'old', publishAt: at(25) });
    await post(c, { kind: 'STORY', caption: 'one', publishAt: at(3) });
    await post(c, { kind: 'STORY', caption: 'two', publishAt: at(1), visibility: 'PREMIUM' });
    const groups = await get(token, '/stories');
    expect(groups).toHaveLength(1);
    expect(groups[0].stories.map((s: { caption: string }) => s.caption)).toEqual(['one', 'two']);
    expect(groups[0].stories[1]).toMatchObject({ locked: true, mediaUrl: null, alt: '' });
    expect((await get(token, '/feed')).items).toEqual([]); // stories never land in the feed
  });

  it('changing who sees a post moves the file between the public and private bucket', async () => {
    const c = await newCompanion();
    const { id } = await post(c);
    const keys = () => [...ctx.storage.objects.keys()].filter((k) => k.includes(id));
    expect(keys()).toEqual([expect.stringMatching(/^public\/.*\.webp$/)]);
    await http().patch(`/admin/posts/${id}`).set(auth(admin)).send({ visibility: 'PREMIUM' }).expect(200);
    expect(keys().sort()).toEqual([expect.stringMatching(/^private\//), expect.stringMatching(/^public\/.*-preview\.webp$/)]);
    await http().delete(`/admin/posts/${id}`).set(auth(admin)).expect(200);
    expect(keys()).toEqual([]);
  });

  it('replying to a post opens the chat, and the companion knows which post', async () => {
    const { token } = await newUser();
    const [c, other] = [await newCompanion(), await newCompanion()];
    const p = await post(c, { caption: 'Golden hour', description: 'on a beach at sunset' });
    const send = (id: string, replyToPostId: string) => http().post(`/chat/${id}/messages`).set(auth(token)).send({ content: 'so pretty', clientMessageId: randomUUID(), replyToPostId });
    await send(other, p.id).expect(404);
    await send(c, p.id).expect(200);
    expect(ai.asked.at(-1)!.at(-1)!.content).toBe('[replying to your post (on a beach at sunset; caption: "Golden hour")] so pretty');
    const chat = await get(token, `/chat/${c}`);
    expect(chat.messages[0]).toMatchObject({ content: 'so pretty', replyTo: { id: p.id, kind: 'POST', caption: 'Golden hour' } });
    const inbox = await get(token, '/chat');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ companion: { id: c }, unread: 0, lastMessage: { fromMe: false, content: 'haha thanks!' } });
  });

  it('plan a week: drafts from unused library items, hidden until approved', async () => {
    const { token } = await newUser();
    const c = await newCompanion();
    await follow(token, c);
    for (let i = 0; i < 3; i++) {
      const up = await http().post(`/admin/companions/${c}/media`).set(auth(admin)).field('caption', `photo ${i}`).attach('file', png, { filename: 'p.png', contentType: 'image/png' }).expect(201);
      await http().patch(`/admin/media/${up.body.data.id}`).set(auth(admin)).send({ isLive: true }).expect(200);
    }
    ai.answer = '1. "Sunday mood"\n2. Guess where\n3. New lipstick';
    expect((await http().post(`/admin/companions/${c}/plan-week`).set(auth(admin)).expect(201)).body.data).toEqual({ created: 3 });
    expect((await http().post(`/admin/companions/${c}/plan-week`).set(auth(admin)).expect(201)).body.data).toEqual({ created: 0 }); // nothing unused left
    const from = new Date().toISOString();
    const drafts = (await get(admin, `/admin/posts?from=${from}`)).filter((p: { companionId: string }) => p.companionId === c);
    expect(drafts.map((d: { caption: string }) => d.caption).sort()).toEqual(['Guess where', 'New lipstick', 'Sunday mood']);
    expect(drafts.every((d: { isApproved: boolean; visibility: string }) => !d.isApproved && d.visibility === 'PREMIUM')).toBe(true);
    expect(new Set(drafts.map((d: { publishAt: string }) => d.publishAt.slice(0, 10))).size).toBe(3);

    await http().patch(`/admin/posts/${drafts[0].id}`).set(auth(admin)).send({ publishAt: from }).expect(200);
    expect((await get(token, '/feed')).items).toEqual([]);
    await http().patch(`/admin/posts/${drafts[0].id}`).set(auth(admin)).send({ isApproved: true }).expect(200);
    expect((await get(token, '/feed')).items).toHaveLength(1);
    ai.answer = 'Chai without you is just hot water';
  }, 30_000);

  it('a companion writes first once a day, only after the last one was answered, and never when turned off', async () => {
    const first = ctx.app.get(FirstMessageService);
    await ctx.prisma.user.updateMany({ data: { allowPings: false } }); // only this test's users count
    const [u, off] = [await newUser(), await newUser()];
    const c = await newCompanion();
    await follow(u.token, c);
    await follow(off.token, c);
    await http().patch('/me').set(auth(off.token)).send({ allowPings: false }).expect(200);

    expect(await Promise.all([first.run(), first.run()]).then((n) => n[0] + n[1])).toBe(1);
    expect((await get(u.token, '/me')).unread).toBe(1);
    expect((await get(u.token, '/chat'))[0]).toMatchObject({ unread: 1, lastMessage: { fromMe: false, content: 'Chai without you is just hot water' } });
    expect((await get(off.token, '/me')).unread).toBe(0);

    // Not answered: nothing more, not even tomorrow.
    expect(await first.run(new Date(Date.now() + DAY))).toBe(0);
    await http().post(`/chat/${c}/read`).set(auth(u.token)).expect(200);
    expect((await get(u.token, '/me')).unread).toBe(0);
    await http().post(`/chat/${c}/messages`).set(auth(u.token)).send({ content: 'hi', clientMessageId: randomUUID() }).expect(200);
    expect(await first.run()).toBe(0); // same day
    expect(await first.run(new Date(Date.now() + DAY))).toBe(1);

    await http().patch('/admin/billing').set(auth(admin)).send({ companionsWriteFirst: false }).expect(200);
    await ctx.prisma.user.update({ where: { id: u.id }, data: { pingAnswered: true } });
    expect(await first.run(new Date(Date.now() + 2 * DAY))).toBe(0);
    await http().patch('/admin/billing').set(auth(admin)).send({ companionsWriteFirst: true }).expect(200);
  }, 30_000);

  it('reports: users can flag what they see, admins resolve it', async () => {
    const [u, stranger] = [await newUser(), await newUser()];
    const c = await newCompanion();
    const p = await post(c);
    await http().post(`/chat/${c}/messages`).set(auth(u.token)).send({ content: 'hi', clientMessageId: randomUUID() }).expect(200);
    const messageId = (await get(u.token, `/chat/${c}`)).messages.at(-1).id;
    await http().post('/reports').set(auth(stranger.token)).send({ companionId: c, messageId, reason: 'OTHER' }).expect(404); // not their chat
    await http().post('/reports').set(auth(u.token)).send({ companionId: c, reason: 'BORING' }).expect(422);
    await http().post('/reports').set(auth(u.token)).send({ companionId: c, postId: p.id, reason: 'REAL_PERSON', details: 'looks like someone' }).expect(201);
    await http().post('/reports').set(auth(u.token)).send({ companionId: c, messageId, reason: 'HARMFUL' }).expect(201);

    await http().get('/admin/reports').set(auth(u.token)).expect(403);
    const open = await get(admin, '/admin/reports');
    expect(open).toHaveLength(2);
    expect(open[0]).toMatchObject({ reason: 'REAL_PERSON', userEmail: u.email, companionName: 'Social Riya', text: 'hello' });
    await http().post(`/admin/reports/${open[0].id}/resolve`).set(auth(admin)).expect(200);
    expect(await get(admin, '/admin/reports')).toHaveLength(1);
  });
});
