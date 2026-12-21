import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AdminModule } from './admin/admin.module.js';
import { AiModule } from './ai/ai.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ChatModule } from './chat/chat.module.js';
import { EnvelopeInterceptor, ErrorFilter } from './common/response.js';
import { validateEnv } from './config/env.js';
import { FilesModule } from './files/files.module.js';
import { HealthController } from './health.controller.js';
import { LiveModule } from './live/live.module.js';
import { MediaModule } from './media/media.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { ProductsModule } from './products/products.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RedisModule } from './redis/redis.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { StorageModule } from './storage/storage.module.js';
import { ContentModule } from './content/content.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'], validate: validateEnv }),
    PrismaModule,
    RedisModule,
    StorageModule,
    FilesModule,
    AuthModule,
    AiModule,
    ContentModule,
    ChatModule,
    PaymentsModule,
    SubscriptionsModule,
    AdminModule,
    ReportsModule,
    MediaModule,
    ProductsModule,
    LiveModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule {}
