import { Controller, Delete, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Public, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { ContentService } from './content.service.js';
import { FeedService } from './feed.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const categoryQuery = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,60}$/, 'Invalid category').optional();

const cursorQuery = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z_[0-9a-f-]{36}$/, 'Invalid cursor')
  .optional();

@Controller()
export class ContentController {
  constructor(
    private readonly content: ContentService,
    private readonly feed: FeedService,
  ) {}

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

  /** Newest posts from followed companions. */
  @RequireAgeConfirmed()
  @Get('feed')
  feedPage(@CurrentUser() user: AuthUser, @Query('cursor') cursor?: unknown) {
    return this.feed.feed(user.id, parseInput(cursorQuery, cursor || undefined));
  }

  @RequireAgeConfirmed()
  @Get('stories')
  stories(@CurrentUser() user: AuthUser) {
    return this.feed.stories(user.id);
  }

  @RequireAgeConfirmed()
  @Get('companions/:id/posts')
  posts(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser, @Query('cursor') cursor?: unknown) {
    return this.feed.profilePosts(user.id, id, parseInput(cursorQuery, cursor || undefined));
  }

  @RequireAgeConfirmed()
  @Get('posts/:id/media')
  media(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.feed.mediaUrl(user.id, id);
  }

  @RequireAgeConfirmed()
  @Put('posts/:id/like')
  like(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.feed.like(user.id, id);
  }

  @Delete('posts/:id/like')
  unlike(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.feed.unlike(user.id, id);
  }

  @Put('companions/:id/follow')
  follow(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.feed.follow(user.id, id);
  }

  @Delete('companions/:id/follow')
  unfollow(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.feed.unfollow(user.id, id);
  }
}
