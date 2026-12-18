import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request } from 'express';
import { AgeConfirmationRequiredError } from '../common/errors.js';
import { allowedOrigins, type Env } from '../config/env.js';
import type { Role } from '../generated/prisma/enums.js';
import { UsersService } from '../users/users.service.js';
import { AUTH, type Auth } from './auth.js';
import { IS_PUBLIC, REQUIRE_AGE, ROLES, type AuthUser } from './decorators.js';

/**
 * Global guard: authentication (Better Auth session cookie) → role check → 18+ check.
 * Registered as APP_GUARD, so routes are protected unless marked @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly origins: Set<string>;

  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
    private readonly users: UsersService,
    config: ConfigService<Env, true>,
  ) {
    this.origins = new Set(allowedOrigins(config.get('CORS_ORIGINS', { infer: true })));
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();

    // The browser attaches the cookie by itself, so a write must come from one of our own sites (CSRF).
    const origin = req.headers.origin;
    if (origin && req.method !== 'GET' && req.method !== 'HEAD' && !this.origins.has(origin)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'This request came from an unknown site.' });
    }

    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    const user = session && (await this.users.findById(session.user.id));
    if (!user) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Please sign in to continue.' });
    }
    req.user = user;

    // The role comes from our users table, never from the session.
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You do not have access to this.' });
    }

    if (this.reflector.getAllAndOverride<boolean>(REQUIRE_AGE, targets) && !user.ageConfirmedAt) {
      throw new AgeConfirmationRequiredError();
    }
    return true;
  }
}
