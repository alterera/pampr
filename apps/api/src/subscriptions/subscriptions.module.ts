import { Module } from '@nestjs/common';
import { TokensModule } from '../tokens/tokens.module.js';
import { CouponsService } from './coupons.service.js';
import { EntitlementsService } from './entitlements.service.js';
import { PromoService } from './promo.service.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Module({
  imports: [TokensModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, EntitlementsService, PromoService, CouponsService],
  exports: [SubscriptionsService, EntitlementsService, CouponsService],
})
export class SubscriptionsModule {}
