'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { use, useEffect, useState, type FormEvent } from 'react';
import { browser } from 'react-dom';
import { useApp } from '@/components/providers';
import { Button, Notice, Segmented } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { authError, linkError } from '@/lib/auth-errors';
import { safeNext } from '@/lib/auth-redirect';
import { siteHref } from '@/lib/site';

type Mode = 'signin' | 'signup' | 'forgot';
const TITLE: Record<Mode, string> = { signin: 'Welcome back', signup: 'Come on in', forgot: 'Get back in' };
const ACTION: Record<Mode, string> = { signin: 'Sign in', signup: 'Create account', forgot: 'Send reset link' };

export function SignIn() {
  use(browser('Sign-in uses the browser session.'));
  const { status, refreshMe } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  // Failed confirmation links and Google sign-ins come back here as ?error=
  const [error, setError] = useState<string | null>(() => linkError(params.get('error')));
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'in') router.replace(next);
  }, [status, next, router]);

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setNotice(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const origin = window.location.origin;
    const back = origin + next;
    try {
      if (mode === 'forgot') {
        const { error: err } = await authClient.requestPasswordReset({ email, redirectTo: `${origin}/reset-password` });
        if (err) return setError(authError(err));
        return setNotice('If that email has an account, a reset link is on its way. Check your spam folder too.');
      }
      if (mode === 'signup') {
        const { error: err } = await authClient.signUp.email({ email, password, name: email.split('@')[0], callbackURL: back });
        if (err) return setError(authError(err));
        return setNotice('Check your inbox and open the link to confirm your email.');
      }
      const { error: err } = await authClient.signIn.email({ email, password, callbackURL: back });
      if (err) return setError(authError(err));
      if (!(await refreshMe())) setError('Signed in, but your browser blocked the session cookie. Allow cookies for this site and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    const origin = window.location.origin;
    const { error: err } = await authClient.signIn.social({ provider: 'google', callbackURL: origin + next, errorCallbackURL: `${origin}/signin` });
    if (err) setError(authError(err));
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-7 px-5 py-10">
      <a href={siteHref('/')} className="w-fit text-2xl font-semibold tracking-[-0.045em] text-fg">
        pampr
      </a>
      <h1 className="display-light text-[2.5rem] sm:text-[3rem]">{TITLE[mode]}</h1>

      {mode !== 'forgot' && (
        <>
          <Segmented
            label="New here or coming back"
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'signin', label: 'Sign in' },
              { value: 'signup', label: 'Create account' },
            ]}
          />
          <Button variant="white" onClick={() => void google()}>
            <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
              <path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2-1.9 3.2-4.7 3.2-8.1z" />
              <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.6l-3.6-2.8c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z" />
              <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8l3.6-2.8z" />
              <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.6l3.2-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
            </svg>
            Continue with Google
          </Button>
          <p className="flex items-center gap-4 text-sm before:h-px before:flex-1 before:bg-rule after:h-px after:flex-1 after:bg-rule">or with email</p>
        </>
      )}

      <form onSubmit={submit} className="flex flex-col gap-5">
        <label className="flex flex-col gap-2 text-fg">
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
        </label>
        {mode !== 'forgot' && (
          <label className="flex flex-col gap-2 text-fg">
            Password
            <input
              type="password"
              required
              minLength={mode === 'signup' ? 8 : undefined}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
            {mode === 'signup' && <span className="text-sm text-muted">At least 8 characters.</span>}
          </label>
        )}
        {error && <Notice>{error}</Notice>}
        {notice && <Notice tone="ok">{notice}</Notice>}
        <Button type="submit" busy={busy}>
          {ACTION[mode]}
        </Button>
        {mode !== 'signup' && (
          <button type="button" onClick={() => switchMode(mode === 'forgot' ? 'signin' : 'forgot')} className="inline-link min-h-11 w-fit cursor-pointer self-center">
            {mode === 'forgot' ? 'Back to sign in' : 'Forgot your password?'}
          </button>
        )}
      </form>

      <p className="text-sm">
        For adults, 18 and over. By continuing you agree to the{' '}
        <a href={siteHref('/terms')} className="inline-link">
          terms
        </a>{' '}
        and{' '}
        <a href={siteHref('/privacy')} className="inline-link">
          privacy policy
        </a>
        .
      </p>
    </main>
  );
}
