import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { AiService, AiUnavailableError, type ChatMessage } from '../src/ai/ai.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

/** Controllable stand-in for the LLM. */
class FakeAi {
  configured = true;
  calls: ChatMessage[][] = [];
  mode: 'ok' | 'fail' | 'empty' | 'slow' = 'ok';
  reply = ['Haan ', 'bilkul, ', 'chai pe ', 'chalte hain!'];
  assertConfigured() {}
  get summaryModel() {
    return 'test/summary';
  }
  async *stream(messages: ChatMessage[], opts: { signal?: AbortSignal } = {}) {
    this.calls.push(messages);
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

describe('Chat: streaming replies, 1 credit after success', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let wallet: WalletService;
  const ai = new FakeAi();
  let companionId: string;
  let baseUrl: string;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function newUser(credits = 0, ageConfirmed = true) {
    const id = randomUUID();
    const token = await signToken(id, `${id}@test.pampr`);
    await http().get('/me').set(auth(token)).expect(200);
    if (ageConfirmed) await http().post('/me/confirm-age').set(auth(token)).expect(200);
    if (credits) await wallet.credit({ userId: id, amount: credits, type: 'ADMIN_ADJUST', idempotencyKey: `seed:${id}` });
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
    wallet = ctx.app.get(WalletService);
    const adminToken = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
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

  it('streams typing → tokens → done, charges exactly 1 credit and saves both messages', async () => {
    const { id, token } = await newUser(3);
    const res = await send(token).expect(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    const events = parseSse(res.body as string);
    expect(events[0].event).toBe('typing');
    expect(events.filter((e) => e.event === 'token').map((e) => e.data.t).join('')).toBe(ai.reply.join(''));
    const done = events.at(-1)!;
    expect(done.event).toBe('done');
    expect(done.data).toMatchObject({ balance: 2, charged: 1 });
    expect(await wallet.getBalance(id)).toBe(2);
    expect(await messageCount(id)).toBe(2);
    const ledger = await ctx.prisma.creditLedger.findMany({ where: { userId: id, type: 'MESSAGE_SPEND' } });
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(-1);

    const hist = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(hist.body.data.messages.map((m: { role: string }) => m.role)).toEqual(['USER', 'COMPANION']);
    expect(hist.body.data.companion.welcomeMessage).toBe(companionBody.welcomeMessage);
    expect(hist.body.data.balance).toBe(2);
  });

  it('sends the persona, welcome message and history to the LLM, but never leaks the prompt to clients', async () => {
    const { token } = await newUser(5);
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

  it('adds crisis guidance when the user sounds at risk', async () => {
    const { token } = await newUser(2);
    await send(token, 'yaar main marna chahta hoon').expect(200);
    expect(ai.calls.at(-1)![0].content).toContain('Tele-MANAS');
  });

  it('LLM failure: error event, no charge, nothing saved', async () => {
    const { id, token } = await newUser(3);
    ai.mode = 'fail';
    const events = parseSse((await send(token).expect(200)).body as string);
    expect(events.at(-1)).toMatchObject({ event: 'error', data: { code: 'AI_UNAVAILABLE' } });
    ai.mode = 'empty';
    const events2 = parseSse((await send(token).expect(200)).body as string);
    expect(events2.at(-1)).toMatchObject({ event: 'error', data: { code: 'AI_UNAVAILABLE' } });
    expect(await wallet.getBalance(id)).toBe(3);
    expect(await messageCount(id)).toBe(0);
  });

  it('0 credits → 402 JSON before any streaming (opens the purchase modal)', async () => {
    const { token } = await newUser(0);
    const res = await http().post(`/chat/${companionId}/messages`).set(auth(token)).send({ content: 'hi', clientMessageId: randomUUID() }).expect(402);
    expect(res.body.error.code).toBe('INSUFFICIENT_CREDITS');
  });

  it('requires 18+ confirmation and validates input', async () => {
    const { token } = await newUser(3, false);
    const res = await http().post(`/chat/${companionId}/messages`).set(auth(token)).send({ content: 'hi', clientMessageId: randomUUID() }).expect(403);
    expect(res.body.error.code).toBe('AGE_CONFIRMATION_REQUIRED');
    const ok = await newUser(3);
    await http().post(`/chat/${companionId}/messages`).set(auth(ok.token)).send({ content: '   ', clientMessageId: randomUUID() }).expect(422);
    await http().post(`/chat/${companionId}/messages`).set(auth(ok.token)).send({ content: 'x'.repeat(1001), clientMessageId: randomUUID() }).expect(422);
  });

  it('a retried clientMessageId is never charged twice', async () => {
    const { id, token } = await newUser(5);
    const cid = randomUUID();
    await send(token, 'hi', cid).expect(200);
    const res = await http().post(`/chat/${companionId}/messages`).set(auth(token)).send({ content: 'hi', clientMessageId: cid }).expect(409);
    expect(res.body.error.code).toBe('DUPLICATE_MESSAGE');
    expect(await wallet.getBalance(id)).toBe(4);
  });

  it('one message in flight per user: a parallel send gets 409 BUSY', async () => {
    const { id, token } = await newUser(5);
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
    expect(await wallet.getBalance(id)).toBe(4);
  });

  it('client disconnect mid-stream: no charge, nothing saved, lock released', async () => {
    const { id, token } = await newUser(3);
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
    expect(await wallet.getBalance(id)).toBe(3);
    expect(await messageCount(id)).toBe(0);
    ai.mode = 'ok';
    await send(token).expect(200); // lock was released
    expect(await wallet.getBalance(id)).toBe(2);
  });

  it('GET /chat for a new user has no messages and does not create a session', async () => {
    const { id, token } = await newUser(0);
    const res = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(res.body.data.messages).toEqual([]);
    expect(res.body.data.companion.icebreakers).toHaveLength(3);
    expect(await ctx.prisma.chatSession.count({ where: { userId: id } })).toBe(0);
  });
});
