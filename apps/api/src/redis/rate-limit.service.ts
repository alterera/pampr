import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from '@upstash/redis';
import type { Env } from '../config/env.js';

/**
 * Fixed-window counters (Upstash Redis), e.g. failed promo-code attempts per user.
 * Without Upstash env vars it falls back to in-process counters (dev / single instance).
 */
@Injectable()
export class RateLimitService {
  private readonly redis?: Redis;
  private readonly local = new Map<string, { count: number; expires: number }>();

  constructor(config: ConfigService<Env, true>) {
    const url = config.get('UPSTASH_REDIS_REST_URL', { infer: true });
    const token = config.get('UPSTASH_REDIS_REST_TOKEN', { infer: true });
    if (url && token) this.redis = new Redis({ url, token });
  }

  /** Current count in the window (0 if none). */
  async count(key: string): Promise<number> {
    if (this.redis) return Number((await this.redis.get<number>(`rl:${key}`)) ?? 0);
    const e = this.local.get(key);
    return e && e.expires > Date.now() ? e.count : 0;
  }

  /** Adds one to the window, starting it if needed. Returns the new count. */
  async hit(key: string, windowSec: number): Promise<number> {
    if (this.redis) {
      const n = await this.redis.incr(`rl:${key}`);
      if (n === 1) await this.redis.expire(`rl:${key}`, windowSec);
      return n;
    }
    const now = Date.now();
    const e = this.local.get(key);
    if (!e || e.expires <= now) {
      this.local.set(key, { count: 1, expires: now + windowSec * 1000 });
      return 1;
    }
    e.count += 1;
    return e.count;
  }
}
