// Runs before any test module is imported (ConfigModule.forRoot validates env at import time).
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_JWT_SECRET = 'test-secret-for-e2e-only-0123456789abcdef';
process.env.ADMIN_EMAILS = 'founder@test.pampr';
process.env.APP_URL = 'http://localhost:3000'; // tests assert Cashfree return URLs; ignore a local .env.local value
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
process.env.SUPABASE_SECRET_KEY = 'test-secret-key';
process.env.CHAT_TYPING_DELAY_MIN_MS = '0';
process.env.CHAT_TYPING_DELAY_MAX_MS = '0';
// Never call a real LLM / payment gateway from tests (suites override the providers).
process.env.LLM_BASE_URL = 'http://llm.invalid/v1';
process.env.LLM_API_KEY = 'test-llm-key';
process.env.LLM_MODEL = 'test/model';
delete process.env.LLM_SUMMARY_MODEL;
delete process.env.CASHFREE_APP_ID;
delete process.env.CASHFREE_SECRET_KEY;
