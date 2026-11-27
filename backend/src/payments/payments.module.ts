import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module.js';
import { PaymentProvider } from './payment-provider.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { CashfreeProvider } from './cashfree.provider.js';

@Module({
  imports: [WalletModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, { provide: PaymentProvider, useClass: CashfreeProvider }],
})
export class PaymentsModule {}
