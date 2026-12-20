import type { Category, Companion } from '../generated/prisma/client.js';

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
    situation: c.situation,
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

export function toCompanionProfile(c: Companion & WithCategories) {
  return {
    ...toCompanionCard(c),
    welcomeMessage: c.welcomeMessage,
    icebreakers: c.icebreakers,
    story: c.story,
    relationship: c.relationship,
  };
}
