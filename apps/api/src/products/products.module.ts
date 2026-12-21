import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { TokensModule } from '../tokens/tokens.module.js';
import { AdminProductsController } from './admin-products.controller.js';
import { AdminProductsService } from './admin-products.service.js';
import { HomeService } from './home.service.js';
import { PacksService } from './packs.service.js';
import { ProductsController } from './products.controller.js';
import { SeriesService } from './series.service.js';

@Module({
  imports: [SubscriptionsModule, TokensModule],
  controllers: [ProductsController, AdminProductsController],
  providers: [HomeService, PacksService, SeriesService, AdminProductsService],
})
export class ProductsModule {}
