import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { z } from 'zod';
import { AiService, type ChatMessage } from '../ai/ai.service.js';
import { AppError, BusyError, InsufficientCreditsError } from '../common/errors.js';
import type { Env } from '../config/env.js';
import { toCompanionProfile } from '../content/dto.js';
import type { Companion, Message } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LockService } from '../redis/lock.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { CRISIS_INSTRUCTION, isCrisisMessage, PLATFORM_GUARDRAILS } from './safety.js';
import type { sendMessageSchema } from './schemas.js';

/** Messages sent to the LLM verbatim; older ones live in the rolling summary. */
const CONTEXT_MESSAGES = 20;
/** Summarize once this many messages have piled up since the last summary. */
const SUMMARIZE_AFTER = 40;
const HISTORY_PAGE = 50;
/** One message in flight per user; generous so a slow model never loses the lock mid-stream. */
const LOCK_TTL_MS = 120_000;

export function toMessageView(m: Message) {
  return { id: m.id, role: m.role, content: m.content, createdAt: m.createdAt };
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly summarizing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly wallet: WalletService,
    private readonly locks: LockService,
    private readonly subs: SubscriptionsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async getChat(userId: string, companionId: string) {
    const companion = await this.findCompanion(companionId);
    const session = await this.prisma.chatSession.findUnique({ where: { userId_companionId: { userId, companionId } } });
    const rows = session
      ? await this.prisma.message.findMany({
          where: { sessionId: session.id, role: { in: ['USER', 'COMPANION'] } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: HISTORY_PAGE,
        })
      : [];
    return {
      companion: toCompanionProfile(companion),
      messages: rows.reverse().map(toMessageView),
      balance: await this.wallet.getBalance(userId),
    };
  }

  /**
   * Streams one companion reply over SSE and charges ONLY after a complete reply.
   *
   * Everything that can fail cheaply (validation, lock, balance) throws BEFORE the
   * stream starts, so clients get a normal JSON error (402 opens the purchase modal).
   * After that, failures arrive as `event: error` and nothing is saved or charged.
   */
  async sendMessage(userId: string, companionId: string, input: z.infer<typeof sendMessageSchema>, res: Response) {
    this.ai.assertConfigured();
    const companion = await this.findCompanion(companionId);
    const receivedAt = new Date();
    const idempotencyKey = `chat:${userId}:${input.clientMessageId}`;

    const lockKey = `chat:${userId}`;
    const lockToken = await this.locks.acquire(lockKey, LOCK_TTL_MS);
    if (!lockToken) throw new BusyError('Wait for the current reply to finish.');

    try {
      if (await this.prisma.creditLedger.findUnique({ where: { idempotencyKey } })) {
        throw new AppError('DUPLICATE_MESSAGE', 'This message was already sent.', HttpStatus.CONFLICT);
      }
      // Premium: unlimited text messages, so no balance check and no debit.
      const premium = await this.subs.isPremium(userId);
      if (!premium) {
        const balance = await this.wallet.getBalance(userId);
        if (balance < companion.messageCost) throw new InsufficientCreditsError(companion.messageCost, balance);
      }

      const session = await this.prisma.chatSession.upsert({
        where: { userId_companionId: { userId, companionId } },
        create: { userId, companionId },
        update: {},
      });
      const context = await this.buildContext(companion, session, input.content);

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
      try {
        const it = this.ai
          .stream(context, { temperature: companion.temperature, topP: companion.topP, maxTokens: companion.maxTokens, signal: abort.signal })
          [Symbol.asyncIterator]();
        // The LLM request starts immediately; the first token is held back until the
        // simulated typing delay has passed (immersion, vision §3).
        const [, first] = await Promise.all([sleep(this.typingDelay()), it.next()]);
        for (let r = first; !r.done; r = await it.next()) {
          if (abort.signal.aborted) break;
          reply += r.value;
          send('token', { t: r.value });
        }
      } catch (e) {
        if (abort.signal.aborted) return; // client left: no charge, nothing saved
        this.logger.warn(`LLM failed for companion ${companionId}: ${errorDetail(e)}`);
        send('error', errorPayload(e, 'AI_UNAVAILABLE'));
        return;
      }

      if (abort.signal.aborted) return;
      reply = reply.trim();
      if (!reply) {
        send('error', errorPayload(null, 'AI_UNAVAILABLE'));
        return;
      }

      try {
        const result = await this.prisma.$transaction(async (tx) => {
          await tx.message.create({ data: { sessionId: session.id, role: 'USER', content: input.content, createdAt: receivedAt } });
          const msg = await tx.message.create({ data: { sessionId: session.id, role: 'COMPANION', content: reply, createdAt: new Date() } });
          if (premium) {
            const { creditBalance } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { creditBalance: true } });
            return { message: toMessageView(msg), balance: creditBalance, charged: 0 };
          }
          const debit = await this.wallet.debit(
            { userId, amount: companion.messageCost, type: 'MESSAGE_SPEND', idempotencyKey, refType: 'message', refId: msg.id },
            tx,
          );
          return { message: toMessageView(msg), balance: debit.balance, charged: companion.messageCost };
        });
        send('done', result);
        void this.maybeSummarize(session.id);
      } catch (e) {
        if (!(e instanceof AppError)) this.logger.error(`chat commit failed: ${errorDetail(e)}`);
        send('error', errorPayload(e, 'INTERNAL_ERROR'));
      }
    } finally {
      await this.locks.release(lockKey, lockToken).catch((e: unknown) => this.logger.error(`lock release failed: ${String(e)}`));
      if (res.headersSent && !res.writableEnded) res.end();
    }
  }

  private async buildContext(companion: Companion, session: { id: string; summary: string; summarizedUpTo: Date | null }, content: string): Promise<ChatMessage[]> {
    const recent = await this.prisma.message.findMany({
      where: {
        sessionId: session.id,
        role: { in: ['USER', 'COMPANION'] },
        ...(session.summarizedUpTo ? { createdAt: { gt: session.summarizedUpTo } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: CONTEXT_MESSAGES,
    });
    recent.reverse();

    let system = `${PLATFORM_GUARDRAILS}\n\n--- Your character ---\n${companion.systemPrompt}`;
    if (session.summary) system += `\n\n--- What you remember from earlier chats with this user ---\n${session.summary}`;
    if (isCrisisMessage(content)) system += `\n\n${CRISIS_INSTRUCTION}`;

    const messages: ChatMessage[] = [{ role: 'system', content: system }];
    // The user saw the welcome message as the conversation opener.
    if (!session.summary && recent.length < CONTEXT_MESSAGES) messages.push({ role: 'assistant', content: companion.welcomeMessage });
    for (const m of recent) messages.push({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content });
    messages.push({ role: 'user', content });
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
        { model: this.ai.summaryModel, temperature: 0.3, maxTokens: 400 },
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
    message: fallback === 'AI_UNAVAILABLE' ? 'Couldn’t get a reply right now. You were not charged. Please try again.' : 'Something went wrong. You were not charged.',
  };
}
