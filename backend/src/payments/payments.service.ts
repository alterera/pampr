import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { PaymentProvider } from './payment-provider.js';

export type FulfilResult =
  | { status: 'CREDITED'; credited: number; balance: number }
  | { status: 'ALREADY_PAID'; credited: 0; balance: number }
  | { status: 'UNKNOWN_ORDER' | 'AMOUNT_MISMATCH' };

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wallet: WalletService,
    private readonly provider: PaymentProvider,
    private readonly config: ConfigService<Env, true>,
  ) {}

  publicConfig() {
    return { enabled: this.provider.configured, provider: this.provider.name, ...(this.provider.configured ? this.provider.clientConfig : { mode: null }) };
  }

  private assertConfigured() {
    if (!this.provider.configured) {
      throw new AppError('PAYMENTS_NOT_CONFIGURED', 'Online payments are coming soon.', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  /** Creates the provider order and stores a credits snapshot, so later package edits never change what was bought. */
  async createOrder(user: { id: string; email: string }, packageId: string) {
    this.assertConfigured();
    const pkg = await this.prisma.creditPackage.findFirst({ where: { id: packageId, isActive: true } });
    if (!pkg) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Package not found.' });
    const amountPaise = pkg.priceInr * 100;
    const credits = pkg.baseCredits + pkg.bonusCredits;
    const orderId = `pampr_${randomUUID().replace(/-/g, '')}`; // 38 chars, [a-z0-9_]
    const appUrl = this.config.get('APP_URL', { infer: true }).replace(/\/+$/, '');

    const { paymentSessionId } = await this.provider.createOrder({
      orderId,
      amountPaise,
      customerId: `u_${user.id.replace(/-/g, '')}`,
      customerEmail: user.email,
      returnUrl: `${appUrl}/payment/return?order_id={order_id}`,
      note: `Pampr ${pkg.name}: ${credits} credits`,
      tags: { packageId: pkg.id, credits: String(credits) },
    });
    await this.prisma.paymentOrder.create({
      data: { userId: user.id, packageId: pkg.id, provider: this.provider.name, providerOrderId: orderId, amountPaise, credits },
    });
    return { orderId, paymentSessionId, ...this.provider.clientConfig, amountPaise, credits, packageName: pkg.name };
  }

  /**
   * Called by the browser after checkout closes (or from the return page). Never trusts the
   * client: asks the provider server-to-server whether the order was paid, then credits once.
   */
  async verify(userId: string, orderId: string) {
    this.assertConfigured();
    const order = await this.prisma.paymentOrder.findUnique({ where: { providerOrderId: orderId } });
    if (!order || order.userId !== userId) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Order not found.' });
    if (order.status === 'PAID') return { paid: true, credited: 0, balance: await this.wallet.getBalance(userId), alreadyPaid: true };

    const payment = await this.provider.getSuccessfulPayment(orderId);
    if (!payment) return { paid: false, credited: 0, balance: await this.wallet.getBalance(userId), alreadyPaid: false };

    const r = await this.fulfil(orderId, payment.paymentId, payment.amountPaise);
    if (r.status === 'CREDITED' || r.status === 'ALREADY_PAID') return { paid: true, credited: r.credited, balance: r.balance, alreadyPaid: r.status === 'ALREADY_PAID' };
    this.logger.error(`verify ${orderId}: ${r.status}`);
    throw new AppError('PAYMENT_NOT_APPLIED', 'Payment could not be applied. Contact support if you were charged.', HttpStatus.CONFLICT);
  }

  async handleWebhook(rawBody: Buffer | undefined, headers: Record<string, string | string[] | undefined>) {
    this.assertConfigured();
    const event = rawBody?.length ? this.provider.parseWebhook(rawBody, headers) : null;
    if (!event) throw new AppError('INVALID_SIGNATURE', 'Invalid webhook signature.', HttpStatus.BAD_REQUEST);

    if (event.kind === 'PAYMENT_SUCCESS') {
      const r = await this.fulfil(event.orderId, event.paymentId, event.amountPaise);
      if (r.status === 'UNKNOWN_ORDER' || r.status === 'AMOUNT_MISMATCH') this.logger.error(`webhook success for ${event.orderId}: ${r.status}`);
      return { received: true, result: r.status };
    }
    if (event.kind === 'PAYMENT_FAILED') {
      await this.prisma.paymentOrder.updateMany({ where: { providerOrderId: event.orderId, status: 'CREATED' }, data: { status: 'FAILED' } });
      return { received: true, result: 'MARKED_FAILED' };
    }
    return { received: true, result: 'IGNORED' };
  }

  /**
   * Marks the order PAID and credits the ledger in ONE transaction.
   * The conditional UPDATE serializes webhook vs verify races: only the request that
   * flips the status credits; the ledger idempotency key backs it up.
   */
  async fulfil(providerOrderId: string, paymentId: string, amountPaise: number): Promise<FulfilResult> {
    const result = await this.prisma.$transaction(async (tx) => {
      const order = await tx.paymentOrder.findUnique({ where: { providerOrderId } });
      if (!order) return { status: 'UNKNOWN_ORDER' as const };
      if (amountPaise !== order.amountPaise) return { status: 'AMOUNT_MISMATCH' as const };

      const flipped = await tx.paymentOrder.updateMany({
        where: { id: order.id, status: { in: ['CREATED', 'FAILED'] } },
        data: { status: 'PAID', providerPaymentId: paymentId },
      });
      if (flipped.count === 0) return { status: 'ALREADY_PAID' as const, userId: order.userId };

      const credit = await this.wallet.credit(
        {
          userId: order.userId,
          amount: order.credits,
          type: 'PURCHASE',
          idempotencyKey: `payment:${this.provider.name}:${paymentId}`,
          refType: 'payment_order',
          refId: order.id,
        },
        tx,
      );
      return { status: 'CREDITED' as const, credited: order.credits, balance: credit.balance };
    });
    if (result.status === 'ALREADY_PAID') return { status: 'ALREADY_PAID', credited: 0, balance: await this.wallet.getBalance(result.userId) };
    return result;
  }
}
