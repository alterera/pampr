import { Injectable, NotFoundException } from '@nestjs/common';
import { likedBy, miniSelect } from '../content/dto.js';
import { FilesService } from '../files/files.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { InterestedIn } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';

const DAY_MS = 86_400_000;
const TOP = 10;
/** "Top 10" has to mean something: below this many real views in 30 days, the admin's order is used and it isn't called a top 10. */
export const MIN_VIEWS_FOR_RANKING = 50;

const ON = { isLive: true, episodes: { some: { isLive: true } } } satisfies Prisma.SeriesWhereInput;
const cardInclude = {
  cover: true,
  cast: { where: { companion: { isActive: true } }, orderBy: { companion: { name: 'asc' } }, select: { companion: { select: miniSelect } } },
  _count: { select: { episodes: { where: { isLive: true } } } },
} satisfies Prisma.SeriesInclude;
type SeriesRow = Prisma.SeriesGetPayload<{ include: typeof cardInclude }>;

/** Shorts: every short is one episode, and its episodes make a series. The first is free, the rest come with Premium. */
@Injectable()
export class SeriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly subs: SubscriptionsService,
  ) {}

  list(who: InterestedIn | null) {
    return this.cards({ cast: { some: { companion: likedBy(who) } } });
  }

  async cards(where: Prisma.SeriesWhereInput, take?: number) {
    const rows = await this.prisma.series.findMany({ where: { AND: [ON, where] }, include: cardInclude, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], take });
    return this.views(rows);
  }

  /** The ten most watched of the last 30 days, or the admin's order while there are too few views to rank by. */
  async top(who: InterestedIn | null, now = new Date()) {
    const [series, views] = await Promise.all([
      this.list(who),
      this.prisma.episode.findMany({
        where: { isLive: true, series: ON },
        select: { seriesId: true, _count: { select: { views: { where: { createdAt: { gte: new Date(now.getTime() - 30 * DAY_MS) }, user: { role: 'USER' } } } } } },
      }),
    ]);
    const count = new Map<string, number>();
    for (const v of views) count.set(v.seriesId, (count.get(v.seriesId) ?? 0) + v._count.views);
    const ranked = [...count.values()].reduce((a, b) => a + b, 0) >= MIN_VIEWS_FOR_RANKING;
    if (ranked) series.sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0));
    return { ranked, series: series.slice(0, TOP) };
  }

  async page(userId: string, id: string) {
    const row = await this.prisma.series.findFirst({
      where: { id, ...ON },
      include: {
        ...cardInclude,
        episodes: { where: { isLive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], include: { file: true, views: { where: { userId }, select: { userId: true } } } },
      },
    });
    if (!row) throw notFound();
    const [premium, [card], open] = await Promise.all([this.subs.isPremium(userId), this.views([row]), this.files.open(row.episodes.map((e) => e.file))]);
    return {
      ...card,
      description: row.description,
      episodes: row.episodes.map((e, i) => ({
        id: e.id,
        fileId: e.fileId,
        number: i + 1,
        title: e.title,
        seconds: e.file.seconds,
        posterUrl: open.still(e.file),
        url: premium || i === 0 ? open.url(e.file) : null,
        watched: e.views.length > 0,
      })),
    };
  }

  /** Counts once per person and episode, and only for an episode they may watch. */
  async watched(userId: string, episodeId: string) {
    const episode = await this.prisma.episode.findFirst({ where: { id: episodeId, isLive: true, series: ON }, select: { id: true, seriesId: true } });
    if (!episode) throw notFound();
    const first = await this.prisma.episode.findFirst({ where: { seriesId: episode.seriesId, isLive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true } });
    if (first?.id === episodeId || (await this.subs.isPremium(userId))) await this.prisma.episodeView.createMany({ data: { userId, episodeId }, skipDuplicates: true });
    return { watched: true };
  }

  private async views(rows: SeriesRow[]) {
    const open = await this.files.open(rows.map((r) => r.cover));
    return rows.map((r) => ({ id: r.id, title: r.title, coverUrl: open.still(r.cover), cast: r.cast.map((c) => c.companion), episodeCount: r._count.episodes }));
  }
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'This series isn’t here any more.' });
