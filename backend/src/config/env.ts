import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),

  // Supabase project URL, e.g. https://<ref>.supabase.co — used for JWKS + issuer.
  SUPABASE_URL: z.string().url(),
  // Only needed if the project still signs JWTs with the legacy HS256 secret.
  SUPABASE_JWT_SECRET: z.string().min(1).optional(),
  // Server-only secret key (Storage uploads + signed URLs). Never expose to clients.
  SUPABASE_SECRET_KEY: z.string().min(1),

  STORAGE_PUBLIC_BUCKET: z.string().default('media-public'),
  STORAGE_PRIVATE_BUCKET: z.string().default('media-private'),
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
    const issues = parsed.error.issues
      .map((i) => `  ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}
