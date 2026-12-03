import { Global, Module } from '@nestjs/common';
import { AiAdminController } from './ai-admin.controller.js';
import { AiSettingsService } from './ai-settings.service.js';
import { AiService } from './ai.service.js';
import { NanoGptCatalogService } from './nanogpt-catalog.service.js';

@Global()
@Module({
  controllers: [AiAdminController],
  providers: [AiService, AiSettingsService, NanoGptCatalogService],
  exports: [AiService, AiSettingsService, NanoGptCatalogService],
})
export class AiModule {}
