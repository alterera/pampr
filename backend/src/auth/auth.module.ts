import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { MeController } from '../users/me.controller.js';
import { UsersService } from '../users/users.service.js';
import { AuthGuard } from './auth.guard.js';
import { JwtVerifierService } from './jwt-verifier.service.js';

@Global()
@Module({
  imports: [SubscriptionsModule, WalletModule],
  controllers: [MeController],
  providers: [JwtVerifierService, UsersService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [UsersService],
})
export class AuthModule {}
