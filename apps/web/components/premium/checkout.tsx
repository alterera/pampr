'use client';

import type { PlanCode, Quote, SubscriptionPlan } from '@pampr/contracts';
import { Check, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { confirmPayment, openCashfreeCheckout, type CashfreeMode, type VerifyResult } from '@/lib/cashfree';
import { formatDate, inr, PLAN_ORDER, STATEMENT_DESCRIPTOR } from '@/lib/plans';
import { siteHref } from '@/lib/site';
import { errorText, useApp } from '../providers';
import { Button, Notice } from '../ui';

/** POST /subscriptions/checkout: a one-time Cashfree order. */
interface PlanOrder {
  orderId: string;
  paymentSessionId: string;
  mode: CashfreeMode;
}

/** Pick a plan, add a code, pay. Every amount comes from the server. Used on the Premium page and in the sheet. */
export function Checkout({ onPaid, onPaying }: { onPaid?: () => void; onPaying?: (paying: boolean) => void }) {
  const { me, call, refreshMe, toast } = useApp();
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [selected, setSelected] = useState<PlanCode>('m1');
  const [code, setCode] = useState<string | null>(null);
  /** The last price the server gave, and what it was for. */
  const [priced, setPriced] = useState<{ key: string; quote: Quote } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'bad' | 'warn'; text: string } | null>(null);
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

  async function pay() {
    if (!quote || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const order = await call<PlanOrder>('/subscriptions/checkout', { body: { planCode: quote.plan.code, promoCode: quote.promo?.code } });
      onPaying?.(true);
      const result = await openCashfreeCheckout(order.paymentSessionId, order.mode).finally(() => onPaying?.(false));
      const verify = (orderId: string) => call<VerifyResult>('/payments/verify', { body: { orderId } });
      // Closed or failed: ask once, because money may still have moved. Otherwise ask for a few seconds.
      const closed = !!result.error && !result.paymentDetails;
      const { paid } = closed ? await verify(order.orderId) : await confirmPayment(verify, order.orderId);
      if (paid) {
        const fresh = await refreshMe();
        toast(fresh?.premium ? `You’re Premium until ${formatDate(fresh.premium.until)}.` : 'You’re Premium.');
        onPaid?.();
      } else if (closed) {
        const msg = result.error?.message;
        setNotice({ tone: 'bad', text: msg && !/closed|cancel/i.test(msg) ? msg : 'The payment wasn’t completed, and you weren’t charged.' });
      } else {
        setNotice({ tone: 'warn', text: 'We’re still confirming your payment. If money left your account, Premium turns on within a few minutes.' });
      }
    } catch (e) {
      if (e instanceof ApiError && e.code.startsWith('PROMO_')) setCode(null); // the code may have just run out
      const soon = e instanceof ApiError && e.code === 'PAYMENTS_NOT_CONFIGURED';
      setNotice(soon ? { tone: 'warn', text: 'Payments open very soon. Please check back.' } : { tone: 'bad', text: errorText(e) });
    } finally {
      setBusy(false);
    }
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
                </span>
              </span>
              <span className="text-xl font-medium tabular-nums text-fg">{inr(p.priceInr)}</span>
            </label>
          );
        })}
      </fieldset>

      <PromoCode code={code} problem={quote?.promoError?.message ?? null} discount={quote?.promo?.discountInr ?? 0} onApply={apply} onRemove={() => setCode(null)} />
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <Button busy={busy} disabled={!quote} onClick={() => void pay()} className="min-h-13 text-base">
        {quote ? `Pay ${inr(quote.dueTodayInr)}` : 'Pay'}
      </Button>
      {quote && (
        <p className="text-center text-sm">
          *Fair use: {quote.includedMessages < quote.plan.messages ? 'at this price, ' : ''}up to {quote.includedMessages.toLocaleString('en-IN')} messages in {quote.plan.label}, on any days you like.
          After that, you get the free number a day.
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
