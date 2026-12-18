import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { quoteSchema } from './schemas.js';
import { SubscriptionsService } from './subscriptions.service.js';

/** Plans, quotes and the user's Premium. Checkout lives in payments/premium-checkout.controller.ts (Cashfree order). */
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subs: SubscriptionsService) {}

  @Public()
  @Get('plans')
  plans() {
    return this.subs.listPlans();
  }

  /** Price for a plan + optional promo code. Promo problems come back in `promoError`. */
  @Post('quote')
  @HttpCode(200)
  quote(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const { planCode, promoCode } = parseInput(quoteSchema, body);
    return this.subs.quote(user.id, planCode, promoCode);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    await this.subs.ensureMonthlyGrant(user.id);
    return this.subs.getMine(user.id);
  }
}
