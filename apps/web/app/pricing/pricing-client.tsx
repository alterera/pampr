'use client';

import { Loader2, Sparkles, Star } from 'lucide-react';
import { use, useEffect, useState } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { SiteFooter } from '@/components/discover/site-footer';
import { Benefits } from '@/components/pricing/benefits';
import { OrderSummary } from '@/components/pricing/order-summary';
import { PlanPicker, PlanPickerSkeleton } from '@/components/pricing/plan-picker';
import { PremiumActive } from '@/components/pricing/premium-active';
import { ReviewsCarousel } from '@/components/pricing/reviews-carousel';
import { useApp } from '@/components/providers';
import { ApiError } from '@/lib/api';
import { confirmPayment, openCashfreeCheckout, type CashfreeMode, type VerifyResult } from '@/lib/cashfree';
import { inr, PLAN_ORDER, SOCIAL_PROOF } from '@/lib/plans';
import type { PlanCode, Quote, SubscriptionPlan } from '@pampr/contracts';

export function PricingClient() {
  use(browser('Plans depend on the signed-in session.'));
  return (
    <AppShell fullBleed>
      <Pricing />
    </AppShell>
  );
}

type Notice = { tone: 'info' | 'error'; text: string } | null;

/** POST /subscriptions/checkout: a one-time Cashfree order, opened with the same popup as credit packs. */
interface PlanOrder {
  orderId: string;
  paymentSessionId: string;
  mode: CashfreeMode;
  amountPaise: number;
  planCode: PlanCode;
  months: number;
}

function Pricing() {
  const { me, call, requireAge, handleError, refreshMe } = useApp();
  const [plans, setPlans] = useState<SubscriptionPlan[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PlanCode>('m12');
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  /** Which plan + code the shown quote is for; differs from `wanted` while a new quote loads. */
  const [quoteKey, setQuoteKey] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const wanted = `${selected}|${appliedCode ?? ''}|${reload}`;
  const quoting = quoteKey !== wanted;

  useEffect(() => {
    call<SubscriptionPlan[]>('/subscriptions/plans')
      .then((list) => {
        const sorted = [...list].sort((a, b) => PLAN_ORDER.indexOf(a.code) - PLAN_ORDER.indexOf(b.code));
        setPlans(sorted);
        setSelected((s) => (sorted.some((p) => p.code === s) ? s : (sorted.find((p) => p.badge)?.code ?? sorted[0]?.code ?? s)));
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [call]);

  // Server-side totals for the selected plan + applied code. Stale responses are dropped.
  useEffect(() => {
    if (!plans || me?.premium) return;
    let stale = false;
    call<Quote>('/subscriptions/quote', { body: { planCode: selected, promoCode: appliedCode ?? undefined } })
      .then((q) => {
        if (stale) return;
        setQuote(q);
        setQuoteKey(wanted);
      })
      .catch((e: Error) => {
        if (stale) return;
        setNotice({ tone: 'error', text: e.message });
        setQuoteKey(wanted);
      });
    return () => {
      stale = true;
    };
  }, [plans, selected, appliedCode, wanted, call, me?.premium]);

  /** Checks a code without touching the shown quote. Returns an error for the promo field, or null once applied. */
  async function applyCode(code: string): Promise<string | null> {
    try {
      const q = await call<Quote>('/subscriptions/quote', { body: { planCode: selected, promoCode: code } });
      if (q.promoError) return q.promoError.message;
      setAppliedCode(q.promo!.code);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : 'Could not check that code.';
    }
  }

  function checkout() {
    if (!quote || busy) return;
    requireAge(async () => {
      setBusy(true);
      setNotice(null);
      try {
        const order = await call<PlanOrder>('/subscriptions/checkout', { body: { planCode: quote.plan.code, promoCode: quote.promo?.code } });
        const result = await openCashfreeCheckout(order.paymentSessionId, order.mode);
        const verify = (orderId: string) => call<VerifyResult>('/payments/verify', { body: { orderId } });
        // Popup closed or failed: ask once (money may still have moved). Otherwise poll briefly.
        const closedEarly = !!result.error && !result.paymentDetails;
        const v = closedEarly ? await verify(order.orderId) : await confirmPayment(verify, order.orderId);
        if (v.paid) {
          await refreshMe(); // flips the page to "You're Premium"
        } else if (closedEarly) {
          const msg = result.error?.message;
          setNotice({ tone: 'error', text: msg && !/closed|cancel/i.test(msg) ? msg : 'Payment not completed. You were not charged.' });
        } else {
          setNotice({ tone: 'info', text: 'We’re still confirming your payment. If money was deducted, Premium turns on within a few minutes.' });
        }
      } catch (e) {
        if (e instanceof ApiError && e.code === 'PAYMENTS_NOT_CONFIGURED') {
          setNotice({ tone: 'info', text: 'Checkout opens very soon. Your plan and promo code are ready.' });
        } else if (e instanceof ApiError && e.code.startsWith('PROMO_')) {
          setNotice({ tone: 'error', text: e.message });
          setReload((n) => n + 1); // the code may have just run out: refresh the totals
        } else {
          setNotice({ tone: 'error', text: handleError(e) ?? (e instanceof Error ? e.message : 'Something went wrong.') });
        }
      } finally {
        setBusy(false);
      }
    });
  }

  const showCheckout = !me?.premium;

  return (
    <div className={`flex flex-col gap-16 pt-8 sm:pt-12 ${showCheckout ? 'pb-24 lg:pb-0' : ''}`}>
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4">
        <header className="flex flex-col items-center gap-6 text-center">
          <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-rose-300">Pampr Premium</span>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">Choose your Plan</h1>
          <div className="flex items-stretch divide-x divide-white/10 rounded-2xl border border-white/10 bg-white/[0.03] py-3 text-sm">
            <div className="flex flex-col items-center gap-0.5 px-6 sm:px-8">
              <span className="text-zinc-400">Loved by</span>
              <span className="text-lg font-semibold text-white">{SOCIAL_PROOF.users} Users</span>
            </div>
            <div className="flex flex-col items-center gap-0.5 px-6 sm:px-8">
              <span className="flex gap-0.5 py-0.5 text-amber-400" role="img" aria-label="5 star rating">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star key={i} className="size-4 fill-current" />
                ))}
              </span>
              <span className="text-lg font-semibold text-white">{SOCIAL_PROOF.ratings} Ratings</span>
            </div>
          </div>
        </header>

        {loadError ? (
          <p className="rounded-2xl bg-red-500/10 p-4 text-sm text-red-300">{loadError}</p>
        ) : me?.premium ? (
          <PremiumActive premium={me.premium} />
        ) : (
          <section aria-label="Plans" className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
            {plans ? <PlanPicker
                plans={plans}
                value={selected}
                onChange={(code) => {
                  setSelected(code);
                  setNotice(null);
                }}
              /> : <PlanPickerSkeleton />}
            <div className="lg:sticky lg:top-20">
              <OrderSummary
                quote={quote}
                quoting={quoting}
                appliedCode={appliedCode}
                onApply={applyCode}
                onRemove={() => setAppliedCode(null)}
                onCheckout={checkout}
                busy={busy}
                notice={notice}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="benefits-title" className="flex flex-col gap-5">
          <h2 id="benefits-title" className="text-2xl font-bold text-white">
            Premium Benefits
          </h2>
          <Benefits />
        </section>

        <section aria-labelledby="reviews-title" className="flex flex-col gap-5">
          <h2 id="reviews-title" className="text-2xl font-bold text-white">
            What users are saying
          </h2>
          <ReviewsCarousel />
        </section>
      </div>
      <SiteFooter />

      {showCheckout && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-zinc-950/90 p-3 backdrop-blur lg:hidden">
          {notice && (
            <p role="status" className={`mx-auto mb-2 max-w-5xl text-xs ${notice.tone === 'error' ? 'text-red-300' : 'text-amber-200'}`}>
              {notice.text}
            </p>
          )}
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-zinc-400">{quote ? `${quote.plan.label}${quote.promo ? ` · ${quote.promo.code}` : ''}` : 'Premium'}</p>
              <p className="text-lg font-bold text-white">{quote ? `${inr(quote.dueTodayInr)} today` : '…'}</p>
            </div>
            <button
              onClick={checkout}
              disabled={!quote || busy || quoting}
              className="flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-6 py-3 font-semibold text-white shadow-lg shadow-rose-500/20 disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              Get Started
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
