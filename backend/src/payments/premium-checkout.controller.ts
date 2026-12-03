import { Body, Controller, Get, Post } from '@nestjs/common';
import { CurrentUser, Public, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { checkoutSchema } from '../subscriptions/schemas.js';
import { PaymentsService } from './payments.service.js';

/**
 * Premium checkout = a one-time Cashfree order, the same flow as credit packs
 * (browser popup → POST /payments/verify, or the webhook). No auto-renewal.
 * Lives in the payments module so subscriptions never depends on payments.
 */
@Controller('subscriptions')
export class PremiumCheckoutController {
  constructor(private readonly payments: PaymentsService) {}

  /** Lets the pricing page show "checkout opens soon" until Cashfree keys exist. */
  @Public()
  @Get('config')
  config() {
    return this.payments.publicConfig();
  }

  @RequireAgeConfirmed()
  @Post('checkout')
  checkout(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const { planCode, promoCode } = parseInput(checkoutSchema, body);
    return this.payments.createPlanOrder(user, planCode, promoCode);
  }
}
