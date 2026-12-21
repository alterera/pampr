'use client';

import { useCallback } from 'react';
import { ApiError } from '@/lib/api';
import { confirmPayment, openCashfreeCheckout, type CashfreeMode, type VerifyResult } from '@/lib/cashfree';
import { errorText, useApp } from '../providers';

/** What /subscriptions/checkout and /tokens/checkout answer: a one-time order. */
export interface PaymentOrder {
  orderId: string;
  paymentSessionId: string;
  mode: CashfreeMode;
}

export interface PayNotice {
  tone: 'bad' | 'warn';
  text: string;
}

/**
 * Opens the payment window for an order and waits until our server knows whether it was paid.
 * Gives back null when it was, otherwise what to tell them.
 */
export function usePayment(onPaying?: (paying: boolean) => void) {
  const { call } = useApp();
  return useCallback(
    async (createOrder: () => Promise<PaymentOrder>): Promise<PayNotice | null> => {
      try {
        const order = await createOrder();
        onPaying?.(true);
        const result = await openCashfreeCheckout(order.paymentSessionId, order.mode).finally(() => onPaying?.(false));
        const verify = (orderId: string) => call<VerifyResult>('/payments/verify', { body: { orderId } });
        // Closed or failed: ask once, because money may still have moved. Otherwise ask for a few seconds.
        const closed = !!result.error && !result.paymentDetails;
        const { paid } = closed ? await verify(order.orderId) : await confirmPayment(verify, order.orderId);
        if (paid) return null;
        if (!closed) return { tone: 'warn', text: 'We’re still confirming your payment. If money left your account, you get what you paid for within a few minutes.' };
        const msg = result.error?.message;
        return { tone: 'bad', text: msg && !/closed|cancel/i.test(msg) ? msg : 'The payment wasn’t completed, and you weren’t charged.' };
      } catch (e) {
        if (e instanceof ApiError && e.code === 'PAYMENTS_NOT_CONFIGURED') return { tone: 'warn', text: 'Payments open very soon. Please check back.' };
        return { tone: 'bad', text: errorText(e) };
      }
    },
    [call, onPaying],
  );
}
