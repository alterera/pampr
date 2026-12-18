import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { PaymentProvider, type CreateOrderInput, type ProviderPayment, type WebhookEvent } from './payment-provider.js';

const API_VERSION = '2026-01-01';
const BASE_URL = {
  sandbox: 'https://sandbox.cashfree.com/pg',
  production: 'https://api.cashfree.com/pg',
} as const;

/**
 * Cashfree Payment Gateway (API 2026-01-01) over plain HTTPS: no SDK.
 *   - Create Order  POST /orders            → payment_session_id for the browser checkout
 *   - Get payments  GET  /orders/{id}/payments → server-side confirmation after checkout
 *   - Webhooks      x-webhook-signature = base64(HMAC-SHA256(timestamp + rawBody, secret key))
 */
@Injectable()
export class CashfreeProvider extends PaymentProvider {
  readonly name = 'cashfree';
  private readonly logger = new Logger(CashfreeProvider.name);

  constructor(private readonly config: ConfigService<Env, true>) {
    super();
  }

  get configured() {
    return Boolean(this.appId && this.secretKey);
  }

  get clientConfig() {
    return { mode: this.mode };
  }

  async createOrder(input: CreateOrderInput): Promise<{ paymentSessionId: string }> {
    const res = await this.request('POST', '/orders', {
      idempotencyKey: input.orderId,
      body: {
        order_id: input.orderId,
        order_amount: input.amountPaise / 100,
        order_currency: 'INR',
        customer_details: {
          customer_id: input.customerId,
          ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
          // Cashfree requires a phone; we don't collect one, so a placeholder is sent
          // (allowed by Cashfree: "you can pass dummy details"). The customer can still
          // enter their own number on the checkout page.
          customer_phone: '9999999999',
        },
        order_meta: { return_url: input.returnUrl },
        order_note: input.note,
        order_tags: input.tags,
      },
    });
    const json = (await res.json()) as { payment_session_id?: string };
    if (!json.payment_session_id) {
      this.logger.error('create order: response had no payment_session_id');
      throw unavailable();
    }
    return { paymentSessionId: json.payment_session_id };
  }

  async getSuccessfulPayment(orderId: string): Promise<ProviderPayment | null> {
    const res = await this.request('GET', `/orders/${encodeURIComponent(orderId)}/payments`, { allow404: true });
    if (res.status === 404) return null;
    const payments = (await res.json()) as { cf_payment_id?: string | number; payment_status?: string; payment_amount?: number }[];
    const ok = Array.isArray(payments) ? payments.find((p) => p.payment_status === 'SUCCESS' && p.cf_payment_id != null) : undefined;
    if (!ok) return null;
    return { paymentId: String(ok.cf_payment_id), amountPaise: Math.round(Number(ok.payment_amount ?? 0) * 100) };
  }

  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): WebhookEvent | null {
    const signature = header(headers, 'x-webhook-signature');
    const timestamp = header(headers, 'x-webhook-timestamp');
    if (!signature || !timestamp || !rawBody.length) return null;
    const expected = createHmac('sha256', this.secretKey!).update(timestamp + rawBody.toString('utf8')).digest('base64');
    if (!safeEqual(expected, signature)) return null;

    let body: {
      type?: string;
      data?: { order?: { order_id?: string }; payment?: { cf_payment_id?: string | number; payment_status?: string; payment_amount?: number } };
    };
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return null;
    }
    const type = body.type ?? 'UNKNOWN';
    const orderId = body.data?.order?.order_id;
    const payment = body.data?.payment;
    if (type === 'PAYMENT_SUCCESS_WEBHOOK' && orderId && payment?.cf_payment_id != null && payment.payment_status === 'SUCCESS') {
      return { kind: 'PAYMENT_SUCCESS', orderId, paymentId: String(payment.cf_payment_id), amountPaise: Math.round(Number(payment.payment_amount ?? 0) * 100) };
    }
    if ((type === 'PAYMENT_FAILED_WEBHOOK' || type === 'PAYMENT_USER_DROPPED_WEBHOOK') && orderId) {
      return { kind: 'PAYMENT_FAILED', orderId };
    }
    return { kind: 'IGNORED', type };
  }

  private async request(method: 'GET' | 'POST', path: string, opts: { body?: unknown; idempotencyKey?: string; allow404?: boolean } = {}) {
    let res: Response;
    try {
      const init: RequestInit = {
        method,
        headers: {
          'x-client-id': this.appId!,
          'x-client-secret': this.secretKey!,
          'x-api-version': API_VERSION,
          'x-request-id': randomUUID(),
          ...(opts.idempotencyKey ? { 'x-idempotency-key': uuidFrom(opts.idempotencyKey) } : {}),
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(15_000),
      };
      if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
      res = await fetch(`${BASE_URL[this.mode]}${path}`, init);
    } catch (e) {
      this.logger.error(`${method} ${path} network error: ${String(e)}`);
      throw unavailable();
    }
    if (!res.ok && !(opts.allow404 && res.status === 404)) {
      this.logger.error(`${method} ${path} failed: HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
      throw unavailable();
    }
    return res;
  }

  private get mode(): 'sandbox' | 'production' {
    return this.config.get('CASHFREE_ENV', { infer: true }) ?? 'sandbox';
  }
  private get appId() {
    return this.config.get('CASHFREE_APP_ID', { infer: true });
  }
  private get secretKey() {
    return this.config.get('CASHFREE_SECRET_KEY', { infer: true });
  }
}

/** Cashfree expects a UUID idempotency key; derive a stable one from our order id. */
function uuidFrom(seed: string) {
  const h = createHmac('sha256', 'pampr-idempotency').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function header(headers: Record<string, string | string[] | undefined>, name: string) {
  const v = headers[name];
  return Array.isArray(v) ? v[0] : v;
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

function unavailable() {
  return new AppError('PAYMENT_PROVIDER_ERROR', 'Payments are temporarily unavailable. Please try again in a minute.', HttpStatus.BAD_GATEWAY);
}
