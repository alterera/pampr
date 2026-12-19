import { Module } from '@nestjs/common';
import { MediaGenerationService } from './media-generation.service.js';
import { MediaLibraryService } from './media-library.service.js';
import { MediaController } from './media.controller.js';

@Module({
  controllers: [MediaController],
  providers: [MediaGenerationService, MediaLibraryService],
})
export class MediaModule {}
