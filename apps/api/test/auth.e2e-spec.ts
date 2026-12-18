import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { MailService } from '../src/mail/mail.service.js';
import { createTestApp, signToken, TEST_ADMIN_EMAIL } from './helpers/test-app.js';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'correct-horse-battery';

describe('Sign-in (Better Auth)', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const sent: { kind: 'verify' | 'reset'; to: string; url: string }[] = [];
  const mail = {
    sendVerification: async (to: string, url: string) => void sent.push({ kind: 'verify', to, url }),
    sendPasswordReset: async (to: string, url: string) => void sent.push({ kind: 'reset', to, url }),
  };
  const http = () => request(ctx.app.getHttpServer());
  const post = (path: string, body: object) => http().post(`/api/auth${path}`).set('Origin', ORIGIN).send(body);
  const cookie = (res: request.Response) =>
    ((res.headers['set-cookie'] as unknown as string[]) ?? []).map((c) => c.split(';')[0]).join('; ');
  const lastMail = (kind: 'verify' | 'reset', to: string) => sent.filter((m) => m.kind === kind && m.to === to).at(-1)!;
  const pathOf = (url: string) => url.slice(new URL(url).origin.length);
  const signUp = (email: string) => post('/sign-up/email', { email, password: PASSWORD, name: 'x', callbackURL: ORIGIN });

  beforeAll(async () => {
    ctx = await createTestApp((b) => b.overrideProvider(MailService).useValue(mail));
  }, 60_000);
  afterAll(async () => ctx?.close(), 60_000);

  it('sign-up needs a confirmed email, and the link signs the user in', async () => {
    const email = `${randomUUID()}@test.pampr`;
    const up = await signUp(email).expect(200);
    expect(cookie(up)).not.toContain('session_token=');
    await post('/sign-in/email', { email, password: PASSWORD, callbackURL: ORIGIN }).expect(403); // sends a new link

    const confirm = await http().get(pathOf(lastMail('verify', email).url)).expect(302);
    expect(confirm.headers.location).toBe(ORIGIN);
    const me = await http().get('/me').set('Cookie', cookie(confirm)).expect(200);
    expect(me.body.data).toMatchObject({ email, role: 'USER', creditBalance: 0, ageConfirmed: false });

    const signIn = await post('/sign-in/email', { email, password: PASSWORD }).expect(200);
    const raw = (signIn.headers['set-cookie'] as unknown as string[]).join();
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Lax/i);
    await post('/sign-in/email', { email, password: 'wrong-password' }).expect(401);

    // Signing out ends the session on the server, not just in the browser.
    await http().post('/api/auth/sign-out').set('Origin', ORIGIN).set('Cookie', cookie(signIn)).send({}).expect(200);
    await http().get('/me').set('Cookie', cookie(signIn)).expect(401);
  });

  it('gives ADMIN to ADMIN_EMAILS and ignores a role sent by the client', async () => {
    await signUp(TEST_ADMIN_EMAIL.toUpperCase()).expect(200);
    expect((await ctx.prisma.user.findUniqueOrThrow({ where: { email: TEST_ADMIN_EMAIL } })).role).toBe('ADMIN');

    const email = `${randomUUID()}@test.pampr`;
    await post('/sign-up/email', { email, password: PASSWORD, name: 'x', role: 'ADMIN', creditBalance: 999, emailVerified: true });
    const row = await ctx.prisma.user.findUnique({ where: { email } });
    expect(row?.role ?? 'USER').toBe('USER');
    expect(row?.creditBalance ?? 0).toBe(0);
    expect(row?.emailVerified ?? false).toBe(false);
  });

  it('a user who came from Supabase (no password here) sets one and keeps their account', async () => {
    const id = randomUUID();
    const email = `${id}@test.pampr`;
    const oldSession = await signToken(id, email);
    await post('/request-password-reset', { email, redirectTo: `${ORIGIN}/reset-password` }).expect(200);
    const link = await http().get(pathOf(lastMail('reset', email).url)).expect(302);
    const target = new URL(link.headers.location);
    expect(target.origin + target.pathname).toBe(`${ORIGIN}/reset-password`);
    const token = target.searchParams.get('token');
    await post('/reset-password', { newPassword: PASSWORD, token }).expect(200);
    await post('/reset-password', { newPassword: 'second-use-of-link', token }).expect(400);

    await http().get('/me').set('Cookie', oldSession).expect(401); // other devices are signed out
    const signIn = await post('/sign-in/email', { email, password: PASSWORD }).expect(200);
    const me = await http().get('/me').set('Cookie', cookie(signIn)).expect(200);
    expect(me.body.data.id).toBe(id);
  });

  it('does not reveal whether an email is registered', async () => {
    const email = `${randomUUID()}@test.pampr`;
    await signUp(email).expect(200);
    await signUp(email).expect(200);
    await post('/request-password-reset', { email: `${randomUUID()}@test.pampr`, redirectTo: ORIGIN }).expect(200);
  });

  it('starts Google sign-in with the API callback URL', async () => {
    const res = await post('/sign-in/social', { provider: 'google', callbackURL: ORIGIN }).expect(200);
    const url = new URL(res.body.url as string);
    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3001/api/auth/callback/google');
  });

  it('refuses other sites: redirects and cookie-carrying writes', async () => {
    await post('/sign-in/social', { provider: 'google', callbackURL: 'https://evil.example' }).expect(403);
    const session = await signToken(randomUUID(), `${randomUUID()}@test.pampr`);
    await http().post('/me/confirm-age').set('Cookie', session).set('Origin', 'https://evil.example').expect(403);
    await http().post('/me/confirm-age').set('Cookie', session).set('Origin', ORIGIN).expect(200);
    const cors = await http().get('/health').set('Origin', ORIGIN);
    expect(cors.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(cors.headers['access-control-allow-credentials']).toBe('true');
  });
});
