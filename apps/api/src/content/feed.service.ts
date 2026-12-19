import { Injectable, NotFoundException } from '@nestjs/common';
import { PremiumRequiredError } from '../common/errors.js';
import type { Post, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { toPostView } from './dto.js';

const FEED_PAGE = 10;
const PROFILE_PAGE = 30;
const STORY_MS = 24 * 3_600_000;
/** Long enough to scroll a page of posts and come back; the web app fetches a fresh link after that. */
export const POST_URL_TTL = 15 * 60;

const mini = { select: { id: true, name: true, profilePhotoUrl: true } } as const;

/** What users may see right now: approved and due. */
const published = (): Prisma.PostWhereInput => ({ isApproved: true, publishAt: { lte: new Date() }, companion: { isActive: true } });

/** Posts and stories as users see them, plus likes and follows. */
@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly subs: SubscriptionsService,
  ) {}

  /** Newest posts from the companions the user follows. */
  feed(userId: string, cursor?: string) {
    return this.page(userId, { kind: 'POST', companion: { follows: { some: { userId } } } }, FEED_PAGE, cursor);
  }

  /** One companion's posts (the grid on their profile). */
  profilePosts(userId: string, companionId: string, cursor?: string) {
    return this.page(userId, { kind: 'POST', companionId }, PROFILE_PAGE, cursor);
  }

  /** Today's stories of followed companions, one group per companion, newest group first. */
  async stories(userId: string) {
    const rows = await this.prisma.post.findMany({
      where: { AND: [published(), { kind: 'STORY', publishAt: { gt: new Date(Date.now() - STORY_MS) }, companion: { follows: { some: { userId } } } }] },
      orderBy: { publishAt: 'asc' },
      include: { companion: mini },
    });
    const views = await this.toViews(userId, rows);
    const groups = new Map<string, { companion: (typeof rows)[number]['companion']; stories: typeof views }>();
    rows.forEach((r, i) => {
      const g = groups.get(r.companionId) ?? { companion: r.companion, stories: [] };
      g.stories.push(views[i]);
      groups.delete(r.companionId); // re-insert, so the latest one ends up last
      groups.set(r.companionId, g);
    });
    return [...groups.values()].reverse();
  }

  /** Fresh short-lived URL for a post the user can see. */
  async mediaUrl(userId: string, postId: string) {
    const post = await this.find(postId);
    if (post.visibility === 'FREE') return { mediaUrl: post.publicMediaUrl };
    if (!(await this.subs.isPremium(userId))) throw new PremiumRequiredError();
    return { mediaUrl: await this.storage.signedUrl(post.privateMediaPath!, POST_URL_TTL) };
  }

  async like(userId: string, postId: string) {
    await this.find(postId);
    await this.prisma.postLike.createMany({ data: [{ userId, postId }], skipDuplicates: true });
    return { liked: true };
  }

  async unlike(userId: string, postId: string) {
    await this.prisma.postLike.deleteMany({ where: { userId, postId } });
    return { liked: false };
  }

  async follow(userId: string, companionId: string) {
    const c = await this.prisma.companion.findFirst({ where: { id: companionId, isActive: true }, select: { id: true } });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    await this.prisma.follow.createMany({ data: [{ userId, companionId }], skipDuplicates: true });
    return { following: true };
  }

  async unfollow(userId: string, companionId: string) {
    await this.prisma.follow.deleteMany({ where: { userId, companionId } });
    return { following: false };
  }

  private async find(id: string) {
    const post = await this.prisma.post.findFirst({ where: { ...published(), id } });
    if (!post) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    return post;
  }

  private async page(userId: string, where: Prisma.PostWhereInput, take: number, cursor?: string) {
    const after = parseCursor(cursor);
    const rows = await this.prisma.post.findMany({
      where: { AND: [published(), where, after ? { OR: [{ publishAt: { lt: after.at } }, { publishAt: after.at, id: { lt: after.id } }] } : {}] },
      orderBy: [{ publishAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      include: { companion: mini },
    });
    const items = rows.slice(0, take);
    const last = items.at(-1);
    const views = await this.toViews(userId, items);
    return {
      items: views.map((v, i) => ({ ...v, companion: items[i].companion })),
      nextCursor: rows.length > take && last ? `${last.publishAt.toISOString()}_${last.id}` : null,
    };
  }

  /** Premium originals are signed only for Premium members; everyone else gets the blurred preview. */
  private async toViews(userId: string, posts: Post[]) {
    const ids = posts.map((p) => p.id);
    const [premium, mine, counts] = await Promise.all([
      this.subs.isPremium(userId),
      this.prisma.postLike.findMany({ where: { userId, postId: { in: ids } }, select: { postId: true } }),
      this.prisma.postLike.groupBy({ by: ['postId'], where: { postId: { in: ids } }, _count: { _all: true } }),
    ]);
    const signed = await this.storage.signedUrls(premium ? posts.flatMap((p) => p.privateMediaPath ?? []) : [], POST_URL_TTL);
    const liked = new Set(mine.map((l) => l.postId));
    const likes = new Map(counts.map((c) => [c.postId, c._count._all]));
    return posts.map((p) =>
      toPostView(p, { signedUrl: p.privateMediaPath ? signed.get(p.privateMediaPath) : undefined, liked: liked.has(p.id), likes: likes.get(p.id) ?? 0 }),
    );
  }
}

/** "<publishAt>_<post id>"; the controller has already checked the format. */
function parseCursor(cursor?: string) {
  if (!cursor) return null;
  const [at, id] = cursor.split('_');
  return { at: new Date(at), id };
}
