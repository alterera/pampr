import { describe, expect, it } from 'vitest';
import { PERSONAS } from '../scripts/personas.js';
import { asksAboutThem, closenessFor, directions, countWords, lengthFor, readMood, ReplyShaper } from './director.js';
import { characterPrompt, dayMood, personaSchema } from './persona.js';

describe('director', () => {
  it.each([
    ['kaisi ho?', 'CASUAL'],
    ['aaj bahut bura din tha', 'SAD'],
    ['boss ne sabke saamne daanta', 'SAD'],
    ['good night', 'GOODBYE'],
    ['i want to kiss you', 'INTIMATE'],
    ['ek shayari sunao', 'STORY'],
    ['main marna chahta hoon', 'CRISIS'],
    ['class mein assignment hai', 'CASUAL'],
  ])('%s → %s', (text, mood) => expect(readMood(text)).toBe(mood));

  it('stays in an intimate moment when the next message is short, and leaves it for sadness', () => {
    expect(readMood('haan', ['kiss me'])).toBe('INTIMATE');
    expect(readMood('i feel so lonely', ['kiss me'])).toBe('SAD');
  });

  it('the mood of the day comes up only when they ask, and the clock never as a number', () => {
    expect(['hi', 'kya kar rahi ho', 'how was your day', 'aur batao'].every(asksAboutThem)).toBe(true);
    expect(['boss ne daanta', 'mujhe neend nahi aa rahi'].some(asksAboutThem)).toBe(false);
    const text = directions({ mood: 'CASUAL', closeness: 'NEW', length: lengthFor('CASUAL', 'hi', null), today: null, now: new Date('2026-12-19T23:12:00Z'), lastReply: 'Kyun?' });
    expect(text).toContain('Sunday, the middle of the night');
    expect(text).not.toMatch(/\d:\d/);
    expect(text).toContain('don’t end with one now');
  });

  it('closeness grows with messages', () => expect([0, 15, 80, 300].map(closenessFor)).toEqual(['NEW', 'FAMILIAR', 'CLOSE', 'ATTACHED']));

  const shape = (text: string, mood: 'CASUAL' | 'CRISIS' = 'CASUAL') => {
    const s = new ReplyShaper(lengthFor(mood, 'hi', null));
    // In awkward pieces, as it streams.
    return (text.match(/[\s\S]{1,3}/g) ?? []).map((t) => s.push(t)).join('');
  };

  it('keeps short replies as they are, one line break between bubbles', () => {
    expect(shape('\n Bas hi?\n\nThak jaoge. ')).toBe('Bas hi?\nThak jaoge.');
  });
  it('ends at the bubble limit, at a sentence, or at a word when there is no sentence', () => {
    expect(shape('a\nb\nc')).toBe('a\nb');
    const long = shape('Yeh ek lambi baat hai. '.repeat(30));
    expect(long.endsWith('.')).toBe(true);
    expect(countWords(long)).toBeLessThan(25);
    expect(countWords(shape('word '.repeat(300)))).toBeLessThan(50);
  });
  it('never cuts a reply to someone in crisis', () => {
    const text = 'Main yahin hoon. '.repeat(60).trim();
    expect(shape(text, 'CRISIS')).toBe(text);
  });
});

describe('personas', () => {
  const companion = { id: 'x', name: 'Aanya', age: 24, gender: 'Female', city: 'Pune', languages: ['Hinglish'], systemPrompt: 'OLD PROMPT', persona: null, situation: '', story: '', relationship: '' };
  it('the starter personalities are valid, and their own examples fit the length they ask for', () => {
    for (const p of Object.values(PERSONAS)) {
      expect(personaSchema.safeParse(p).success).toBe(true);
      for (const e of p.examples) expect(countWords(e.reply)).toBeLessThanOrEqual(p.replyWords + 6);
    }
  });
  it('builds the prompt from the profile and personality, and falls back to the plain prompt', () => {
    const text = characterPrompt({ ...companion, persona: { ...PERSONAS.aanya } });
    expect(text).toContain('from Pune');
    expect(text).toContain('Bas hi?');
    expect(text).not.toContain('OLD PROMPT');
    expect(characterPrompt(companion)).toBe('OLD PROMPT');
  });
  it('has one mood a day', () => {
    const c = { id: 'x', persona: { ...PERSONAS.aanya } };
    const at = (t: string) => dayMood(c, new Date(t));
    expect(at('2026-12-20T05:00:00Z')).toBe(at('2026-12-20T15:00:00Z'));
    expect(new Set(Array.from({ length: 14 }, (_, d) => at(`2026-12-${d + 10}T05:00:00Z`))).size).toBeGreaterThan(2);
  });
});
