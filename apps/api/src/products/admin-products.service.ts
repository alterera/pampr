import type { OrderKind } from '@pampr/contracts';
import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from '../common/errors.js';
import { miniSelect } from '../content/dto.js';
import { FilesService } from '../files/files.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  bannerSchema,
  bannerUpdateSchema,
  clipSchema,
  clipUpdateSchema,
  episodeSchema,
  episodeUpdateSchema,
  itemSchema,
  packSchema,
  packUpdateSchema,
  seriesSchema,
  seriesUpdateSchema,
} from './schemas.js';

const inOrder = [{ sortOrder: 'asc' }, { createdAt: 'desc' }] satisfies Prisma.BannerOrderByWithRelationInput[];
const oldestFirst = [{ sortOrder: 'asc' }, { createdAt: 'asc' }] satisfies Prisma.PackItemOrderByWithRelationInput[];
const packInclude = {
  companion: { select: miniSelect },
  items: { orderBy: oldestFirst, include: { file: true } },
  unlocks: { select: { tokens: true } },
} satisfies Prisma.PackInclude;
const seriesInclude = {
  cover: true,
  cast: { orderBy: { companion: { name: 'asc' } }, select: { companion: { select: miniSelect } } },
  episodes: { orderBy: oldestFirst, include: { file: true, _count: { select: { views: true } } } },
} satisfies Prisma.SeriesInclude;

/** Admin: everything on Home, Discover, Shorts and Private content. New things start hidden. */
@Injectable()
export class AdminProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  /** The first in `ids` comes first. */
  async order(kind: OrderKind, ids: string[]) {
    await this.prisma.$transaction(async (tx) => {
      if (kind === 'featured') await tx.companion.updateMany({ where: { id: { notIn: ids }, featuredRank: { not: null } }, data: { featuredRank: null } });
      for (const [i, id] of ids.entries()) {
        const at = { where: { id }, data: { sortOrder: i } };
        if (kind === 'featured') await tx.companion.updateMany({ where: { id }, data: { featuredRank: i } });
        else if (kind === 'banners') await tx.banner.updateMany(at);
        else if (kind === 'packs') await tx.pack.updateMany(at);
        else if (kind === 'items') await tx.packItem.updateMany(at);
        else if (kind === 'series') await tx.series.updateMany(at);
        else if (kind === 'episodes') await tx.episode.updateMany(at);
        else await tx.clip.updateMany(at);
      }
    });
    return { ordered: ids.length };
  }

  // ---------- Banners ----------

  async banners(id?: string) {
    const rows = await this.prisma.banner.findMany({ where: { id }, orderBy: inOrder, include: { file: true } });
    const open = await this.files.open(rows.map((r) => r.file));
    return rows.map(({ id: bannerId, title, text, button, href, isLive, startsAt, endsAt, file }) => ({ id: bannerId, file: open.admin(file), title, text, button, href, isLive, startsAt, endsAt }));
  }

  async createBanner(data: z.infer<typeof bannerSchema>) {
    await this.files.assertFree([data.fileId], 'IMAGE');
    return one(await this.banners((await this.prisma.banner.create({ data })).id));
  }

  async updateBanner(id: string, data: z.infer<typeof bannerUpdateSchema>) {
    const old = found(await this.prisma.banner.findUnique({ where: { id } }));
    const starts = data.startsAt === undefined ? old.startsAt : data.startsAt;
    const ends = data.endsAt === undefined ? old.endsAt : data.endsAt;
    if (starts && ends && ends <= starts) throw invalid('It has to end after it starts.');
    const fileId = await this.swap(data.fileId, old.fileId, 'IMAGE');
    await this.prisma.banner.update({ where: { id }, data: { ...data, fileId } });
    if (fileId) await this.files.remove([old.fileId]);
    return one(await this.banners(id));
  }

  async deleteBanner(id: string) {
    const { fileId } = found(await this.prisma.banner.findUnique({ where: { id } }));
    await this.prisma.banner.delete({ where: { id } });
    await this.files.remove([fileId]);
    return { deleted: true };
  }

  // ---------- Private content ----------

  async packs(id?: string) {
    const rows = await this.prisma.pack.findMany({ where: { id }, orderBy: inOrder, include: packInclude });
    const open = await this.files.open(rows.flatMap((r) => r.items.map((i) => i.file)));
    return rows.map((r) => ({
      id: r.id,
      companion: r.companion,
      title: r.title,
      description: r.description,
      priceTokens: r.priceTokens,
      isLive: r.isLive,
      soldCount: r.unlocks.length,
      tokensEarned: r.unlocks.reduce((n, u) => n + u.tokens, 0),
      items: r.items.map((i) => ({ id: i.id, caption: i.caption, file: open.admin(i.file) })),
    }));
  }

  async createPack(data: z.infer<typeof packSchema>) {
    await this.assertCompanions([data.companionId]);
    return one(await this.packs((await this.prisma.pack.create({ data })).id));
  }

  async updatePack(id: string, { isLive, ...data }: z.infer<typeof packUpdateSchema>) {
    const pack = found(await this.prisma.pack.findUnique({ where: { id }, include: { _count: { select: { items: true } } } }));
    if (isLive && !pack._count.items) throw invalid('Add at least one photo or video first.');
    await this.prisma.pack.update({ where: { id }, data: { ...data, isLive, ...(isLive && !pack.publishedAt && { publishedAt: new Date() }) } });
    return one(await this.packs(id));
  }

  /** Someone paid for it, so then it can only be hidden. */
  async deletePack(id: string) {
    const pack = found(await this.prisma.pack.findUnique({ where: { id }, include: { items: true, _count: { select: { unlocks: true } } } }));
    if (pack._count.unlocks) throw sold('People bought this pack, so it stays theirs. Hide it instead.');
    await this.prisma.pack.delete({ where: { id } });
    await this.files.remove(pack.items.map((i) => i.fileId));
    return { deleted: true };
  }

  async addItem(packId: string, data: z.infer<typeof itemSchema>) {
    found(await this.prisma.pack.findUnique({ where: { id: packId } }));
    await this.files.assertFree([data.fileId]);
    await this.prisma.packItem.create({ data: { ...data, packId, sortOrder: await this.prisma.packItem.count({ where: { packId } }) } });
    return one(await this.packs(packId));
  }

  async updateItem(id: string, caption: string) {
    const { packId } = found(await this.prisma.packItem.findUnique({ where: { id } }));
    await this.prisma.packItem.update({ where: { id }, data: { caption } });
    return one(await this.packs(packId));
  }

  async deleteItem(id: string) {
    const item = found(await this.prisma.packItem.findUnique({ where: { id }, include: { pack: { include: { _count: { select: { items: true, unlocks: true } } } } } }));
    if (item.pack._count.unlocks) throw sold('People paid for this pack with everything in it, so nothing can be taken out.');
    if (item.pack.isLive && item.pack._count.items === 1) throw invalid('Hide the pack first. It can’t be empty while it’s on sale.');
    await this.prisma.packItem.delete({ where: { id } });
    await this.files.remove([item.fileId]);
    return one(await this.packs(item.packId));
  }

  // ---------- Series ----------

  async series(id?: string) {
    const rows = await this.prisma.series.findMany({ where: { id }, orderBy: inOrder, include: seriesInclude });
    const open = await this.files.open(rows.flatMap((r) => [r.cover, ...r.episodes.map((e) => e.file)]));
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      cover: open.admin(r.cover),
      cast: r.cast.map((c) => c.companion),
      isLive: r.isLive,
      episodes: r.episodes.map((e) => ({ id: e.id, title: e.title, isLive: e.isLive, views: e._count.views, file: open.admin(e.file) })),
    }));
  }

  async createSeries({ companionIds, ...data }: z.infer<typeof seriesSchema>) {
    await this.assertCompanions(companionIds);
    await this.files.assertFree([data.coverId], 'IMAGE');
    return one(await this.series((await this.prisma.series.create({ data: { ...data, cast: { create: companionIds.map((companionId) => ({ companionId })) } } })).id));
  }

  async updateSeries(id: string, { companionIds, ...data }: z.infer<typeof seriesUpdateSchema>) {
    const old = found(await this.prisma.series.findUnique({ where: { id }, include: { _count: { select: { episodes: { where: { isLive: true } } } } } }));
    if (data.isLive && !old._count.episodes) throw invalid('Publish at least one episode first.');
    if (companionIds) await this.assertCompanions(companionIds);
    const coverId = await this.swap(data.coverId, old.coverId, 'IMAGE');
    await this.prisma.series.update({
      where: { id },
      data: { ...data, coverId, ...(companionIds && { cast: { deleteMany: {}, create: companionIds.map((companionId) => ({ companionId })) } }) },
    });
    if (coverId) await this.files.remove([old.coverId]);
    return one(await this.series(id));
  }

  async deleteSeries(id: string) {
    const s = found(await this.prisma.series.findUnique({ where: { id }, include: { episodes: true } }));
    await this.prisma.series.delete({ where: { id } });
    await this.files.remove([s.coverId, ...s.episodes.map((e) => e.fileId)]);
    return { deleted: true };
  }

  async addEpisode(seriesId: string, data: z.infer<typeof episodeSchema>) {
    found(await this.prisma.series.findUnique({ where: { id: seriesId } }));
    await this.files.assertFree([data.fileId], 'VIDEO');
    await this.prisma.episode.create({ data: { ...data, seriesId, sortOrder: await this.prisma.episode.count({ where: { seriesId } }) } });
    return one(await this.series(seriesId));
  }

  async updateEpisode(id: string, data: z.infer<typeof episodeUpdateSchema>) {
    const old = found(await this.prisma.episode.findUnique({ where: { id } }));
    const fileId = await this.swap(data.fileId, old.fileId, 'VIDEO');
    await this.prisma.episode.update({ where: { id }, data: { ...data, fileId, ...(data.isLive && !old.publishedAt && { publishedAt: new Date() }) } });
    if (fileId) await this.files.remove([old.fileId]);
    return one(await this.series(old.seriesId));
  }

  async deleteEpisode(id: string) {
    const { seriesId, fileId } = found(await this.prisma.episode.findUnique({ where: { id } }));
    await this.prisma.episode.delete({ where: { id } });
    await this.files.remove([fileId]);
    return one(await this.series(seriesId));
  }

  // ---------- Discover ----------

  async clips(id?: string) {
    const rows = await this.prisma.clip.findMany({ where: { id }, orderBy: inOrder, include: { file: true, companion: { select: miniSelect } } });
    const open = await this.files.open(rows.map((r) => r.file));
    return rows.map(({ id: clipId, companion, caption, seriesId, packId, isLive, file }) => ({ id: clipId, companion, caption, seriesId, packId, isLive, file: open.admin(file) }));
  }

  async createClip(data: z.infer<typeof clipSchema>) {
    await this.assertCompanions([data.companionId]);
    await this.assertTarget(data);
    await this.files.assertFree([data.fileId], 'VIDEO');
    return one(await this.clips((await this.prisma.clip.create({ data })).id));
  }

  async updateClip(id: string, data: z.infer<typeof clipUpdateSchema>) {
    const old = found(await this.prisma.clip.findUnique({ where: { id } }));
    if (data.companionId) await this.assertCompanions([data.companionId]);
    await this.assertTarget({ seriesId: data.seriesId === undefined ? old.seriesId : data.seriesId, packId: data.packId === undefined ? old.packId : data.packId });
    const fileId = await this.swap(data.fileId, old.fileId, 'VIDEO');
    await this.prisma.clip.update({ where: { id }, data: { ...data, fileId } });
    if (fileId) await this.files.remove([old.fileId]);
    return one(await this.clips(id));
  }

  async deleteClip(id: string) {
    const { fileId } = found(await this.prisma.clip.findUnique({ where: { id } }));
    await this.prisma.clip.delete({ where: { id } });
    await this.files.remove([fileId]);
    return { deleted: true };
  }

  // ---------- Checks ----------

  /** The new file's id when it changes, after checking it. */
  private async swap(next: string | undefined, current: string, type: 'IMAGE' | 'VIDEO'): Promise<string | undefined> {
    if (!next || next === current) return undefined;
    await this.files.assertFree([next], type);
    return next;
  }

  private async assertCompanions(ids: string[]) {
    if ((await this.prisma.companion.count({ where: { id: { in: ids } } })) !== new Set(ids).size) throw invalid('Pick a companion that exists.');
  }

  private async assertTarget({ seriesId, packId }: { seriesId?: string | null; packId?: string | null }) {
    if (seriesId && packId) throw invalid('A clip can open one thing only.');
    if (seriesId && !(await this.prisma.series.count({ where: { id: seriesId } }))) throw invalid('That series doesn’t exist.');
    if (packId && !(await this.prisma.pack.count({ where: { id: packId } }))) throw invalid('That pack doesn’t exist.');
  }
}

const one = <T>(rows: T[]): T => rows[0];
function found<T>(row: T | null): T {
  if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'This isn’t here any more.' });
  return row;
}
const invalid = (message: string) => new AppError('VALIDATION_FAILED', message, HttpStatus.UNPROCESSABLE_ENTITY);
const sold = (message: string) => new AppError('ALREADY_SOLD', message, HttpStatus.CONFLICT);
