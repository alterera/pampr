'use client';

import { useSearchParams } from 'next/navigation';
import { use, useState, type FormEvent } from 'react';
import { browser } from 'react-dom';
import { Button, ButtonLink, Notice } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { authError, linkError } from '@/lib/auth-errors';

/** Opened from the password-reset email: /reset-password?token=… (or ?error=INVALID_TOKEN). */
export function ResetPassword() {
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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-7 px-5 py-10">
      <p className="text-2xl font-semibold tracking-[-0.045em] text-fg">pampr</p>
      <h1 className="display-light text-[2.5rem]">{done ? 'Password changed' : 'Choose a new password'}</h1>
      {!done && token && (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <label className="flex flex-col gap-2 text-fg">
            New password
            <input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
            <span className="text-sm text-muted">At least 8 characters.</span>
          </label>
          <Button type="submit" busy={busy}>
            Save password
          </Button>
        </form>
      )}
      {error && <Notice>{error}</Notice>}
      <ButtonLink href="/signin" variant={done ? 'red' : 'plain'} className="self-start">
        {done ? 'Sign in' : 'Back to sign in'}
      </ButtonLink>
    </main>
  );
}
