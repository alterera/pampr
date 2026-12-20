import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser, RequireAgeConfirmed, type AuthUser } from '../auth/decorators.js';
import { SkipEnvelope } from '../common/response.js';
import { parseInput } from '../common/validation.js';
import { ChatMediaService } from './chat-media.service.js';
import { ChatService } from './chat.service.js';
import { sendMessageSchema } from './schemas.js';

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('chat')
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly media: ChatMediaService,
  ) {}

  /** Open a photo/video the companion sent: free with Premium, otherwise it uses a free try. Idempotent. */
  @RequireAgeConfirmed()
  @Post('media/:mediaId/unlock')
  @HttpCode(200)
  unlockMedia(@Param('mediaId', uuid) mediaId: string, @CurrentUser() user: AuthUser) {
    return this.media.unlock(user.id, mediaId);
  }

  /** Fresh short-lived URL for opened media (signed URLs expire). */
  @Get('media/:mediaId/url')
  mediaUrl(@Param('mediaId', uuid) mediaId: string, @CurrentUser() user: AuthUser) {
    return this.media.url(user.id, mediaId);
  }

  /** Every photo and video companions have sent this user, newest first. */
  @RequireAgeConfirmed()
  @Get('photos')
  photos(@CurrentUser() user: AuthUser, @Query('before') before?: string) {
    return this.media.mine(user.id, before ? parseInput(z.string().uuid(), before) : undefined);
  }

  /** All chats, latest first, with unread counts. */
  @Get()
  inbox(@CurrentUser() user: AuthUser) {
    return this.chat.inbox(user.id);
  }

  @Post(':companionId/read')
  @HttpCode(200)
  read(@Param('companionId', uuid) companionId: string, @CurrentUser() user: AuthUser) {
    return this.chat.markRead(user.id, companionId);
  }

  /** History (last 50), companion profile (welcome + icebreakers) and today's message allowance. */
  @Get(':companionId')
  history(@Param('companionId', uuid) companionId: string, @CurrentUser() user: AuthUser) {
    return this.chat.getChat(user.id, companionId);
  }

  /** The 50 messages before the one given. */
  @Get(':companionId/earlier')
  earlier(@Param('companionId', uuid) companionId: string, @Query('before', uuid) before: string, @CurrentUser() user: AuthUser) {
    return this.chat.getEarlier(user.id, companionId, before);
  }

  /**
   * Server-Sent Events: `typing` → `token`* → `done { message, allowance }` | `error { code, message }`.
   * Pre-stream failures (402 / 403 / 409 / 422 / 429) are normal JSON errors.
   */
  @RequireAgeConfirmed()
  @SkipEnvelope()
  @Post(':companionId/messages')
  async send(@Param('companionId', uuid) companionId: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Res() res: Response) {
    await this.chat.sendMessage(user.id, companionId, parseInput(sendMessageSchema, body), res);
  }
}
