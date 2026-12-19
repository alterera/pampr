import type { Category, Companion, Post } from '../generated/prisma/client.js';

/** Prisma include that loads a companion's ACTIVE categories in display order. */
export const activeCategoriesInclude = {
  categories: {
    where: { category: { isActive: true } },
    include: { category: true },
    orderBy: { category: { sortOrder: 'asc' } },
  },
} as const;

type WithCategories = { categories?: { category: Category }[] };

export function toCategoryRef(c: Category) {
  return { slug: c.slug, name: c.name };
}

/** Public companion shape — never includes the system prompt or model settings. */
export function toCompanionCard(c: Companion & WithCategories) {
  return {
    id: c.id,
    name: c.name,
    age: c.age,
    gender: c.gender,
    city: c.city,
    languages: c.languages,
    tags: c.tags,
    bio: c.bio,
    profilePhotoUrl: c.profilePhotoUrl || null,
    coverPhotoUrl: c.coverPhotoUrl || null,
    isOnline: true, // Phase 1: companions are always available
    categories: (c.categories ?? []).filter((cc) => cc.category.isActive).map((cc) => toCategoryRef(cc.category)),
  };
}

export function toCategoryView(c: Category & { _count?: { companions: number } }) {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    sortOrder: c.sortOrder,
    companionCount: c._count?.companions ?? 0,
  };
}

export function toCompanionProfile(c: Companion & WithCategories & { _count?: { posts: number; follows: number } }) {
  const followers = c._count?.follows ?? 0;
  return {
    ...toCompanionCard(c),
    welcomeMessage: c.welcomeMessage,
    icebreakers: c.icebreakers,
    postCount: c._count?.posts ?? undefined,
    followerCount: followers >= SHOW_FOLLOWERS_FROM ? followers : null,
  };
}

/** Small numbers look worse than none, so counts appear once there are enough. They are always real. */
const SHOW_LIKES_FROM = 10;
const SHOW_FOLLOWERS_FROM = 50;

/**
 * mediaUrl is the permanent public URL of a FREE post, or a short-lived signed URL of a Premium post
 * (passed in only for Premium members). Locked posts expose only the blurred preview.
 */
export function toPostView(p: Post, opts: { signedUrl?: string; liked: boolean; likes: number }) {
  const free = p.visibility === 'FREE';
  return {
    id: p.id,
    companionId: p.companionId,
    mediaType: p.mediaType,
    caption: p.caption,
    // The description is written for the companion, so it stays hidden while the post is locked.
    alt: free || opts.signedUrl ? p.description : '',
    visibility: p.visibility,
    locked: !free && !opts.signedUrl,
    previewUrl: p.posterUrl ?? p.publicMediaUrl,
    mediaUrl: free ? p.publicMediaUrl : (opts.signedUrl ?? null),
    liked: opts.liked,
    likeCount: opts.likes >= SHOW_LIKES_FROM ? opts.likes : null,
    publishedAt: p.publishAt,
  };
}
