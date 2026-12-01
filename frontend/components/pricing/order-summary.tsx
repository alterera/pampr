'use client';

import { BadgePercent, ChevronDown, Loader2, Lock, Sparkles, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { inr, STATEMENT_DESCRIPTOR } from '@/lib/plans';
import type { Quote } from '@/lib/types';

interface Props {
  quote: Quote | null;
  quoting: boolean;
  /** Code the user applied (kept across plan changes; the quote says whether it fits). */
  appliedCode: string | null;
  onApply: (code: string) => Promise<string | null>;
  onRemove: () => void;
  onCheckout: () => void;
  busy: boolean;
  notice: { tone: 'info' | 'error'; text: string } | null;
}

/** Order summary + promo code + the one checkout button. Totals always come from the server quote. */
export function OrderSummary({ quote, quoting, appliedCode, onApply, onRemove, onCheckout, busy, notice }: Props) {
  const promoMismatch = appliedCode && quote?.promoError ? quote.promoError : null;

  return (
    <div className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-zinc-900/80 p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-white">Order summary</h2>

      {quote ? (
        <dl className={`flex flex-col gap-3 text-sm transition-opacity ${quoting ? 'opacity-60' : ''}`}>
          <Row label={`Premium · ${quote.plan.label}`} value={inr(quote.plan.priceInr)} />
          {quote.plan.listPriceInr > quote.plan.priceInr && (
            <Row label={`Plan discount (${quote.plan.discountPct}%)`} value={`−${inr(quote.plan.listPriceInr - quote.plan.priceInr)}`} muted strike={inr(quote.plan.listPriceInr)} />
          )}
          {quote.promo && <Row label={`Promo ${quote.promo.code}`} value={`−${inr(quote.promo.discountInr)}`} accent />}
          <div className="my-1 border-t border-dashed border-white/10" />
          <div className="flex items-baseline justify-between">
            <dt className="font-medium text-white">Due today</dt>
            <dd className="text-2xl font-bold tracking-tight text-white">{inr(quote.dueTodayInr)}</dd>
          </div>
          <p className="text-xs text-zinc-400">
            Then {inr(quote.renewalPriceInr)} every {quote.intervalMonths === 1 ? 'month' : `${quote.intervalMonths} months`} until you cancel.
            {quote.promo && ' Promo applies to the first payment only.'}
          </p>
        </dl>
      ) : (
        <div className="h-40 animate-pulse rounded-2xl bg-white/5" />
      )}

      <PromoField appliedCode={appliedCode} mismatch={promoMismatch?.message ?? null} discount={quote?.promo?.discountInr ?? null} onApply={onApply} onRemove={onRemove} />

      {notice && (
        <p role="status" className={`rounded-xl p-3 text-sm ${notice.tone === 'error' ? 'bg-red-500/10 text-red-300' : 'bg-amber-400/10 text-amber-200'}`}>
          {notice.text}
        </p>
      )}

      <button
        onClick={onCheckout}
        disabled={!quote || busy || quoting}
        className="hidden w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 py-3.5 font-semibold text-white shadow-lg shadow-rose-500/20 transition hover:brightness-110 disabled:opacity-50 lg:flex"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        Get Started{quote ? ` · ${inr(quote.dueTodayInr)} today` : ''}
      </button>

      <div className="flex flex-col gap-1.5 text-xs text-zinc-500">
        <p className="flex items-center gap-1.5">
          <Lock className="size-3.5" /> Secure payment via Cashfree · UPI Autopay, cards
        </p>
        <p>Charge shown as ‘{STATEMENT_DESCRIPTOR}’ on your bank statement</p>
        <p>Cancel subscription at any time in Settings</p>
      </div>
    </div>
  );
}

function Row({ label, value, muted, accent, strike }: { label: string; value: string; muted?: boolean; accent?: boolean; strike?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={muted ? 'text-zinc-400' : accent ? 'text-emerald-300' : 'text-zinc-200'}>
        {label}
        {strike && <s className="ml-2 text-xs text-zinc-500">{strike}</s>}
      </dt>
      <dd className={`font-medium tabular-nums ${accent ? 'text-emerald-300' : muted ? 'text-zinc-400' : 'text-white'}`}>{value}</dd>
    </div>
  );
}

function PromoField({
  appliedCode,
  mismatch,
  discount,
  onApply,
  onRemove,
}: {
  appliedCode: string | null;
  mismatch: string | null;
  discount: number | null;
  onApply: (code: string) => Promise<string | null>;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const c = code.trim();
    if (!c || applying) return;
    setApplying(true);
    setError(null);
    const err = await onApply(c);
    setApplying(false);
    if (err) setError(err);
    else setCode('');
  }

  if (appliedCode) {
    return (
      <div className="flex flex-col gap-2">
        <div className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 ${mismatch ? 'border-amber-400/30 bg-amber-400/5' : 'border-emerald-400/30 bg-emerald-400/10'}`}>
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <BadgePercent className={`size-4 shrink-0 ${mismatch ? 'text-amber-300' : 'text-emerald-300'}`} />
            <span className="truncate font-semibold tracking-wide text-white">{appliedCode}</span>
            {discount != null && !mismatch && <span className="text-emerald-300">−{inr(discount)}</span>}
          </span>
          <button onClick={onRemove} className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white" aria-label={`Remove promo code ${appliedCode}`}>
            <X className="size-4" />
          </button>
        </div>
        {mismatch && <p className="text-xs text-amber-200">{mismatch}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-fit items-center gap-1.5 text-sm font-medium text-rose-300 hover:text-rose-200"
      >
        <BadgePercent className="size-4" /> Have a promo code?
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError(null);
              }}
              placeholder="Enter code"
              aria-label="Promo code"
              aria-invalid={!!error}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={24}
              autoFocus
              className={`min-w-0 flex-1 rounded-xl border bg-white/5 px-3 py-2.5 text-sm uppercase tracking-wide text-white outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-500 ${
                error ? 'border-red-500/60' : 'border-white/10 focus:border-rose-500'
              }`}
            />
            <button
              type="submit"
              disabled={!code.trim() || applying}
              className="flex min-w-20 items-center justify-center rounded-xl bg-white/10 px-4 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-40"
            >
              {applying ? <Loader2 className="size-4 animate-spin" /> : 'Apply'}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-xs text-red-300">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
