import { Crown, Settings } from 'lucide-react';
import Link from 'next/link';
import { formatDate, PLAN_LABELS } from '@/lib/plans';
import type { Me } from '@/lib/types';

/** Shown on /pricing instead of the plan picker when the user already has Premium. */
export function PremiumActive({ premium }: { premium: NonNullable<Me['premium']> }) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-rose-500/40 bg-gradient-to-br from-rose-500/20 via-fuchsia-600/10 to-indigo-900/20 p-6 sm:p-8">
      <div className="absolute -right-16 -top-16 size-56 rounded-full bg-fuchsia-500/20 blur-3xl" aria-hidden />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-zinc-900 shadow-lg shadow-amber-500/20">
            <Crown className="size-6" />
          </span>
          <div>
            <p className="text-xl font-bold text-white">You’re Premium</p>
            <p className="text-sm text-zinc-300">
              {PLAN_LABELS[premium.planCode]} plan · {premium.cancelAtPeriodEnd ? 'ends' : 'renews'} on {formatDate(premium.until)}
            </p>
          </div>
        </div>
        <Link
          href="/settings"
          className="flex w-fit items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
        >
          <Settings className="size-4" /> Manage in Settings
        </Link>
      </div>
    </div>
  );
}
