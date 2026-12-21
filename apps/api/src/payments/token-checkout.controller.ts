import { Body, Controller, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { PaymentsService } from './payments.service.js';

const checkoutSchema = z.object({ packId: z.string().uuid() });

/** Buying tokens: a one-time order, confirmed the same way as Premium. */
@Controller('tokens')
export class TokenCheckoutController {
  constructor(private readonly payments: PaymentsService) {}

  @RequireAgeConfirmed()
  @Post('checkout')
  checkout(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.payments.createTokenOrder(user, parseInput(checkoutSchema, body).packId);
  }
}
