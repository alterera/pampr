import type { Category, Companion, CreditPackage, Post } from '../generated/prisma/client.js';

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

export function toCompanionProfile(c: Companion & WithCategories & { _count?: { posts: number } }) {
  return {
    ...toCompanionCard(c),
    welcomeMessage: c.welcomeMessage,
    icebreakers: c.icebreakers,
    messageCost: c.messageCost,
    postCount: c._count?.posts ?? undefined,
  };
}

export type PostView = ReturnType<typeof toPostView>;

/**
 * mediaUrl is only ever set for FREE posts (permanent public URL) or posts the user
 * has unlocked (60s signed URL). Locked posts expose only the blurred preview.
 */
export function toPostView(p: Post, opts: { unlocked: boolean; signedUrl?: string }) {
  const free = p.visibility === 'FREE';
  const locked = !free && !opts.unlocked;
  return {
    id: p.id,
    companionId: p.companionId,
    mediaType: p.mediaType,
    caption: p.caption,
    visibility: p.visibility,
    unlockPrice: free ? 0 : p.unlockPrice,
    locked,
    unlocked: !free && opts.unlocked,
    previewUrl: p.publicMediaUrl,
    mediaUrl: free ? p.publicMediaUrl : opts.unlocked ? (opts.signedUrl ?? null) : null,
    createdAt: p.createdAt,
  };
}

export function toPackageView(p: CreditPackage) {
  return {
    id: p.id,
    name: p.name,
    priceInr: p.priceInr,
    baseCredits: p.baseCredits,
    bonusCredits: p.bonusCredits,
    totalCredits: p.baseCredits + p.bonusCredits,
  };
}
