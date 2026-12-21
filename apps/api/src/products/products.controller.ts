import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { HomeService } from './home.service.js';
import { PacksService } from './packs.service.js';
import { SeriesService } from './series.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const searchSchema = z.string().trim().min(1, 'Type something to search for').max(60);
const unlockSchema = z.object({ price: z.number().int().min(1) });

/** Home, private content, Shorts and Discover. Only for signed-in adults. */
@RequireAgeConfirmed()
@Controller()
export class ProductsController {
  constructor(
    private readonly home: HomeService,
    private readonly packs: PacksService,
    private readonly series: SeriesService,
  ) {}

  /** Banners, private content and the top shorts. The companions come from GET /companions. */
  @Get('home')
  getHome(@CurrentUser() user: AuthUser) {
    return this.home.home(user);
  }

  @Get('search')
  search(@CurrentUser() user: AuthUser, @Query('q') q: unknown) {
    return this.home.search(user.id, parseInput(searchSchema, q));
  }

  @Get('clips')
  clips(@CurrentUser() user: AuthUser) {
    return this.home.clips(user);
  }

  /** ?mine=1: the ones they bought. */
  @Get('packs')
  listPacks(@CurrentUser() user: AuthUser, @Query('mine') mine?: string) {
    return mine ? this.packs.owned(user.id) : this.packs.list(user);
  }

  @Get('packs/:id')
  pack(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.packs.page(user.id, id);
  }

  /** Spends tokens. `price` is the price they saw. */
  @Post('packs/:id/unlock')
  @HttpCode(200)
  unlock(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.packs.unlock(user.id, id, parseInput(unlockSchema, body).price);
  }

  @Get('series')
  listSeries(@CurrentUser() user: AuthUser) {
    return this.series.list(user.interestedIn);
  }

  @Get('series/:id')
  getSeries(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.series.page(user.id, id);
  }

  @Post('episodes/:id/watched')
  @HttpCode(200)
  watched(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.series.watched(user.id, id);
  }
}
