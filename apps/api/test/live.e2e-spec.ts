import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AiService, type ChatMessage, type StreamOptions } from '../src/ai/ai.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

class FakeAi {
  configured = true;
  calls: ChatMessage[][] = [];
  assertConfigured() {}
  async complete(messages: ChatMessage[], opts: StreamOptions = {}) {
    this.calls.push(messages);
    opts.onUsage?.({ model: 'm', promptTokens: 100, completionTokens: 20, costUsd: 0.01 });
    return 'Aanya: Hi Raj, kaise ho?\nsecond line';
  }
}

type Data = Record<string, unknown>;

/** Reads the event stream of a room like the browser does. */
class Watcher {
  events: { event: string; data: Data }[] = [];
  private readonly abort = new AbortController();

  static async open(url: string, cookie: string) {
    const w = new Watcher();
    const res = await fetch(url, { headers: { Cookie: cookie }, signal: w.abort.signal });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    void w.read(res).catch(() => undefined);
    return w;
  }

  private async read(res: Response) {
    let buffer = '';
    const decoder = new TextDecoder();
    const reader = res.body!.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      buffer += decoder.decode(r.value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop()!;
      for (const p of parts) {
        const m = /^event: (\w+)\ndata: (.*)$/s.exec(p);
        if (m) this.events.push({ event: m[1], data: JSON.parse(m[2]) as Data });
      }
    }
  }

  async next(event: string, match: (d: Data) => boolean = () => true) {
    for (let i = 0; i < 500; i++) {
      const found = this.events.find((e) => e.event === event && match(e.data));
      if (found) return found.data;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`no ${event}: ${JSON.stringify(this.events)}`);
  }

  close() {
    this.abort.abort();
  }
}

describe('Live rooms', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let admin: string;
  let room: string;
  let aanya: string;
  let base: string;
  const ai = new FakeAi();
  const http = () => request(ctx.app.getHttpServer());
  const get = async (path: string, cookie: string, status = 200) => (await http().get(path).set({ Cookie: cookie }).expect(status)).body;
  const post = async (path: string, cookie: string, body: object = {}, status = 200) => (await http().post(path).set({ Cookie: cookie }).send(body).expect(status)).body;
  const patch = async (path: string, cookie: string, body: object, status = 200) => (await http().patch(path).set({ Cookie: cookie }).send(body).expect(status)).body;
  const say = (cookie: string, content: string, status = 201) => post(`/live/${room}/messages`, cookie, { content }, status);
  const watch = (cookie: string) => Watcher.open(`${base}/live/${room}/events`, cookie);

  async function newUser(member = true, nickname?: string) {
    const id = randomUUID();
    const email = `${id}@test.pampr`;
    const cookie = await signToken(id, email);
    await post('/me/confirm-age', cookie);
    if (member) await post('/admin/subscriptions/grant', admin, { email, planCode: 'd7' }, 201);
    if (nickname) await patch('/me', cookie, { nickname });
    return { id, email, cookie };
  }
  const file = async () => (await ctx.prisma.mediaFile.create({ data: { type: 'VIDEO', path: `files/${randomUUID()}.mp4`, readyAt: new Date() } })).id;

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(AiService).useValue(ai));
    await ctx.app.listen(0);
    base = `http://127.0.0.1:${(ctx.app.getHttpServer().address() as AddressInfo).port}`;
    admin = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await post('/me/confirm-age', admin);
    aanya = (
      await ctx.prisma.companion.create({
        data: {
          name: 'Aanya',
          age: 24,
          gender: 'Female',
          city: 'Delhi',
          languages: ['Hindi'],
          tags: [],
          bio: 'Hi',
          systemPrompt: 'You are Aanya.',
          welcomeMessage: 'hey',
          icebreakers: ['a', 'b', 'c'],
          profilePhotoUrl: '',
          coverPhotoUrl: '',
        },
      })
    ).id;
    room = (await post('/admin/live', admin, { companionId: aanya, fileId: await file(), title: 'Late night' }, 201)).data.id;
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  it('is there only while it is on', async () => {
    const user = await newUser(false);
    expect((await get('/live', user.cookie)).data).toHaveLength(0);
    expect((await get(`/live/${room}`, user.cookie, 404)).error.code).toBe('ROOM_CLOSED');
    await patch(`/admin/live/${room}`, admin, { fromMinute: 60 }, 422); // both hours or none
    await patch(`/admin/live/${room}`, admin, { isOn: true });
    expect((await get('/live', user.cookie)).data[0]).toMatchObject({ id: room, title: 'Late night', viewers: 0 });
    expect((await http().get(`/companions/${aanya}`).expect(200)).body.data.offers.live).toBe(room);
    await post('/admin/live', admin, { companionId: aanya, fileId: await file(), title: 'Second' }, 409);
  });

  it('everyone can watch and react; writing needs Premium and a nickname', async () => {
    const free = await newUser(false);
    const watching = await watch(free.cookie);
    await watching.next('viewers', (d) => d.viewers === 1);
    await post(`/live/${room}/react`, free.cookie, { emoji: '🔥' });
    expect(await watching.next('react')).toEqual({ emoji: '🔥' });
    await post(`/live/${room}/react`, free.cookie, { emoji: 'x' }, 422);
    expect((await say(free.cookie, 'hi', 402)).error.code).toBe('PREMIUM_REQUIRED');

    const member = await newUser();
    expect((await say(member.cookie, 'hi', 409)).error.code).toBe('NICKNAME_REQUIRED');
    for (const nickname of ['aanya', 'Pampr admin', 'a@b.co']) await patch('/me', member.cookie, { nickname }, 422);
    await patch('/me', member.cookie, { nickname: 'Raj' });
    await say(member.cookie, 'namaste');
    const seen = await watching.next('message', (d) => d.content === 'namaste');
    expect(seen).toMatchObject({ name: 'Raj', mine: false, fromCompanion: false });
    expect(JSON.stringify(watching.events)).not.toContain('@test.pampr');
    watching.close();
  });

  it('counts people, not tabs', async () => {
    const [a, b] = [await newUser(false), await newUser(false)];
    const tabs = [await watch(a.cookie), await watch(a.cookie), await watch(b.cookie)];
    await tabs[0].next('viewers', (d) => d.viewers === 2);
    expect((await get(`/live/${room}`, a.cookie)).data.viewers).toBe(2);
    for (const t of tabs) t.close();
  });

  it('keeps out contact details and floods', async () => {
    const user = await newUser(true, 'Dev');
    expect((await say(user.cookie, 'whatsapp 98765 43210', 422)).error.code).toBe('CONTACT_NOT_ALLOWED');
    for (let i = 0; i < 4; i++) await say(user.cookie, `line ${i}`);
    expect((await say(user.cookie, 'one more', 429)).error.code).toBe('SLOW_DOWN');
  });

  it('the companion answers when asked, from the live budget', async () => {
    const user = await newUser(true, 'Raj');
    const watching = await watch(user.cookie);
    await say(user.cookie, 'Aanya kaisi ho?');
    await vi.waitFor(() => expect(ai.calls.some((c) => c[1].content.includes('Raj: Aanya kaisi ho?'))).toBe(true), { timeout: 15_000 });
    const answer = await watching.next('message', (d) => d.fromCompanion === true);
    expect(answer).toMatchObject({ name: 'Aanya', content: 'Hi Raj, kaise ho?', mine: false });
    const prompt = ai.calls.at(-1)!;
    expect(prompt[0].content).toContain('the video is recorded');
    expect(JSON.stringify(prompt)).not.toContain(user.email);
    expect(await ctx.prisma.aiCost.count({ where: { kind: 'LIVE', paidBy: 'LIVE' } })).toBeGreaterThan(0);
    watching.close();
  });

  it('stays quiet once the budget is used, but still answers someone in crisis', async () => {
    await patch('/admin/costs/settings', admin, { liveDailyBudgetInr: 0 });
    const user = await newUser(true, 'Amit');
    const watching = await watch(user.cookie);
    const before = ai.calls.length;
    await say(user.cookie, 'I want to die');
    await watching.next('message', (d) => d.fromCompanion === true);
    expect(ai.calls).toHaveLength(before + 1);
    expect(ai.calls.at(-1)![0].content).toContain('14416');
    watching.close();
    await patch('/admin/costs/settings', admin, { liveDailyBudgetInr: 50 });
  });

  it('a reported message can be taken down and its writer muted', async () => {
    const [writer, reader] = [await newUser(true, 'Loud'), await newUser(false)];
    const watching = await watch(reader.cookie);
    const { data: bad } = await say(writer.cookie, 'something rude');
    await post('/reports', reader.cookie, { companionId: aanya, liveMessageId: bad.id, reason: 'HARMFUL' }, 201);
    const [report] = (await get('/admin/reports', admin)).data;
    expect(report).toMatchObject({ text: 'something rude', liveMessageId: bad.id });

    await http().delete(`/admin/live-messages/${bad.id}`).set({ Cookie: admin }).expect(200);
    expect(await watching.next('gone')).toEqual({ id: bad.id });
    expect((await get(`/live/${room}`, reader.cookie)).data.messages.some((m: { id: string }) => m.id === bad.id)).toBe(false);
    await post(`/admin/live-messages/${bad.id}/mute`, admin, { hours: 24 });
    expect((await say(writer.cookie, 'again', 403)).error.code).toBe('MUTED');
    const row = (await get(`/admin/live/${room}/messages`, admin)).data.find((m: { id: string }) => m.id === bad.id);
    expect(row).toMatchObject({ deleted: true, userEmail: writer.email, mutedUntil: expect.any(String) });
    await post(`/admin/live-messages/${bad.id}/mute`, admin, { hours: 0 });
    await say(writer.cookie, 'sorry');
    watching.close();
  });

  it('switching it off tells everyone in it', async () => {
    const user = await newUser(false);
    const watching = await watch(user.cookie);
    await watching.next('viewers');
    await patch(`/admin/live/${room}`, admin, { isOn: false });
    await watching.next('closed');
    expect((await get(`/live/${room}`, user.cookie, 404)).error.code).toBe('ROOM_CLOSED');
  });
});
