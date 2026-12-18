// Runs before any test module is imported (ConfigModule.forRoot validates env at import time).
process.env.NODE_ENV = 'test';
process.env.API_URL = 'http://localhost:3001';
process.env.CORS_ORIGINS = 'http://localhost:3000';
process.env.BETTER_AUTH_SECRET = 'test-secret-for-e2e-only-0123456789abcdef';
process.env.GOOGLE_CLIENT_ID = 'test-google-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-google-secret';
delete process.env.SMTP_HOST;
process.env.ADMIN_EMAILS = 'founder@test.pampr';
process.env.APP_URL = 'http://localhost:3000'; // tests assert Cashfree return URLs; ignore a local .env.local value
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
process.env.R2_ENDPOINT = 'http://r2.invalid';
process.env.R2_ACCESS_KEY_ID = 'test';
process.env.R2_SECRET_ACCESS_KEY = 'test';
process.env.R2_PUBLIC_URL = 'https://media.test';
process.env.CHAT_TYPING_DELAY_MIN_MS = '0';
process.env.CHAT_TYPING_DELAY_MAX_MS = '0';
// Never call a real LLM / payment gateway from tests (suites override the providers).
process.env.LLM_BASE_URL = 'http://llm.invalid/v1';
process.env.LLM_API_KEY = 'test-llm-key';
process.env.LLM_MODEL = 'test/model';
delete process.env.LLM_SUMMARY_MODEL;
delete process.env.CASHFREE_APP_ID;
delete process.env.CASHFREE_SECRET_KEY;
