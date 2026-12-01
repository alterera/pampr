/**
 * Recurring-billing provider abstraction (same pattern as payments/payment-provider.ts).
 * Today only a placeholder exists: checkout validates everything, then answers
 * 503 SUBSCRIPTIONS_NOT_CONFIGURED. Cashfree Subscriptions plugs in here later.
 */
export interface CreateSubscriptionInput {
  /** Our subscription id; also used as the provider's subscription id. */
  subscriptionId: string;
  providerPlanId: string | null;
  intervalMonths: number;
  /** First charge (promo applied) and every renewal after it. */
  firstChargePaise: number;
  renewalPaise: number;
  customerId: string;
  customerEmail: string;
  returnUrl: string;
}

export abstract class SubscriptionProvider {
  abstract readonly name: string;
  abstract get configured(): boolean;
  abstract get clientConfig(): { mode: 'sandbox' | 'production' | null };
  /** Creates the subscription at the provider; returns the session the browser opens to authorise the mandate. */
  abstract createSubscription(input: CreateSubscriptionInput): Promise<{ providerSubscriptionId: string; sessionId: string }>;
  /** Stops future renewals at the provider. */
  abstract cancelSubscription(providerSubscriptionId: string): Promise<void>;
}

export class PlaceholderSubscriptionProvider extends SubscriptionProvider {
  readonly name = 'cashfree';
  get configured() {
    return false;
  }
  get clientConfig() {
    return { mode: null };
  }
  createSubscription(): Promise<never> {
    return Promise.reject(new Error('Subscription checkout is not configured.'));
  }
  async cancelSubscription(): Promise<void> {}
}
