'use client';

import type { InterestedIn } from '@pampr/contracts';
import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState, type ReactNode } from 'react';
import { browser } from 'react-dom';
import { CompanionCard, matches, WHO } from '@/components/companion-card';
import { FollowButton } from '@/components/follow-button';
import { useApp } from '@/components/providers';
import { Button, FullPageSpinner } from '@/components/ui';
import { useCompanions } from '@/components/use-companions';
import { siteHref } from '@/lib/site';

const FOLLOW_AT_LEAST = 3;

/** First visit: confirm 18+, say who you like, follow three. What's already answered is skipped. */
export function Welcome() {
  use(browser('The first visit depends on the signed-in session.'));
  const { status, me, call, refreshMe, handleError } = useApp();
  const router = useRouter();
  const companions = useCompanions();
  const [adult, setAdult] = useState(false);
  const [who, setWho] = useState<InterestedIn | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === 'out') router.replace('/signin');
    // Came back later with everything answered.
    if (me?.ageConfirmed && me.interestedIn && !who) router.replace('/');
  }, [status, me, who, router]);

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
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="size-6 accent-red" />I’m 18 or older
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

  if (!who)
    return (
      <Step n={2} title="Who would you like to meet?">
        <div className="flex flex-col">
          {WHO.map((w) => (
            <button
              key={w.value}
              type="button"
              disabled={busy}
              onClick={() => setWho(w.value)}
              className="group flex min-h-20 cursor-pointer items-center justify-between border-t border-rule text-left text-2xl font-light text-fg last:border-b"
            >
              {w.label}
              <ArrowRight className="size-6 text-muted transition-transform group-hover:translate-x-1 group-hover:text-fg" aria-hidden />
            </button>
          ))}
        </div>
      </Step>
    );

  const list = (companions ?? []).filter((c) => matches(c, who));
  const left = Math.max(0, Math.min(FOLLOW_AT_LEAST, list.length) - me.following.length);
  return (
    <Step n={3} title="Follow three you like" wide>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
        {list.map((c) => (
          <li key={c.id}>
            <CompanionCard c={c} plain>
              <FollowButton id={c.id} name={c.name} className="w-full" />
            </CompanionCard>
          </li>
        ))}
      </ul>
      <div className="sticky bottom-4 flex justify-center">
        <Button
          disabled={left > 0}
          busy={busy}
          onClick={() => void run(() => call('/me', { method: 'PATCH', body: { interestedIn: who } }).then(refreshMe).then(() => router.replace('/')))}
          className="min-h-13 px-7 text-base disabled:opacity-100 disabled:grayscale"
        >
          {left > 0 ? `Pick ${left} more` : 'Open my feed'}
        </Button>
      </div>
    </Step>
  );
}

function Step({ n, title, wide, children }: { n: number; title: string; wide?: boolean; children: ReactNode }) {
  return (
    <main className={`mx-auto flex w-full flex-1 flex-col gap-9 px-5 pb-8 pt-6 sm:px-8 ${wide ? 'max-w-5xl' : 'max-w-xl sm:justify-center'}`}>
      <p className="text-2xl font-semibold tracking-[-0.045em] text-fg">pampr</p>
      <div className="flex flex-col gap-3">
        <p className="text-sm">Step {n} of 3</p>
        <h1 key={title} className="display-light text-[2.25rem] sm:text-[3rem]">
          {title}
        </h1>
      </div>
      {children}
    </main>
  );
}
