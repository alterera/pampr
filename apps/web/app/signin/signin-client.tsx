'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { use, useEffect, useState, type FormEvent } from 'react';
import { browser } from 'react-dom';
import { useApp } from '@/components/providers';
import { authClient } from '@/lib/auth-client';
import { authError, linkError } from '@/lib/auth-errors';

type Mode = 'signin' | 'signup' | 'forgot';

export function SignInClient() {
  use(browser('Sign-in uses the browser session.'));
  const { session, loading, refreshMe } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  // Failed confirmation links and Google sign-ins come back here as ?error=
  const [error, setError] = useState<string | null>(() => linkError(params.get('error')));
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && session) router.replace('/');
  }, [loading, session, router]);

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
    try {
      const home = window.location.origin;
      if (mode === 'forgot') {
        const { error: err } = await authClient.requestPasswordReset({ email, redirectTo: `${home}/reset-password` });
        if (err) return setError(authError(err));
        return setNotice('If that email has an account, a reset link is on its way. Check your spam folder too.');
      }
      if (mode === 'signup') {
        const { error: err } = await authClient.signUp.email({ email, password, name: email.split('@')[0], callbackURL: home });
        if (err) return setError(authError(err));
        return setNotice('Check your inbox and open the link to confirm your email.');
      }
      const { error: err } = await authClient.signIn.email({ email, password, callbackURL: home });
      if (err) return setError(authError(err));
      if (!(await refreshMe())) setError('Signed in, but your browser blocked the session cookie. Allow cookies for this site and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setError(null);
    const home = window.location.origin;
    const { error: err } = await authClient.signIn.social({ provider: 'google', callbackURL: home, errorCallbackURL: `${home}/signin` });
    if (err) setError(authError(err));
  }

  return (
    <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-12">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-rose-600/20 blur-3xl" />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="bg-gradient-to-r from-rose-400 to-fuchsia-400 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent">pampr</h1>
          <p className="mt-2 text-sm text-zinc-400">Your AI companions are waiting.</p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-zinc-900/80 p-6 shadow-2xl backdrop-blur">
          <div className="mb-5 grid grid-cols-2 rounded-full bg-white/5 p-1 text-sm">
            {(['signin', 'signup'] as const).map((m) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                className={`rounded-full py-2 font-medium transition ${mode === m ? 'bg-white text-zinc-900' : 'text-zinc-400 hover:text-white'}`}
              >
                {m === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>

          <button
            onClick={google}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-100"
          >
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.7 2.3 2.4 6.6 2.4 12s4.3 9.7 9.6 9.7c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="mb-4 flex items-center gap-3 text-xs text-zinc-500">
            <div className="h-px flex-1 bg-white/10" /> or <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3">
            <input
              type="email"
              required
              autoComplete="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-zinc-500 focus:border-rose-500"
            />
            {mode !== 'forgot' && (
              <input
                type="password"
                required
                minLength={mode === 'signup' ? 8 : undefined}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-zinc-500 focus:border-rose-500"
              />
            )}
            {error && <p className="text-sm text-red-400">{error}</p>}
            {notice && <p className="text-sm text-emerald-400">{notice}</p>}
            <button
              disabled={busy}
              className="mt-1 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 py-3 font-semibold text-white disabled:opacity-50"
            >
              {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
            </button>
            {mode === 'signin' && (
              <button type="button" onClick={() => switchMode('forgot')} className="text-sm text-zinc-400 hover:text-white">
                Forgot password?
              </button>
            )}
          </form>
        </div>
        <p className="mt-6 text-center text-xs text-zinc-500">By continuing you confirm you are 18+ and agree to our Terms.</p>
      </div>
    </div>
  );
}
