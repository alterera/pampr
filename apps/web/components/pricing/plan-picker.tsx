'use client';

import { Check } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
import { inr } from '@/lib/plans';
import type { PlanCode, SubscriptionPlan } from '@pampr/contracts';

/** Selectable plan cards (a radio group: arrow keys move the selection). */
export function PlanPicker({ plans, value, onChange }: { plans: SubscriptionPlan[]; value: PlanCode; onChange: (code: PlanCode) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKey(e: KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + plans.length) % plans.length;
    onChange(plans[next].code);
    refs.current[next]?.focus();
  }

  return (
    <div role="radiogroup" aria-label="Choose a plan" className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-2">
      {plans.map((p, i) => {
        const active = p.code === value;
        return (
          <button
            key={p.code}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(p.code)}
            onKeyDown={(e) => onKey(e, i)}
            className={`group relative flex flex-col gap-3 rounded-3xl border p-5 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-rose-400 ${
              active
                ? 'border-rose-500 bg-gradient-to-br from-rose-500/15 via-fuchsia-500/10 to-transparent shadow-lg shadow-rose-500/10'
                : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
            }`}
          >
            {p.badge && (
              <span className="absolute -top-3 left-5 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-md shadow-rose-500/30">
                {p.badge}
              </span>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className={`flex size-5 items-center justify-center rounded-full border transition ${active ? 'border-rose-500 bg-rose-500' : 'border-white/25'}`}
                >
                  {active && <Check className="size-3.5 text-white" strokeWidth={3} />}
                </span>
                <span className="text-base font-semibold text-white">{p.label}</span>
              </span>
              {p.discountPct > 0 && (
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">{p.discountPct}% off</span>
              )}
            </div>
            <div>
              <p className="text-white">
                <span className="text-3xl font-bold tracking-tight">{inr(p.perMonthInr)}</span>
                <span className="text-sm text-zinc-400">/month</span>
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                {p.intervalMonths > 1 ? (
                  <>
                    {p.listPriceInr > p.priceInr && <s className="mr-1.5 text-zinc-500">{inr(p.listPriceInr)}</s>}
                    {inr(p.priceInr)} once for {p.intervalMonths} months
                  </>
                ) : (
                  `${inr(p.priceInr)} once for 1 month`
                )}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function PlanPickerSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-2" aria-busy="true" aria-label="Loading plans">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-[132px] animate-pulse rounded-3xl bg-white/5" />
      ))}
    </div>
  );
}
