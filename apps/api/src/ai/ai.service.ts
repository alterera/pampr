import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { endAtThinkTag, withoutThinking } from './think-tag.js';
import { toUsage, type AiUsage, type RawUsage } from './usage.js';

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
  /** Called with what the call used, also when it was stopped early or broke off. */
  onUsage?: (usage: AiUsage) => void;
}

/** Upstream request (connect + first byte) must not hang forever. */
const REQUEST_TIMEOUT_MS = 60_000;

/**
 * The ONE place Pampr talks to an LLM (vision §8 rule 7).
 * Any OpenAI-compatible endpoint works (NanoGPT today); switching provider is an env change.
 * Which model to use is decided by AiSettingsService (admin panel), falling back to env LLM_MODEL.
 */
@Injectable()
export class AiService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get configured(): boolean {
    return Boolean(this.config.get('LLM_BASE_URL', { infer: true }) && this.config.get('LLM_API_KEY', { infer: true }));
  }

  /** OpenAI-compatible base, e.g. https://api.nano-gpt.com/api/v1 */
  get baseUrl(): string {
    return (this.config.get('LLM_BASE_URL', { infer: true }) ?? '').replace(/\/+$/, '');
  }

  /** Provider host without the /api/v1 suffix: NanoGPT's video routes live at /api/generate-video etc. */
  get providerOrigin(): string {
    return this.baseUrl.replace(/\/api\/v1$/, '').replace(/\/v1$/, '');
  }

  get envModel(): string | undefined {
    return this.config.get('LLM_MODEL', { infer: true });
  }

  get envSummaryModel(): string | undefined {
    return this.config.get('LLM_SUMMARY_MODEL', { infer: true });
  }

  authHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${this.config.get('LLM_API_KEY', { infer: true })}` };
  }

  assertConfigured() {
    if (!this.configured) throw new AppError('AI_NOT_CONFIGURED', 'Chat is not available right now.', HttpStatus.SERVICE_UNAVAILABLE);
  }

  /** Streams text deltas of the reply. Throws AppError('AI_UNAVAILABLE') on upstream failure. */
  stream(messages: ChatMessage[], opts: StreamOptions = {}): AsyncGenerator<string> {
    return endAtThinkTag(this.read(messages, opts));
  }

  private async *read(messages: ChatMessage[], opts: StreamOptions): AsyncGenerator<string> {
    const res = await this.request(messages, { ...opts, stream: true });
    if (!res.body) throw unavailable('empty response body');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let written = '';
    let raw: RawUsage | null = null;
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
          let json: RawUsage & { choices?: { delta?: { content?: string | null } }[]; error?: { message?: string } };
          try {
            json = JSON.parse(data);
          } catch {
            continue; // keep-alive comments / partial junk
          }
          if (json.error) throw unavailable(json.error.message ?? 'stream error');
          if (json.usage) raw = json;
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            written += delta;
            yield delta;
          }
        }
      }
    } finally {
      opts.onUsage?.(toUsage(this.modelFor(opts), messages, written, raw));
      // Also when the caller has heard enough: stop the provider, so the rest isn't generated and paid for.
      await reader.cancel().catch(() => undefined);
    }
  }

  /** Non-streaming completion (memory summaries, bake-off). */
  async complete(messages: ChatMessage[], opts: StreamOptions = {}): Promise<string> {
    const res = await this.request(messages, { ...opts, stream: false });
    const json = (await res.json()) as RawUsage & { choices?: { message?: { content?: string } }[] };
    opts.onUsage?.(toUsage(this.modelFor(opts), messages, json.choices?.[0]?.message?.content ?? '', json));
    return withoutThinking(json.choices?.[0]?.message?.content ?? '');
  }

  private modelFor(opts: StreamOptions): string {
    const model = opts.model || this.envModel;
    if (!model) throw new AppError('AI_NOT_CONFIGURED', 'Chat is not available right now.', HttpStatus.SERVICE_UNAVAILABLE);
    return model;
  }

  private async request(messages: ChatMessage[], opts: StreamOptions & { stream: boolean }): Promise<Response> {
    this.assertConfigured();
    const model = this.modelFor(opts);
    const base = this.baseUrl;
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;

    let res: Response;
    try {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          ...this.authHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages,
          stream: opts.stream,
          ...(opts.stream ? { stream_options: { include_usage: true } } : {}),
          temperature: opts.temperature,
          top_p: opts.topP,
          max_tokens: opts.maxTokens,
        }),
        signal,
      });
    } catch (e) {
      // Stopped while waiting: the model may have been working on it already.
      if (signal.aborted) opts.onUsage?.(toUsage(model, messages, '', null));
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
    super('AI_UNAVAILABLE', 'Couldn’t get a reply right now, so this message doesn’t count. Please try again.', HttpStatus.BAD_GATEWAY);
  }
}

function unavailable(detail: string) {
  return new AiUnavailableError(detail);
}
