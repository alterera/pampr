import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AiService, type ChatMessage } from '../src/ai/ai.service.js';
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

const persona = {
  core: 'CORE OF TARA',
  hidden: '',
  wants: '',
  life: '',
  loves: '',
  hates: '',
  speech: 'short',
  comfort: '',
  intimacy: '',
  never: '',
  address: 'tum',
  replyWords: 14,
  teasePhotos: true,
  dayMoods: [],
  examples: [{ user: 'hi', reply: 'Bas hi?' }],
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
  const ai = new FakeAi();
  let companionId: string;
  let adminToken: string;
  const http = () => request(ctx.app.getHttpServer());
  const auth = (t: string) => ({ Cookie: t });

  async function newUser() {
    const id = randomUUID();
    const email = `${id}@test.pampr`;
    const token = await signToken(id, email);
    await http().get('/me').set(auth(token)).expect(200);
    await http().post('/me/confirm-age').set(auth(token)).expect(200);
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

  async function addMedia(caption: string, opts: { isLive?: boolean; type?: 'IMAGE' | 'VIDEO' } = {}) {
    return ctx.prisma.companionMedia.create({
      data: {
        companionId,
        type: opts.type ?? 'IMAGE',
        source: 'UPLOAD',
        status: 'READY',
        caption,
        tags: [],
        privatePath: `companions/${companionId}/media/${randomUUID()}.webp`,
        previewUrl: 'https://fake.storage/preview.webp',
        isLive: opts.isLive ?? true,
      },
    });
  }

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(AiService).useValue(ai));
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
    const { token } = await newUser();
    ai.reply = ['ok'];
    await send(token, 'hi');
    expect(ai.calls.at(-1)!.model).toBe('z-ai/glm-5.3-flash-uncensored'); // set by the migration

    await http().patch('/admin/ai/settings').set(auth(adminToken)).send({ chatModel: '' }).expect(200);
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

  it('asked for a photo: the live item goes out whatever the model writes, as a locked view', async () => {
    const { token } = await newUser();
    const item = await addMedia('mirror selfie in a red saree');
    await addMedia('draft, not reviewed', { isLive: false });

    ai.reply = ['Ye lo ', 'sirf tumhare liye 😘'];
    const events = await send(token, 'give me an image');
    const sys = ai.calls.at(-1)!.messages[0].content;
    expect(sys).toContain('This photo of you goes out with your reply: "mirror selfie in a red saree"');
    expect(sys).not.toContain('draft, not reviewed');

    const tokens = events
      .filter((e) => e.event === 'token')
      .map((e) => e.data.t)
      .join('');
    expect(tokens).not.toContain('[[');
    expect(tokens).not.toContain('SEND');
    const done = events.at(-1)!;
    expect(done.event).toBe('done');
    expect(done.data.message.content).toBe('Ye lo sirf tumhare liye 😘');
    expect(done.data.message.media).toMatchObject({ id: item.id, type: 'IMAGE', unlocked: false, url: null, previewUrl: expect.any(String) });
    expect(JSON.stringify(done.data)).not.toContain('privatePath');

    // History shows it; the LLM remembers what it sent; an already-sent item isn't offered again.
    const hist = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(hist.body.data.messages.at(-1).media.id).toBe(item.id);
    expect(hist.body.data.freeMediaLeft).toBe(1);
    ai.reply = ['aur kya? ', '[[SEND:m1]]'];
    const again = await send(token);
    expect(
      ai.calls
        .at(-1)!
        .messages.map((m) => m.content)
        .join('\n'),
    ).toContain('[sent a photo: mirror selfie in a red saree]');
    expect(again.at(-1)!.data.message.media).toBeNull(); // nothing unsent left → tag ignored
    expect(ai.calls.at(-1)!.messages[0].content).toContain('you have none to send right now');
  });

  it('unasked: after a few replies the model may pick from the offered items with a tag the user never sees', async () => {
    const { token } = await newUser();
    const item = await addMedia('chai on the balcony');
    ai.reply = ['hmm'];
    for (let i = 0; i < 4; i++) await send(token, 'kaise ho');
    ai.reply = ['[[SEND:', 'm1]]', ' Dekho kya bana rahi hoon'];
    const events = await send(token, 'kya kar rahi ho');
    expect(ai.calls.at(-1)!.messages[0].content).toContain('m1: chai on the balcony (photo)');
    expect(
      events
        .filter((e) => e.event === 'token')
        .map((e) => e.data.t)
        .join(''),
    ).toBe('Dekho kya bana rahi hoon');
    expect(events.at(-1)!.data.message).toMatchObject({ content: 'Dekho kya bana rahi hoon', media: { id: item.id } });
  }, 30_000);

  it('the companion knows the story people read on the profile', async () => {
    const { token } = await newUser();
    const patch = (body: object) => http().patch(`/admin/companions/${companionId}`).set(auth(adminToken)).send(body).expect(200);
    await patch({ situation: 'Her door is open.', story: 'She moved in during the rains.', relationship: 'The neighbour' });
    ai.reply = ['hi'];
    await send(token, 'hi');
    const sys = ai.calls.at(-1)!.messages[0].content;
    for (const text of ['Her door is open.', 'She moved in during the rains.', 'The neighbour', 'Your story with them is only beginning']) expect(sys).toContain(text);
    expect(sys).not.toContain('You only just met');
    await patch({ situation: '', story: '', relationship: '' });
  });

  it('structured personality: teases once, then sends; old "I can’t send photos" replies are kept from the model', async () => {
    const made = await http()
      .post('/admin/companions')
      .set(auth(adminToken))
      .send({ ...companionBody, name: 'Tease Tara', systemPrompt: undefined, persona })
      .expect(201);
    const plain = companionId;
    companionId = made.body.data.id;
    try {
      const { token } = await newUser();
      const item = await addMedia('red dress');
      ai.reply = ['Sorry, I can’t send photos here.'];
      const tease = await send(token, 'apni pic bhejo');
      expect(tease.at(-1)!.data.message.media).toBeNull();
      const sys = ai.calls.at(-1)!.messages[0].content;
      expect(sys).toContain('Tease them once');
      expect(sys).toContain('CORE OF TARA');
      ai.reply = ['Lo.'];
      const sent = await send(token, 'please');
      expect(sent.at(-1)!.data.message.media.id).toBe(item.id);
      expect(JSON.stringify(ai.calls.at(-1)!.messages)).not.toContain('can’t send photos here');
    } finally {
      companionId = plain;
    }
  });

  it('admin: test chat uses an unsaved personality and saves nothing; a small edit leaves other fields alone', async () => {
    ai.reply = ['Bas ', 'hi?'];
    const before = await ctx.prisma.message.count();
    const url = `/admin/companions/${companionId}/test-chat`;
    const res = await http().post(url).set(auth(adminToken)).send({ content: 'hi', persona, model: 'some/model', closeness: 'CLOSE' }).expect(200);
    expect(res.body.data).toMatchObject({ reply: 'Bas hi?', words: 2, mood: 'CASUAL', photo: 'NONE', media: null, model: 'some/model' });
    expect(ai.calls.at(-1)!.messages[0].content).toContain('CORE OF TARA');
    expect(await ctx.prisma.message.count()).toBe(before);
    await http()
      .post(url)
      .set(auth((await newUser()).token))
      .send({ content: 'hi' })
      .expect(403);

    const patch = (body: object) => http().patch(`/admin/companions/${companionId}`).set(auth(adminToken)).send(body);
    await patch({ temperature: 0.5, tags: ['Calm'] }).expect(200);
    const after = await patch({ persona }).expect(200);
    expect(after.body.data).toMatchObject({ temperature: 0.5, tags: ['Calm'], persona: { core: persona.core } });
    await patch({ persona: null, systemPrompt: '' }).expect(422);
    expect((await patch({ persona: null, temperature: 0.9, tags: [] }).expect(200)).body.data.persona).toBeNull();
    expect((await http().get('/admin/overview').set(auth(adminToken)).expect(200)).body.data.users.total).toBeGreaterThan(0);
  });

  it('no catalog unless the user asks or enough replies have passed', async () => {
    const { token } = await newUser();
    await addMedia('beach photo');
    ai.reply = ['hello ', '[[SEND:m1]]'];
    const events = await send(token, 'kaise ho?');
    expect(ai.calls.at(-1)!.messages[0].content).not.toContain('--- Photos');
    expect(events.at(-1)!.data.message.media).toBeNull();
    expect(events.at(-1)!.data.message.content).toBe('hello');
  });

  it('free user: one free try, then Premium; what was opened stays open', async () => {
    const { token } = await newUser();
    const a = await addMedia('gym selfie');
    await send(token);
    const b = await addMedia('video B', { type: 'VIDEO' });
    await send(token, 'ek video bhejo');

    expect((await http().get(`/chat/media/${a.id}/url`).set(auth(token)).expect(402)).body.error.code).toBe('PREMIUM_REQUIRED');
    const u1 = await http().post(`/chat/media/${a.id}/unlock`).set(auth(token)).expect(200);
    expect(u1.body.data).toMatchObject({ freeMediaLeft: 0, media: { id: a.id, unlocked: true } });
    expect(u1.body.data.url).toContain(a.privatePath);
    await http().post(`/chat/media/${a.id}/unlock`).set(auth(token)).expect(200); // idempotent
    await http().get(`/chat/media/${a.id}/url`).set(auth(token)).expect(200);

    expect((await http().post(`/chat/media/${b.id}/unlock`).set(auth(token)).expect(402)).body.error.code).toBe('PREMIUM_REQUIRED');
    const hist = await http().get(`/chat/${companionId}`).set(auth(token)).expect(200);
    expect(hist.body.data.messages.flatMap((m: { media: { unlocked: boolean } | null }) => (m.media ? [m.media.unlocked] : []))).toEqual([true, false]);
  });

  it('two taps at once can spend only one free try', async () => {
    const { id, token } = await newUser();
    const a = await addMedia('photo A');
    await send(token);
    const b = await addMedia('photo B');
    await send(token);
    const codes = (await Promise.all([a, b].map((m) => http().post(`/chat/media/${m.id}/unlock`).set(auth(token))))).map((r) => r.status);
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    expect(await ctx.prisma.chatMediaUnlock.count({ where: { userId: id } })).toBe(1);
  });

  it('my photos: everything sent to this user, newest first, with links only for what is open', async () => {
    const { token } = await newUser();
    const mine = async (q = '') => (await http().get(`/chat/photos${q}`).set(auth(token)).expect(200)).body.data;
    expect(await mine()).toEqual({ items: [], nextCursor: null, freeMediaLeft: 1 });
    const a = await addMedia('photo A');
    await send(token);
    const b = await addMedia('photo B');
    await send(token);
    await http().post(`/chat/media/${a.id}/unlock`).set(auth(token)).expect(200);
    const { items, freeMediaLeft } = await mine();
    expect(items.map((i: { media: { id: string } }) => i.media.id)).toEqual([b.id, a.id]);
    expect(items[0]).toMatchObject({ companion: { id: companionId, name: 'Media Riya' }, media: { unlocked: false, url: null } });
    expect(items[1].media).toMatchObject({ unlocked: true, url: expect.stringContaining(a.privatePath!) });
    expect(freeMediaLeft).toBe(0);
    expect((await mine(`?before=${items[0].id}`)).items).toHaveLength(1);
    const other = await newUser();
    await http().get(`/chat/photos?before=${items[0].id}`).set(auth(other.token)).expect(404);
    await http().get('/chat/photos?before=x').set(auth(token)).expect(422);
  });

  it('a photo that is on the profile arrives open and costs no free try', async () => {
    const { id, token } = await newUser();
    const item = await addMedia('on the profile');
    await ctx.prisma.companionMedia.update({ where: { id: item.id }, data: { publicUrl: 'https://media.test/open.webp', privatePath: null } });
    const done = (await send(token)).at(-1)!;
    expect(done.data.message.media).toMatchObject({ id: item.id, unlocked: true, url: 'https://media.test/open.webp' });
    expect((await http().post(`/chat/media/${item.id}/unlock`).set(auth(token)).expect(200)).body.data).toMatchObject({ url: 'https://media.test/open.webp', freeMediaLeft: 1 });
    expect(await ctx.prisma.chatMediaUnlock.count({ where: { userId: id } })).toBe(0);
  });

  it('media never sent to this user → 404, Premium or not', async () => {
    const { token } = await newUser();
    const item = await addMedia('saree photo');
    await send(token);
    const other = await newUser();
    await http().post('/admin/subscriptions/grant').set(auth(adminToken)).send({ email: other.email, planCode: 'm1' }).expect(201);
    await http().post(`/chat/media/${item.id}/unlock`).set(auth(other.token)).expect(404);
    await http().get(`/chat/media/${item.id}/url`).set(auth(other.token)).expect(404);
  });

  it('Premium: everything sent is open and no free try is used; it locks again when Premium ends', async () => {
    const { id, email, token } = await newUser();
    const sub = (await http().post('/admin/subscriptions/grant').set(auth(adminToken)).send({ email, planCode: 'm1' }).expect(201)).body.data;
    const a = await addMedia('photo A');
    const done = (await send(token)).at(-1)!;
    expect(done.data.message.media).toMatchObject({ id: a.id, unlocked: true, url: expect.stringContaining(a.privatePath!) });
    await http().get(`/chat/media/${a.id}/url`).set(auth(token)).expect(200);
    await http().post(`/chat/media/${a.id}/unlock`).set(auth(token)).expect(200);
    expect(await ctx.prisma.chatMediaUnlock.count({ where: { userId: id } })).toBe(0);

    await http().post(`/admin/subscriptions/${sub.id}/revoke`).set(auth(adminToken)).expect(201);
    await http().get(`/chat/media/${a.id}/url`).set(auth(token)).expect(402);
  });

  it('admin: library items need a caption and READY status to go live; opened items are archived, not deleted', async () => {
    const draft = await addMedia('', { isLive: false });
    await http().patch(`/admin/media/${draft.id}`).set(auth(adminToken)).send({ isLive: true }).expect(422);
    const ok = await http().patch(`/admin/media/${draft.id}`).set(auth(adminToken)).send({ isLive: true, caption: 'sunset selfie' }).expect(200);
    expect(ok.body.data).toMatchObject({ isLive: true, caption: 'sunset selfie', status: 'READY' });

    const gen = await ctx.prisma.companionMedia.create({
      data: { companionId, type: 'VIDEO', source: 'GENERATED', status: 'GENERATING', caption: 'x', tags: [] },
    });
    await http().patch(`/admin/media/${gen.id}`).set(auth(adminToken)).send({ isLive: true }).expect(422);

    const list = await http().get(`/admin/companions/${companionId}/media`).set(auth(adminToken)).expect(200);
    expect(list.body.data.length).toBeGreaterThan(0);

    await ctx.prisma.companionMedia.updateMany({ where: { companionId }, data: { isLive: false } });
    const { token } = await newUser();
    const opened = await addMedia('opened one');
    await send(token);
    await http().post(`/chat/media/${opened.id}/unlock`).set(auth(token)).expect(200);
    const del = await http().delete(`/admin/media/${opened.id}`).set(auth(adminToken)).expect(200);
    expect(del.body.data).toEqual({ deleted: false, archived: true });
    await http().get(`/chat/media/${opened.id}/url`).set(auth(token)).expect(200); // they keep access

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
    await http().post(`/admin/companions/${companionId}/media/generate-video`).set(auth(adminToken)).send({ sourceMediaId: src.id, prompt: 'make her look underage' }).expect(422);
  });

  it('non-admins cannot reach the media library or AI settings', async () => {
    const { token } = await newUser();
    await http().get(`/admin/companions/${companionId}/media`).set(auth(token)).expect(403);
    await http().get('/admin/ai/settings').set(auth(token)).expect(403);
  });
});
