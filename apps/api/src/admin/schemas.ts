import { z } from 'zod';
import { personaSchema } from '../chat/persona.js';
import { patchOf } from '../common/validation.js';

const str = (max: number) => z.string().trim().min(1).max(max);
const strList = (maxItems: number, maxLen = 40) => z.array(str(maxLen)).max(maxItems);

const companionFields = z.object({
  name: str(60),
  age: z.number().int().min(18, 'Companions must be 18 or older').max(99),
  gender: str(30),
  city: str(60),
  languages: strList(8).min(1),
  tags: strList(12).default([]),
  bio: str(500),
  situation: z.string().trim().max(120).default(''),
  story: z.string().trim().max(600).default(''),
  relationship: z.string().trim().max(80).default(''),
  /** The structured character. null = use systemPrompt. */
  persona: personaSchema.nullable().optional(),
  systemPrompt: z.string().trim().max(20_000).default(''),
  welcomeMessage: str(1_000),
  icebreakers: z.array(str(120)).length(3, 'Exactly 3 icebreakers'),
  temperature: z.number().min(0).max(2).default(0.9),
  topP: z.number().gt(0).max(1).default(0.95),
  maxTokens: z.number().int().min(32).max(4096).default(400),
  /** NanoGPT chat model override; null/empty = the admin default (AI settings), then env LLM_MODEL. */
  llmModel: z.string().trim().max(200).nullable().optional(),
  isActive: z.boolean().default(true),
  /** Replaces the companion's categories when present. */
  categoryIds: z.array(z.string().uuid()).max(20).optional(),
});

export const companionCreateSchema = companionFields.refine((c) => c.persona || c.systemPrompt, { path: ['persona'], message: 'Give them a personality or a prompt' });
export const companionUpdateSchema = patchOf(companionFields);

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

export const categoryUpdateSchema = patchOf(categoryCreateSchema);

/** reference = character sheet NanoGPT uses to keep generated media on-model (not cropped). */
export const photoKindSchema = z.enum(['profile', 'cover', 'reference']);
