import { z } from 'zod';

const str = (max: number) => z.string().trim().min(1).max(max);
const strList = (maxItems: number, maxLen = 40) => z.array(str(maxLen)).max(maxItems);

export const companionCreateSchema = z.object({
  name: str(60),
  age: z.number().int().min(18, 'Companions must be 18 or older').max(99),
  gender: str(30),
  city: str(60),
  languages: strList(8).min(1),
  tags: strList(12).default([]),
  bio: str(500),
  systemPrompt: str(20_000),
  welcomeMessage: str(1_000),
  icebreakers: z.array(str(120)).length(3, 'Exactly 3 icebreakers'),
  messageCost: z.number().int().min(1).max(100).default(1),
  temperature: z.number().min(0).max(2).default(0.9),
  topP: z.number().gt(0).max(1).default(0.95),
  maxTokens: z.number().int().min(32).max(4096).default(400),
  /** NanoGPT chat model override; null/empty = the admin default (AI settings), then env LLM_MODEL. */
  llmModel: z.string().trim().max(200).nullable().optional(),
  isActive: z.boolean().default(true),
  /** Replaces the companion's categories when present. */
  categoryIds: z.array(z.string().uuid()).max(20).optional(),
});

export const companionUpdateSchema = companionCreateSchema.partial();

export const categoryCreateSchema = z.object({
  name: str(40),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes')
    .max(60),
  description: z.string().trim().max(200).optional(),
  sortOrder: z.number().int().min(0).max(10_000).default(0),
  isActive: z.boolean().default(true),
});

export const categoryUpdateSchema = categoryCreateSchema.partial();

export const postVisibility = z.enum(['FREE', 'SOFT_LOCKED', 'HARD_LOCKED']);

/** Multipart text fields arrive as strings. */
export const postCreateSchema = z
  .object({
    caption: z.string().trim().max(2_200).default(''),
    visibility: postVisibility,
    unlockPrice: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .superRefine((v, ctx) => {
    if (v.visibility !== 'FREE' && v.unlockPrice < 1) {
      ctx.addIssue({ code: 'custom', path: ['unlockPrice'], message: 'Locked posts need a price of at least 1 credit' });
    }
  })
  .transform((v) => ({ ...v, unlockPrice: v.visibility === 'FREE' ? 0 : v.unlockPrice }));

export const postUpdateSchema = z.object({
  caption: z.string().trim().max(2_200).optional(),
  unlockPrice: z.number().int().min(1).max(10_000).optional(),
});

/** reference = character sheet NanoGPT uses to keep generated media on-model (not cropped). */
export const photoKindSchema = z.enum(['profile', 'cover', 'reference']);

export const grantCreditsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  amount: z.number().int().min(1).max(100_000),
  note: z.string().trim().max(200).optional(),
});
