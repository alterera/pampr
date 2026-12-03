import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { CouponsService } from '../subscriptions/coupons.service.js';
import {
  billingUpdateSchema,
  couponCreateSchema,
  mediaBillingUpdateSchema,
  couponUpdateSchema,
  grantSubscriptionSchema,
  planCodeSchema,
  planUpdateSchema,
} from '../subscriptions/schemas.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Admin: Premium pricing, promo codes and manual subscriptions. */
@Roles('ADMIN')
@Controller('admin')
export class BillingController {
  constructor(
    private readonly subs: SubscriptionsService,
    private readonly coupons: CouponsService,
  ) {}

  @Get('billing')
  async billing() {
    return { basePriceInr: await this.subs.basePrice(), ...(await this.subs.mediaBilling()) };
  }

  @Patch('billing')
  updateBilling(@Body() body: unknown) {
    return this.subs.updateBasePrice(parseInput(billingUpdateSchema, body).basePriceInr);
  }

  /** Premium monthly chat-media allowance and default media unlock prices. */
  @Patch('billing/media')
  updateMediaBilling(@Body() body: unknown) {
    return this.subs.updateMediaBilling(parseInput(mediaBillingUpdateSchema, body));
  }

  @Get('plans')
  plans() {
    return this.subs.listPlans(true);
  }

  @Patch('plans/:code')
  updatePlan(@Param('code') code: string, @Body() body: unknown) {
    return this.subs.updatePlan(parseInput(planCodeSchema, code), parseInput(planUpdateSchema, body));
  }

  @Get('coupons')
  listCoupons() {
    return this.coupons.list();
  }

  @Post('coupons')
  createCoupon(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.coupons.create(parseInput(couponCreateSchema, body), user.id);
  }

  @Patch('coupons/:id')
  updateCoupon(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.coupons.update(id, parseInput(couponUpdateSchema, body));
  }

  @Get('coupons/:id/redemptions')
  redemptions(@Param('id', uuid) id: string) {
    return this.coupons.redemptions(id);
  }

  @Get('subscriptions')
  subscriptions(@Query('email') email?: string) {
    return this.subs.listForAdmin(email?.trim() || undefined);
  }

  @Post('subscriptions/grant')
  grant(@Body() body: unknown) {
    const { email, planCode } = parseInput(grantSubscriptionSchema, body);
    return this.subs.grantManual(email, planCode);
  }

  @Post('subscriptions/:id/revoke')
  revoke(@Param('id', uuid) id: string) {
    return this.subs.revoke(id);
  }
}
