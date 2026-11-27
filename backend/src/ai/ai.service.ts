import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamOptions {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  model?: string;
  signal?: AbortSignal;
}

/** Upstream request (connect + first byte) must not hang forever. */
const REQUEST_TIMEOUT_MS = 60_000;

/**
 * The ONE place Pampr talks to an LLM (vision §8 rule 7).
 * Any OpenAI-compatible endpoint works (OpenRouter, Featherless, RunPod/vLLM...);
 * switching provider is an env change only.
 */
@Injectable()
export class AiService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get configured(): boolean {
    return Boolean(this.config.get('LLM_BASE_URL', { infer: true }) && this.config.get('LLM_API_KEY', { infer: true }) && this.config.get('LLM_MODEL', { infer: true }));
  }

  assertConfigured() {
    if (!this.configured) throw new AppError('AI_NOT_CONFIGURED', 'Chat is not available right now.', HttpStatus.SERVICE_UNAVAILABLE);
  }

  /** Streams text deltas of the reply. Throws AppError('AI_UNAVAILABLE') on upstream failure. */
  async *stream(messages: ChatMessage[], opts: StreamOptions = {}): AsyncGenerator<string> {
    const res = await this.request(messages, { ...opts, stream: true });
    if (!res.body) throw unavailable('empty response body');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') return;
          let json: { choices?: { delta?: { content?: string | null } }[]; error?: { message?: string } };
          try {
            json = JSON.parse(data);
          } catch {
            continue; // keep-alive comments / partial junk
          }
          if (json.error) throw unavailable(json.error.message ?? 'stream error');
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) yield delta;
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  /** Non-streaming completion (memory summaries, bake-off). */
  async complete(messages: ChatMessage[], opts: StreamOptions = {}): Promise<string> {
    const res = await this.request(messages, { ...opts, stream: false });
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content?.trim() ?? '';
  }

  get summaryModel(): string {
    return this.config.get('LLM_SUMMARY_MODEL', { infer: true }) ?? this.config.get('LLM_MODEL', { infer: true })!;
  }

  private async request(messages: ChatMessage[], opts: StreamOptions & { stream: boolean }): Promise<Response> {
    this.assertConfigured();
    const base = this.config.get('LLM_BASE_URL', { infer: true })!.replace(/\/+$/, '');
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;

    let res: Response;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.get('LLM_API_KEY', { infer: true })}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: opts.model ?? this.config.get('LLM_MODEL', { infer: true }),
          messages,
          stream: opts.stream,
          temperature: opts.temperature,
          top_p: opts.topP,
          max_tokens: opts.maxTokens,
        }),
        signal,
      });
    } catch (e) {
      if (opts.signal?.aborted) throw e; // client went away: let the caller see the abort
      throw unavailable(e instanceof Error ? e.message : String(e));
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw unavailable(`HTTP ${res.status} ${text.slice(0, 300)}`);
    }
    return res;
  }
}

export class AiUnavailableError extends AppError {
  constructor(public readonly detail: string) {
    super('AI_UNAVAILABLE', 'Couldn’t get a reply right now. You were not charged. Please try again.', HttpStatus.BAD_GATEWAY);
  }
}

function unavailable(detail: string) {
  return new AiUnavailableError(detail);
}
