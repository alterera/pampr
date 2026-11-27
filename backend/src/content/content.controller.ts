import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Public, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { ContentService } from './content.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const categoryQuery = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,60}$/, 'Invalid category').optional();

@Controller()
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** Public so the marketing site can show teaser cards too. */
  @Public()
  @Get('companions')
  companions(@Query('category') category?: unknown) {
    return this.content.listCompanions(parseInput(categoryQuery, category || undefined));
  }

  /** Discover filter pills (data-driven). */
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

  @Get('companions/:id/posts')
  posts(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.content.listPosts(id, user.id);
  }

  @Get('posts/:id/media')
  media(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.content.getPostMedia(id, user.id);
  }

  @RequireAgeConfirmed()
  @Post('posts/:id/unlock')
  @HttpCode(200)
  unlock(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.content.unlock(id, user.id);
  }

  @Public()
  @Get('packages')
  packages() {
    return this.content.listPackages();
  }
}
