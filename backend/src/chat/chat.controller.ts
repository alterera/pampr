import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { SkipEnvelope } from '../common/response.js';
import { parseInput } from '../common/validation.js';
import { ChatService } from './chat.service.js';
import { sendMessageSchema } from './schemas.js';

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /** History (last 50), companion profile (welcome + icebreakers) and balance. */
  @Get(':companionId')
  history(@Param('companionId', uuid) companionId: string, @CurrentUser() user: AuthUser) {
    return this.chat.getChat(user.id, companionId);
  }

  /**
   * Server-Sent Events: `typing` → `token`* → `done { message, balance, charged }` | `error { code, message }`.
   * Pre-stream failures (402 / 403 / 409 / 422) are normal JSON errors.
   */
  @RequireAgeConfirmed()
  @SkipEnvelope()
  @Post(':companionId/messages')
  async send(@Param('companionId', uuid) companionId: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Res() res: Response) {
    await this.chat.sendMessage(user.id, companionId, parseInput(sendMessageSchema, body), res);
  }
}
