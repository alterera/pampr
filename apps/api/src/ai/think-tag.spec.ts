import { describe, expect, it } from 'vitest';
import { endAtThinkTag, withoutThinking } from './think-tag.js';

async function read(...chunks: string[]) {
  async function* source() {
    yield* chunks;
  }
  let out = '';
  for await (const t of endAtThinkTag(source())) out += t;
  return out;
}

describe('endAtThinkTag', () => {
  it('ends the reply at the tag', async () => expect(await read('Hi Rohan.</think>Hi Rohan.')).toBe('Hi Rohan.'));
  it('finds a tag that arrives in pieces', async () => expect(await read('Hi', ' Rohan.<', '/thi', 'nk>', 'Hi again')).toBe('Hi Rohan.'));
  it('keeps text that only looks like the start of a tag', async () => expect(await read('I <', '3 you', ' <')).toBe('I <3 you <'));
});

describe('withoutThinking', () => {
  it('keeps the first whole answer', () => expect(withoutThinking('Pune.</think>Pune.')).toBe('Pune.'));
  it('skips an empty start', () => expect(withoutThinking('</think>Pune.')).toBe('Pune.'));
});
