'use client';

import { Coins, Crown, Loader2, Mail, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useState, type ReactNode } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { formatDate, inr } from '@/lib/plans';
import type { MySubscription } from '@/lib/types';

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
  const { me, call, refreshMe, openPurchase } = useApp();
  const [sub, setSub] = useState<MySubscription | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    call<MySubscription | null>('/subscriptions/me')
      .then(setSub)
      .catch((e: Error) => setError(e.message));
  }, [call]);

  async function cancel() {
    setCancelling(true);
    setError(null);
    try {
      setSub(await call<MySubscription>('/subscriptions/cancel', { method: 'POST' }));
      setConfirming(false);
      await refreshMe();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not cancel. Please try again.');
    } finally {
      setCancelling(false);
    }
  }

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
                    {inr(sub.renewalPriceInr)} every {sub.plan.intervalMonths === 1 ? 'month' : `${sub.plan.intervalMonths} months`}
                  </p>
                </div>
              </div>
              <StatusPill cancelled={sub.status === 'CANCELLED'} />
            </div>

            {sub.currentPeriodEnd && (
              <p className="rounded-2xl bg-white/5 p-3 text-sm text-zinc-300">
                {sub.status === 'CANCELLED' ? (
                  <>
                    Your subscription is cancelled. Premium stays active until <strong className="text-white">{formatDate(sub.currentPeriodEnd)}</strong>, and you won’t be charged again.
                  </>
                ) : (
                  <>
                    Next renewal on <strong className="text-white">{formatDate(sub.currentPeriodEnd)}</strong>.
                  </>
                )}
              </p>
            )}

            {sub.status === 'ACTIVE' &&
              (confirming ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-red-500/30 bg-red-500/5 p-4">
                  <p className="text-sm text-zinc-200">
                    Cancel Premium? You keep every benefit until {sub.currentPeriodEnd ? formatDate(sub.currentPeriodEnd) : 'the end of this period'}, then your plan won’t renew.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={cancel}
                      disabled={cancelling}
                      className="flex items-center gap-2 rounded-full bg-red-500/90 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                    >
                      {cancelling && <Loader2 className="size-4 animate-spin" />} Yes, cancel subscription
                    </button>
                    <button onClick={() => setConfirming(false)} className="rounded-full px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-white/10">
                      Keep Premium
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setConfirming(true)} className="w-fit text-sm font-medium text-zinc-400 underline-offset-4 hover:text-red-300 hover:underline">
                  Cancel subscription
                </button>
              ))}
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

function StatusPill({ cancelled }: { cancelled: boolean }) {
  return cancelled ? (
    <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300">Cancelled</span>
  ) : (
    <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">Active</span>
  );
}
