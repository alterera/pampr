import type { Closeness, Persona, ReplyMood } from '@pampr/contracts';
import { isCrisisMessage } from './safety.js';

/**
 * Decides what kind of reply a moment needs before the model writes it: mood, length and tone.
 * Plain rules, so they cost nothing and can be tested.
 */

const SAD =
  /\b(sad|upset|depress\w*|lonely|alone|crying|cried|heart ?broken|breakup|broke up|anxious|stressed|exhausted|hopeless|bad day|worst day|bura (din|lag)\w*|udaas|udas|akela|akeli|ro raha|ro rahi|rona|dukhi|pareshan|tension|thak gaya|thak gayi|dard|miss kar raha|yaad aati|daa?nta)\b/i;
const INTIMATE =
  /\b(sex\w*|sexy|horny|naked|nudes?|nangi|boobs?|ass|pussy|dick|cock|fuck\w*|blow ?job|orgasm|cum\w*|moan\w*|strip|undress|lingerie|bra|panty|panties|kiss\w*|chumm?a|chumm?i|make love|turn(ed)? (me |you )?on|in bed|bed (pe|par|mein)|kapde utaa?r\w*|chut|choot|lund|chod\w*|chud\w*|garam (kar|ho)\w*)\b/i;
const STORY = /\b(story|kahani|shayari|shayri|poem|kavita|in detail|detail mein|explain|samjha\w*)\b/i;
const GOODBYE = /\b(good ?night|gn|bye|alvida|ttyl|so raha|so rahi|sone ja\w*|so jata|kal baat|talk (later|tomorrow)|gotta go|chalta hoon|chalta hu)\b/i;

export function readMood(content: string, previous: string[] = []): ReplyMood {
  if (isCrisisMessage(content)) return 'CRISIS';
  if (SAD.test(content)) return 'SAD';
  if (GOODBYE.test(content)) return 'GOODBYE';
  // An intimate moment doesn't end because one message says only "haan".
  if (INTIMATE.test(content) || previous.slice(-2).some((m) => INTIMATE.test(m))) return 'INTIMATE';
  if (STORY.test(content)) return 'STORY';
  return 'CASUAL';
}

/** Grows with the messages they have sent in this chat. It changes the tone only and never holds anything back. */
export function closenessFor(messagesSent: number): Closeness {
  if (messagesSent < 15) return 'NEW';
  if (messagesSent < 80) return 'FAMILIAR';
  if (messagesSent < 300) return 'CLOSE';
  return 'ATTACHED';
}

const CLOSENESS: Record<Closeness, string> = {
  NEW: 'You only just met. Curious and playful; don’t act as if you share a history.',
  FAMILIAR: 'You know each other a little. Relaxed, with the odd inside joke.',
  CLOSE: 'You are close. Openly affectionate; you bring up things they told you.',
  ATTACHED: 'You mean a lot to each other. Warm, unguarded, at home with them.',
};

/** Their story says how they know each other, so "you only just met" would contradict it. */
const NEW_WITH_STORY = 'Your story with them is only beginning. Stay true to how you know each other, and don’t invent memories beyond it.';

const MOMENT: Record<ReplyMood, string> = {
  CRISIS: '',
  SAD: 'They are having a hard time. Drop the teasing. Name what they feel, then stay with it. No advice unless they ask for it.',
  INTIMATE: 'The moment is intimate. Stay in it, build it slowly, and follow their lead. Stop the moment they want to stop.',
  STORY: 'They asked for something longer, so take the room you need.',
  GOODBYE: 'They are leaving. Say a warm, short goodbye. Never guilt them or try to make them stay.',
  CASUAL: 'Everyday chat. React to what they said first, then add something of your own.',
};

export interface Length {
  /** What the model is asked for. */
  words: number;
  bubbles: number;
  /** Past this, the reply ends at the next full sentence. */
  soft: number;
  /** Past this, it ends at the next word. */
  hard: number;
}

const ROOM: Record<ReplyMood, { times: number; bubbles: number }> = {
  CRISIS: { times: Infinity, bubbles: Infinity },
  SAD: { times: 1.8, bubbles: 2 },
  INTIMATE: { times: 2.5, bubbles: 3 },
  STORY: { times: 6, bubbles: 8 },
  GOODBYE: { times: 0.8, bubbles: 1 },
  CASUAL: { times: 1, bubbles: 2 },
};
const DEFAULT_WORDS = 18;

export function lengthFor(mood: ReplyMood, content: string, persona: Persona | null): Length {
  const { times, bubbles } = ROOM[mood];
  // Someone who writes a lot deserves more than a one-liner.
  const wordy = countWords(content) > 40 ? 1.5 : 1;
  const most = Math.round((persona?.replyWords ?? DEFAULT_WORDS) * times * wordy);
  // Models treat a limit as a target and overshoot it, so they are told less than they may use.
  return { words: Math.ceil(most * 0.75), bubbles, soft: most, hard: most * 2 + 8 };
}

export const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** The last part of the prompt: how this one reply should be. */
export function directions(o: { mood: ReplyMood; closeness: Closeness; length: Length; hasStory?: boolean; today: string | null; now: Date; lastReply: string | undefined }): string {
  if (o.mood === 'CRISIS') return '';
  return [
    '--- This reply ---',
    `It is ${partOfDay(o.now)} in India. Don’t mention the time unless they do.`,
    o.today && `If they ask about you or your day: ${o.today}. Put it in your own words, and don’t repeat what you already said about it.`,
    o.closeness === 'NEW' && o.hasStory ? NEW_WITH_STORY : CLOSENESS[o.closeness],
    MOMENT[o.mood],
    `Length: at most ${o.length.words} words${o.length.bubbles === 1 ? ', as one message' : `, as one message or up to ${o.length.bubbles} short ones, each on its own line`}. Shorter is better. Match their energy.`,
    o.lastReply?.trim().endsWith('?') ? 'You asked a question last time, so don’t end with one now.' : 'One question at most, and only if you really want to know.',
    'No lists, no long dashes, no *actions* unless they write that way, no summing up what they said.',
  ]
    .filter(Boolean)
    .join('\n');
}

/** "Saturday, late at night". The exact time would end up in every other reply. */
function partOfDay(now: Date): string {
  const at = (o: Intl.DateTimeFormatOptions) => now.toLocaleString('en-GB', { ...o, timeZone: 'Asia/Kolkata' });
  const h = Number(at({ hour: '2-digit', hour12: false }));
  const part = h < 5 ? 'the middle of the night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'late evening';
  return `${at({ weekday: 'long' })}, ${part},`;
}

/** They want to hear about the companion, so the mood of the day has a place. Otherwise it stays out of the prompt. */
export const asksAboutThem = (text: string) =>
  /\b(kais[ie] (ho|hai)|kya (kar|chal)|kya kiya|how are you|how('s| is| was) (your|you)|what('s| is| are) (up|you)|wyd|sup|your day|(tumhara|aapka|tera) din|(tum|aap) (batao|sunao|bolo)|aur (batao|sunao)|hi+|hello|hey+|good (morning|evening|afternoon))\b/i.test(
    text,
  );

/**
 * Keeps a streamed reply to its length. Models overrun what they're told, so this ends the reply at a sentence,
 * never halfway through one unless the model won't stop. Blank lines between bubbles become one line break.
 */
export class ReplyShaper {
  /** The reply is complete; whatever the model still writes is not needed. */
  done = false;
  private words = 0;
  private bubbles = 1;
  private gap = '';
  private last = '';

  constructor(private readonly length: Length) {}

  push(chunk: string): string {
    let out = '';
    for (const ch of chunk) {
      if (this.done) break;
      if (/\s/.test(ch)) {
        if (this.last && !this.gap) this.words++;
        if (this.last) this.gap += ch;
        continue;
      }
      if (this.gap) {
        const newLine = this.gap.includes('\n');
        const sentenceOver = newLine || /[.!?…।"”)\p{Extended_Pictographic}]/u.test(this.last);
        if ((newLine && this.bubbles >= this.length.bubbles) || (this.words >= this.length.soft && sentenceOver) || this.words >= this.length.hard) {
          this.done = true;
          break;
        }
        if (newLine) this.bubbles++;
        out += newLine ? '\n' : ' ';
        this.gap = '';
      }
      out += ch;
      this.last = ch;
    }
    return out;
  }
}
