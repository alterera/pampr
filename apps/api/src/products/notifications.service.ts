import type { NotificationView } from '@pampr/contracts';
import { Injectable } from '@nestjs/common';
import { likedBy, miniSelect } from '../content/dto.js';
import type { InterestedIn } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';

const DAY_MS = 86_400_000;
/** News older than this is no news. */
const KEEP_DAYS = 14;
const ENDING_DAYS = 3;
const MOST = 30;

interface Reader {
  id: string;
  interestedIn: InterestedIn | null;
  createdAt: Date;
  notifiedAt: Date;
}

/** The list behind the profile menu. Worked out from what is there, so nothing has to be stored or sent. */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subs: SubscriptionsService,
  ) {}

  async list(user: Reader, now = new Date()): Promise<(Omit<NotificationView, 'at'> & { at: Date })[]> {
    const since = new Date(Math.max(now.getTime() - KEEP_DAYS * DAY_MS, user.createdAt.getTime()));
    const liked = likedBy(user.interestedIn);
    const [chats, episodes, packs, premium] = await Promise.all([
      this.prisma.chatSession.findMany({
        where: { userId: user.id, unread: { gt: 0 }, companion: { isActive: true } },
        include: { companion: { select: miniSelect }, messages: { where: { role: 'COMPANION' }, orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } } },
      }),
      this.prisma.episode.findMany({
        where: { isLive: true, publishedAt: { gte: since }, series: { isLive: true, cast: { some: { companion: liked } } } },
        orderBy: { publishedAt: 'desc' },
        include: { series: { select: { title: true, cast: { select: { companion: { select: miniSelect } } } } } },
      }),
      this.prisma.pack.findMany({ where: { isLive: true, publishedAt: { gte: since }, companion: liked, items: { some: {} } }, include: { companion: { select: miniSelect } } }),
      this.subs.premiumSummary(user.id),
    ]);

    // Several new episodes of one series are one line.
    const perSeries = new Map<string, { latest: (typeof episodes)[number]; count: number }>();
    for (const e of episodes) {
      const known = perSeries.get(e.seriesId);
      if (known) known.count++;
      else perSeries.set(e.seriesId, { latest: e, count: 1 });
    }

    const all = [
      ...chats.map((c) => ({
        id: `chat-${c.id}`,
        kind: 'MESSAGE' as const,
        title: `${c.companion.name} wrote to you`,
        text: c.unread === 1 ? 'One message is waiting.' : `${c.unread} messages are waiting.`,
        href: `/c/${c.companion.id}/chat`,
        imageUrl: c.companion.profilePhotoUrl || null,
        at: c.messages[0]?.createdAt ?? c.createdAt,
      })),
      ...[...perSeries.values()].map(({ latest: e, count }) => ({
        id: `series-${e.seriesId}-${e.id}`,
        kind: 'EPISODE' as const,
        title: count === 1 ? `New episode of ${e.series.title}` : `${count} new episodes of ${e.series.title}`,
        text: e.title || 'Ready to watch.',
        href: `/shorts/${e.seriesId}`,
        imageUrl: e.series.cast[0]?.companion.profilePhotoUrl || null,
        at: e.publishedAt!,
      })),
      ...packs.map((p) => ({
        id: `pack-${p.id}`,
        kind: 'PACK' as const,
        title: `New private content from ${p.companion.name}`,
        text: p.title,
        href: `/private/${p.id}`,
        imageUrl: p.companion.profilePhotoUrl || null,
        at: p.publishedAt!,
      })),
    ];
    const warnAt = premium && new Date(premium.until.getTime() - ENDING_DAYS * DAY_MS);
    const ending =
      warnAt && warnAt <= now
        ? [
            {
              id: `premium-${premium.until.getTime()}`,
              kind: 'PREMIUM_ENDING' as const,
              title: 'Your Premium ends soon',
              text: `It runs until ${premium.until.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })} and doesn’t renew by itself.`,
              href: '/pricing',
              imageUrl: null,
              at: warnAt,
            },
          ]
        : [];
    return [...all, ...ending]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, MOST)
      .map((n) => ({ ...n, isNew: n.at > user.notifiedAt }));
  }

  /** The number on the profile icon. */
  async unseen(user: Reader): Promise<number> {
    return (await this.list(user)).filter((n) => n.isNew).length;
  }

  async markSeen(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { notifiedAt: new Date() } });
    return { notifications: 0 };
  }
}
