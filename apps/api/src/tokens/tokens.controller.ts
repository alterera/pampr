import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import { TokensService } from './tokens.service.js';

/** The balance, what can be bought and what happened so far. Buying is in payments/token-checkout.controller.ts. */
@Controller('tokens')
export class TokensController {
  constructor(private readonly tokens: TokensService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.tokens.mine(user.id);
  }
}
