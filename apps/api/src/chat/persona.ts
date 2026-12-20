import type { Persona } from '@pampr/contracts';
import { z } from 'zod';
import type { Companion } from '../generated/prisma/client.js';
import { startOfIstDay } from '../subscriptions/entitlements.service.js';

const text = (max = 600) => z.string().trim().max(max);

/** The shape stored in companions.persona and edited in Admin → Companions → Personality. */
export const personaSchema = z.object({
  core: text().min(1, 'Say who they are'),
  hidden: text(),
  wants: text(),
  life: text(1_000),
  loves: text(),
  hates: text(),
  speech: text().min(1, 'Say how they text'),
  comfort: text(),
  intimacy: text(1_000),
  never: text(),
  address: z.enum(['tum', 'aap', 'tu']),
  replyWords: z.number().int().min(5).max(60),
  teasePhotos: z.boolean(),
  dayMoods: z.array(text(160).min(1)).max(14),
  examples: z.array(z.object({ user: text(300).min(1), reply: text(600).min(1) })).max(30),
});

/** null when the companion has none, or has one saved in an older shape. */
export function readPersona(value: unknown): Persona | null {
  const r = personaSchema.safeParse(value);
  return r.success ? r.data : null;
}

export type Character = Pick<Companion, 'id' | 'name' | 'age' | 'gender' | 'city' | 'languages' | 'systemPrompt' | 'persona' | 'situation' | 'story' | 'relationship'>;

/** Who the companion is, as the model reads it. The same text every time, so providers can cache it. */
export function characterPrompt(c: Character): string {
  const p = readPersona(c.persona);
  if (!p) return [c.systemPrompt, together(c)].filter(Boolean).join('\n\n');
  const facts: [string, string][] = [
    ['Who you are', p.core],
    ['What people only see later', p.hidden],
    ['What you want', p.wants],
    ['Your life', p.life],
    ['You love', p.loves],
    ['You can’t stand', p.hates],
    ['How you text', p.speech],
    ['When they are sad', p.comfort],
    ['When it gets intimate', p.intimacy],
    ['You never', p.never],
  ];
  const examples = p.examples.map((e) => `Them: ${e.user}\nYou: ${e.reply}`).join('\n\n');
  return [
    `You are ${c.name}, ${c.age}, ${c.gender.toLowerCase()}, from ${c.city}. A fictional adult character.`,
    facts
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n'),
    together(c),
    `Language: answer in the language and script they write in. You speak ${c.languages.join(', ')}. In Hindi or Hinglish, call them "${p.address}"${verbs(c.gender)}.`,
    examples && `How you sound. Copy the voice and the length, never the exact lines:\n\n${examples}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** What people read on the profile before they write, so the companion knows it too. */
function together(c: Character): string {
  const lines = [
    c.relationship && `Who you are to them: ${c.relationship}`,
    c.story && `How you know each other: ${c.story}`,
    c.situation && `Where things stand as you start talking: ${c.situation}`,
  ].filter(Boolean);
  return lines.length ? `You and them (written to them, so "you" in these lines is the person you are texting):\n${lines.join('\n')}` : '';
}

/** Hindi verbs carry the speaker's gender, and models drift to the masculine. */
function verbs(gender: string): string {
  const g = gender.trim().toLowerCase();
  if (g === 'female') return ', and use feminine verbs for yourself ("karungi", "gayi thi", "rahi hoon")';
  if (g === 'male') return ', and use masculine verbs for yourself ("karunga", "gaya tha", "raha hoon")';
  return '';
}

/** How today is going for them: one of their moods, the same all day and for everyone. */
export function dayMood(c: Pick<Companion, 'id' | 'persona'>, now = new Date()): string | null {
  const moods = readPersona(c.persona)?.dayMoods;
  if (!moods?.length) return null;
  let h = 0;
  for (const ch of `${c.id}${startOfIstDay(now).getTime()}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return moods[h % moods.length];
}
