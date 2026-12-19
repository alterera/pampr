import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { EntitlementsService } from './entitlements.service.js';
import { quoteSchema } from './schemas.js';
import { SubscriptionsService } from './subscriptions.service.js';

/** Plans, quotes and the user's Premium. Checkout lives in payments/premium-checkout.controller.ts (Cashfree order). */
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly subs: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Public()
  @Get('plans')
  plans() {
    return this.subs.listPlans();
  }

  /** What free and Premium include, for the Premium page and the marketing site. */
  @Public()
  @Get('limits')
  limits() {
    return this.entitlements.settings();
  }

  /** Price for a plan + optional promo code. Promo problems come back in `promoError`. */
  @Post('quote')
  @HttpCode(200)
  quote(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const { planCode, promoCode } = parseInput(quoteSchema, body);
    return this.subs.quote(user.id, planCode, promoCode);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.subs.getMine(user.id);
  }
}
