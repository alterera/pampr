import { z } from 'zod';
import { patchOf } from '../common/validation.js';

const text = (max: number) => z.string().trim().max(max);
const needed = (max: number, message: string) => text(max).min(1, message);
const id = z.string().uuid();
const date = z.coerce.date().nullable().default(null);

export const orderSchema = z.object({
  kind: z.enum(['banners', 'packs', 'items', 'series', 'episodes', 'clips', 'featured']),
  ids: z
    .array(id)
    .max(500)
    .refine((v) => new Set(v).size === v.length, 'Each one can be there once'),
});

const bannerFields = z.object({
  fileId: id,
  title: needed(80, 'Give it a title'),
  text: text(160).default(''),
  button: needed(30, 'Say what the button does'),
  /** Inside the app only, so a banner can never send people somewhere else. */
  href: z.string().regex(/^\/(?!\/)[\w\-/?=&]*$/, 'Pick a page of the app'),
  isLive: z.boolean().default(false),
  startsAt: date,
  endsAt: date,
});
export const bannerSchema = bannerFields.refine((b) => !b.startsAt || !b.endsAt || b.endsAt > b.startsAt, { path: ['endsAt'], message: 'It has to end after it starts' });
export const bannerUpdateSchema = patchOf(bannerFields);

export const packSchema = z.object({
  companionId: id,
  title: needed(80, 'Give it a title'),
  description: text(400).default(''),
  priceTokens: z.number().int().min(1, 'It needs a price').max(100_000),
});
export const packUpdateSchema = patchOf(packSchema.omit({ companionId: true }).extend({ isLive: z.boolean() }));
export const itemSchema = z.object({ fileId: id, caption: text(200).default('') });
export const itemUpdateSchema = z.object({ caption: text(200) });

export const seriesSchema = z.object({
  title: needed(80, 'Give it a title'),
  description: text(400).default(''),
  coverId: id,
  companionIds: z
    .array(id)
    .min(1, 'Pick who is in it')
    .max(10)
    .transform((v) => [...new Set(v)]),
});
export const seriesUpdateSchema = patchOf(seriesSchema.extend({ isLive: z.boolean() }));
export const episodeSchema = z.object({ fileId: id, title: text(80).default('') });
export const episodeUpdateSchema = patchOf(episodeSchema.extend({ isLive: z.boolean() }));

export const clipSchema = z.object({
  companionId: id,
  fileId: id,
  caption: text(200).default(''),
  seriesId: id.nullable().default(null),
  packId: id.nullable().default(null),
  isLive: z.boolean().default(false),
});
export const clipUpdateSchema = patchOf(clipSchema);
