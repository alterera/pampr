import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MeController } from '../users/me.controller.js';
import { UsersService } from '../users/users.service.js';
import { AuthGuard } from './auth.guard.js';
import { JwtVerifierService } from './jwt-verifier.service.js';

@Global()
@Module({
  controllers: [MeController],
  providers: [JwtVerifierService, UsersService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [UsersService],
})
export class AuthModule {}
