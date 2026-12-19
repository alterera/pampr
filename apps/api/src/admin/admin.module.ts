import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { OverviewService } from './overview.service.js';
import { PostsService } from './posts.service.js';
import { BillingController } from './billing.controller.js';

@Module({
  imports: [SubscriptionsModule],
  controllers: [AdminController, BillingController],
  providers: [AdminService, PostsService, OverviewService],
  exports: [AdminService, PostsService],
})
export class AdminModule {}
