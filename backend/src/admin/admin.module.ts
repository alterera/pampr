import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { BillingController } from './billing.controller.js';

@Module({
  imports: [WalletModule, SubscriptionsModule],
  controllers: [AdminController, BillingController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
