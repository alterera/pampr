import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module.js';
import { CouponsService } from './coupons.service.js';
import { PromoService } from './promo.service.js';
import { PlaceholderSubscriptionProvider, SubscriptionProvider } from './subscription-provider.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Module({
  imports: [WalletModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, PromoService, CouponsService, { provide: SubscriptionProvider, useClass: PlaceholderSubscriptionProvider }],
  exports: [SubscriptionsService, CouponsService],
})
export class SubscriptionsModule {}
