import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { WalletService } from './wallet.service.js';

const ledgerQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().uuid().optional(),
});

@Controller('wallet')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  async balance(@CurrentUser() user: AuthUser) {
    return { balance: await this.wallet.getBalance(user.id) };
  }

  @Get('ledger')
  ledger(@CurrentUser() user: AuthUser, @Query() query: unknown) {
    const { limit, cursor } = parseInput(ledgerQuery, query);
    return this.wallet.listLedger(user.id, limit, cursor);
  }
}
