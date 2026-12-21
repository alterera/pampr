import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { TokensModule } from '../tokens/tokens.module.js';
import { PaymentProvider } from './payment-provider.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { PremiumCheckoutController } from './premium-checkout.controller.js';
import { TokenCheckoutController } from './token-checkout.controller.js';
import { CashfreeProvider } from './cashfree.provider.js';

@Module({
  imports: [SubscriptionsModule, TokensModule],
  controllers: [PaymentsController, PremiumCheckoutController, TokenCheckoutController],
  providers: [PaymentsService, { provide: PaymentProvider, useClass: CashfreeProvider }],
})
export class PaymentsModule {}
