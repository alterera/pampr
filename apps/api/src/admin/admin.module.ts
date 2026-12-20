import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { OverviewService } from './overview.service.js';
import { PostsService } from './posts.service.js';
import { BillingController } from './billing.controller.js';
import { CostsController } from './costs.controller.js';
import { CostsService } from './costs.service.js';

@Module({
  imports: [SubscriptionsModule],
  controllers: [AdminController, BillingController, CostsController],
  providers: [AdminService, PostsService, OverviewService, CostsService],
  exports: [AdminService, PostsService],
})
export class AdminModule {}
