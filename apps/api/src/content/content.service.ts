import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { activeCategoriesInclude, toCategoryView, toCompanionCard, toCompanionProfile } from './dto.js';

@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active companions, optionally only those in an active category (by slug). */
  async listCompanions(categorySlug?: string) {
    const rows = await this.prisma.companion.findMany({
      where: {
        isActive: true,
        ...(categorySlug ? { categories: { some: { category: { slug: categorySlug, isActive: true } } } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: activeCategoriesInclude,
    });
    return rows.map(toCompanionCard);
  }

  /** Active categories with how many ACTIVE companions each has (the filters on Explore). */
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
      include: { _count: { select: { posts: { where: { kind: 'POST', isApproved: true, publishAt: { lte: new Date() } } }, follows: true } }, ...activeCategoriesInclude },
    });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    return toCompanionProfile(c);
  }
}
