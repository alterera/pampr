import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { AdminLiveService } from './admin-live.service.js';
import { LiveHost } from './live-host.service.js';
import { LiveHub } from './live-hub.service.js';
import { AdminLiveController, LiveController } from './live.controller.js';
import { LiveService } from './live.service.js';

@Module({
  imports: [SubscriptionsModule],
  controllers: [LiveController, AdminLiveController],
  providers: [LiveHub, LiveHost, LiveService, AdminLiveService],
  exports: [LiveService],
})
export class LiveModule {}
