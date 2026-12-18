// Creates an already-confirmed user for local testing, so no email has to be sent.
//
//   node scripts/create-dev-user.mjs you@example.org 'a-strong-password'
//
// Writes to DATABASE_URL from .env.local: dev/admin use only.
import { hashPassword } from 'better-auth/crypto';
import { config } from 'dotenv';
import pg from 'pg';

config({ path: '.env.local', quiet: true });

const [rawEmail, password] = process.argv.slice(2);
if (!rawEmail || !password || password.length < 8) {
  console.error('Usage: node scripts/create-dev-user.mjs <email> <password (8+ chars)>');
  process.exit(1);
}
const email = rawEmail.toLowerCase();
const admins = (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase());
const role = admins.includes(email) ? 'ADMIN' : 'USER';

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query('BEGIN');
  const { rows } = await db.query(
    `INSERT INTO "users" ("email", "name", "emailVerified", "role", "updatedAt") VALUES ($1, $2, true, $3::"Role", now()) RETURNING "id"`,
    [email, email.split('@')[0], role],
  );
  await db.query(
    `INSERT INTO "auth_accounts" ("userId", "accountId", "providerId", "password", "updatedAt") VALUES ($1::uuid, $1::text, 'credential', $2, now())`,
    [rows[0].id, await hashPassword(password)],
  );
  await db.query('COMMIT');
  console.log(`Created confirmed ${role} ${email}. Sign in at http://localhost:3000/signin`);
} catch (e) {
  await db.query('ROLLBACK');
  console.error('Failed:', e.code === '23505' ? 'that email already exists' : e.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
