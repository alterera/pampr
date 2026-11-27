import { Body, Controller, Get, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { SkipEnvelope } from '../common/response.js';
import { parseInput } from '../common/validation.js';
import { PaymentsService } from './payments.service.js';

const createOrderSchema = z.object({ packageId: z.string().uuid() });
const verifySchema = z.object({ orderId: z.string().regex(/^[A-Za-z0-9_-]{3,45}$/, 'Invalid order id') });

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** Lets clients show "coming soon" until keys exist, and tells the checkout SDK sandbox vs production. */
  @Public()
  @Get('config')
  config() {
    return this.payments.publicConfig();
  }

  @RequireAgeConfirmed()
  @Post('create-order')
  createOrder(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.payments.createOrder(user, parseInput(createOrderSchema, body).packageId);
  }

  /** After checkout: the server confirms with Cashfree and credits once. `{ paid: false }` = not (yet) paid. */
  @Post('verify')
  @HttpCode(200)
  verify(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.payments.verify(user.id, parseInput(verifySchema, body).orderId);
  }

  /** Cashfree → us. Signature is checked against the exact raw bytes (main.ts enables rawBody). */
  @Public()
  @SkipEnvelope()
  @Post('webhook')
  @HttpCode(200)
  webhook(@Req() req: RawBodyRequest<Request>) {
    return this.payments.handleWebhook(req.rawBody, req.headers);
  }
}
