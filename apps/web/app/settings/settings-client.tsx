'use client';

import { Coins, Crown, Mail, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useState, type ReactNode } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { formatDate, inr } from '@/lib/plans';
import type { MySubscription } from '@pampr/contracts';

export function SettingsClient() {
  use(browser('Settings depend on the signed-in session.'));
  return (
    <AppShell>
      <Settings />
    </AppShell>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-zinc-900/80 p-5 sm:p-6">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">{title}</h2>
      {children}
    </section>
  );
}

function Settings() {
  const { me, call, openPurchase } = useApp();
  const [sub, setSub] = useState<MySubscription | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    call<MySubscription | null>('/subscriptions/me')
      .then(setSub)
      .catch((e: Error) => setError(e.message));
  }, [call]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <h1 className="text-2xl font-bold text-white">Settings</h1>

      <Section title="Subscription">
        {error && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        {sub === undefined && !error && <div className="h-24 animate-pulse rounded-2xl bg-white/5" />}

        {sub === null && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-white">Free plan</p>
              <p className="text-sm text-zinc-400">Upgrade for unlimited messages and 100 tokens every month.</p>
            </div>
            <Link
              href="/pricing"
              className="flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Sparkles className="size-4" /> See plans
            </Link>
          </div>
        )}

        {sub && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-zinc-900">
                  <Crown className="size-5" />
                </span>
                <div>
                  <p className="font-semibold text-white">Premium · {sub.plan.label}</p>
                  <p className="text-sm text-zinc-400">
                    {sub.provider === 'manual' ? 'Granted by Pampr' : `Paid ${inr(sub.firstChargeInr)} once`}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">Active</span>
            </div>

            {sub.currentPeriodEnd && (
              <p className="rounded-2xl bg-white/5 p-3 text-sm text-zinc-300">
                Premium is active until <strong className="text-white">{formatDate(sub.currentPeriodEnd)}</strong>. It doesn’t renew automatically, so you’ll never be
                charged again without choosing to.{' '}
                <Link href="/pricing" className="font-medium text-rose-300 hover:text-rose-200">
                  See plans
                </Link>
              </p>
            )}

            {me?.mediaAllowance && (
              <div className="flex flex-col gap-2 rounded-2xl bg-white/5 p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-300">Photo &amp; video unlocks this month</span>
                  <span className="font-semibold text-white">
                    {me.mediaAllowance.remaining} of {me.mediaAllowance.limit} left
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500"
                    style={{ width: `${me.mediaAllowance.limit ? (me.mediaAllowance.remaining / me.mediaAllowance.limit) * 100 : 0}%` }}
                  />
                </div>
              </div>
            )}

          </div>
        )}
      </Section>

      <Section title="Account">
        <div className="flex flex-col divide-y divide-white/5">
          <div className="flex items-center gap-3 py-3 first:pt-0">
            <Mail className="size-4 text-zinc-500" />
            <span className="flex-1 text-sm text-zinc-400">Email</span>
            <span className="truncate text-sm text-white">{me?.email}</span>
          </div>
          <div className="flex items-center gap-3 py-3 last:pb-0">
            <Coins className="size-4 text-amber-400" />
            <span className="flex-1 text-sm text-zinc-400">Credits</span>
            <span className="text-sm font-semibold text-white">{me?.creditBalance.toLocaleString('en-IN')}</span>
            <button onClick={() => openPurchase()} className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/15">
              Top up
            </button>
          </div>
        </div>
      </Section>
    </div>
  );
}
