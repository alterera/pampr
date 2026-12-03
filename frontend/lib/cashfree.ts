/**
 * Cashfree browser checkout (JS SDK v3). The SDK only opens the payment UI; the server
 * decides whether the order was paid (POST /payments/verify asks Cashfree directly).
 */
const SDK_SRC = 'https://sdk.cashfree.com/js/v3/cashfree.js';

export type CashfreeMode = 'sandbox' | 'production';

interface CheckoutResult {
  error?: { message?: string };
  redirect?: boolean;
  paymentDetails?: { paymentMessage?: string };
}

interface CashfreeInstance {
  checkout: (opts: { paymentSessionId: string; redirectTarget?: '_modal' | '_self' | '_blank' | '_top' }) => Promise<CheckoutResult>;
}

declare global {
  interface Window {
    Cashfree?: (opts: { mode: CashfreeMode }) => CashfreeInstance;
  }
}

let sdk: Promise<void> | null = null;

function loadSdk(): Promise<void> {
  if (window.Cashfree) return Promise.resolve();
  sdk ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SDK_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      sdk = null;
      reject(new Error('Could not load the payment window. Check your connection and try again.'));
    };
    document.body.appendChild(s);
  });
  return sdk;
}

/** Opens the Cashfree popup. Resolves when it closes (paid, failed or dismissed). */
export async function openCashfreeCheckout(paymentSessionId: string, mode: CashfreeMode): Promise<CheckoutResult> {
  await loadSdk();
  if (!window.Cashfree) throw new Error('Payment window failed to start. Please try again.');
  return window.Cashfree({ mode }).checkout({ paymentSessionId, redirectTarget: '_modal' });
}

export interface VerifyResult {
  paid: boolean;
  /** What the order bought: a credit pack or Premium months. */
  kind: 'credits' | 'premium';
  credited: number;
  balance: number;
  alreadyPaid: boolean;
}

/** Asks our server to confirm with Cashfree; retries briefly because confirmation can lag a few seconds. */
export async function confirmPayment(verify: (orderId: string) => Promise<VerifyResult>, orderId: string, attempts = 5): Promise<VerifyResult> {
  let last: VerifyResult | null = null;
  for (let i = 0; i < attempts; i++) {
    last = await verify(orderId);
    if (last.paid) return last;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return last!;
}
