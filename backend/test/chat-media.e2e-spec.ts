import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AiService, type ChatMessage } from '../src/ai/ai.service.js';
import { WalletService } from '../src/wallet/wallet.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

/** LLM stand-in that records the model it was asked for. */
class FakeAi {
  configured = true;
  envModel = 'test/model';
  envSummaryModel = undefined;
  calls: { messages: ChatMessage[]; model?: string }[] = [];
  reply: string[] = ['Ye lo ', 'sirf tumhare liye 😘 ', '[[SEND:', 'm1]]'];
  assertConfigured() {}
  async *stream(messages: ChatMessage[], opts: { model?: string; signal?: AbortSignal } = {}) {
    this.calls.push({ messages, model: opts.model });
    for (const t of this.reply) yield t;
  }
  async complete() {
    return '- likes photos';
  }
}

const companionBody = {
  name: 'Media Riya',
  age: 25,
  gender: 'Female',
  city: 'Delhi',
  languages: ['Hinglish'],
  tags: [],
  bio: 'bio',
  systemPrompt: 'persona',
  welcomeMessage: 'Hey!',
  icebreakers: ['a', 'b', 'c'],
};

function parseSse(text: string) {
  return text
    .split('\n\n')
    .filter((b) => b.trim())
    .map((block) => ({
      event: /^event: (.*)$/m.exec(block)?.[1] ?? 'message',
      data: JSON.parse(/^data: (.*)$/m.exec(block)?.[1] ?? '{}') as Record<string, any>,
    }));
}

describe('Chat media + model selection', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let wallet: WalletService;
  const ai = new FakeAi();
  let companionId: string;
  let adminToken: string;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function newUser(credits = 0) {
    const id = randomUUID();
    const email = `${id}@test.pampr`;
    const token = await signToken(id, email);
    await http().get('/me').set(auth(token)).expect(200);
    await http().post('/me/confirm-age').set(auth(token)).expect(200);
    if (credits) await wallet.credit({ userId: id, amount: credits, type: 'ADMIN_ADJUST', idempotencyKey: `seed:${id}` });
    return { id, email, token };
  }

  async function send(token: string, content = 'ek photo bhejo na') {
    const res = await http()
      .post(`/chat/${companionId}/messages`)
      .set(auth(token))
      .send({ content, clientMessageId: randomUUID() })
      .buffer(true)
      .parse((r, cb) => {
        let d = '';
        r.on('data', (c: Buffer) => (d += c.toString()));
        r.on('end', () => cb(null, d));
      })
      .expect(200);
    return parseSse(res.body as string);
  }

  async function addMedia(caption: string, opts: { isLive?: boolean; type?: 'IMAGE' | 'VIDEO'; unlockPrice?: number } = {}) {
    return ctx.prisma.companionMedia.create({
      data: {
        companionId,
        type: opts.type ?? 'IMAGE',
        source: 'UPLOAD',
        status: 'READY',
        caption,
        tags: [],
        unlockPrice: opts.unlockPrice ?? 5,
        privatePath: `companions/${companionId}/media/${randomUUID()}.webp`,
        previewUrl: 'https://fake.storage/preview.webp',
        isLive: opts.isLive ?? true,
      },
    });
  }

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(AiService).useValue(ai));
    wallet = ctx.app.get(WalletService);
    adminToken = await signToken(randomUUID(), TEST_ADMIN_EMAIL);
    await http().get('/me').set(auth(adminToken)).expect(200);
    companionId = (await http().post('/admin/companions').set(auth(adminToken)).send(companionBody).expect(201)).body.data.id;
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  // Each test gets a clean library so the catalog is predictable.
  beforeEach(async () => {
    await ctx.prisma.companionMedia.updateMany({ where: { companionId }, data: { isLive: false } });
    ai.reply = ['Ye lo ', 'sirf tumhare liye 😘 ', '[[SEND:', 'm1]]'];
  });

  it('model: companion override > admin default > env fallback', async () => {
    const { token } = await newUser(10);
    ai.reply = ['ok'];
    await send(token, 'hi');
    expect(ai.calls.at(-1)!.model).toBeUndefined(); // AiService falls back to env LLM_MODEL

    const s = await http().patch('/admin/ai/settings').set(auth(adminToken)).send({ chatModel: 'TEE/llama3-3-70b' }).expect(200);
    expect(s.body.data).toMatchObject({ chatModel: 'TEE/llama3-3-70b', envChatModel: 'test/model' });
    await send(token, 'hi');
    expect(ai.calls.at(-1)!.model).toBe('TEE/llama3-3-70b');

    await http().patch(`/admin/companions/${companionId}`).set(auth(adminToken)).send({ llmModel: 'some/uncensored-model' }).expect(200);
    await send(token, 'hi');
    expect(ai.calls.at(-1)!.model).toBe('some/uncensored-model');

    await http().patch(`/admin/companions/${companionId}`).set(auth(adminToken)).send({ llmModel: '' }).expect(200);
    await http().patch('/admin/ai/settings').set(auth(adminToken)).send({ chatModel: '' }).expect(200);
    await send(token, 'hi');
    expect(ai.calls.at(-1)!.model).toBeUndefined();
  }, 90_000);

  it('companion sends a live library item: tag never reaches the user, done carries a locked media view', async () => {
    const { token } = await newUser(10);
    const item = await addMedia('mirror selfie in a red saree');
    await addMedia('draft, not reviewed', { isLive: false });

    const events = await send(token);
    const sys = ai.calls.at(-1)!.messages[0].content;
    expect(sys).toContain('m1: mirror selfie in a red saree (photo)');
    expect(sys).not.toContain('draft, not reviewed');

    const tokens = events.filter((e) => e.event === 'token').map((e) => e.data.t).join('');
    expect(tokens).not.toContain('[[');
    expect(tokens).not.toContain('SEND');
    const done = events.at(-1)!;
    expect(done.event).toBe('done');
    expect(done.data.message.content).toBe('Ye lo sirf tumhare liye 😘');
    expect(done.data.message.media).toMatchObject({ id: item.id, type: 'IMAGE', unlocked: false, unlockPrice: 5, previewUrl: expect.any(String) });
    expect(JSON.stringify(done.data)).not.toContain('privatePath');

    // History shows it; the LLM remembers what it sent; an already-sent item isn't offered again.
    const hist = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(hist.body.data.messages.at(-1).media.id).toBe(item.id);
    expect(hist.body.data.mediaAllowance).toBeNull();
    ai.reply = ['aur kya? ', '[[SEND:m1]]'];
    const again = await send(token);
    expect(ai.calls.at(-1)!.messages.map((m) => m.content).join('\n')).toContain('[sent a photo: mirror selfie in a red saree]');
    expect(again.at(-1)!.data.message.media).toBeNull(); // nothing unsent left → tag ignored
  });

  it('no catalog unless the user asks or enough replies have passed', async () => {
    const { token } = await newUser(10);
    await addMedia('beach photo');
    ai.reply = ['hello ', '[[SEND:m1]]'];
    const events = await send(token, 'kaise ho?');
    expect(ai.calls.at(-1)!.messages[0].content).not.toContain('Photos and videos you can send');
    expect(events.at(-1)!.data.message.media).toBeNull();
    expect(events.at(-1)!.data.message.content).toBe('hello');
  });

  it('free user: unlock costs credits once; repeat unlock is free; URL needs an unlock', async () => {
    const { id, token } = await newUser(20);
    const item = await addMedia('gym selfie', { unlockPrice: 7 });
    await send(token); // 1 credit for the message
    expect(await wallet.getBalance(id)).toBe(19);

    await http().get(`/chat/media/${item.id}/url`).set(auth(token)).expect(404);
    const u1 = await http().post(`/chat/media/${item.id}/unlock`).set(auth(token)).expect(200);
    expect(u1.body.data).toMatchObject({ charged: 7, balance: 12, allowance: null, media: { id: item.id, unlocked: true } });
    expect(u1.body.data.url).toContain(item.privatePath);
    const u2 = await http().post(`/chat/media/${item.id}/unlock`).set(auth(token)).expect(200);
    expect(u2.body.data).toMatchObject({ charged: 0, balance: 12 });
    await http().get(`/chat/media/${item.id}/url`).set(auth(token)).expect(200);

    const ledger = await ctx.prisma.creditLedger.findMany({ where: { userId: id, type: 'CHAT_MEDIA_UNLOCK' } });
    expect(ledger.map((l) => l.amount)).toEqual([-7]);
    const hist = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(hist.body.data.messages.at(-1).media.unlocked).toBe(true);
  });

  it('not enough credits → 402; media never sent to this user → 404', async () => {
    const { token } = await newUser(1);
    const item = await addMedia('saree photo', { unlockPrice: 5 });
    await send(token); // spends the only credit
    await http().post(`/chat/media/${item.id}/unlock`).set(auth(token)).expect(402);

    const other = await newUser(50);
    await http().post(`/chat/media/${item.id}/unlock`).set(auth(other.token)).expect(404);
    const unsent = await addMedia('never sent', { isLive: false });
    await http().post(`/chat/media/${unsent.id}/unlock`).set(auth(other.token)).expect(404);
  });

  it('Premium: monthly allowance first, then credits', async () => {
    const { id, email, token } = await newUser(30);
    await http().post('/admin/subscriptions/grant').set(auth(adminToken)).send({ email, planCode: 'm1' }).expect(201);
    await http().patch('/admin/billing/media').set(auth(adminToken)).send({ premiumMonthlyMedia: 1 }).expect(200);
    const before = await wallet.getBalance(id); // includes the Premium monthly credit grant

    const a = await addMedia('photo A', { unlockPrice: 5 });
    await send(token);
    const b = await addMedia('video B', { type: 'VIDEO', unlockPrice: 15 });
    await send(token, 'ek video bhejo');
    const me = await http().get('/me').set(auth(token)).expect(200);
    expect(me.body.data.mediaAllowance).toEqual({ limit: 1, used: 0, remaining: 1 });

    const ua = await http().post(`/chat/media/${a.id}/unlock`).set(auth(token)).expect(200);
    expect(ua.body.data).toMatchObject({ charged: 0, allowance: { limit: 1, used: 1, remaining: 0 } });
    expect(await wallet.getBalance(id)).toBe(before); // Premium chat is free, allowance unlock is free

    const ub = await http().post(`/chat/media/${b.id}/unlock`).set(auth(token)).expect(200);
    expect(ub.body.data).toMatchObject({ charged: 15, balance: before - 15, expiresIn: 900 });
    const rows = await ctx.prisma.chatMediaUnlock.findMany({ where: { userId: id }, orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => r.paidWith)).toEqual(['ALLOWANCE', 'CREDITS']);
  }, 90_000);

  it('admin: library items need a caption and READY status to go live; paid items are archived, not deleted', async () => {
    const draft = await addMedia('', { isLive: false });
    await http().patch(`/admin/media/${draft.id}`).set(auth(adminToken)).send({ isLive: true }).expect(422);
    const ok = await http().patch(`/admin/media/${draft.id}`).set(auth(adminToken)).send({ isLive: true, caption: 'sunset selfie' }).expect(200);
    expect(ok.body.data).toMatchObject({ isLive: true, caption: 'sunset selfie', status: 'READY' });

    const gen = await ctx.prisma.companionMedia.create({
      data: { companionId, type: 'VIDEO', source: 'GENERATED', status: 'GENERATING', caption: 'x', tags: [], unlockPrice: 15 },
    });
    await http().patch(`/admin/media/${gen.id}`).set(auth(adminToken)).send({ isLive: true }).expect(422);

    const list = await http().get(`/admin/companions/${companionId}/media`).set(auth(adminToken)).expect(200);
    expect(list.body.data.length).toBeGreaterThan(0);

    await ctx.prisma.companionMedia.updateMany({ where: { companionId }, data: { isLive: false } });
    const { token } = await newUser(20);
    const paid = await addMedia('paid one');
    await send(token);
    await http().post(`/chat/media/${paid.id}/unlock`).set(auth(token)).expect(200);
    const del = await http().delete(`/admin/media/${paid.id}`).set(auth(adminToken)).expect(200);
    expect(del.body.data).toEqual({ deleted: false, archived: true });
    await http().get(`/chat/media/${paid.id}/url`).set(auth(token)).expect(200); // buyer keeps access

    const del2 = await http().delete(`/admin/media/${gen.id}`).set(auth(adminToken)).expect(200);
    expect(del2.body.data).toEqual({ deleted: true, archived: false });
  });

  it('generation prompts that mention minors are rejected before any provider call', async () => {
    const src = await addMedia('source', { isLive: false });
    await http()
      .post(`/admin/companions/${companionId}/media/generate-image`)
      .set(auth(adminToken))
      .send({ prompt: 'a teen girl in a school uniform' })
      .expect(422)
      .expect((r) => expect(r.body.error.code).toBe('PROMPT_REJECTED'));
    await http()
      .post(`/admin/companions/${companionId}/media/generate-video`)
      .set(auth(adminToken))
      .send({ sourceMediaId: src.id, prompt: 'make her look underage' })
      .expect(422);
  });

  it('non-admins cannot reach the media library or AI settings', async () => {
    const { token } = await newUser();
    await http().get(`/admin/companions/${companionId}/media`).set(auth(token)).expect(403);
    await http().get('/admin/ai/settings').set(auth(token)).expect(403);
  });
});
