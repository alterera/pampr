import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),

  // Public URL of this API. Sign-in links and the Google callback are built from it.
  API_URL: z.string().url().default('http://localhost:3001'),
  // Signs session cookies. Changing it signs everyone out.
  BETTER_AUTH_SECRET: z.string().min(32),
  // Google sign-in (optional: without both, the Google button returns an error).
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),

  // Any SMTP provider (confirmation + password-reset emails). Without SMTP_HOST, development logs the email instead.
  SMTP_HOST: z.string().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: z.string().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(3).default('Pampr <no-reply@localhost>'),

  // Cloudflare R2. Server-side only, never expose the keys to clients.
  R2_ENDPOINT: z.string().url(), // https://<account-id>.r2.cloudflarestorage.com
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_PUBLIC_URL: z.string().url(), // domain connected to the public bucket
  STORAGE_PUBLIC_BUCKET: z.string().default('media-public'),
  STORAGE_PRIVATE_BUCKET: z.string().default('media-private'),
  // Put in front of every new file name. "test/" on a PC that shares the live site's buckets.
  STORAGE_PREFIX: z
    .string()
    .regex(/^([a-z0-9-]+\/)*$/, 'Must be empty or end with a slash')
    .default(''),
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(10).max(3600).default(60),

  // Comma-separated emails that become ADMIN on first sign-in (founder bootstrap).
  ADMIN_EMAILS: z.string().default(''),

  // Optional in dev: falls back to an in-process lock (single instance only).
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),

  CORS_ORIGINS: z.string().default('http://localhost:3001'),

  // LLM provider (any OpenAI-compatible API: OpenRouter, Featherless, RunPod/vLLM...).
  // Optional until the chat module lands; server-side only, never in the frontend.
  LLM_BASE_URL: z.string().url().optional(),
  LLM_API_KEY: z.string().min(1).optional(),
  LLM_MODEL: z.string().min(1).optional(),
  LLM_SUMMARY_MODEL: z.string().min(1).optional(), // cheaper model for memory summaries
  // Simulated "typing…" before the first token (vision §3: 1.5–3 s).
  CHAT_TYPING_DELAY_MIN_MS: z.coerce.number().int().min(0).max(10_000).default(1500),
  CHAT_TYPING_DELAY_MAX_MS: z.coerce.number().int().min(0).max(10_000).default(3000),

  // Cashfree Payment Gateway (optional until keys exist; payments return 503 PAYMENTS_NOT_CONFIGURED without them).
  // The secret key also verifies webhook signatures.
  CASHFREE_APP_ID: z.string().min(1).optional(),
  CASHFREE_SECRET_KEY: z.string().min(1).optional(),
  CASHFREE_ENV: z.enum(['sandbox', 'production']).default('sandbox'),

  // Public URL of the web app (payment return page: <APP_URL>/payment/return).
  APP_URL: z.string().url().default('http://localhost:3000'),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

/** Browser origins that may call the API with the session cookie. */
export const allowedOrigins = (raw: string) =>
  raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
