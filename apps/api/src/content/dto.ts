import type { Category, Companion, LiveRoom, Prisma } from '../generated/prisma/client.js';
import type { InterestedIn } from '../generated/prisma/enums.js';
import { isLiveNow } from '../live/rules.js';

/** Prisma include that loads a companion's ACTIVE categories in display order. */
export const activeCategoriesInclude = {
  categories: {
    where: { category: { isActive: true } },
    include: { category: true },
    orderBy: { category: { sortOrder: 'asc' } },
  },
} as const;

/** What a card needs: the categories, and the newest thing of each kind that is published. */
export const cardInclude = {
  ...activeCategoriesInclude,
  packs: { where: { isLive: true, items: { some: {} } }, orderBy: { createdAt: 'desc' }, take: 1, select: { id: true } },
  series: { where: { series: { isLive: true, episodes: { some: { isLive: true } } } }, orderBy: { series: { createdAt: 'desc' } }, take: 1, select: { seriesId: true } },
  liveRoom: true,
} as const satisfies Prisma.CompanionInclude;

export const miniSelect = { id: true, name: true, profilePhotoUrl: true } as const satisfies Prisma.CompanionSelect;

/** Active companions of the gender they like. Not chosen yet means everyone. */
export function likedBy(who: InterestedIn | null): Prisma.CompanionWhereInput {
  const gender = who === 'WOMEN' ? 'female' : who === 'MEN' ? 'male' : null;
  return { isActive: true, ...(gender && { gender: { equals: gender, mode: 'insensitive' } }) };
}

type WithCategories = { categories: { category: Category }[] };
type CardRow = Companion & WithCategories & { packs: { id: string }[]; series: { seriesId: string }[]; liveRoom: LiveRoom | null };

export function toCategoryRef(c: Category) {
  return { slug: c.slug, name: c.name };
}

/** Public companion shape — never includes the system prompt or model settings. */
export function toCompanionCard(c: CardRow) {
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
    categories: c.categories.map((cc) => toCategoryRef(cc.category)),
    offers: { series: c.series[0]?.seriesId ?? null, pack: c.packs[0]?.id ?? null, live: c.liveRoom && isLiveNow(c.liveRoom) ? c.liveRoom.id : null },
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

export function toCompanionProfile(c: CardRow) {
  return {
    ...toCompanionCard(c),
    welcomeMessage: c.welcomeMessage,
    icebreakers: c.icebreakers,
    story: c.story,
    relationship: c.relationship,
  };
}
