// Creates an already-confirmed Supabase user for local testing (no confirmation email,
// so it never hits Supabase's built-in email rate limit).
//
//   node scripts/create-dev-user.mjs you@example.org 'a-strong-password'
//
// Uses SUPABASE_SECRET_KEY from .env.local — dev/admin use only.
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error('Usage: node scripts/create-dev-user.mjs <email> <password (8+ chars)>');
  process.exit(1);
}

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (error) {
  console.error('Failed:', error.message);
  process.exit(1);
}
const admins = (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase());
console.log(`Created confirmed user ${data.user.email}${admins.includes(email.toLowerCase()) ? ' (will be ADMIN on first sign-in)' : ''}. Sign in at http://localhost:3000/signin`);
