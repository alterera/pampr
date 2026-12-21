import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { cardInclude, toCategoryView, toCompanionCard, toCompanionProfile } from './dto.js';

@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active companions, the admin's picks first; optionally only those in an active category (by slug). */
  async listCompanions(categorySlug?: string) {
    const rows = await this.prisma.companion.findMany({
      where: {
        isActive: true,
        ...(categorySlug ? { categories: { some: { category: { slug: categorySlug, isActive: true } } } } : {}),
      },
      orderBy: [{ featuredRank: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      include: cardInclude,
    });
    return rows.map(toCompanionCard);
  }

  /** Active categories with how many ACTIVE companions each has (the filters on Home). */
  async listCategories() {
    const rows = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { companions: { where: { companion: { isActive: true } } } } } },
    });
    return rows.map(toCategoryView);
  }

  async getCompanion(id: string) {
    const c = await this.prisma.companion.findFirst({
      where: { id, isActive: true },
      include: cardInclude,
    });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    return toCompanionProfile(c);
  }

  async photos(companionId: string) {
    const live = { companionId, companion: { isActive: true }, isLive: true, status: 'READY' as const };
    const [rows, inChat] = await Promise.all([
      this.prisma.companionMedia.findMany({ where: { ...live, publicUrl: { not: null } }, orderBy: { createdAt: 'desc' }, take: 60 }),
      this.prisma.companionMedia.count({ where: { ...live, publicUrl: null } }),
    ]);
    return { photos: rows.map((m) => ({ id: m.id, type: m.type, caption: m.caption, url: m.publicUrl!, previewUrl: m.previewUrl })), inChat };
  }
}
