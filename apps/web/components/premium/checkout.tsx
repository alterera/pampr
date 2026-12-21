'use client';

import type { PlanCode, Quote, SubscriptionPlan } from '@pampr/contracts';
import { Check, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { count, formatDate, inr, PLAN_ORDER, STATEMENT_DESCRIPTOR } from '@/lib/plans';
import { siteHref } from '@/lib/site';
import { errorText, useApp } from '../providers';
import { Button, Notice } from '../ui';
import { usePayment, type PayNotice, type PaymentOrder } from './use-payment';

/** Pick a plan, add a code, pay. Every amount comes from the server. Used on the Premium page and in the sheet. */
export function Checkout({ onPaid, onPaying }: { onPaid?: () => void; onPaying?: (paying: boolean) => void }) {
  const { me, call, refreshMe, toast } = useApp();
  const pay = usePayment(onPaying);
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [selected, setSelected] = useState<PlanCode>('m1');
  const [code, setCode] = useState<string | null>(null);
  /** The last price the server gave, and what it was for. */
  const [priced, setPriced] = useState<{ key: string; quote: Quote } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<PayNotice | null>(null);
  const key = `${selected}|${code ?? ''}`;
  const quote = priced?.key === key ? priced.quote : null;

  useEffect(() => {
    call<SubscriptionPlan[]>('/subscriptions/plans')
      .then((list) => {
        setPlans([...list].sort((a, b) => PLAN_ORDER.indexOf(a.code) - PLAN_ORDER.indexOf(b.code)));
        setSelected((s) => (list.some((p) => p.code === s) ? s : (list[0]?.code ?? s)));
      })
      .catch((e: unknown) => setNotice({ tone: 'bad', text: errorText(e) }));
  }, [call]);

  useEffect(() => {
    let stale = false;
    call<Quote>('/subscriptions/quote', { body: { planCode: selected, promoCode: code ?? undefined } })
      .then((q) => !stale && setPriced({ key, quote: q }))
      .catch((e: unknown) => !stale && setNotice({ tone: 'bad', text: errorText(e) }));
    return () => {
      stale = true;
    };
  }, [call, selected, code, key]);

  async function apply(value: string): Promise<string | null> {
    try {
      const q = await call<Quote>('/subscriptions/quote', { body: { planCode: selected, promoCode: value } });
      if (q.promoError) return q.promoError.message;
      setCode(q.promo!.code);
      return null;
    } catch (e) {
      return errorText(e);
    }
  }

  async function buy() {
    if (!quote || busy) return;
    setBusy(true);
    setNotice(null);
    const problem = await pay(async () => {
      try {
        return await call<PaymentOrder>('/subscriptions/checkout', { body: { planCode: quote.plan.code, promoCode: quote.promo?.code } });
      } catch (e) {
        if (e instanceof ApiError && e.code.startsWith('PROMO_')) setCode(null); // the code may have just run out
        throw e;
      }
    });
    setBusy(false);
    if (problem) return setNotice(problem);
    const fresh = await refreshMe();
    toast(fresh?.premium ? `You’re Premium until ${formatDate(fresh.premium.until)}. You have ${count(fresh.tokens, 'token')}.` : 'You’re Premium.');
    onPaid?.();
  }

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="grid gap-2.5">
        <legend className="sr-only">Choose how long</legend>
        {!plans && [0, 1, 2].map((i) => <div key={i} className="wait h-[4.75rem]" />)}
        {plans?.map((p) => {
          const on = p.code === selected;
          return (
            <label
              key={p.code}
              className={`flex min-h-[4.75rem] cursor-pointer items-center gap-4 rounded-3xl border-2 px-4 py-3 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-white ${on ? 'border-red bg-red/15' : 'border-transparent bg-card hover:bg-white/10'}`}
            >
              <input
                type="radio"
                name="plan"
                value={p.code}
                checked={on}
                onChange={() => {
                  setSelected(p.code);
                  setNotice(null);
                }}
                className="sr-only"
              />
              <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-red bg-red' : 'border-white/40'}`}>
                {on && <Check className="size-4 text-white" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[1.0625rem] font-medium text-fg">
                  {p.label}
                  {p.badge && <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-ink">{p.badge}</span>}
                </span>
                <span className="text-sm">
                  {inr(p.perDayInr)} a day{p.discountPct > 0 && `, ${p.discountPct}% less`}
                  {p.tokens > 0 && <span className="block text-fg">With {count(p.tokens, 'token')}</span>}
                </span>
              </span>
              <span className="text-xl font-medium tabular-nums text-fg">{inr(p.priceInr)}</span>
            </label>
          );
        })}
      </fieldset>

      <PromoCode code={code} problem={quote?.promoError?.message ?? null} discount={quote?.promo?.discountInr ?? 0} onApply={apply} onRemove={() => setCode(null)} />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <Button busy={busy} disabled={!quote} onClick={() => void buy()} className="min-h-13 text-base">
        {quote ? `Pay ${inr(quote.dueTodayInr)}` : 'Pay'}
      </Button>
      {quote && (
        <p className="text-center text-sm">
          *Fair use: {quote.includedMessages < quote.plan.messages ? 'at this price, ' : ''}up to {quote.includedMessages.toLocaleString('en-IN')} messages in {quote.plan.label}, on any days you like.
          After that, you get the free number a day.
          {quote.plan.tokens > 0 &&
            ` ${quote.includedTokens < quote.plan.tokens ? 'At this price it includes' : 'Includes'} ${count(quote.includedTokens, 'token')} for private content. They can be spent while you have Premium.`}
        </p>
      )}
      <p className="text-center text-sm">
        One payment{me?.premium && ', added to the time you have left'}. It never renews by itself. UPI, cards and netbanking through Cashfree, shown as {STATEMENT_DESCRIPTOR} on your statement. By
        paying you agree to the{' '}
        <a href={siteHref('/terms')} target="_blank" rel="noreferrer" className="inline-link">
          terms
        </a>
        .
      </p>
    </div>
  );
}

function PromoCode({
  code,
  problem,
  discount,
  onApply,
  onRemove,
}: {
  code: string | null;
  problem: string | null;
  discount: number;
  onApply: (code: string) => Promise<string | null>;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    const err = await onApply(value.trim());
    setBusy(false);
    setError(err);
    if (!err) setValue('');
  }

  if (code)
    return (
      <div className="flex items-center gap-2 rounded-2xl bg-card py-1 pl-4 pr-1">
        <p role="status" className="flex-1">
          <span className="font-medium text-fg">{code}</span> {problem ? <span className="text-warn">{problem}</span> : <span className="text-ok">takes off {inr(discount)}</span>}
        </p>
        <button type="button" onClick={onRemove} aria-label={`Remove code ${code}`} className="icon-btn">
          <X className="size-5" />
        </button>
      </div>
    );
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-link min-h-11 w-fit cursor-pointer self-center">
        I have a code
      </button>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value.toUpperCase());
            setError(null);
          }}
          autoFocus
          aria-label="Promo code"
          aria-invalid={!!error}
          aria-describedby={error ? 'promo-error' : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={24}
          className="field"
        />
        <Button type="submit" variant="white" busy={busy}>
          Apply
        </Button>
      </div>
      {error && (
        <p id="promo-error" role="alert" className="text-sm text-bad">
          {error}
        </p>
      )}
    </form>
  );
}
