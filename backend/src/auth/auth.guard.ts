import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Role } from '../generated/prisma/enums.js';
import { AgeConfirmationRequiredError } from '../common/errors.js';
import { UsersService } from '../users/users.service.js';
import { IS_PUBLIC, REQUIRE_AGE, ROLES, type AuthUser } from './decorators.js';
import { JwtVerifierService } from './jwt-verifier.service.js';

/**
 * Global guard: authentication (Supabase JWT) → role check → 18+ check.
 * Registered as APP_GUARD, so routes are protected unless marked @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: JwtVerifierService,
    private readonly users: UsersService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Please sign in to continue.' });
    }

    const claims = await this.verifier.verify(token);
    const user = await this.users.findOrCreate(claims.sub, claims.email);
    req.user = user;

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
