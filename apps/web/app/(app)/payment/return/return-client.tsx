'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { errorText, useApp } from '@/components/providers';
import { ButtonLink, Empty, Spinner } from '@/components/ui';
import { confirmPayment, type VerifyResult } from '@/lib/cashfree';
import { count, formatDate } from '@/lib/plans';

const ORDER_ID = /^[A-Za-z0-9_-]{3,45}$/;

/**
 * Cashfree sends people here after payments that leave the page (UPI apps, 3-D Secure).
 * The server asks Cashfree; nothing in the URL is trusted.
 */
export function PaymentReturn() {
  const orderId = useSearchParams().get('order_id') ?? '';
  const { me, call, refreshMe } = useApp();
  const [state, setState] = useState<{ is: 'checking' | 'paid' | 'pending'; tokens?: number } | { is: 'error'; message: string }>({ is: 'checking' });
  const valid = ORDER_ID.test(orderId);

  useEffect(() => {
    if (!valid) return;
    let gone = false;
    confirmPayment((id) => call<VerifyResult>('/payments/verify', { body: { orderId: id } }), orderId)
      .then(async ({ paid, tokens }) => {
        if (paid) await refreshMe();
        if (!gone) setState({ is: paid ? 'paid' : 'pending', tokens });
      })
      .catch((e: unknown) => !gone && setState({ is: 'error', message: errorText(e) }));
    return () => {
      gone = true;
    };
  }, [orderId, valid, call, refreshMe]);

  const home = <ButtonLink href="/">Go to Home</ButtonLink>;
  if (!valid)
    return (
      <Empty page title="Something’s missing" action={home}>
        This payment link has no order number. If money left your account, you get what you paid for within a few minutes.
      </Empty>
    );
  if (state.is === 'checking')
    return (
      <div className="flex flex-col items-center gap-5 px-6 py-24">
        <Spinner className="size-8" />
        <h1 className="title-sm">Confirming your payment</h1>
      </div>
    );
  if (state.is === 'paid' && state.tokens)
    return (
      <Empty page title={`${count(state.tokens, 'token')} added`} action={<ButtonLink href="/private">See private content</ButtonLink>}>
        You have {count(me?.tokens ?? state.tokens, 'token')} now.
      </Empty>
    );
  if (state.is === 'paid')
    return (
      <Empty page title="You’re Premium" action={home}>
        {me?.premium ? `Everything is open until ${formatDate(me.premium.until)}.` : 'Everything is open now.'}
      </Empty>
    );
  return (
    <Empty page title={state.is === 'pending' ? 'Not confirmed yet' : 'Couldn’t check your payment'} action={home}>
      {state.is === 'error' && `${state.message} `}
      If money left your account, you get what you paid for within a few minutes. Otherwise you weren’t charged.
    </Empty>
  );
}
