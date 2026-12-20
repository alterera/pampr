/**
 * Some models leak the end of their hidden reasoning into the reply: "the reply</think>the reply again".
 * What came before the tag is already a whole reply, so it ends there.
 */
const TAG = '</think>';

/** Passes the stream on and stops at the tag, also when the tag arrives in pieces. */
export async function* endAtThinkTag(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let held = '';
  for await (const chunk of chunks) {
    held += chunk;
    const at = held.indexOf(TAG);
    if (at >= 0) {
      if (at > 0) yield held.slice(0, at);
      return;
    }
    const keep = startOfTag(held);
    if (held.length > keep) yield held.slice(0, held.length - keep);
    held = keep ? held.slice(-keep) : '';
  }
  if (held) yield held;
}

/** For an answer that arrives whole. */
export function withoutThinking(text: string): string {
  return text.split(TAG).map((part) => part.trim()).find(Boolean) ?? '';
}

/** How many characters at the end could be the beginning of the tag. */
function startOfTag(text: string): number {
  for (let n = Math.min(TAG.length - 1, text.length); n > 0; n--) if (TAG.startsWith(text.slice(-n))) return n;
  return 0;
}
