import { Injectable, NotFoundException } from '@nestjs/common';
import { PremiumRequiredError } from '../common/errors.js';
import type { Post } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { activeCategoriesInclude, toCategoryView, toCompanionCard, toCompanionProfile, toPostView } from './dto.js';

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly subs: SubscriptionsService,
  ) {}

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

  /** Active categories with how many ACTIVE companions each has (Discover filter pills). */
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
      include: { _count: { select: { posts: true } }, ...activeCategoriesInclude },
    });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    return toCompanionProfile(c);
  }

  async listPosts(companionId: string, userId: string) {
    await this.getCompanion(companionId);
    const [posts, premium] = await Promise.all([
      this.prisma.post.findMany({ where: { companionId }, orderBy: { createdAt: 'desc' } }),
      this.subs.isPremium(userId),
    ]);
    return this.toViews(posts, premium);
  }

  /** Premium originals are signed only for Premium members; everyone else gets the blurred preview. */
  private async toViews(posts: Post[], premium: boolean) {
    const paths = premium ? posts.flatMap((p) => p.privateMediaPath ?? []) : [];
    const signed = await this.storage.signedUrls(paths);
    return posts.map((p) => toPostView(p, p.privateMediaPath ? signed.get(p.privateMediaPath) : undefined));
  }

  /** Fresh short-lived URL for a post the user can see. */
  async getPostMedia(postId: string, userId: string) {
    const post = await this.findVisiblePost(postId);
    if (post.visibility === 'FREE') return { mediaUrl: post.publicMediaUrl, expiresIn: null };
    if (!(await this.subs.isPremium(userId))) throw new PremiumRequiredError();
    return { mediaUrl: await this.storage.signedUrl(post.privateMediaPath!), expiresIn: this.storage.signedUrlTtl };
  }

  private async findVisiblePost(postId: string) {
    const post = await this.prisma.post.findFirst({ where: { id: postId, companion: { isActive: true } } });
    if (!post) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    return post;
  }
}
