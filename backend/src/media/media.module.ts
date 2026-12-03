import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { MediaGenerationService } from './media-generation.service.js';
import { MediaLibraryService } from './media-library.service.js';
import { MediaController } from './media.controller.js';

@Module({
  imports: [SubscriptionsModule],
  controllers: [MediaController],
  providers: [MediaGenerationService, MediaLibraryService],
})
export class MediaModule {}
