import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { z } from 'zod';
import { Public, RequireAgeConfirmed } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { ContentService } from './content.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const categoryQuery = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{1,60}$/, 'Invalid category')
  .optional();

@Controller()
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** Public so the marketing site can show teaser cards too. */
  @Public()
  @Get('companions')
  companions(@Query('category') category?: unknown) {
    return this.content.listCompanions(parseInput(categoryQuery, category || undefined));
  }

  /** Moods: the filters on Home. */
  @Public()
  @Get('categories')
  categories() {
    return this.content.listCategories();
  }

  @Public()
  @Get('companions/:id')
  companion(@Param('id', uuid) id: string) {
    return this.content.getCompanion(id);
  }

  /** The photos everyone can see, and how many more they send in chat. */
  @RequireAgeConfirmed()
  @Get('companions/:id/photos')
  photos(@Param('id', uuid) id: string) {
    return this.content.photos(id);
  }
}
