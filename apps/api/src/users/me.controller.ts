import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import type { User } from '../generated/prisma/client.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { toMeDto, UsersService } from './users.service.js';

@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly subs: SubscriptionsService,
    private readonly wallet: WalletService,
  ) {}

  /** Also tops up Premium's monthly credits when a new month has started (idempotent). */
  @Get()
  async me(@CurrentUser() user: AuthUser) {
    const added = await this.subs.ensureMonthlyGrant(user.id);
    const balance = added > 0 ? await this.wallet.getBalance(user.id) : user.creditBalance;
    return this.withPremium({ ...user, creditBalance: balance });
  }

  /** User declares they are 18+. Required before chat, unlocks and purchases. */
  @Post('confirm-age')
  @HttpCode(200)
  async confirmAge(@CurrentUser() user: AuthUser) {
    return this.withPremium(await this.users.confirmAge(user.id));
  }

  private async withPremium(u: User) {
    const [premium, mediaAllowance] = await Promise.all([this.subs.premiumSummary(u.id), this.subs.mediaAllowance(u.id)]);
    return { ...toMeDto(u), premium, mediaAllowance };
  }
}
