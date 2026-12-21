import { Body, Controller, Get, HttpCode, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

const REVIEW_URL_TTL = 15 * 60;

const reportSchema = z.object({
  companionId: z.string().uuid(),
  mediaId: z.string().uuid().optional(),
  messageId: z.string().uuid().optional(),
  fileId: z.string().uuid().optional(),
  liveMessageId: z.string().uuid().optional(),
  reason: z.enum(['UNDERAGE', 'ILLEGAL', 'REAL_PERSON', 'HARMFUL', 'OTHER']),
  details: z.string().trim().max(1_000).default(''),
});

/** Users flag a photo, a video, a message or a companion. Admins work through the open ones. */
@Controller()
export class ReportsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Post('reports')
  async create(@Body() body: unknown, @CurrentUser() user: AuthUser) {
    const input = parseInput(reportSchema, body);
    const { companionId, mediaId, messageId, fileId, liveMessageId } = input;
    const [companion, media, message, file, liveMessage] = await Promise.all([
      this.prisma.companion.count({ where: { id: companionId } }),
      // Only what they can see: a photo on the profile, or one that was sent to them.
      mediaId
        ? this.prisma.companionMedia.count({ where: { id: mediaId, companionId, OR: [{ isLive: true, publicUrl: { not: null } }, { messages: { some: { session: { userId: user.id } } } }] } })
        : 1,
      // Only a message from the reporter's own chat.
      messageId ? this.prisma.message.count({ where: { id: messageId, session: { userId: user.id, companionId } } }) : 1,
      // Only what they can open, and only of this companion.
      fileId
        ? this.prisma.mediaFile.count({
            where: {
              id: fileId,
              OR: [
                { packItem: { pack: { companionId, unlocks: { some: { userId: user.id } } } } },
                { episode: { isLive: true, series: { cast: { some: { companionId } } } } },
                { clip: { isLive: true, companionId } },
                { liveRoom: { companionId } },
              ],
            },
          })
        : 1,
      liveMessageId ? this.prisma.liveMessage.count({ where: { id: liveMessageId, deletedAt: null, room: { companionId } } }) : 1,
    ]);
    if (!companion || !media || !message || !file || !liveMessage) throw new NotFoundException({ code: 'NOT_FOUND', message: 'There is nothing to report here.' });
    await this.prisma.report.create({ data: { ...input, userId: user.id } });
    return { received: true };
  }

  /** Open reports, oldest first. */
  @Roles('ADMIN')
  @Get('admin/reports')
  async list() {
    const rows = await this.prisma.report.findMany({
      where: { resolvedAt: null },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: {
        user: { select: { email: true } },
        companion: { select: { name: true } },
        media: true,
        message: { select: { content: true, media: true } },
        file: true,
        liveMessage: { select: { id: true, content: true, deletedAt: true } },
      },
    });
    const about = rows.map((r) => {
      const m = r.media ?? r.message?.media;
      if (m) return { type: m.type, privatePath: m.privatePath, publicUrl: m.publicUrl, caption: m.caption };
      return r.file && { type: r.file.type, privatePath: r.file.path, publicUrl: null, caption: '' };
    });
    const signed = await this.storage.signedUrls(
      about.flatMap((m) => m?.privatePath ?? []),
      REVIEW_URL_TTL,
    );
    return rows.map((r, i) => ({
      id: r.id,
      reason: r.reason,
      details: r.details,
      createdAt: r.createdAt,
      userEmail: r.user.email,
      companionName: r.companion.name,
      media: about[i] && { type: about[i].type, url: about[i].privatePath ? (signed.get(about[i].privatePath) ?? null) : about[i].publicUrl },
      text: r.message?.content || r.liveMessage?.content || about[i]?.caption || null,
      liveMessageId: r.liveMessage && !r.liveMessage.deletedAt ? r.liveMessage.id : null,
    }));
  }

  @Roles('ADMIN')
  @Post('admin/reports/:id/resolve')
  @HttpCode(200)
  async resolve(@Param('id', uuid) id: string) {
    await this.prisma.report.updateMany({ where: { id, resolvedAt: null }, data: { resolvedAt: new Date() } });
    return { resolved: true };
  }
}

@Module({ controllers: [ReportsController] })
export class ReportsModule {}
