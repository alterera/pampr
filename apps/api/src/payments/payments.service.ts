import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { AppError, PremiumRequiredError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PlanCode } from '../subscriptions/pricing.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { TokensService } from '../tokens/tokens.service.js';
import { PaymentProvider } from './payment-provider.js';

export type FulfilStatus = 'ACTIVATED' | 'ALREADY_PAID' | 'UNKNOWN_ORDER' | 'AMOUNT_MISMATCH';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: PaymentProvider,
    private readonly config: ConfigService<Env, true>,
    private readonly subs: SubscriptionsService,
    private readonly tokens: TokensService,
  ) {}

  private get appUrl() {
    return this.config.get('APP_URL', { infer: true }).replace(/\/+$/, '');
  }

  private newOrderId() {
    return `pampr_${randomUUID().replace(/-/g, '')}`; // 38 chars, [a-z0-9_]
  }

  publicConfig() {
    return { enabled: this.provider.configured, provider: this.provider.name, ...(this.provider.configured ? this.provider.clientConfig : { mode: null }) };
  }

  private assertConfigured() {
    if (!this.provider.configured) {
      throw new AppError('PAYMENTS_NOT_CONFIGURED', 'Online payments are coming soon.', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  /**
   * Premium checkout: a one-time Cashfree order, confirmed by verify or the webhook.
   * The PENDING subscription (price snapshot, reserved promo) is created first; if the
   * order can't be created it is closed again and the promo freed.
   */
  async createPlanOrder(user: { id: string; email: string }, planCode: PlanCode, promoCode?: string) {
    this.assertConfigured();
    const sub = await this.subs.startPurchase(user.id, planCode, promoCode, this.provider.name);
    try {
      const order = await this.open(user, sub.firstChargeInr * 100, `Pampr Premium: ${sub.plan.durationDays} days`, { subscriptionId: sub.id, planCode: sub.plan.code }, { subscriptionId: sub.id });
      return { ...order, planCode: sub.plan.code, durationDays: sub.plan.durationDays };
    } catch (e) {
      await this.subs.abandonPurchase(sub.id);
      throw e;
    }
  }

  /** Extra tokens, for Premium members only. The number and price are fixed when the order is made. */
  async createTokenOrder(user: { id: string; email: string }, packId: string) {
    this.assertConfigured();
    if (!(await this.subs.isPremium(user.id))) throw new PremiumRequiredError('Tokens come with Premium. Once you have it, you can also buy more.');
    const { tokens, priceInr } = await this.tokens.findPack(packId);
    return { ...(await this.open(user, priceInr * 100, `Pampr tokens: ${tokens}`, { tokens: String(tokens) }, { tokens })), tokens };
  }

  private async open(user: { id: string; email: string }, amountPaise: number, note: string, tags: Record<string, string>, pays: { subscriptionId: string } | { tokens: number }) {
    const orderId = this.newOrderId();
    const { paymentSessionId } = await this.provider.createOrder({
      orderId,
      amountPaise,
      customerId: `u_${user.id.replace(/-/g, '')}`,
      customerEmail: user.email,
      returnUrl: `${this.appUrl}/payment/return?order_id={order_id}`,
      note,
      tags,
    });
    await this.prisma.paymentOrder.create({ data: { userId: user.id, provider: this.provider.name, providerOrderId: orderId, amountPaise, ...pays } });
    return { orderId, paymentSessionId, ...this.provider.clientConfig, amountPaise };
  }

  /**
   * Called by the browser after checkout closes (or from the return page). Never trusts the
   * client: asks the provider server-to-server whether the order was paid, then turns on Premium or adds the tokens, once.
   * `tokens` is set when the order was for tokens.
   */
  async verify(userId: string, orderId: string) {
    this.assertConfigured();
    const order = await this.prisma.paymentOrder.findUnique({ where: { providerOrderId: orderId } });
    if (!order || order.userId !== userId) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Order not found.' });
    const what = order.tokens ? { tokens: order.tokens } : {};
    if (order.status === 'PAID') return { paid: true, alreadyPaid: true, ...what };

    const payment = await this.provider.getSuccessfulPayment(orderId);
    if (!payment) return { paid: false, alreadyPaid: false, ...what };

    const status = await this.fulfil(orderId, payment.paymentId, payment.amountPaise);
    if (status === 'ACTIVATED' || status === 'ALREADY_PAID') return { paid: true, alreadyPaid: status === 'ALREADY_PAID', ...what };
    this.logger.error(`verify ${orderId}: ${status}`);
    throw new AppError('PAYMENT_NOT_APPLIED', 'Payment could not be applied. Contact support if you were charged.', HttpStatus.CONFLICT);
  }

  async handleWebhook(rawBody: Buffer | undefined, headers: Record<string, string | string[] | undefined>) {
    this.assertConfigured();
    const event = rawBody?.length ? this.provider.parseWebhook(rawBody, headers) : null;
    if (!event) throw new AppError('INVALID_SIGNATURE', 'Invalid webhook signature.', HttpStatus.BAD_REQUEST);

    if (event.kind === 'PAYMENT_SUCCESS') {
      const status = await this.fulfil(event.orderId, event.paymentId, event.amountPaise);
      if (status === 'UNKNOWN_ORDER' || status === 'AMOUNT_MISMATCH') this.logger.error(`webhook success for ${event.orderId}: ${status}`);
      return { received: true, result: status };
    }
    if (event.kind === 'PAYMENT_FAILED') {
      await this.prisma.paymentOrder.updateMany({ where: { providerOrderId: event.orderId, status: 'CREATED' }, data: { status: 'FAILED' } });
      return { received: true, result: 'MARKED_FAILED' };
    }
    return { received: true, result: 'IGNORED' };
  }

  /**
   * Marks the order PAID and gives what it paid for in ONE transaction.
   * The conditional UPDATE settles webhook vs verify races: only the request that flips the status activates.
   */
  fulfil(providerOrderId: string, paymentId: string, amountPaise: number): Promise<FulfilStatus> {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.paymentOrder.findUnique({ where: { providerOrderId } });
      if (!order?.subscriptionId && !order?.tokens) return 'UNKNOWN_ORDER';
      if (amountPaise !== order.amountPaise) return 'AMOUNT_MISMATCH';

      const flipped = await tx.paymentOrder.updateMany({
        where: { id: order.id, status: { in: ['CREATED', 'FAILED'] } },
        data: { status: 'PAID', providerPaymentId: paymentId },
      });
      if (flipped.count === 0) return 'ALREADY_PAID';
      if (order.subscriptionId) await this.subs.activate(order.subscriptionId, tx);
      else await this.tokens.change(tx, order.userId, order.tokens!, { reason: 'RECHARGE', note: `Bought for ₹${order.amountPaise / 100}`, key: `order:${order.id}` });
      return 'ACTIVATED';
    });
  }
}
