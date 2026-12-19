import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { z } from 'zod';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService, type ChatMessage } from '../ai/ai.service.js';
import { AppError, BusyError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { toCompanionProfile } from '../content/dto.js';
import type { Companion, CompanionMedia, Message, Post } from '../generated/prisma/client.js';
import type { toChatMediaView } from '../media/media.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LockService } from '../redis/lock.service.js';
import { EntitlementsService } from '../subscriptions/entitlements.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { ChatMediaService, type MediaCatalog } from './chat-media.service.js';
import { MediaTagFilter } from './media-tag.js';
import { CRISIS_INSTRUCTION, isCrisisMessage, PLATFORM_GUARDRAILS } from './safety.js';
import type { sendMessageSchema } from './schemas.js';

/** Messages sent to the LLM verbatim; older ones live in the rolling summary. */
const CONTEXT_MESSAGES = 20;
/** Summarize once this many messages have piled up since the last summary. */
const SUMMARIZE_AFTER = 40;
const HISTORY_PAGE = 50;
/** One message in flight per user; generous so a slow model never loses the lock mid-stream. */
const LOCK_TTL_MS = 120_000;

/** The post a message answers. The preview is public: the photo itself, or its blurred version. */
function toReplyView(p: Post) {
  return { id: p.id, kind: p.kind, caption: p.caption, previewUrl: p.posterUrl ?? p.publicMediaUrl };
}

export function toMessageView(m: Message & { replyTo?: Post | null }, media: ReturnType<typeof toChatMediaView> | null = null) {
  // SYSTEM rows are never sent to users (getChat filters them out).
  return { id: m.id, role: m.role as 'USER' | 'COMPANION', content: m.content, createdAt: m.createdAt, media, replyTo: m.replyTo ? toReplyView(m.replyTo) : null };
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly summarizing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly locks: LockService,
    private readonly subs: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
    private readonly config: ConfigService<Env, true>,
    private readonly aiSettings: AiSettingsService,
    private readonly chatMedia: ChatMediaService,
  ) {}

  /** Every chat the user has, latest first. */
  async inbox(userId: string) {
    const sessions = await this.prisma.chatSession.findMany({
      where: { userId, companion: { isActive: true }, messages: { some: {} } },
      include: { companion: { select: { id: true, name: true, profilePhotoUrl: true } }, messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, include: { media: { select: { type: true } } } } },
    });
    return sessions
      .map((s) => {
        const last = s.messages[0];
        return {
          companion: s.companion,
          unread: s.unread,
          lastMessage: { fromMe: last.role === 'USER', content: last.content, mediaType: last.media?.type ?? null, createdAt: last.createdAt },
        };
      })
      .sort((a, b) => b.lastMessage.createdAt.getTime() - a.lastMessage.createdAt.getTime());
  }

  async markRead(userId: string, companionId: string) {
    await this.prisma.chatSession.updateMany({ where: { userId, companionId, unread: { gt: 0 } }, data: { unread: 0 } });
    return { unread: 0 };
  }

  async getChat(userId: string, companionId: string) {
    const companion = await this.findCompanion(companionId);
    const session = await this.prisma.chatSession.findUnique({ where: { userId_companionId: { userId, companionId } } });
    const [history, allowance, freeMediaLeft] = await Promise.all([
      session ? this.page(userId, session.id) : { messages: [], hasMore: false },
      this.entitlements.messageAllowance(userId),
      this.entitlements.freeMediaLeft(userId),
    ]);
    return { companion: toCompanionProfile(companion), ...history, allowance, freeMediaLeft };
  }

  async getEarlier(userId: string, companionId: string, beforeId: string) {
    const before = await this.prisma.message.findFirst({ where: { id: beforeId, session: { userId, companionId } } });
    if (!before) throw new NotFoundException({ code: 'NOT_FOUND', message: 'That message isn’t here any more.' });
    return this.page(userId, before.sessionId, before);
  }

  /** Up to 50 messages, oldest first: the latest ones, or those before `before`. */
  private async page(userId: string, sessionId: string, before?: { id: string; createdAt: Date }) {
    const rows = await this.prisma.message.findMany({
      where: {
        sessionId,
        role: { in: ['USER', 'COMPANION'] },
        ...(before && { OR: [{ createdAt: { lt: before.createdAt } }, { createdAt: before.createdAt, id: { lt: before.id } }] }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: HISTORY_PAGE + 1,
      include: { media: true, replyTo: true },
    });
    const hasMore = rows.length > HISTORY_PAGE;
    const shown = rows.slice(0, HISTORY_PAGE).reverse();
    const views = await this.chatMedia.views(
      userId,
      shown.flatMap((r) => (r.media ? [r.media] : [])),
    );
    return { messages: shown.map((r) => toMessageView(r, r.mediaId ? (views.get(r.mediaId) ?? null) : null)), hasMore };
  }

  /**
   * Streams one companion reply over SSE. A message only counts once its reply is complete.
   *
   * Everything that can fail cheaply (validation, lock, daily limit) throws BEFORE the
   * stream starts, so clients get a normal JSON error (402 opens the Premium offer).
   * After that, failures arrive as `event: error` and nothing is saved or counted.
   */
  async sendMessage(userId: string, companionId: string, input: z.infer<typeof sendMessageSchema>, res: Response) {
    this.ai.assertConfigured();
    const companion = await this.findCompanion(companionId);
    const receivedAt = new Date();

    const lockKey = `chat:${userId}`;
    const lockToken = await this.locks.acquire(lockKey, LOCK_TTL_MS);
    if (!lockToken) throw new BusyError('Wait for the current reply to finish.');

    try {
      const { clientMessageId } = input;
      if (await this.prisma.message.findFirst({ where: { clientMessageId, session: { userId, companionId } }, select: { id: true } })) {
        throw new AppError('DUPLICATE_MESSAGE', 'This message was already sent.', HttpStatus.CONFLICT);
      }
      const premium = await this.subs.isPremium(userId);
      await this.entitlements.assertCanSend(userId, premium);

      const replyTo = input.replyToPostId
        ? await this.prisma.post.findFirst({ where: { id: input.replyToPostId, companionId, isApproved: true, publishAt: { lte: new Date() } } })
        : null;
      if (input.replyToPostId && !replyTo) throw new NotFoundException({ code: 'NOT_FOUND', message: 'That post is gone.' });

      const session = await this.prisma.chatSession.upsert({
        where: { userId_companionId: { userId, companionId } },
        create: { userId, companionId },
        update: {},
      });
      const catalog = await this.chatMedia.catalogFor(companionId, session.id, input.content);
      const context = await this.buildContext(companion, session, input.content, catalog, replyTo);
      const model = await this.aiSettings.chatModelFor(companion);

      // ---- From here on we are streaming: errors become SSE events. ----
      const abort = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) abort.abort();
      });
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
      const send = (event: string, data: unknown) => {
        if (!res.writableEnded && !res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      send('typing', {});
      let reply = '';
      // Media tags ([[SEND:m1]]) are removed from the stream before the user sees them.
      const tags = new MediaTagFilter();
      const emit = (text: string) => {
        if (!text) return;
        reply += text;
        send('token', { t: text });
      };
      try {
        const it = this.ai
          .stream(context, { model, temperature: companion.temperature, topP: companion.topP, maxTokens: companion.maxTokens, signal: abort.signal })
          [Symbol.asyncIterator]();
        // The LLM request starts immediately; the first token is held back until the
        // simulated typing delay has passed (immersion, vision §3).
        const [, first] = await Promise.all([sleep(this.typingDelay()), it.next()]);
        for (let r = first; !r.done; r = await it.next()) {
          if (abort.signal.aborted) break;
          emit(tags.push(r.value));
        }
        emit(tags.end());
      } catch (e) {
        if (abort.signal.aborted) return; // client left: nothing saved or counted
        this.logger.warn(`LLM failed for companion ${companionId}: ${errorDetail(e)}`);
        send('error', errorPayload(e, 'AI_UNAVAILABLE'));
        return;
      }

      if (abort.signal.aborted) return;
      reply = reply.trim();
      // Only items from this reply's catalog can be attached: the model can't pick arbitrary media.
      const media: CompanionMedia | null = tags.codes.map((c) => catalog?.byCode.get(c)).find((m) => m !== undefined) ?? null;
      if (!reply && !media) {
        send('error', errorPayload(null, 'AI_UNAVAILABLE'));
        return;
      }

      try {
        const msg = await this.prisma.$transaction(async (tx) => {
          await tx.message.create({ data: { sessionId: session.id, role: 'USER', content: input.content, clientMessageId, replyToPostId: replyTo?.id, createdAt: receivedAt } });
          await tx.chatSession.update({ where: { id: session.id }, data: { unread: 0 } });
          await tx.user.updateMany({ where: { id: userId, pingAnswered: false }, data: { pingAnswered: true } });
          return tx.message.create({ data: { sessionId: session.id, role: 'COMPANION', content: reply, mediaId: media?.id ?? null, createdAt: new Date() } });
        });
        const view = toMessageView(msg, media ? (await this.chatMedia.views(userId, [media])).get(media.id)! : null);
        send('done', { message: view, allowance: await this.entitlements.messageAllowance(userId, premium) });
        // Long-term memory is part of Premium; free chats remember the latest messages only.
        if (premium) void this.maybeSummarize(session.id);
      } catch (e) {
        if (!(e instanceof AppError)) this.logger.error(`chat commit failed: ${errorDetail(e)}`);
        send('error', errorPayload(e, 'INTERNAL_ERROR'));
      }
    } finally {
      await this.locks.release(lockKey, lockToken).catch((e: unknown) => this.logger.error(`lock release failed: ${String(e)}`));
      if (res.headersSent && !res.writableEnded) res.end();
    }
  }

  private async buildContext(
    companion: Companion,
    session: { id: string; summary: string; summarizedUpTo: Date | null },
    content: string,
    catalog: MediaCatalog | null,
    replyTo: Post | null,
  ): Promise<ChatMessage[]> {
    const recent = await this.prisma.message.findMany({
      where: {
        sessionId: session.id,
        role: { in: ['USER', 'COMPANION'] },
        ...(session.summarizedUpTo ? { createdAt: { gt: session.summarizedUpTo } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: CONTEXT_MESSAGES,
      include: { media: { select: { type: true, caption: true } }, replyTo: true },
    });
    recent.reverse();

    let system = `${PLATFORM_GUARDRAILS}\n\n--- Your character ---\n${companion.systemPrompt}`;
    if (session.summary) system += `\n\n--- What you remember from earlier chats with this user ---\n${session.summary}`;
    const crisis = isCrisisMessage(content);
    if (crisis) system += `\n\n${CRISIS_INSTRUCTION}`;
    else if (catalog) system += `\n\n${catalog.instructions}`;

    const messages: ChatMessage[] = [{ role: 'system', content: system }];
    // The user saw the welcome message as the conversation opener.
    if (!session.summary && recent.length < CONTEXT_MESSAGES) messages.push({ role: 'assistant', content: companion.welcomeMessage });
    for (const m of recent) {
      // The model remembers what it already sent (it never sees the files themselves).
      const note = m.media ? ` [sent a ${m.media.type === 'VIDEO' ? 'video' : 'photo'}: ${m.media.caption || 'untitled'}]` : '';
      messages.push({ role: m.role === 'USER' ? 'user' : 'assistant', content: `${m.replyTo ? replyNote(m.replyTo) : ''}${m.content}${note}`.trim() });
    }
    messages.push({ role: 'user', content: `${replyTo ? replyNote(replyTo) : ''}${content}` });
    return messages;
  }

  /** Rolling memory: fold everything but the newest messages into a short summary. Never blocks a reply. */
  private async maybeSummarize(sessionId: string) {
    if (this.summarizing.has(sessionId)) return;
    this.summarizing.add(sessionId);
    try {
      const session = await this.prisma.chatSession.findUnique({ where: { id: sessionId }, include: { companion: { select: { name: true } } } });
      if (!session) return;
      const pending = await this.prisma.message.findMany({
        where: { sessionId, role: { in: ['USER', 'COMPANION'] }, ...(session.summarizedUpTo ? { createdAt: { gt: session.summarizedUpTo } } : {}) },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (pending.length <= SUMMARIZE_AFTER) return;
      const older = pending.slice(0, pending.length - CONTEXT_MESSAGES);
      const transcript = older.map((m) => `${m.role === 'USER' ? 'User' : session.companion.name}: ${m.content}`).join('\n');
      const summary = await this.ai.complete(
        [
          {
            role: 'system',
            content: `You maintain the long-term memory of ${session.companion.name}, an AI companion, about one user. Write a concise summary (max 200 words, bullet points) of facts about the user (name, city, job, likes, important events, feelings), running jokes, and relationship tone. Merge with the existing memory; drop trivia. Write in English.`,
          },
          { role: 'user', content: `Existing memory:\n${session.summary || '(none)'}\n\nNew conversation:\n${transcript}` },
        ],
        { model: await this.aiSettings.summaryModel(), temperature: 0.3, maxTokens: 400 },
      );
      if (!summary) return;
      await this.prisma.chatSession.update({ where: { id: sessionId }, data: { summary, summarizedUpTo: older[older.length - 1].createdAt } });
    } catch (e) {
      this.logger.warn(`summary failed for session ${sessionId}: ${errorDetail(e)}`);
    } finally {
      this.summarizing.delete(sessionId);
    }
  }

  private typingDelay(): number {
    const min = this.config.get('CHAT_TYPING_DELAY_MIN_MS', { infer: true });
    const max = Math.max(min, this.config.get('CHAT_TYPING_DELAY_MAX_MS', { infer: true }));
    return min + Math.random() * (max - min);
  }

  private async findCompanion(id: string) {
    const c = await this.prisma.companion.findFirst({ where: { id, isActive: true } });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    return c;
  }
}

/** Tells the companion which of their own posts the user is answering. */
function replyNote(p: Post) {
  const about = [p.description, p.caption && `caption: "${p.caption}"`].filter(Boolean).join('; ');
  return `[replying to your ${p.kind === 'STORY' ? 'story' : 'post'}${about ? ` (${about})` : ''}] `;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function errorDetail(e: unknown) {
  if (e && typeof e === 'object' && 'detail' in e) return String((e as { detail: unknown }).detail);
  return e instanceof Error ? e.message : String(e);
}

function errorPayload(e: unknown, fallback: 'AI_UNAVAILABLE' | 'INTERNAL_ERROR') {
  if (e instanceof AppError) {
    const body = e.getResponse() as { code: string; message: string };
    return { code: body.code, message: body.message };
  }
  return {
    code: fallback,
    message: fallback === 'AI_UNAVAILABLE' ? 'Couldn’t get a reply right now, so this message doesn’t count. Please try again.' : 'Something went wrong, so this message doesn’t count.',
  };
}
