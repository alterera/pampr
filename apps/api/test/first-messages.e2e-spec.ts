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

describe('First visit, first messages, reports', () => {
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
  const get = async (token: string, path: string) => (await http().get(path).set(auth(token)).expect(200)).body.data;

  const say = (token: string, id: string, content = 'hi') => http().post(`/chat/${id}/messages`).set(auth(token)).send({ content, clientMessageId: randomUUID() }).expect(200);

  /** A live library item; on the profile when asked. */
  async function addPhoto(companionId: string, onProfile = false) {
    const { id } = (
      await http().post(`/admin/companions/${companionId}/media`).set(auth(admin)).field('caption', 'mirror selfie').attach('file', png, { filename: 'p.png', contentType: 'image/png' }).expect(201)
    ).body.data as { id: string };
    await http().patch(`/admin/media/${id}`).set(auth(admin)).send({ isLive: true, onProfile }).expect(200);
    return id;
  }

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(AiService).useValue(ai));
    admin = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    png = await sharp({ create: { width: 60, height: 80, channels: 3, background: '#e91e63' } })
      .png()
      .toBuffer();
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  it('first visit: /me says nothing picked yet; the choice is saved', async () => {
    const { token } = await newUser();
    expect(await get(token, '/me')).toMatchObject({ interestedIn: null, allowPings: true, unread: 0 });
    await http().patch('/me').set(auth(token)).send({ interestedIn: 'CATS' }).expect(422);
    expect((await http().patch('/me').set(auth(token)).send({ interestedIn: 'WOMEN', allowPings: false }).expect(200)).body.data).toMatchObject({ interestedIn: 'WOMEN', allowPings: false });
  });

  it('a companion writes first once a day, only after the last one was answered, and never when turned off', async () => {
    const first = ctx.app.get(FirstMessageService);
    await ctx.prisma.user.updateMany({ data: { allowPings: false } }); // only this test's users count
    const [u, off] = [await newUser(), await newUser()];
    const c = await newCompanion();
    await say(u.token, c);
    await say(off.token, c);
    const quiet = await newUser(); // never chatted, so nobody writes to them
    await http().patch('/me').set(auth(off.token)).send({ allowPings: false }).expect(200);

    expect(await first.run()).toBe(0); // they were here a minute ago
    const tonight = new Date(Date.now() + 3 * 3_600_000);
    expect(await Promise.all([first.run(tonight), first.run(tonight)]).then((n) => n[0] + n[1])).toBe(1);
    expect((await get(u.token, '/me')).unread).toBe(1);
    expect((await get(u.token, '/chat'))[0]).toMatchObject({ unread: 1, lastMessage: { fromMe: false, content: 'Chai without you is just hot water' } });
    expect((await get(off.token, '/me')).unread).toBe(0);
    expect((await get(quiet.token, '/me')).unread).toBe(0);

    // Not answered: nothing more, not even tomorrow.
    expect(await first.run(new Date(tonight.getTime() + DAY))).toBe(0);
    await http().post(`/chat/${c}/read`).set(auth(u.token)).expect(200);
    expect((await get(u.token, '/me')).unread).toBe(0);
    await http().post(`/chat/${c}/messages`).set(auth(u.token)).send({ content: 'hi', clientMessageId: randomUUID() }).expect(200);
    expect(await first.run(tonight)).toBe(0); // same day
    expect(await first.run(new Date(tonight.getTime() + DAY))).toBe(1);

    await http().patch('/admin/billing').set(auth(admin)).send({ companionsWriteFirst: false }).expect(200);
    await ctx.prisma.user.update({ where: { id: u.id }, data: { pingAnswered: true } });
    expect(await first.run(new Date(tonight.getTime() + 2 * DAY))).toBe(0);
    await http().patch('/admin/billing').set(auth(admin)).send({ companionsWriteFirst: true }).expect(200);
  }, 30_000);

  it('reports: users can flag what they see, admins resolve it', async () => {
    const [u, stranger] = [await newUser(), await newUser()];
    const c = await newCompanion();
    const [onProfile, inChat] = [await addPhoto(c, true), await addPhoto(c)];
    await http().post(`/chat/${c}/messages`).set(auth(u.token)).send({ content: 'hi', clientMessageId: randomUUID() }).expect(200);
    const messageId = (await get(u.token, `/chat/${c}`)).messages.at(-1).id;
    await http().post('/reports').set(auth(stranger.token)).send({ companionId: c, messageId, reason: 'OTHER' }).expect(404); // not their chat
    await http().post('/reports').set(auth(u.token)).send({ companionId: c, reason: 'BORING' }).expect(422);
    await http().post('/reports').set(auth(u.token)).send({ companionId: c, mediaId: inChat, reason: 'OTHER' }).expect(404); // never sent to them
    await http().post('/reports').set(auth(u.token)).send({ companionId: c, mediaId: onProfile, reason: 'REAL_PERSON', details: 'looks like someone' }).expect(201);
    await http().post('/reports').set(auth(u.token)).send({ companionId: c, messageId, reason: 'HARMFUL' }).expect(201);

    await http().get('/admin/reports').set(auth(u.token)).expect(403);
    const open = await get(admin, '/admin/reports');
    expect(open).toHaveLength(2);
    expect(open[0]).toMatchObject({ reason: 'REAL_PERSON', userEmail: u.email, companionName: 'Social Riya', text: 'mirror selfie', media: { type: 'IMAGE', url: expect.any(String) } });
    await http().post(`/admin/reports/${open[0].id}/resolve`).set(auth(admin)).expect(200);
    expect(await get(admin, '/admin/reports')).toHaveLength(1);
  });
});
