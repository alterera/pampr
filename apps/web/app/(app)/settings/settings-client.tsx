'use client';

import type { Me } from '@pampr/contracts';
import { ChevronRight, Shield } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { WHO } from '@/components/companion-card';
import { NicknameDialog } from '@/components/nickname';
import { useApp } from '@/components/providers';
import { Button, ButtonLink, PageTitle, Segmented, Toggle } from '@/components/ui';
import { count, formatDate, PLAN_LABELS } from '@/lib/plans';
import { siteHref } from '@/lib/site';
import { clock } from '@/lib/time';

const LINKS = [
  { href: '/contact', label: 'Help and complaints' },
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/about', label: 'About Pampr' },
];

export function Settings() {
  const { me, call, patchMe, signOut, handleError } = useApp();
  const [naming, setNaming] = useState(false);
  if (!me) return null;

  async function save(part: Partial<Pick<Me, 'interestedIn' | 'allowPings'>>) {
    const before = { interestedIn: me!.interestedIn, allowPings: me!.allowPings };
    patchMe(part);
    try {
      await call('/me', { method: 'PATCH', body: part });
    } catch (e) {
      patchMe(before);
      handleError(e);
    }
  }

  const { used, limit, remaining, resetsAt } = me.messages;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 px-4 pt-8 sm:px-8 md:pt-12">
      <PageTitle sub={me.email}>Settings</PageTitle>

      {me.premium ? (
        <section className="flex flex-col gap-4 rounded-[1.75rem] bg-card p-6 sm:flex-row sm:items-center">
          <div className="flex-1">
            <h2 className="title-sm">Premium, {PLAN_LABELS[me.premium.planCode]}</h2>
            <p>
              Until {formatDate(me.premium.until)}. It won’t renew by itself. You have {count(me.tokens, 'token')}.
            </p>
          </div>
          <ButtonLink href="/pricing" variant="white">
            Add more time
          </ButtonLink>
        </section>
      ) : (
        <section className="flex flex-col gap-5 rounded-[1.75rem] bg-card p-6">
          <div>
            <h2 className="title-sm">{remaining ? `${remaining} free messages left today` : 'No free messages left today'}</h2>
            <p>You get new ones at {clock(resetsAt)}.</p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Free messages used today" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit}>
            <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, (used / Math.max(1, limit)) * 100)}%` }} />
          </div>
          <ButtonLink href="/pricing" className="self-start">
            Go Premium
          </ButtonLink>
        </section>
      )}

      <section className="flex flex-col">
        <Row label="Show me">
          <Segmented label="Show me" value={me.interestedIn!} options={WHO} onChange={(v) => void save({ interestedIn: v })} />
        </Row>
        <Row label="Your name in live rooms" hint={me.nickname ?? 'You haven’t picked one yet.'}>
          <Button variant="plain" onClick={() => setNaming(true)}>
            {me.nickname ? 'Change' : 'Pick a name'}
          </Button>
        </Row>
        <Row label="They can write first" hint="At most one message a day, from someone you chat with.">
          <Toggle label="They can write first" checked={me.allowPings} onChange={(v) => void save({ allowPings: v })} />
        </Row>
      </section>

      <nav aria-label="Help and legal" className="flex flex-col">
        {me.role === 'ADMIN' && (
          <Link href="/admin" className="flex min-h-14 items-center gap-3 border-t border-rule text-fg">
            <Shield className="size-5" aria-hidden /> <span className="flex-1">Admin</span>
            <ChevronRight className="size-5 text-muted" aria-hidden />
          </Link>
        )}
        {LINKS.map((l) => (
          <a key={l.href} href={siteHref(l.href)} className="flex min-h-14 items-center border-t border-rule text-fg last:border-b">
            <span className="flex-1">{l.label}</span>
            <ChevronRight className="size-5 text-muted" aria-hidden />
          </a>
        ))}
      </nav>

      <div className="flex flex-col gap-5">
        <Button variant="plain" onClick={() => void signOut()} className="self-start">
          Log out
        </Button>
        <p className="text-sm">
          Everyone you meet on Pampr is a fictional adult character, written and drawn with AI. If you’re going through a hard time, please talk to someone who can help: Tele-MANAS is free, day and
          night, on 14416.
        </p>
      </div>
      {naming && <NicknameDialog onClose={() => setNaming(false)} />}
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-rule py-4 last:border-b">
      <div className="min-w-16 flex-1">
        <p className="text-fg">{label}</p>
        {hint && <p className="text-sm">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
