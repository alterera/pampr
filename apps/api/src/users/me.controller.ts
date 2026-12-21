import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import type { User } from '../generated/prisma/client.js';
import { nicknameSchema } from '../live/rules.js';
import { NotificationsService } from '../products/notifications.service.js';
import { EntitlementsService } from '../subscriptions/entitlements.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { toMeDto, UsersService } from './users.service.js';

const preferencesSchema = z.object({ interestedIn: z.enum(['WOMEN', 'MEN', 'EVERYONE']).optional(), allowPings: z.boolean().optional(), nickname: nicknameSchema.optional() });

@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly subs: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.view(user);
  }

  @Patch()
  async update(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.view(await this.users.updatePreferences(user.id, parseInput(preferencesSchema, body)));
  }

  /** User declares they are 18+. Required before chat, photos and purchases. */
  @Post('confirm-age')
  @HttpCode(200)
  async confirmAge(@CurrentUser() user: AuthUser) {
    return this.view(await this.users.confirmAge(user.id));
  }

  private async view(u: User) {
    const premium = await this.subs.premiumSummary(u.id);
    const [messages, unread, notifications] = await Promise.all([this.entitlements.messageAllowance(u.id, premium !== null), this.users.unread(u.id), this.notifications.unseen(u)]);
    return { ...toMeDto(u), premium, messages, unread, notifications };
  }
}
