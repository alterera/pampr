import { createClient } from '@supabase/supabase-js';

/** Browser Supabase client — used ONLY for sign-in. All app data goes through the Pampr API. */
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://missing-supabase-url',
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'missing-key',
);
