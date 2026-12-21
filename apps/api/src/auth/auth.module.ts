import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationsModule } from '../products/notifications.module.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { MeController } from '../users/me.controller.js';
import { UsersService } from '../users/users.service.js';
import { AUTH, createAuth } from './auth.js';
import { AuthGuard } from './auth.guard.js';

@Global()
@Module({
  imports: [SubscriptionsModule, NotificationsModule],
  controllers: [MeController],
  providers: [MailService, UsersService, { provide: AUTH, useFactory: createAuth, inject: [PrismaService, ConfigService, MailService, UsersService] }, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [UsersService],
})
export class AuthModule {}
