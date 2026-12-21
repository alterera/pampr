import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { TokensModule } from '../tokens/tokens.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { OverviewService } from './overview.service.js';
import { BillingController } from './billing.controller.js';
import { CostsController } from './costs.controller.js';
import { CostsService } from './costs.service.js';

@Module({
  imports: [SubscriptionsModule, TokensModule],
  controllers: [AdminController, BillingController, CostsController],
  providers: [AdminService, OverviewService, CostsService],
  exports: [AdminService],
})
export class AdminModule {}
