import type { ChatMessage } from './ai.service.js';

/** What one call to a model used. `costUsd` is null when the provider didn't say, for example when we stopped it early. */
export interface AiUsage {
  model: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number | null;
}

/** The parts of the provider's answer that carry the usage. */
export interface RawUsage {
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } | null;
  x_nanogpt_pricing?: { cost?: number };
}

/** Hinglish takes about 3 characters a token. Guessing a little high is the safe side. */
const CHARS_PER_TOKEN = 3;
/** Models think briefly before they write, and that is billed too. */
const THINKING_TOKENS = 40;

const tokens = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);

/** The provider's own numbers when there are any, otherwise an estimate from the text. */
export function toUsage(model: string, messages: ChatMessage[], written: string, raw: RawUsage | null): AiUsage {
  const u = raw?.usage;
  return {
    model,
    promptTokens: u?.prompt_tokens ?? tokens(messages.reduce((n, m) => n + m.content.length, 0)),
    completionTokens: u?.completion_tokens ?? (written ? tokens(written.length) + THINKING_TOKENS : 0),
    costUsd: raw?.x_nanogpt_pricing?.cost ?? u?.cost ?? null,
  };
}
