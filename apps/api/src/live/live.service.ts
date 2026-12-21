import type { LiveReaction } from '@pampr/contracts';
import { HttpStatus, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthUser } from '../auth/decorators.js';
import { AppError, PremiumRequiredError } from '../common/errors.js';
import { likedBy, miniSelect } from '../content/dto.js';
import { FilesService } from '../files/files.service.js';
import type { InterestedIn } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RateLimitService } from '../redis/rate-limit.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { toLiveMessageView } from './live.dto.js';
import { LiveHost } from './live-host.service.js';
import { LiveHub } from './live-hub.service.js';
import { givesContact, isLiveNow } from './rules.js';

const HISTORY = 50;
const CHECK_MS = 20_000;

/** Live rooms: a recorded video of a companion with a public chat. Everyone can watch, Premium members can write. */
@Injectable()
export class LiveService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly subs: SubscriptionsService,
    private readonly limits: RateLimitService,
    private readonly hub: LiveHub,
    private readonly host: LiveHost,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.check().catch(() => undefined), CHECK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async list(who: InterestedIn | null) {
    const rows = await this.prisma.liveRoom.findMany({ where: { companion: likedBy(who) }, include: { file: true, companion: { select: miniSelect } }, orderBy: { createdAt: 'desc' } });
    const on = rows.filter((r) => isLiveNow(r));
    const open = await this.files.open(on.map((r) => r.file));
    return on.map((r) => ({ id: r.id, title: r.title, companion: r.companion, posterUrl: open.still(r.file), viewers: this.hub.viewers(r.id) }));
  }

  async room(userId: string, id: string) {
    const room = await this.find(id);
    const [open, messages] = await Promise.all([
      this.files.open([room.file]),
      this.prisma.liveMessage.findMany({ where: { roomId: id, deletedAt: null }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: HISTORY }),
    ]);
    const { id: companionId, name, profilePhotoUrl } = room.companion;
    return {
      id,
      title: room.title,
      companion: { id: companionId, name, profilePhotoUrl },
      posterUrl: open.still(room.file),
      viewers: this.hub.viewers(id),
      fileId: room.fileId,
      videoUrl: open.url(room.file),
      messages: messages.reverse().map((m) => toLiveMessageView(m, userId)),
    };
  }

  async watch(userId: string, id: string, res: Response) {
    await this.find(id);
    this.hub.join(id, userId, res);
  }

  async write(user: AuthUser, id: string, content: string) {
    const room = await this.find(id);
    if (!(await this.subs.isPremium(user.id))) throw new PremiumRequiredError('Everyone can watch. Writing in live rooms comes with Premium.');
    if (user.liveMutedUntil && user.liveMutedUntil > new Date()) {
      throw new AppError('MUTED', 'You can’t write in live rooms right now, because of an earlier message.', HttpStatus.FORBIDDEN);
    }
    if (!user.nickname) throw new AppError('NICKNAME_REQUIRED', 'Pick a name for live rooms first.', HttpStatus.CONFLICT);
    if (givesContact(content)) throw new AppError('CONTACT_NOT_ALLOWED', 'Links, phone numbers and usernames can’t be shared here.', HttpStatus.UNPROCESSABLE_ENTITY);
    if ((await this.limits.hit(`live:${user.id}`, 10)) > 4) throw new AppError('SLOW_DOWN', 'That was quick. Wait a few seconds.', HttpStatus.TOO_MANY_REQUESTS);
    const saved = await this.prisma.liveMessage.create({ data: { roomId: id, userId: user.id, name: user.nickname, content } });
    this.hub.send(id, 'message', (viewer) => toLiveMessageView(saved, viewer));
    void this.host.read(id, room.companion, content);
    return toLiveMessageView(saved, user.id);
  }

  /** Free for everyone. Nothing is stored. */
  async react(userId: string, id: string, emoji: LiveReaction) {
    if ((await this.limits.hit(`react:${userId}`, 10)) <= 20) {
      await this.find(id);
      this.hub.send(id, 'react', { emoji });
    }
    return { sent: true };
  }

  /** Keeps connections open, and ends the ones to rooms that are over. */
  async check() {
    const ids = this.hub.open();
    if (!ids.length) return;
    const rooms = await this.prisma.liveRoom.findMany({ where: { id: { in: ids }, companion: { isActive: true } } });
    for (const id of ids) {
      const room = rooms.find((r) => r.id === id);
      if (room && isLiveNow(room)) this.hub.ping(id);
      else this.hub.close(id);
    }
  }

  private async find(id: string) {
    const room = await this.prisma.liveRoom.findFirst({ where: { id, companion: { isActive: true } }, include: { file: true, companion: true } });
    if (!room || !isLiveNow(room)) throw new NotFoundException({ code: 'ROOM_CLOSED', message: 'This room isn’t live right now.' });
    return room;
  }
}
