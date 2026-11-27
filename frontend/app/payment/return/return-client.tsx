'use client';

import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import { browser } from 'react-dom';
import { AppShell } from '@/components/app-shell';
import { useApp } from '@/components/providers';
import { ApiError } from '@/lib/api';
import { confirmPayment, type VerifyResult } from '@/lib/cashfree';

/**
 * Cashfree sends the user here after redirect-based payments (UPI apps, 3-D Secure).
 * The server confirms with Cashfree; nothing in the URL is trusted.
 */
export function ReturnClient() {
  use(browser('Payment confirmation depends on the signed-in session.'));
  return (
    <AppShell>
      <Confirm />
    </AppShell>
  );
}

function Confirm() {
  const orderId = useSearchParams().get('order_id') ?? '';
  const { call, setBalance } = useApp();
  const [state, setState] = useState<{ status: 'checking' | 'paid' | 'pending' | 'error'; message?: string; credited?: number }>({ status: 'checking' });

  useEffect(() => {
    if (!/^[A-Za-z0-9_-]{3,45}$/.test(orderId)) return;
    let cancelled = false;
    confirmPayment((id) => call<VerifyResult>('/payments/verify', { body: { orderId: id } }), orderId)
      .then((v) => {
        if (cancelled) return;
        setBalance(v.balance);
        setState(v.paid ? { status: 'paid', credited: v.credited } : { status: 'pending' });
      })
      .catch((e: unknown) => !cancelled && setState({ status: 'error', message: e instanceof ApiError ? e.message : 'Could not confirm the payment.' }));
    return () => {
      cancelled = true;
    };
  }, [orderId, call, setBalance]);

  const invalid = !/^[A-Za-z0-9_-]{3,45}$/.test(orderId);
  const s = invalid ? { status: 'error' as const, message: 'This payment link is missing its order reference.' } : state;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-3xl border border-white/10 bg-zinc-900 p-8 text-center">
      {s.status === 'checking' && (
        <>
          <Loader2 className="size-10 animate-spin text-rose-400" />
          <p className="text-lg font-semibold text-white">Confirming your payment…</p>
        </>
      )}
      {s.status === 'paid' && (
        <>
          <CheckCircle2 className="size-12 text-emerald-400" />
          <p className="text-lg font-semibold text-white">{s.credited ? `${s.credited.toLocaleString('en-IN')} credits added` : 'Payment confirmed'}</p>
          <p className="text-sm text-zinc-400">Your credits never expire.</p>
        </>
      )}
      {s.status === 'pending' && (
        <>
          <Clock className="size-12 text-amber-400" />
          <p className="text-lg font-semibold text-white">Payment not confirmed yet</p>
          <p className="text-sm text-zinc-400">If money was deducted, your credits will appear within a few minutes. Otherwise you were not charged.</p>
        </>
      )}
      {s.status === 'error' && <p className="text-sm text-red-300">{s.message}</p>}
      <Link href="/discover" className="mt-2 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-500 px-6 py-2.5 text-sm font-semibold text-white">
        Back to Discover
      </Link>
    </div>
  );
}
