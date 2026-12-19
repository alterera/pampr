import { Body, Controller, Get, HttpCode, Module, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { PrismaService } from '../prisma/prisma.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

const reportSchema = z.object({
  companionId: z.string().uuid(),
  postId: z.string().uuid().optional(),
  messageId: z.string().uuid().optional(),
  reason: z.enum(['UNDERAGE', 'ILLEGAL', 'REAL_PERSON', 'HARMFUL', 'OTHER']),
  details: z.string().trim().max(1_000).default(''),
});

/** Users flag a post, a message or a companion. Admins work through the open ones. */
@Controller()
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('reports')
  async create(@Body() body: unknown, @CurrentUser() user: AuthUser) {
    const input = parseInput(reportSchema, body);
    const { companionId, postId, messageId } = input;
    const [companion, post, message] = await Promise.all([
      this.prisma.companion.count({ where: { id: companionId } }),
      postId ? this.prisma.post.count({ where: { id: postId, companionId } }) : 1,
      // Only a message from the reporter's own chat.
      messageId ? this.prisma.message.count({ where: { id: messageId, session: { userId: user.id, companionId } } }) : 1,
    ]);
    if (!companion || !post || !message) throw new NotFoundException({ code: 'NOT_FOUND', message: 'There is nothing to report here.' });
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
        post: { select: { caption: true, publicMediaUrl: true, posterUrl: true } },
        message: { select: { content: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      reason: r.reason,
      details: r.details,
      createdAt: r.createdAt,
      userEmail: r.user.email,
      companionName: r.companion.name,
      postId: r.postId,
      postPreviewUrl: r.post ? (r.post.posterUrl ?? r.post.publicMediaUrl) : null,
      text: r.message?.content ?? r.post?.caption ?? null,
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
