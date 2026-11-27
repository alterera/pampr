import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LockService } from '../redis/lock.service.js';
import { StorageService } from '../storage/storage.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { activeCategoriesInclude, toCategoryView, toCompanionCard, toCompanionProfile, toPackageView, toPostView } from './dto.js';

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly wallet: WalletService,
    private readonly locks: LockService,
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
    const posts = await this.prisma.post.findMany({
      where: { companionId },
      orderBy: { createdAt: 'desc' },
      include: { unlocks: { where: { userId }, select: { id: true } } },
    });
    const ownedPaths = posts
      .filter((p) => p.visibility !== 'FREE' && p.unlocks.length > 0 && p.privateMediaPath)
      .map((p) => p.privateMediaPath as string);
    const signed = await this.storage.signedUrls(ownedPaths);
    return posts.map(({ unlocks, ...p }) =>
      toPostView(p, {
        unlocked: unlocks.length > 0,
        signedUrl: p.privateMediaPath ? signed.get(p.privateMediaPath) : undefined,
      }),
    );
  }

  /** Fresh short-lived URL for a post the user can see (free or unlocked). */
  async getPostMedia(postId: string, userId: string) {
    const post = await this.findVisiblePost(postId);
    if (post.visibility === 'FREE') return { mediaUrl: post.publicMediaUrl, expiresIn: null };
    const owned = await this.prisma.postUnlock.findUnique({ where: { userId_postId: { userId, postId } } });
    if (!owned) throw new NotFoundException({ code: 'NOT_UNLOCKED', message: 'Unlock this post to view it.' });
    return { mediaUrl: await this.storage.signedUrl(post.privateMediaPath!), expiresIn: this.storage.signedUrlTtl };
  }

  /**
   * Unlock a locked post. Idempotent: unlocking twice never charges twice.
   * Order per the vision doc: generate the signed URL FIRST, then charge + record
   * in one DB transaction, so a storage failure never costs the user credits.
   */
  async unlock(postId: string, userId: string) {
    const post = await this.findVisiblePost(postId);
    if (post.visibility === 'FREE') {
      return { post: toPostView(post, { unlocked: false }), alreadyUnlocked: true, charged: 0, balance: await this.wallet.getBalance(userId) };
    }

    const already = await this.prisma.postUnlock.findUnique({ where: { userId_postId: { userId, postId } } });
    if (already) return this.unlockedResult(post, userId, true, 0);

    return this.locks.withLock(`unlock:${userId}`, 15_000, async () => {
      const signedUrl = await this.storage.signedUrl(post.privateMediaPath!);
      try {
        await this.prisma.$transaction(async (tx) => {
          if (post.unlockPrice > 0) {
            await this.wallet.debit(
              {
                userId,
                amount: post.unlockPrice,
                type: 'POST_UNLOCK',
                idempotencyKey: `unlock:${userId}:${postId}`,
                refType: 'post',
                refId: postId,
              },
              tx,
            );
          }
          await tx.postUnlock.create({ data: { userId, postId } });
        });
      } catch (e) {
        // A concurrent request (another device) already unlocked it — not charged twice.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          return this.unlockedResult(post, userId, true, 0);
        }
        throw e;
      }
      return { post: toPostView(post, { unlocked: true, signedUrl }), alreadyUnlocked: false, charged: post.unlockPrice, balance: await this.wallet.getBalance(userId) };
    }, 'Unlock already in progress. Please wait a moment.');
  }

  async listPackages() {
    const rows = await this.prisma.creditPackage.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
    return rows.map(toPackageView);
  }

  private async unlockedResult(post: Parameters<typeof toPostView>[0], userId: string, alreadyUnlocked: boolean, charged: number) {
    const signedUrl = await this.storage.signedUrl(post.privateMediaPath!);
    return { post: toPostView(post, { unlocked: true, signedUrl }), alreadyUnlocked, charged, balance: await this.wallet.getBalance(userId) };
  }

  private async findVisiblePost(postId: string) {
    const post = await this.prisma.post.findFirst({ where: { id: postId, companion: { isActive: true } } });
    if (!post) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    return post;
  }
}
