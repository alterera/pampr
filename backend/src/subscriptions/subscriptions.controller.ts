import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { checkoutSchema, quoteSchema } from './schemas.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subs: SubscriptionsService) {}

  @Public()
  @Get('plans')
  plans() {
    return this.subs.listPlans();
  }

  /** Lets clients show "checkout opens soon" until a provider is configured. */
  @Public()
  @Get('config')
  config() {
    return this.subs.publicConfig();
  }

  /** Price for a plan + optional promo code. Promo problems come back in `promoError`. */
  @Post('quote')
  @HttpCode(200)
  quote(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const { planCode, promoCode } = parseInput(quoteSchema, body);
    return this.subs.quote(user.id, planCode, promoCode);
  }

  @RequireAgeConfirmed()
  @Post('checkout')
  checkout(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const { planCode, promoCode } = parseInput(checkoutSchema, body);
    return this.subs.checkout(user, planCode, promoCode);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    await this.subs.ensureMonthlyGrant(user.id);
    return this.subs.getMine(user.id);
  }

  @Post('cancel')
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser) {
    return this.subs.cancel(user.id);
  }
}
