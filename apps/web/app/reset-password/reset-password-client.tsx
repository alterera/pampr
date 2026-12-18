'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { use, useState, type FormEvent } from 'react';
import { browser } from 'react-dom';
import { authClient } from '@/lib/auth-client';
import { authError, linkError } from '@/lib/auth-errors';

/** Opened from the password-reset email: /reset-password?token=… (or ?error=INVALID_TOKEN). */
export function ResetPasswordClient() {
  use(browser('The reset token is in the URL.'));
  const params = useSearchParams();
  const token = params.get('token');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(() => (token ? null : linkError(params.get('error') ?? 'INVALID_TOKEN')));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    const { error: err } = await authClient.resetPassword({ newPassword: password, token });
    setBusy(false);
    if (err) return setError(authError(err));
    setDone(true);
  }

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-zinc-900/80 p-6 shadow-2xl">
        <h1 className="mb-4 text-xl font-semibold text-white">{done ? 'Password changed' : 'Choose a new password'}</h1>
        {!done && token && (
          <form onSubmit={submit} className="flex flex-col gap-3">
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="New password (8+ characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-zinc-500 focus:border-rose-500"
            />
            <button disabled={busy} className="rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 py-3 font-semibold text-white disabled:opacity-50">
              {busy ? 'Please wait…' : 'Save password'}
            </button>
          </form>
        )}
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <Link href="/signin" className="mt-4 block text-sm text-zinc-400 hover:text-white">
          {done ? 'Sign in with your new password' : 'Back to sign in'}
        </Link>
      </div>
    </div>
  );
}
