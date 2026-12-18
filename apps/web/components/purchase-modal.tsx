'use client';

import { CheckCircle2, Coins, Loader2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { confirmPayment, openCashfreeCheckout, type CashfreeMode, type VerifyResult } from '@/lib/cashfree';
import type { CreditPackage } from '@pampr/contracts';
import { Modal } from './modal';
import { useApp } from './providers';

const BADGES: Record<string, string> = { Popular: 'Best value', Whale: 'Most credits' };

interface OrderView {
  orderId: string;
  paymentSessionId: string;
  mode: CashfreeMode;
  amountPaise: number;
  credits: number;
  packageName: string;
}

export function PurchaseModal({ open, reason, onClose }: { open: boolean; reason?: string; onClose: () => void }) {
  const { call, requireAge, setBalance, handleError } = useApp();
  const [packages, setPackages] = useState<CreditPackage[] | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!packages) {
      api<CreditPackage[]>('/packages')
        .then((p) => {
          setPackages(p);
          setSelected(p.find((x) => x.name === 'Popular')?.id ?? p[0]?.id ?? null);
        })
        .catch((e: Error) => setError(e.message));
    }
    if (enabled === null) {
      api<{ enabled: boolean }>('/payments/config')
        .then((c) => setEnabled(c.enabled))
        .catch(() => setEnabled(false));
    }
  }, [open, packages, enabled]);

  function buy() {
    if (!selected || busy) return;
    requireAge(async () => {
      setBusy(true);
      setError(null);
      try {
        const order = await call<OrderView>('/payments/create-order', { body: { packageId: selected } });
        const result = await openCashfreeCheckout(order.paymentSessionId, order.mode);
        if (result.error && !result.paymentDetails) {
          // Closed the popup or the payment failed. Still ask the server, in case money moved.
          const v = await call<VerifyResult>('/payments/verify', { body: { orderId: order.orderId } });
          if (v.paid) {
            setBalance(v.balance);
            setSuccess(`${order.credits.toLocaleString('en-IN')} credits added. Enjoy!`);
          } else {
            setError(result.error.message && !/closed|cancel/i.test(result.error.message) ? result.error.message : 'Payment not completed. You were not charged.');
          }
          return;
        }
        const v = await confirmPayment((orderId) => call<VerifyResult>('/payments/verify', { body: { orderId } }), order.orderId);
        if (v.paid) {
          setBalance(v.balance);
          setSuccess(`${order.credits.toLocaleString('en-IN')} credits added. Enjoy!`);
        } else {
          setError('We’re still confirming your payment. If money was deducted, your credits will appear within a few minutes.');
        }
      } catch (e) {
        if (e instanceof ApiError && e.code === 'PAYMENTS_NOT_CONFIGURED') setEnabled(false);
        else setError(handleError(e) ?? (e instanceof Error ? e.message : 'Something went wrong.'));
      } finally {
        setBusy(false);
      }
    });
  }

  const pkg = packages?.find((p) => p.id === selected);
  const close = () => {
    setSuccess(null);
    setError(null);
    onClose();
  };

  return (
    <Modal open={open} onClose={close}>
      <div className="flex flex-col gap-5">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold text-white">
            <Coins className="size-5 text-amber-400" /> Get credits
          </h2>
          <p className="mt-1 text-sm text-zinc-400">{reason ?? 'Credits unlock exclusive posts and let you chat. They never expire.'}</p>
        </div>

        {success ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <CheckCircle2 className="size-12 text-emerald-400" />
            <p className="text-lg font-semibold text-white">{success}</p>
            <button onClick={close} className="mt-2 rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/15">
              Continue
            </button>
          </div>
        ) : (
          <>
            {error && <p className="text-sm text-red-400">{error}</p>}
            {!packages && !error && <div className="h-48 animate-pulse rounded-2xl bg-white/5" />}

            <div className="grid grid-cols-2 gap-3">
              {packages?.map((p) => {
                const active = selected === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelected(p.id)}
                    className={`relative flex flex-col items-start gap-1 rounded-2xl border p-4 text-left transition ${
                      active ? 'border-rose-500 bg-rose-500/10' : 'border-white/10 bg-white/5 hover:border-white/25'
                    }`}
                  >
                    {BADGES[p.name] && (
                      <span className="absolute -top-2 right-3 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                        {BADGES[p.name]}
                      </span>
                    )}
                    <span className="text-xs font-medium uppercase tracking-wide text-zinc-400">{p.name}</span>
                    <span className="text-2xl font-bold text-white">{p.totalCredits.toLocaleString('en-IN')}</span>
                    <span className="text-xs text-emerald-400">
                      {p.baseCredits.toLocaleString('en-IN')} + {p.bonusCredits.toLocaleString('en-IN')} bonus
                    </span>
                    <span className="mt-2 text-lg font-semibold text-white">₹{p.priceInr}</span>
                  </button>
                );
              })}
            </div>

            {enabled === false ? (
              <>
                <button disabled className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 py-3 font-semibold text-white opacity-50">
                  <Sparkles className="size-4" /> Checkout coming soon
                </button>
                <p className="text-center text-xs text-zinc-500">Secure UPI / card payments are coming soon. Admins can grant test credits from the Admin page.</p>
              </>
            ) : (
              <>
                <button
                  onClick={buy}
                  disabled={!pkg || busy || enabled === null}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 py-3 font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                  {pkg ? `Pay ₹${pkg.priceInr} · ${pkg.totalCredits.toLocaleString('en-IN')} credits` : 'Choose a pack'}
                </button>
                <p className="text-center text-xs text-zinc-500">Secure payment via Cashfree · UPI, cards, netbanking · Credits never expire</p>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
