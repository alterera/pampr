import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { CouponsService } from '../subscriptions/coupons.service.js';
import {
  adjustTokensSchema,
  couponCreateSchema,
  couponUpdateSchema,
  grantSubscriptionSchema,
  limitsUpdateSchema,
  planCodeSchema,
  planUpdateSchema,
  tokenPackCreateSchema,
  tokenPackUpdateSchema,
} from '../subscriptions/schemas.js';
import { EntitlementsService } from '../subscriptions/entitlements.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { TokensService } from '../tokens/tokens.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Admin: Premium and token prices, promo codes, manual subscriptions and tokens. */
@Roles('ADMIN')
@Controller('admin')
export class BillingController {
  constructor(
    private readonly subs: SubscriptionsService,
    private readonly coupons: CouponsService,
    private readonly entitlements: EntitlementsService,
    private readonly tokens: TokensService,
  ) {}

  /** Daily message limits and free media tries. */
  @Get('billing')
  limits() {
    return this.entitlements.settings();
  }

  @Patch('billing')
  updateLimits(@Body() body: unknown) {
    return this.entitlements.updateSettings(parseInput(limitsUpdateSchema, body));
  }

  @Get('plans')
  plans() {
    return this.subs.listPlans(true);
  }

  @Patch('plans/:code')
  updatePlan(@Param('code') code: string, @Body() body: unknown) {
    return this.subs.updatePlan(parseInput(planCodeSchema, code), parseInput(planUpdateSchema, body));
  }

  @Get('token-packs')
  tokenPacks() {
    return this.tokens.packs(true);
  }

  @Post('token-packs')
  createTokenPack(@Body() body: unknown) {
    return this.tokens.createPack(parseInput(tokenPackCreateSchema, body));
  }

  @Patch('token-packs/:id')
  updateTokenPack(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.tokens.updatePack(id, parseInput(tokenPackUpdateSchema, body));
  }

  /** Give a member tokens, or take some back. */
  @Post('tokens')
  adjustTokens(@Body() body: unknown) {
    const { email, amount, note } = parseInput(adjustTokensSchema, body);
    return this.tokens.adjust(email, amount, note);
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
