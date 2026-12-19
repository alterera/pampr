import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import type { User } from '../generated/prisma/client.js';
import { EntitlementsService } from '../subscriptions/entitlements.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { toMeDto, UsersService } from './users.service.js';

@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly subs: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.view(user);
  }

  /** User declares they are 18+. Required before posts, chat and purchases. */
  @Post('confirm-age')
  @HttpCode(200)
  async confirmAge(@CurrentUser() user: AuthUser) {
    return this.view(await this.users.confirmAge(user.id));
  }

  private async view(u: User) {
    const premium = await this.subs.premiumSummary(u.id);
    return { ...toMeDto(u), premium, messages: await this.entitlements.messageAllowance(u.id, premium !== null) };
  }
}
