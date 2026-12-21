import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from '../common/errors.js';
import { miniSelect } from '../content/dto.js';
import { FilesService } from '../files/files.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LiveHub } from './live-hub.service.js';
import type { roomSchema, roomUpdateSchema } from './live.controller.js';
import { LiveService } from './live.service.js';
import { isLiveNow } from './rules.js';

const MESSAGES = 100;

/** Admin: the rooms and what is written in them. */
@Injectable()
export class AdminLiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly hub: LiveHub,
    private readonly live: LiveService,
  ) {}

  async rooms(id?: string) {
    const rows = await this.prisma.liveRoom.findMany({ where: { id }, orderBy: { createdAt: 'asc' }, include: { file: true, companion: { select: miniSelect } } });
    const open = await this.files.open(rows.map((r) => r.file));
    return rows.map((r) => ({
      id: r.id,
      companion: r.companion,
      title: r.title,
      file: open.admin(r.file),
      isOn: r.isOn,
      fromMinute: r.fromMinute,
      toMinute: r.toMinute,
      liveNow: isLiveNow(r),
      viewers: this.hub.viewers(r.id),
    }));
  }

  async create(data: z.infer<typeof roomSchema>) {
    assertHours(data);
    if (!(await this.prisma.companion.count({ where: { id: data.companionId } }))) throw invalid('Pick a companion that exists.');
    if (await this.prisma.liveRoom.count({ where: { companionId: data.companionId } })) throw new AppError('CONFLICT', 'They already have a live room.', HttpStatus.CONFLICT);
    await this.files.assertFree([data.fileId], 'VIDEO');
    const { id } = await this.prisma.liveRoom.create({ data });
    return (await this.rooms(id))[0];
  }

  async update(id: string, data: z.infer<typeof roomUpdateSchema>) {
    const old = await this.find(id);
    assertHours({ fromMinute: data.fromMinute === undefined ? old.fromMinute : data.fromMinute, toMinute: data.toMinute === undefined ? old.toMinute : data.toMinute });
    const swap = data.fileId && data.fileId !== old.fileId;
    if (swap) await this.files.assertFree([data.fileId!], 'VIDEO');
    await this.prisma.liveRoom.update({ where: { id }, data });
    if (swap) await this.files.remove([old.fileId]);
    await this.live.check(); // switched off: everyone in it is told at once
    return (await this.rooms(id))[0];
  }

  async remove(id: string) {
    const { fileId } = await this.find(id);
    await this.prisma.liveRoom.delete({ where: { id } });
    this.hub.close(id);
    await this.files.remove([fileId]);
    return { deleted: true };
  }

  /** The latest ones, newest first, also those that were taken down. */
  async messages(roomId: string) {
    const rows = await this.prisma.liveMessage.findMany({
      where: { roomId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGES,
      include: { user: { select: { email: true, liveMutedUntil: true } } },
    });
    const now = new Date();
    return rows.map((m) => ({
      id: m.id,
      name: m.name,
      userEmail: m.user?.email ?? null,
      content: m.content,
      deleted: m.deletedAt !== null,
      mutedUntil: m.user?.liveMutedUntil && m.user.liveMutedUntil > now ? m.user.liveMutedUntil : null,
      createdAt: m.createdAt,
    }));
  }

  async deleteMessage(id: string) {
    const message = await this.prisma.liveMessage.findUnique({ where: { id } });
    if (!message) throw gone();
    if (!message.deletedAt) await this.prisma.liveMessage.update({ where: { id }, data: { deletedAt: new Date() } });
    this.hub.send(message.roomId, 'gone', { id });
    return { deleted: true };
  }

  /** Stops whoever wrote this from writing in any live room. 0 hours lets them write again. */
  async mute(messageId: string, hours: number) {
    const message = await this.prisma.liveMessage.findUnique({ where: { id: messageId } });
    if (!message?.userId) throw gone();
    const mutedUntil = hours ? new Date(Date.now() + hours * 3_600_000) : null;
    await this.prisma.user.update({ where: { id: message.userId }, data: { liveMutedUntil: mutedUntil } });
    return { mutedUntil };
  }

  private async find(id: string) {
    const room = await this.prisma.liveRoom.findUnique({ where: { id } });
    if (!room) throw gone();
    return room;
  }
}

function assertHours({ fromMinute, toMinute }: { fromMinute: number | null; toMinute: number | null }) {
  if ((fromMinute === null) !== (toMinute === null)) throw invalid('Set both hours, or none.');
  if (fromMinute !== null && fromMinute === toMinute) throw invalid('It has to end at another time than it starts.');
}
const invalid = (message: string) => new AppError('VALIDATION_FAILED', message, HttpStatus.UNPROCESSABLE_ENTITY);
const gone = () => new NotFoundException({ code: 'NOT_FOUND', message: 'This isn’t here any more.' });
