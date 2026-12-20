/**
 * Strips "send media" tags out of a streamed LLM reply.
 *
 * The companion is told to end a reply with `[[SEND:m1]]` to send library item m1.
 * Tokens arrive in arbitrary chunks, so text from a `[` onward is held back until we
 * know whether it is a tag. Tags are recorded and removed. So are copies of our own
 * history notes ("[sent a photo: …]"), which models sometimes imitate. Other bracketed text is
 * passed through untouched. The user never sees a tag.
 */
const TAG = /^\[\[?\s*SEND\s*:\s*(m\d{1,3})\s*\]?\]$/i;
/** A tag is short; anything longer without a closing bracket is ordinary text. */
const MAX_TAG_LEN = 32;
const NOTE = /^\[\[?\s*(?:(?:sent|sends?|sending|attached)\s+(?:you\s+)?)?(?:an?\s+|the\s+)?(?:photo|pic|picture|image|selfie|video)\s*[:\]]/i;
/** Captions are at most 300 characters. */
const MAX_NOTE_LEN = 400;

export class MediaTagFilter {
  private held = '';
  readonly codes: string[] = [];

  /** Feed one streamed chunk; returns the text that is safe to show now. */
  push(chunk: string): string {
    let buf = this.held + chunk;
    this.held = '';
    let out = '';
    while (buf.length) {
      const open = buf.indexOf('[');
      if (open === -1) {
        out += buf;
        break;
      }
      out += buf.slice(0, open);
      const rest = buf.slice(open);
      const close = rest.indexOf(']');
      if (close === -1) {
        if (rest.length <= (NOTE.test(rest) ? MAX_NOTE_LEN : MAX_TAG_LEN)) {
          this.held = rest; // might still become a tag
          break;
        }
        out += '[';
        buf = rest.slice(1);
        continue;
      }
      // Include a second closing bracket when the tag is [[...]]
      const end = rest[close + 1] === ']' ? close + 2 : close + 1;
      if (rest.startsWith('[[') && end === close + 1 && rest.length === close + 1) {
        this.held = rest; // "[[SEND:m1]" so far: wait for the final "]"
        break;
      }
      const candidate = rest.slice(0, end);
      const m = TAG.exec(candidate);
      if (m || NOTE.test(candidate)) {
        if (m) this.codes.push(m[1].toLowerCase());
        buf = rest.slice(end);
      } else {
        out += '[';
        buf = rest.slice(1);
      }
    }
    return out;
  }

  /** End of stream: an unfinished tag or note is dropped, any other held text is returned. */
  end(): string {
    const rest = this.held;
    this.held = '';
    if (/^\[\[?\s*S/i.test(rest) || NOTE.test(rest)) return '';
    return rest;
  }
}

/** Convenience for whole strings (tests, non-streaming). */
export function stripMediaTags(text: string): { text: string; codes: string[] } {
  const f = new MediaTagFilter();
  const out = f.push(text) + f.end();
  return { text: out, codes: f.codes };
}
