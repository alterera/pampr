import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { AdminProductsService } from './admin-products.service.js';
import {
  bannerSchema,
  bannerUpdateSchema,
  clipSchema,
  clipUpdateSchema,
  episodeSchema,
  episodeUpdateSchema,
  itemSchema,
  itemUpdateSchema,
  orderSchema,
  packSchema,
  packUpdateSchema,
  seriesSchema,
  seriesUpdateSchema,
} from './schemas.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Admin: banners, private content, series and Discover clips. Files are uploaded first (files/files.controller.ts). */
@Roles('ADMIN')
@Controller('admin')
export class AdminProductsController {
  constructor(private readonly products: AdminProductsService) {}

  @Post('order')
  @HttpCode(200)
  order(@Body() body: unknown) {
    const { kind, ids } = parseInput(orderSchema, body);
    return this.products.order(kind, ids);
  }

  @Get('banners')
  banners() {
    return this.products.banners();
  }
  @Post('banners')
  createBanner(@Body() body: unknown) {
    return this.products.createBanner(parseInput(bannerSchema, body));
  }
  @Patch('banners/:id')
  updateBanner(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.updateBanner(id, parseInput(bannerUpdateSchema, body));
  }
  @Delete('banners/:id')
  deleteBanner(@Param('id', uuid) id: string) {
    return this.products.deleteBanner(id);
  }

  @Get('packs')
  packs() {
    return this.products.packs();
  }
  @Post('packs')
  createPack(@Body() body: unknown) {
    return this.products.createPack(parseInput(packSchema, body));
  }
  @Patch('packs/:id')
  updatePack(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.updatePack(id, parseInput(packUpdateSchema, body));
  }
  @Delete('packs/:id')
  deletePack(@Param('id', uuid) id: string) {
    return this.products.deletePack(id);
  }
  @Post('packs/:id/items')
  addItem(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.addItem(id, parseInput(itemSchema, body));
  }
  @Patch('pack-items/:id')
  updateItem(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.updateItem(id, parseInput(itemUpdateSchema, body).caption);
  }
  @Delete('pack-items/:id')
  deleteItem(@Param('id', uuid) id: string) {
    return this.products.deleteItem(id);
  }

  @Get('series')
  series() {
    return this.products.series();
  }
  @Post('series')
  createSeries(@Body() body: unknown) {
    return this.products.createSeries(parseInput(seriesSchema, body));
  }
  @Patch('series/:id')
  updateSeries(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.updateSeries(id, parseInput(seriesUpdateSchema, body));
  }
  @Delete('series/:id')
  deleteSeries(@Param('id', uuid) id: string) {
    return this.products.deleteSeries(id);
  }
  @Post('series/:id/episodes')
  addEpisode(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.addEpisode(id, parseInput(episodeSchema, body));
  }
  @Patch('episodes/:id')
  updateEpisode(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.updateEpisode(id, parseInput(episodeUpdateSchema, body));
  }
  @Delete('episodes/:id')
  deleteEpisode(@Param('id', uuid) id: string) {
    return this.products.deleteEpisode(id);
  }

  @Get('clips')
  clips() {
    return this.products.clips();
  }
  @Post('clips')
  createClip(@Body() body: unknown) {
    return this.products.createClip(parseInput(clipSchema, body));
  }
  @Patch('clips/:id')
  updateClip(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.products.updateClip(id, parseInput(clipUpdateSchema, body));
  }
  @Delete('clips/:id')
  deleteClip(@Param('id', uuid) id: string) {
    return this.products.deleteClip(id);
  }
}
