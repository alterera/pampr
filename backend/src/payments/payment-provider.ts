/**
 * Payment provider abstraction: the rest of the app never talks to a gateway directly,
 * so switching providers is one new class + env (vision §6). Today: Cashfree.
 */
export interface CreateOrderInput {
  /** Our order id, also used as the provider's order id (3–45 chars, [A-Za-z0-9_-]). */
  orderId: string;
  amountPaise: number;
  customerId: string;
  customerEmail?: string;
  /** Where the provider sends the user back after a redirect-based payment (UPI apps, 3-D Secure). */
  returnUrl: string;
  note: string;
  tags: Record<string, string>;
}

export interface ProviderPayment {
  paymentId: string;
  amountPaise: number;
}

/** A verified webhook, normalised. */
export type WebhookEvent =
  | { kind: 'PAYMENT_SUCCESS'; orderId: string; paymentId: string; amountPaise: number }
  | { kind: 'PAYMENT_FAILED'; orderId: string }
  | { kind: 'IGNORED'; type: string };

export abstract class PaymentProvider {
  abstract readonly name: string;
  /** False until keys are configured; endpoints then answer 503 PAYMENTS_NOT_CONFIGURED. */
  abstract get configured(): boolean;
  /** Public settings the browser checkout needs (never secrets). */
  abstract get clientConfig(): { mode: 'sandbox' | 'production' };
  /** Creates the order at the provider; returns the session the browser checkout opens. */
  abstract createOrder(input: CreateOrderInput): Promise<{ paymentSessionId: string }>;
  /** Asks the provider (server-to-server) whether the order has a successful payment. */
  abstract getSuccessfulPayment(orderId: string): Promise<ProviderPayment | null>;
  /** Verifies the signature over the raw body; returns null if the signature is invalid. */
  abstract parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): WebhookEvent | null;
}
