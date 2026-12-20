import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { AiService, AiUnavailableError, type ChatMessage } from '../src/ai/ai.service.js';
import { startOfIstDay } from '../src/subscriptions/entitlements.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

/** Controllable stand-in for the LLM. */
class FakeAi {
  configured = true;
  calls: ChatMessage[][] = [];
  models: (string | undefined)[] = [];
  /** These models answer with an error. */
  broken: string[] = [];
  mode: 'ok' | 'fail' | 'empty' | 'slow' = 'ok';
  reply = ['Haan ', 'bilkul, ', 'chai pe ', 'chalte hain!'];
  assertConfigured() {}
  get summaryModel() {
    return 'test/summary';
  }
  async *stream(messages: ChatMessage[], opts: { signal?: AbortSignal; model?: string } = {}) {
    this.calls.push(messages);
    this.models.push(opts.model);
    if (opts.model && this.broken.includes(opts.model)) throw new AiUnavailableError('boom');
    if (this.mode === 'fail') throw new AiUnavailableError('boom');
    if (this.mode === 'empty') return;
    for (const t of this.reply) {
      if (this.mode === 'slow') await new Promise((r) => setTimeout(r, 300));
      if (opts.signal?.aborted) throw new Error('aborted');
      yield t;
    }
  }
  async complete() {
    return '- likes chai';
  }
}

const companionBody = {
  name: 'Chat Aanya',
  age: 24,
  gender: 'Female',
  city: 'Mumbai',
  languages: ['Hinglish'],
  tags: [],
  bio: 'bio',
  systemPrompt: 'TOP SECRET PERSONA PROMPT',
  welcomeMessage: 'Hiii! Kaise ho?',
  icebreakers: ['a', 'b', 'c'],
};

interface SseEvent {
  event: string;
  data: Record<string, unknown>;
}

function parseSse(text: string): SseEvent[] {
  return text
    .split('\n\n')
    .filter((b) => b.trim())
    .map((block) => {
      const event = /^event: (.*)$/m.exec(block)?.[1] ?? 'message';
      const data = /^data: (.*)$/m.exec(block)?.[1] ?? '{}';
      return { event, data: JSON.parse(data) as Record<string, unknown> };
    });
}

describe('Chat: streaming replies, daily limits', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const ai = new FakeAi();
  let companionId: string;
  let adminToken: string;
  let baseUrl: string;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Cookie: t });

  async function newUser(ageConfirmed = true) {
    const id = randomUUID();
    const token = await signToken(id, `${id}@test.pampr`);
    await http().get('/me').set(auth(token)).expect(200);
    if (ageConfirmed) await http().post('/me/confirm-age').set(auth(token)).expect(200);
    return { id, token };
  }

  function send(token: string, content = 'Chai peene chalein?', clientMessageId = randomUUID()) {
    return http()
      .post(`/chat/${companionId}/messages`)
      .set(auth(token))
      .send({ content, clientMessageId })
      .buffer(true)
      .parse((res, cb) => {
        let d = '';
        res.on('data', (c: Buffer) => (d += c.toString()));
        res.on('end', () => cb(null, d));
      });
  }

  async function messageCount(userId: string) {
    return ctx.prisma.message.count({ where: { session: { userId, companionId } } });
  }

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(AiService).useValue(ai));
    adminToken = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(adminToken)).expect(200);
    companionId = (await http().post('/admin/companions').set(auth(adminToken)).send(companionBody).expect(201)).body.data.id;

    const server = ctx.app.getHttpServer() as Server;
    await new Promise<void>((r) => server.listen(0, r));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);
  beforeEach(() => {
    ai.mode = 'ok';
  });

  it('streams typing → tokens → done, counts one message and saves both', async () => {
    const { id, token } = await newUser();
    const res = await send(token).expect(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    const events = parseSse(res.body as string);
    expect(events[0].event).toBe('typing');
    expect(events.filter((e) => e.event === 'token').map((e) => e.data.t).join('')).toBe(ai.reply.join(''));
    const done = events.at(-1)!;
    expect(done.event).toBe('done');
    expect(done.data).toMatchObject({ allowance: { limit: 40, used: 1, remaining: 39 } });
    expect(await messageCount(id)).toBe(2);

    const hist = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(hist.body.data.messages.map((m: { role: string }) => m.role)).toEqual(['USER', 'COMPANION']);
    expect(hist.body.data.companion.welcomeMessage).toBe(companionBody.welcomeMessage);
    expect(hist.body.data).toMatchObject({ allowance: { used: 1 }, freeMediaLeft: 1 });
  });

  it('sends the persona, welcome message and history to the LLM, but never leaks the prompt to clients', async () => {
    const { token } = await newUser();
    await send(token, 'first').expect(200);
    const res = await send(token, 'second').expect(200);
    const ctxMsgs = ai.calls.at(-1)!;
    expect(ctxMsgs[0].role).toBe('system');
    expect(ctxMsgs[0].content).toContain(companionBody.systemPrompt);
    expect(ctxMsgs.slice(1).map((m) => m.content)).toEqual([companionBody.welcomeMessage, 'first', ai.reply.join(''), 'second']);
    const hist = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(JSON.stringify(hist.body)).not.toContain('TOP SECRET');
    expect(res.body as string).not.toContain('TOP SECRET');
  });

  it('ends a rambling reply at a sentence, and free chats remember the basics', async () => {
    const { id, token } = await newUser();
    const normal = ai.reply;
    ai.reply = Array.from({ length: 60 }, () => 'Yeh ek kaafi lambi baat hai. ');
    const said = parseSse((await send(token, 'kaise ho').expect(200)).body as string).at(-1)!.data.message as { content: string };
    ai.reply = normal;
    expect(said.content).toMatch(/hai\.$/);
    expect(said.content.split(' ').length).toBeLessThan(30);

    for (let i = 0; i < 8; i++) await send(token, 'main Pune se hoon').expect(200);
    await expect.poll(async () => (await ctx.prisma.chatSession.findFirst({ where: { userId: id } }))?.basics).toBe('- likes chai');
    await send(token, 'aur batao').expect(200);
    expect(ai.calls.at(-1)![0].content).toContain('- likes chai');
  }, 30_000);

  it('adds crisis guidance when the user sounds at risk', async () => {
    const { token } = await newUser();
    await send(token, 'yaar main marna chahta hoon').expect(200);
    expect(ai.calls.at(-1)![0].content).toContain('Tele-MANAS');
  });

  it('answers someone at risk with the crisis model, and still answers when that one is down', async () => {
    const usual = 'z-ai/glm-5.3-flash-uncensored';
    const crisis = 'TEE/glm-5.3-uncensored';
    const { token } = await newUser();
    ai.models = [];
    await send(token, 'kya kar rahi ho').expect(200);
    await send(token, 'yaar main marna chahta hoon').expect(200);
    expect(ai.models).toEqual([usual, crisis]);

    ai.models = [];
    ai.broken = [crisis];
    const events = parseSse((await send(token, 'i want to die').expect(200)).body as string);
    ai.broken = [];
    expect(ai.models).toEqual([crisis, usual]);
    expect(events.at(-1)).toMatchObject({ event: 'done' });
  });

  it('LLM failure: error event, nothing saved or counted', async () => {
    const { id, token } = await newUser();
    ai.mode = 'fail';
    const events = parseSse((await send(token).expect(200)).body as string);
    expect(events.at(-1)).toMatchObject({ event: 'error', data: { code: 'AI_UNAVAILABLE' } });
    ai.mode = 'empty';
    const events2 = parseSse((await send(token).expect(200)).body as string);
    expect(events2.at(-1)).toMatchObject({ event: 'error', data: { code: 'AI_UNAVAILABLE' } });
    expect(await messageCount(id)).toBe(0);
  });

  /** Puts `n` sent messages in the user's chat at a given time, without calling the LLM. */
  async function seedMessages(userId: string, n: number, createdAt: Date) {
    const session = await ctx.prisma.chatSession.upsert({ where: { userId_companionId: { userId, companionId } }, create: { userId, companionId }, update: {} });
    await ctx.prisma.message.createMany({ data: Array.from({ length: n }, () => ({ sessionId: session.id, role: 'USER' as const, content: 'x', createdAt })) });
  }
  const post = (token: string) => http().post(`/chat/${companionId}/messages`).set(auth(token)).send({ content: 'hi', clientMessageId: randomUUID() });

  it('free limit: 40 messages on the first day, then 402 JSON before any streaming', async () => {
    const { id, token } = await newUser();
    await seedMessages(id, 39, new Date());
    const events = parseSse((await send(token).expect(200)).body as string);
    expect(events.at(-1)!.data).toMatchObject({ allowance: { limit: 40, used: 40, remaining: 0 } });
    expect((await post(token).expect(402)).body.error.code).toBe('PREMIUM_REQUIRED');
  });

  it('free limit: 10 a day after the first day, counted from midnight in India', async () => {
    const { id, token } = await newUser();
    await seedMessages(id, 40, new Date(startOfIstDay().getTime() - 1));
    const me = (await http().get('/me').set(auth(token)).expect(200)).body.data;
    expect(me.messages).toMatchObject({ limit: 10, used: 0, remaining: 10 });
    expect(new Date(me.messages.resetsAt).getTime()).toBe(startOfIstDay().getTime() + 86_400_000);
    await seedMessages(id, 10, startOfIstDay());
    await post(token).expect(402);
  });

  it('Premium: fair-use limit answers 429, not a Premium offer', async () => {
    const { id, token } = await newUser();
    await http().post('/admin/subscriptions/grant').set(auth(adminToken)).send({ email: `${id}@test.pampr`, planCode: 'd7' }).expect(201);
    await seedMessages(id, 40, new Date());
    await send(token).expect(200);
    await seedMessages(id, 259, new Date());
    expect((await post(token).expect(429)).body.error.code).toBe('FAIR_USE_LIMIT');
  });

  it('requires 18+ confirmation and validates input', async () => {
    const { token } = await newUser(false);
    const res = await http().post(`/chat/${companionId}/messages`).set(auth(token)).send({ content: 'hi', clientMessageId: randomUUID() }).expect(403);
    expect(res.body.error.code).toBe('AGE_CONFIRMATION_REQUIRED');
    const ok = await newUser();
    await http().post(`/chat/${companionId}/messages`).set(auth(ok.token)).send({ content: '   ', clientMessageId: randomUUID() }).expect(422);
    await http().post(`/chat/${companionId}/messages`).set(auth(ok.token)).send({ content: 'x'.repeat(1001), clientMessageId: randomUUID() }).expect(422);
  });

  it('a retried clientMessageId is never answered twice', async () => {
    const { id, token } = await newUser();
    const cid = randomUUID();
    await send(token, 'hi', cid).expect(200);
    const res = await http().post(`/chat/${companionId}/messages`).set(auth(token)).send({ content: 'hi', clientMessageId: cid }).expect(409);
    expect(res.body.error.code).toBe('DUPLICATE_MESSAGE');
    expect(await messageCount(id)).toBe(2);
  });

  it('one message in flight per user: a parallel send gets 409 BUSY', async () => {
    const { id, token } = await newUser();
    ai.mode = 'slow';
    const first = fetch(`${baseUrl}/chat/${companionId}/messages`, {
      method: 'POST',
      headers: { ...auth(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'one', clientMessageId: randomUUID() }),
    }).then((r) => r.text());
    await new Promise((r) => setTimeout(r, 150));
    const second = await http().post(`/chat/${companionId}/messages`).set(auth(token)).send({ content: 'two', clientMessageId: randomUUID() }).expect(409);
    expect(second.body.error.code).toBe('BUSY');
    expect(parseSse(await first).at(-1)!.event).toBe('done');
    expect(await messageCount(id)).toBe(2);
  });

  it('client disconnect mid-stream: nothing saved or counted, lock released', async () => {
    const { id, token } = await newUser();
    ai.mode = 'slow';
    const ac = new AbortController();
    const res = await fetch(`${baseUrl}/chat/${companionId}/messages`, {
      method: 'POST',
      headers: { ...auth(token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'bye', clientMessageId: randomUUID() }),
      signal: ac.signal,
    });
    const reader = res.body!.getReader();
    let seen = '';
    while (!seen.includes('event: token')) seen += new TextDecoder().decode((await reader.read()).value);
    ac.abort();
    await new Promise((r) => setTimeout(r, 1_500));
    expect(await messageCount(id)).toBe(0);
    ai.mode = 'ok';
    await send(token).expect(200); // lock was released
    expect(await messageCount(id)).toBe(2);
  });

  it('GET /chat for a new user has no messages and does not create a session', async () => {
    const { id, token } = await newUser();
    const res = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(res.body.data.messages).toEqual([]);
    expect(res.body.data.companion.icebreakers).toHaveLength(3);
    expect(await ctx.prisma.chatSession.count({ where: { userId: id } })).toBe(0);
  });

  it('pages back through a long chat without skipping or repeating messages, and only your own', async () => {
    const { id, token } = await newUser();
    const session = await ctx.prisma.chatSession.create({ data: { userId: id, companionId } });
    // Pairs share a timestamp, so the order has to fall back to the id.
    const at = (i: number) => new Date(Date.now() - (200 - Math.floor(i / 2)) * 1000);
    await ctx.prisma.message.createMany({ data: Array.from({ length: 120 }, (_, i) => ({ sessionId: session.id, role: 'USER' as const, content: `m${i}`, createdAt: at(i) })) });
    let page = (await http().get(`/chat/${companionId}`).set(auth(token)).expect(200)).body.data as { messages: { id: string }[]; hasMore: boolean };
    const firstId = page.messages[0].id;
    const ids = page.messages.map((m) => m.id);
    while (page.hasMore) {
      page = (await http().get(`/chat/${companionId}/earlier?before=${page.messages[0].id}`).set(auth(token)).expect(200)).body.data;
      ids.unshift(...page.messages.map((m) => m.id));
    }
    expect(new Set(ids).size).toBe(120);
    const other = await newUser();
    await http().get(`/chat/${companionId}/earlier?before=${firstId}`).set(auth(other.token)).expect(404);
  });
});
