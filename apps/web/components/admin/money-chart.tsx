'use client';

import type { AdminCosts } from '@pampr/contracts';
import { useState, type KeyboardEvent } from 'react';
import { inr } from '@/lib/plans';
import { DataTable } from './ui';

type Day = AdminCosts['days'][number];

const SERIES = [
  { key: 'receivedInr', label: 'Received', colour: 'bg-chart-in' },
  { key: 'costInr', label: 'AI cost', colour: 'bg-chart-out' },
] as const;

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const rupees = (n: number) => inr(Math.round(n * 100) / 100);

/** A round number at or above the highest bar, so the lines have clean labels. */
function ceiling(max: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  return [1, 2, 4, 6, 8, 10].map((m) => m * unit).find((v) => v >= max) ?? max;
}

/** Long periods are shown by week, so the bars stay wide enough to point at. */
function grouped(days: Day[]) {
  if (days.length <= 31) return days.map((d) => ({ label: dayLabel(d.day), receivedInr: d.receivedInr, costInr: d.costInr }));
  const weeks: Day[][] = [];
  for (let end = days.length; end > 0; end -= 7) weeks.unshift(days.slice(Math.max(0, end - 7), end));
  const sum = (w: Day[], k: 'receivedInr' | 'costInr') => w.reduce((n, d) => n + d[k], 0);
  return weeks.map((w) => ({ label: `${dayLabel(w[0].day)} to ${dayLabel(w.at(-1)!.day)}`, receivedInr: sum(w, 'receivedInr'), costInr: sum(w, 'costInr') }));
}

/** What came in and what AI cost, side by side for each day. */
export function MoneyChart({ days }: { days: Day[] }) {
  const [at, setAt] = useState<number | null>(null);
  const bars = grouped(days);
  const max = ceiling(Math.max(...bars.flatMap((b) => [b.receivedInr, b.costInr])));
  const shown = at === null ? null : bars[at];

  function onKeyDown(e: KeyboardEvent) {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    setAt((i) => Math.min(bars.length - 1, Math.max(0, (i ?? (step > 0 ? -1 : bars.length)) + step)));
  }

  return (
    <div className="flex flex-col gap-6">
      <ul className="flex gap-5 text-sm">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden className={`size-2.5 rounded-full ${s.colour}`} /> {s.label}
          </li>
        ))}
      </ul>

      <div className="flex gap-3">
        <div aria-hidden className="flex h-56 flex-col justify-between text-right text-sm leading-none tabular-nums">
          {[max, max / 2, 0].map((v) => (
            <span key={v} className="h-0 -translate-y-1.5">
              {inr(v)}
            </span>
          ))}
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label="Received and AI cost. Use the left and right arrow keys to read each bar."
          onKeyDown={onKeyDown}
          onBlur={() => setAt(null)}
          onPointerLeave={() => setAt(null)}
          className="relative min-w-0 flex-1 rounded-sm"
        >
          <div aria-hidden className="absolute inset-x-0 top-0 flex h-56 flex-col justify-between">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-px bg-rule" />
            ))}
          </div>
          <div className="relative flex h-56">
            {bars.map((b, i) => (
              <div
                key={b.label}
                onPointerEnter={() => setAt(i)}
                onPointerDown={() => setAt(i)}
                className={`flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 px-px ${at === i ? 'bg-white/8' : ''}`}
              >
                {SERIES.map((s) => (
                  <span
                    key={s.key}
                    className={`w-full max-w-4 rounded-t-[4px] transition-[height] duration-200 ${s.colour}`}
                    // Anything above zero stays visible.
                    style={{ height: b[s.key] ? `max(2px, ${(b[s.key] / max) * 100}%)` : 0 }}
                  />
                ))}
              </div>
            ))}
          </div>
          <p aria-hidden className="mt-2 flex justify-between text-sm">
            <span>{dayLabel(days[0].day)}</span>
            <span>{dayLabel(days.at(-1)!.day)}</span>
          </p>
          <div role="status" className="pointer-events-none absolute inset-x-0 top-2">
            {shown && (
              <div
                className="absolute w-max rounded-2xl border border-rule bg-ink-2 px-3.5 py-2.5 text-sm"
                // Beside the bar, on the side with more room.
                style={at! < bars.length / 2 ? { left: `calc(${((at! + 1) / bars.length) * 100}% + 0.5rem)` } : { right: `calc(${((bars.length - at!) / bars.length) * 100}% + 0.5rem)` }}
              >
                <p>{shown.label}</p>
                {SERIES.map((s) => (
                  <p key={s.key} className="flex items-center gap-2">
                    <span aria-hidden className={`size-2 rounded-full ${s.colour}`} />
                    <span className="font-medium tabular-nums text-fg">{rupees(shown[s.key])}</span> {s.label}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <details>
        <summary className="inline-link w-fit cursor-pointer">Show as a table</summary>
        <div className="mt-4">
          <DataTable head={['When', 'Received', 'AI cost']} rows={[...bars].reverse().map((b) => [b.label, rupees(b.receivedInr), rupees(b.costInr)])} />
        </div>
      </details>
    </div>
  );
}
