import type { Closeness, ReplyMood } from '@pampr/contracts';
import { Injectable } from '@nestjs/common';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService, type ChatMessage } from '../ai/ai.service.js';
import type { AiUsage } from '../ai/usage.js';
import type { Companion, CompanionMedia, Post } from '../generated/prisma/client.js';
import { ChatMediaService, type MediaPlan } from './chat-media.service.js';
import { asksAboutThem, closenessFor, directions, lengthFor, readMood, ReplyShaper, type Length } from './director.js';
import { deniesMedia } from './media-request.js';
import { MediaTagFilter } from './media-tag.js';
import { characterPrompt, dayMood, readPersona } from './persona.js';
import { CRISIS_INSTRUCTION, PLATFORM_GUARDRAILS } from './safety.js';

/** An earlier message of the chat, oldest first. */
export interface Turn {
  mine: boolean; // written by the user
  content: string;
  media?: { type: 'IMAGE' | 'VIDEO'; caption: string } | null;
  replyTo?: Post | null;
}

export interface ReplyInput {
  companion: Companion;
  content: string;
  history: Turn[];
  /** The chat's history starts here, so the welcome message was the opener. */
  fromStart: boolean;
  /** What the companion remembers about this user. */
  memory: string;
  /** Messages the user has sent in this chat, ever. */
  messagesSent: number;
  sentMediaIds: string[];
  repliesSinceMedia: number;
  replyTo?: Post | null;
}

export interface PreparedReply {
  messages: ChatMessage[];
  mood: ReplyMood;
  closeness: Closeness;
  length: Length;
  media: MediaPlan;
}

/**
 * Makes one reply: reads the moment, decides the length and the photo, builds the prompt, and keeps the stream to the
 * plan. Used by the real chat and by the admin test chat, so what you test is what people get.
 */
@Injectable()
export class ReplyService {
  constructor(
    private readonly ai: AiService,
    private readonly aiSettings: AiSettingsService,
    private readonly chatMedia: ChatMediaService,
  ) {}

  async prepare(i: ReplyInput, now = new Date()): Promise<PreparedReply> {
    const persona = readPersona(i.companion.persona);
    const theirs = i.history.filter((t) => t.mine).map((t) => t.content);
    const mood = readMood(i.content, theirs);
    const closeness = closenessFor(i.messagesSent);
    const length = lengthFor(mood, i.content, persona);
    const media = await this.chatMedia.plan({
      companionId: i.companion.id,
      content: i.content,
      tease: persona?.teasePhotos ?? false,
      mood,
      sentIds: i.sentMediaIds,
      repliesSinceMedia: i.repliesSinceMedia,
      previous: theirs.at(-1),
    });

    // What never changes comes first, so providers can cache it.
    const system = [
      PLATFORM_GUARDRAILS,
      `--- Your character ---\n${characterPrompt(i.companion)}`,
      i.memory && `--- What you remember about them ---\n${i.memory}`,
      mood === 'CRISIS' ? CRISIS_INSTRUCTION : directions({ mood, closeness, length, today: asksAboutThem(i.content) ? dayMood(i.companion, now) : null, now, lastReply: i.history.findLast((t) => !t.mine)?.content }),
      media.instructions,
    ];
    const messages: ChatMessage[] = [{ role: 'system', content: system.filter(Boolean).join('\n\n') }];
    if (i.fromStart) messages.push({ role: 'assistant', content: i.companion.welcomeMessage });
    for (const t of i.history) {
      if (!t.mine && !t.media && deniesMedia(t.content)) continue;
      // The model remembers what it already sent (it never sees the files themselves).
      const note = t.media ? ` [sent a ${t.media.type === 'VIDEO' ? 'video' : 'photo'}: ${t.media.caption || 'untitled'}]` : '';
      messages.push({ role: t.mine ? 'user' : 'assistant', content: `${t.replyTo ? replyNote(t.replyTo) : ''}${t.content}${note}`.trim() });
    }
    messages.push({ role: 'user', content: `${i.replyTo ? replyNote(i.replyTo) : ''}${i.content}` });
    return { messages, mood, closeness, length, media };
  }

  /** Yields the text as it's written; returns the whole reply and the photo or video that goes with it. */
  async *write(companion: Companion, p: PreparedReply, signal?: AbortSignal, onUsage?: (u: AiUsage) => void): AsyncGenerator<string, { text: string; media: CompanionMedia | null }> {
    const models = await this.aiSettings.replyModels(companion, p.mood === 'CRISIS');
    const tags = new MediaTagFilter();
    const shaper = new ReplyShaper(p.length);
    let text = '';
    const shape = (raw: string) => {
      const out = shaper.push(raw);
      text += out;
      return out;
    };
    for (const [i, model] of models.entries()) {
      const last = i === models.length - 1;
      try {
        for await (const chunk of this.ai.stream(p.messages, { model, temperature: companion.temperature, topP: companion.topP, maxTokens: companion.maxTokens, signal, onUsage })) {
          const out = shape(tags.push(chunk));
          if (out) yield out;
          if (shaper.done) break;
        }
      } catch (e) {
        if (last || text || signal?.aborted) throw e;
      }
      if (text) break; // nothing was written: try the next model
    }
    const rest = shape(tags.end());
    if (rest) yield rest;
    // Only items from this reply's own list can be attached: the model can't pick arbitrary media.
    const chosen = tags.codes.map((c) => p.media.offered.get(c)).find((m) => m !== undefined);
    return { text: text.trim(), media: p.media.attach ?? chosen ?? null };
  }
}

/** Tells the companion which of their own posts the user is answering. */
function replyNote(p: Post) {
  const about = [p.description, p.caption && `caption: "${p.caption}"`].filter(Boolean).join('; ');
  return `[replying to your ${p.kind === 'STORY' ? 'story' : 'post'}${about ? ` (${about})` : ''}] `;
}
