import { Injectable } from '@nestjs/common';
import { likedBy, miniSelect } from '../content/dto.js';
import { FilesService } from '../files/files.service.js';
import type { InterestedIn } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PacksService } from './packs.service.js';
import { SeriesService } from './series.service.js';

const PACKS_ON_HOME = 8;
const CLIPS = 60;
const FOUND = 6;

interface Viewer {
  id: string;
  interestedIn: InterestedIn | null;
}

/** What Home, Discover and search put together from everything that is published. */
@Injectable()
export class HomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly packs: PacksService,
    private readonly series: SeriesService,
  ) {}

  async home(user: Viewer) {
    const [banners, packs, shorts] = await Promise.all([this.banners(), this.packs.list(user, PACKS_ON_HOME), this.series.top(user.interestedIn)]);
    return { banners, packs, shorts };
  }

  private async banners(now = new Date()) {
    const rows = await this.prisma.banner.findMany({
      where: { isLive: true, AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }] },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: { file: true },
    });
    const open = await this.files.open(rows.map((b) => b.file));
    return rows.map((b) => ({ id: b.id, title: b.title, text: b.text, button: b.button, href: b.href, imageUrl: open.url(b.file) }));
  }

  /** Discover: short videos of the companions they like. A clip whose series or pack is offline opens the chat instead. */
  async clips(user: Viewer) {
    const rows = await this.prisma.clip.findMany({
      where: { isLive: true, companion: likedBy(user.interestedIn) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: CLIPS,
      include: { file: true, companion: { select: miniSelect }, series: { select: { id: true, isLive: true } }, pack: { select: { id: true, isLive: true } } },
    });
    const open = await this.files.open(rows.map((c) => c.file));
    return rows.map((c) => ({
      id: c.id,
      fileId: c.fileId,
      companion: c.companion,
      caption: c.caption,
      url: open.url(c.file),
      posterUrl: open.still(c.file),
      opens: c.series?.isLive ? { kind: 'SERIES' as const, id: c.series.id } : c.pack?.isLive ? { kind: 'PACK' as const, id: c.pack.id } : { kind: 'CHAT' as const, id: c.companion.id },
    }));
  }

  /** Characters, series and private packs. Someone who types a name finds them, whoever they said they like. */
  async search(userId: string, q: string) {
    const contains = { contains: q, mode: 'insensitive' as const };
    const who = { isActive: true, OR: [{ name: contains }, { city: contains }, { tags: { hasSome: [q, q.toLowerCase()] } }, { bio: contains }] };
    const named = { isActive: true, name: contains };
    const [companions, series, packs] = await Promise.all([
      this.prisma.companion.findMany({ where: who, select: { ...miniSelect, age: true, city: true }, orderBy: { name: 'asc' }, take: FOUND }),
      this.series.cards({ OR: [{ title: contains }, { description: contains }, { cast: { some: { companion: named } } }] }, FOUND),
      this.packs.cards(userId, { isLive: true, companion: { isActive: true }, OR: [{ title: contains }, { description: contains }, { companion: named }] }, FOUND),
    ]);
    return { companions, series, packs };
  }
}
