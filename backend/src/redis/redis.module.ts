import { Global, Module } from '@nestjs/common';
import { LockService } from './lock.service.js';
import { RateLimitService } from './rate-limit.service.js';

@Global()
@Module({
  providers: [LockService, RateLimitService],
  exports: [LockService, RateLimitService],
})
export class RedisModule {}
