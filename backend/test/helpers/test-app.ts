import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { config as loadEnv } from 'dotenv';
import { SignJWT } from 'jose';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';
import { AppModule } from '../../src/app.module.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { StorageService } from '../../src/storage/storage.service.js';
import { FakeStorage } from './fake-storage.js';

loadEnv({ path: '.env.local', quiet: true });

// Values set in test/setup-env.ts
export const TEST_SUPABASE_URL = process.env.SUPABASE_URL!;
export const TEST_JWT_SECRET = process.env.SUPABASE_JWT_SECRET!;
export const TEST_ADMIN_EMAIL = process.env.ADMIN_EMAILS!;

/**
 * Boots the real AppModule against a throwaway Postgres schema built from the
 * actual migration SQL. The schema is dropped on close, so no test data is left
 * in the shared database (ledger rows are append-only and cannot be deleted).
 */
/** `customize` can override more providers (e.g. a fake AiService or payment provider). */
export async function createTestApp(customize?: (b: TestingModuleBuilder) => TestingModuleBuilder) {
  const schema = `test_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DIRECT_URL/DATABASE_URL required for e2e tests');

  const setup = new pg.Client({ connectionString });
  await setup.connect();
  await setup.query(`CREATE SCHEMA "${schema}"`);

  const pool = new pg.Pool({ connectionString, max: 10 });
  pool.on('connect', (c) => void c.query(`SET search_path TO "${schema}"`));
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool, { schema }) });

  const storage = new FakeStorage();
  let app: INestApplication;
  try {
    await setup.query(`SET search_path TO "${schema}"`);
    // Replay every migration in order, exactly as production gets them.
    for (const dir of readdirSync('prisma/migrations').filter((d) => /^\d+_/.test(d)).sort()) {
      const sql = readFileSync(`prisma/migrations/${dir}/migration.sql`, 'utf8').replace('CREATE SCHEMA IF NOT EXISTS "public";', '');
      await setup.query(sql);
    }

    let builder = Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(StorageService)
      .useValue(storage);
    if (customize) builder = customize(builder);
    const moduleRef = await builder.compile();
    app = moduleRef.createNestApplication({ logger: false, rawBody: true }); // same as main.ts
    await app.init();
  } catch (e) {
    // Never leave a half-built test schema behind.
    await prisma.$disconnect().catch(() => undefined);
    await pool.end().catch(() => undefined);
    await setup.query(`DROP SCHEMA "${schema}" CASCADE`).catch(() => undefined);
    await setup.end();
    throw e;
  }

  return {
    app,
    prisma,
    storage,
    async close() {
      await app.close();
      await prisma.$disconnect();
      await pool.end().catch(() => undefined);
      await setup.query(`DROP SCHEMA "${schema}" CASCADE`);
      await setup.end();
    },
  };
}

export async function signToken(sub: string, email: string, opts: { secret?: string; expiresIn?: string } = {}) {
  return new SignJWT({ email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuer(`${TEST_SUPABASE_URL}/auth/v1`)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime(opts.expiresIn ?? '1h')
    .sign(new TextEncoder().encode(opts.secret ?? TEST_JWT_SECRET));
}
