import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import { toMeDto, UsersService } from './users.service.js';

@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return toMeDto(user);
  }

  /** User declares they are 18+. Required before chat, unlocks and purchases. */
  @Post('confirm-age')
  @HttpCode(200)
  async confirmAge(@CurrentUser() user: AuthUser) {
    return toMeDto(await this.users.confirmAge(user.id));
  }
}
