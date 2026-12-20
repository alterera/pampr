import { Body, Controller, Get, Patch, Query } from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { AiSettingsService } from './ai-settings.service.js';
import { NanoGptCatalogService } from './nanogpt-catalog.service.js';

const modelId = z.string().trim().min(1).max(200);
const aiSettingsSchema = z.object({
  chatModel: modelId.nullable().optional(),
  crisisModel: modelId.nullable().optional(),
  summaryModel: modelId.nullable().optional(),
  imageModel: modelId.optional(),
  videoModel: modelId.optional(),
});
const kindSchema = z.enum(['text', 'image', 'video']);

/** Admin: which NanoGPT models Pampr uses. */
@Roles('ADMIN')
@Controller('admin/ai')
export class AiAdminController {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly catalog: NanoGptCatalogService,
  ) {}

  @Get('settings')
  get() {
    return this.settings.view();
  }

  /** Empty string or null: chat and summary use the env default, crisis uses the chat model. */
  @Patch('settings')
  update(@Body() body: unknown) {
    const raw = (body ?? {}) as Record<string, unknown>;
    for (const k of ['chatModel', 'crisisModel', 'summaryModel']) if (raw[k] === '') raw[k] = null;
    return this.settings.update(parseInput(aiSettingsSchema, raw));
  }

  @Get('models')
  models(@Query('kind') kind: unknown) {
    return this.catalog.list(parseInput(kindSchema, kind ?? 'text'));
  }
}
