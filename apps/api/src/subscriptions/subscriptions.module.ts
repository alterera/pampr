import { Module } from '@nestjs/common';
import { CouponsService } from './coupons.service.js';
import { EntitlementsService } from './entitlements.service.js';
import { PromoService } from './promo.service.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, EntitlementsService, PromoService, CouponsService],
  exports: [SubscriptionsService, EntitlementsService, CouponsService],
})
export class SubscriptionsModule {}
