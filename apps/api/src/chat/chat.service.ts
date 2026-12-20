import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { z } from 'zod';
import { AiCostsService, type CostMeter } from '../ai/ai-costs.service.js';
import { AiService } from '../ai/ai.service.js';
import { AppError, BusyError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { toCompanionProfile } from '../content/dto.js';
import type { ChatSession, Companion, CompanionMedia, Message, Post } from '../generated/prisma/client.js';
import type { toChatMediaView } from '../media/media.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LockService } from '../redis/lock.service.js';
import { EntitlementsService } from '../subscriptions/entitlements.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { ChatMediaService } from './chat-media.service.js';
import { FREE_CONTEXT, memoryFor, MemoryService, PREMIUM_CONTEXT } from './memory.service.js';
import { ReplyService, type ReplyInput } from './reply.service.js';
import type { sendMessageSchema } from './schemas.js';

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

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly locks: LockService,
    private readonly subs: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
    private readonly config: ConfigService<Env, true>,
    private readonly replies: ReplyService,
    private readonly memory: MemoryService,
    private readonly chatMedia: ChatMediaService,
    private readonly costs: AiCostsService,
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
    let writing: ReturnType<ReplyService['write']> | undefined;
    let meter: CostMeter | undefined;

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
      const prepared = await this.replies.prepare(await this.context(companion, session, input.content, premium, replyTo));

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
      const emit = (t: string) => t && send('token', { t });
      let reply: { text: string; media: CompanionMedia | null };
      meter = this.costs.meter({ kind: 'REPLY', paidBy: premium ? 'PREMIUM' : 'FREE', userId, companionId });
      const it = (writing = this.replies.write(companion, prepared, abort.signal, meter.add));
      try {
        // The LLM request starts immediately; the first token is held back until the
        // simulated typing delay has passed (immersion, vision §3).
        const [, first] = await Promise.all([sleep(this.typingDelay()), it.next()]);
        let r = first;
        while (!r.done) {
          if (abort.signal.aborted) return; // client left: nothing saved or counted
          emit(r.value);
          r = await it.next();
        }
        reply = r.value;
      } catch (e) {
        if (abort.signal.aborted) return;
        this.logger.warn(`LLM failed for companion ${companionId}: ${errorDetail(e)}`);
        send('error', errorPayload(e, 'AI_UNAVAILABLE'));
        return;
      }

      if (abort.signal.aborted) return;
      const { text, media } = reply;
      // A photo can go out without words.
      if (!text && !media) {
        send('error', errorPayload(null, 'AI_UNAVAILABLE'));
        return;
      }

      try {
        const msg = await this.prisma.$transaction(async (tx) => {
          await tx.message.create({ data: { sessionId: session.id, role: 'USER', content: input.content, clientMessageId, replyToPostId: replyTo?.id, createdAt: receivedAt } });
          await tx.chatSession.update({ where: { id: session.id }, data: { unread: 0 } });
          await tx.user.updateMany({ where: { id: userId, pingAnswered: false }, data: { pingAnswered: true } });
          return tx.message.create({ data: { sessionId: session.id, role: 'COMPANION', content: text, mediaId: media?.id ?? null, createdAt: new Date() } });
        });
        const view = toMessageView(msg, media ? (await this.chatMedia.views(userId, [media])).get(media.id)! : null);
        await meter.save(); // the allowance depends on it
        send('done', { message: view, allowance: await this.entitlements.messageAllowance(userId, premium) });
        // The full memory is part of Premium; free chats remember only the basics.
        void this.memory.update(session.id, premium);
      } catch (e) {
        if (!(e instanceof AppError)) this.logger.error(`chat commit failed: ${errorDetail(e)}`);
        send('error', errorPayload(e, 'INTERNAL_ERROR'));
      }
    } finally {
      // Closes the model's stream if they left halfway. What it wrote until then still costs money, so it is counted
      // before the next message may start.
      await writing?.return(undefined as never).catch(() => undefined);
      await meter?.save();
      await this.locks.release(lockKey, lockToken).catch((e: unknown) => this.logger.error(`lock release failed: ${String(e)}`));
      if (res.headersSent && !res.writableEnded) res.end();
    }
  }

  /** Everything the reply depends on: recent messages, memory, and what was sent before. */
  private async context(companion: Companion, session: ChatSession, content: string, premium: boolean, replyTo: Post | null): Promise<ReplyInput> {
    const sessionId = session.id;
    const take = premium ? PREMIUM_CONTEXT : FREE_CONTEXT;
    // With a summary in the prompt, only what came after it is read word for word.
    const since = premium && session.summary ? session.summarizedUpTo : null;
    const [recent, sent, messagesSent] = await Promise.all([
      this.prisma.message.findMany({
        where: { sessionId, role: { in: ['USER', 'COMPANION'] }, ...(since ? { createdAt: { gt: since } } : {}) },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take,
        include: { media: { select: { type: true, caption: true } }, replyTo: true },
      }),
      this.prisma.message.findMany({ where: { sessionId, mediaId: { not: null } }, select: { mediaId: true, createdAt: true }, orderBy: { createdAt: 'desc' } }),
      this.prisma.message.count({ where: { sessionId, role: 'USER' } }),
    ]);
    const lastSent = sent[0]?.createdAt;
    const repliesSinceMedia = await this.prisma.message.count({ where: { sessionId, role: 'COMPANION', ...(lastSent ? { createdAt: { gt: lastSent } } : {}) } });
    return {
      companion,
      content,
      history: recent.reverse().map((m) => ({ mine: m.role === 'USER', content: m.content, media: m.media, replyTo: m.replyTo })),
      fromStart: !since && recent.length < take,
      memory: memoryFor(session, premium),
      messagesSent,
      sentMediaIds: sent.map((m) => m.mediaId!),
      repliesSinceMedia,
      replyTo,
    };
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
