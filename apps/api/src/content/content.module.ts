import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { ContentController } from './content.controller.js';
import { ContentService } from './content.service.js';
import { FeedService } from './feed.service.js';

@Module({
  imports: [SubscriptionsModule],
  controllers: [ContentController],
  providers: [ContentService, FeedService],
  exports: [ContentService],
})
export class ContentModule {}
