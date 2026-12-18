import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import type { Role } from '../generated/prisma/enums.js';

export const IS_PUBLIC = 'isPublic';
/** Route needs no authentication. Everything else requires a valid Supabase JWT. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const REQUIRE_AGE = 'requireAgeConfirmed';
/** Route requires the user to have confirmed they are 18+ (chat, unlock, purchase). */
export const RequireAgeConfirmed = () => SetMetadata(REQUIRE_AGE, true);

export type AuthUser = User;

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<{ user: AuthUser }>().user;
});
