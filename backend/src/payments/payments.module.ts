import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { PaymentProvider } from './payment-provider.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PremiumCheckoutController } from './premium-checkout.controller.js';
import { CashfreeProvider } from './cashfree.provider.js';

@Module({
  imports: [WalletModule, SubscriptionsModule],
  controllers: [PaymentsController, PremiumCheckoutController],
  providers: [PaymentsService, { provide: PaymentProvider, useClass: CashfreeProvider }],
})
export class PaymentsModule {}
