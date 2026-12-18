import type { ConfigService } from '@nestjs/config';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { allowedOrigins, type Env } from '../config/env.js';
import type { MailService } from '../mail/mail.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { UsersService } from '../users/users.service.js';

export const AUTH = Symbol('AUTH');
/** Every Better Auth route lives under this path (sign-in, callbacks, password reset). */
export const AUTH_PATH = '/api/auth';

/**
 * Better Auth: email + password and Google, with sessions in our own Postgres.
 * The browser holds an httpOnly cookie on the API's domain; no token is readable from JavaScript.
 */
export function createAuth(prisma: PrismaService, config: ConfigService<Env, true>, mail: MailService, users: UsersService) {
  const googleId = config.get('GOOGLE_CLIENT_ID', { infer: true });
  const googleSecret = config.get('GOOGLE_CLIENT_SECRET', { infer: true });

  return betterAuth({
    appName: 'Pampr',
    baseURL: config.get('API_URL', { infer: true }),
    basePath: AUTH_PATH,
    secret: config.get('BETTER_AUTH_SECRET', { infer: true }),
    trustedOrigins: allowedOrigins(config.get('CORS_ORIGINS', { infer: true })),
    database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }),
    user: {
      // Declared so the hook below can set it. input: false = a client can never send it.
      additionalFields: { role: { type: 'string', required: false, input: false, returned: false } },
    },
    session: { modelName: 'authSession', expiresIn: 60 * 60 * 24 * 30 },
    account: { modelName: 'authAccount' },
    verification: { modelName: 'authVerification' },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => mail.sendPasswordReset(user.email, url),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true, // a new link when someone signs in before confirming
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) => mail.sendVerification(user.email, url),
    },
    ...(googleId && googleSecret
      ? { socialProviders: { google: { clientId: googleId, clientSecret: googleSecret, prompt: 'select_account' as const } } }
      : {}),
    databaseHooks: {
      user: { create: { before: async (user) => ({ data: { ...user, role: users.roleFor(user.email) } }) } },
    },
    onAPIError: { errorURL: `${config.get('APP_URL', { infer: true }).replace(/\/+$/, '')}/signin` },
    advanced: {
      // Explicit, because the library turns the origin check off under NODE_ENV=test.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      database: { generateId: 'uuid' },
      // nginx sets X-Real-IP itself; X-Forwarded-For can be forged by the client.
      ipAddress: { ipAddressHeaders: ['x-real-ip'] },
    },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
