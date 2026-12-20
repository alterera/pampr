'use client';

import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState, type ReactNode } from 'react';
import { browser } from 'react-dom';
import { WHO } from '@/components/companion-card';
import { useApp } from '@/components/providers';
import { Button, FullPageSpinner } from '@/components/ui';
import { siteHref } from '@/lib/site';

/** First visit: confirm 18+, say who you like, then straight to Home. What's already answered is skipped. */
export function Welcome() {
  use(browser('The first visit depends on the signed-in session.'));
  const { status, me, call, refreshMe, handleError } = useApp();
  const router = useRouter();
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === 'out') router.replace('/signin');
    if (me?.ageConfirmed && me.interestedIn) router.replace('/');
  }, [status, me, router]);

  if (!me) return <FullPageSpinner />;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }

  if (!me.ageConfirmed)
    return (
      <Step n={1} title="Are you 18 or older?">
        <p className="max-w-prose text-lg leading-relaxed">
          Pampr is for adults. Some of what you’ll see and talk about here is explicit. Everyone you meet is a fictional character, aged 18 or older, written and drawn with AI.
        </p>
        <label className="flex min-h-14 cursor-pointer items-center gap-4 text-lg text-fg">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="size-6 accent-red" />
          I’m 18 or older
        </label>
        <div className="flex flex-wrap items-center gap-5">
          <Button disabled={!adult} busy={busy} onClick={() => void run(() => call('/me/confirm-age', { method: 'POST' }).then(refreshMe))}>
            Continue
          </Button>
          <a href={siteHref('/')} className="inline-link">
            I’m not, take me out
          </a>
        </div>
      </Step>
    );

  return (
    <Step n={2} title="Who would you like to meet?">
      <div className="flex flex-col">
        {WHO.map((w) => (
          <button
            key={w.value}
            type="button"
            disabled={busy}
            onClick={() => void run(() => call('/me', { method: 'PATCH', body: { interestedIn: w.value } }).then(refreshMe))}
            className="group flex min-h-20 cursor-pointer items-center justify-between border-t border-rule text-left text-2xl font-light text-fg last:border-b"
          >
            {w.label}
            <ArrowRight className="size-6 text-muted transition-transform group-hover:translate-x-1 group-hover:text-fg" aria-hidden />
          </button>
        ))}
      </div>
    </Step>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-9 px-5 pb-8 pt-6 sm:justify-center sm:px-8">
      <p className="text-2xl font-semibold tracking-[-0.045em] text-fg">pampr</p>
      <div className="flex flex-col gap-3">
        <p className="text-sm">Step {n} of 2</p>
        <h1 key={title} className="display-light text-[2.25rem] sm:text-[3rem]">
          {title}
        </h1>
      </div>
      {children}
    </main>
  );
}
