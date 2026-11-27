import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from '@upstash/redis';
import { randomUUID } from 'node:crypto';
import { BusyError } from '../common/errors.js';
import type { Env } from '../config/env.js';

const RELEASE_SCRIPT = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

/**
 * Short-lived mutual-exclusion locks (Upstash Redis).
 * Used to keep a user to ONE in-flight credit-spending action (e.g. a chat message
 * that is waiting on the LLM), so parallel requests cannot all pass the balance check.
 * Correctness of balances does not depend on this — Postgres enforces that.
 * Without Upstash env vars it falls back to an in-process lock (dev / single instance).
 */
@Injectable()
export class LockService {
  private readonly logger = new Logger(LockService.name);
  private readonly redis?: Redis;
  private readonly local = new Map<string, { token: string; expires: number }>();

  constructor(config: ConfigService<Env, true>) {
    const url = config.get('UPSTASH_REDIS_REST_URL', { infer: true });
    const token = config.get('UPSTASH_REDIS_REST_TOKEN', { infer: true });
    if (url && token) {
      this.redis = new Redis({ url, token });
    } else {
      this.logger.warn('Upstash Redis not configured — using in-process locks (single instance only).');
    }
  }

  async acquire(key: string, ttlMs: number): Promise<string | null> {
    const token = randomUUID();
    if (this.redis) {
      const ok = await this.redis.set(`lock:${key}`, token, { nx: true, px: ttlMs });
      return ok === 'OK' ? token : null;
    }
    const now = Date.now();
    const held = this.local.get(key);
    if (held && held.expires > now) return null;
    this.local.set(key, { token, expires: now + ttlMs });
    return token;
  }

  async release(key: string, token: string): Promise<void> {
    if (this.redis) {
      await this.redis.eval(RELEASE_SCRIPT, [`lock:${key}`], [token]);
      return;
    }
    if (this.local.get(key)?.token === token) this.local.delete(key);
  }

  /** Run fn while holding the lock; throws BusyError (409) if it is already held. */
  async withLock<T>(key: string, ttlMs: number, fn: () => Promise<T>, busyMessage?: string): Promise<T> {
    const token = await this.acquire(key, ttlMs);
    if (!token) throw new BusyError(busyMessage);
    try {
      return await fn();
    } finally {
      await this.release(key, token).catch((e: unknown) => this.logger.error(`lock release failed: ${String(e)}`));
    }
  }
}
