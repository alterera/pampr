import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { CurrentUser, RequireAgeConfirmed, Roles, type AuthUser } from '../auth/decorators.js';
import { SkipEnvelope } from '../common/response.js';
import { parseInput, patchOf } from '../common/validation.js';
import { AdminLiveService } from './admin-live.service.js';
import { LiveService } from './live.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const messageSchema = z.object({ content: z.string().trim().min(1).max(300) });
const reactSchema = z.object({ emoji: z.enum(['❤️', '🔥', '😍', '😂', '👏']) });
const minute = z.number().int().min(0).max(1439).nullable().default(null);
export const roomSchema = z.object({
  companionId: z.string().uuid(),
  fileId: z.string().uuid(),
  title: z.string().trim().min(1, 'Give it a title').max(80),
  isOn: z.boolean().default(false),
  fromMinute: minute,
  toMinute: minute,
});
export const roomUpdateSchema = patchOf(roomSchema.omit({ companionId: true }));
/** 0 = let them write again. */
const muteSchema = z.object({
  hours: z
    .number()
    .int()
    .min(0)
    .max(24 * 365),
});

@RequireAgeConfirmed()
@Controller('live')
export class LiveController {
  constructor(private readonly live: LiveService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.live.list(user.interestedIn);
  }

  @Get(':id')
  room(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser) {
    return this.live.room(user.id, id);
  }

  /** Server-sent events (`LiveEvents` in the contracts). Being connected is what counts as watching. */
  @SkipEnvelope()
  @Get(':id/events')
  events(@Param('id', uuid) id: string, @CurrentUser() user: AuthUser, @Res() res: Response) {
    return this.live.watch(user.id, id, res);
  }

  @Post(':id/messages')
  write(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.live.write(user, id, parseInput(messageSchema, body).content);
  }

  @Post(':id/react')
  @HttpCode(200)
  react(@Param('id', uuid) id: string, @Body() body: unknown, @CurrentUser() user: AuthUser) {
    return this.live.react(user.id, id, parseInput(reactSchema, body).emoji);
  }
}

@Roles('ADMIN')
@Controller('admin')
export class AdminLiveController {
  constructor(private readonly live: AdminLiveService) {}

  @Get('live')
  rooms() {
    return this.live.rooms();
  }

  @Post('live')
  create(@Body() body: unknown) {
    return this.live.create(parseInput(roomSchema, body));
  }

  @Patch('live/:id')
  update(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.live.update(id, parseInput(roomUpdateSchema, body));
  }

  @Delete('live/:id')
  remove(@Param('id', uuid) id: string) {
    return this.live.remove(id);
  }

  @Get('live/:id/messages')
  messages(@Param('id', uuid) id: string) {
    return this.live.messages(id);
  }

  @Delete('live-messages/:id')
  deleteMessage(@Param('id', uuid) id: string) {
    return this.live.deleteMessage(id);
  }

  @Post('live-messages/:id/mute')
  @HttpCode(200)
  mute(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.live.mute(id, parseInput(muteSchema, body).hours);
  }
}
