import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Env } from '../config/env.js';

export interface VerifiedClaims {
  sub: string;
  email: string;
}

/**
 * Verifies Supabase access tokens.
 * - Asymmetric keys (ES256/RS256, current Supabase default): verified against the project JWKS.
 * - Legacy HS256: verified with SUPABASE_JWT_SECRET, only if configured.
 * Role is NEVER taken from the token — it comes from our users table.
 */
@Injectable()
export class JwtVerifierService {
  private readonly issuer: string;
  private readonly jwks: JWTVerifyGetKey;
  private readonly hsSecret?: Uint8Array;

  constructor(config: ConfigService<Env, true>) {
    const base = config.get('SUPABASE_URL', { infer: true }).replace(/\/+$/, '');
    this.issuer = `${base}/auth/v1`;
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
    const secret = config.get('SUPABASE_JWT_SECRET', { infer: true });
    if (secret) this.hsSecret = new TextEncoder().encode(secret);
  }

  async verify(token: string): Promise<VerifiedClaims> {
    try {
      const { alg } = decodeProtectedHeader(token);
      const opts = { issuer: this.issuer, audience: 'authenticated' };
      const { payload } =
        alg === 'HS256'
          ? await jwtVerify(token, this.requireSecret(), { ...opts, algorithms: ['HS256'] })
          : await jwtVerify(token, this.jwks, { ...opts, algorithms: ['ES256', 'RS256'] });

      if (typeof payload.sub !== 'string' || typeof payload.email !== 'string' || !payload.email) {
        throw new Error('token missing sub/email');
      }
      return { sub: payload.sub, email: payload.email.toLowerCase() };
    } catch {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Your session is invalid or expired. Please sign in again.' });
    }
  }

  private requireSecret(): Uint8Array {
    if (!this.hsSecret) throw new Error('HS256 token but SUPABASE_JWT_SECRET is not configured');
    return this.hsSecret;
  }
}
