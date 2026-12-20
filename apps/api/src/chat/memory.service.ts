import { Injectable, Logger } from '@nestjs/common';
import { AiCostsService, type CostOwner } from '../ai/ai-costs.service.js';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService } from '../ai/ai.service.js';
import type { ChatSession } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Messages the model reads word for word. Premium reads everything since the last summary, so nothing falls in between. */
export const FREE_CONTEXT = 20;
export const PREMIUM_CONTEXT = 40;
/** Summarize once this many messages have piled up since the last summary… */
const SUMMARIZE_AFTER = 30;
/** …but leave the newest ones as they are. */
const KEEP = 14;
/** Look for basics again after this many messages from the user. */
const BASICS_AFTER = 8;

type Memory = Pick<ChatSession, 'summary' | 'basics'>;

/** What a companion knows about a user: everything with Premium, the basics without. */
export const memoryFor = (s: Memory, premium: boolean) => (premium && s.summary ? s.summary : s.basics);

/** Writes the memory of a chat in the background. It never blocks a reply, and a failure only means trying again later. */
@Injectable()
export class MemoryService {
  private readonly logger = new Logger(MemoryService.name);
  private readonly running = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly aiSettings: AiSettingsService,
    private readonly costs: AiCostsService,
  ) {}

  async update(sessionId: string, premium: boolean) {
    if (this.running.has(sessionId)) return;
    this.running.add(sessionId);
    try {
      await (premium ? this.summarize(sessionId) : this.learnBasics(sessionId));
    } catch (e) {
      this.logger.warn(`memory failed for session ${sessionId}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.running.delete(sessionId);
    }
  }

  private async summarize(id: string) {
    const session = await this.prisma.chatSession.findUnique({ where: { id }, include: { companion: { select: { name: true } } } });
    if (!session) return;
    const pending = await this.prisma.message.findMany({
      where: { sessionId: id, role: { in: ['USER', 'COMPANION'] }, ...(session.summarizedUpTo ? { createdAt: { gt: session.summarizedUpTo } } : {}) },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (pending.length <= SUMMARIZE_AFTER) return;
    const older = pending.slice(0, pending.length - KEEP);
    const { name } = session.companion;
    const summary = await this.ask(
      { kind: 'MEMORY', paidBy: 'PREMIUM', userId: session.userId, companionId: session.companionId },
      `You maintain the long-term memory of ${name}, an AI companion, about one user. Write a concise summary (max 200 words, bullet points) of facts about the user (name, city, job, likes, people in their life, important dates, feelings), things to ask about next time, running jokes, and how the two of them talk to each other. Merge with the existing memory; drop trivia. Write in English.`,
      session.summary || session.basics,
      older.map((m) => `${m.role === 'USER' ? 'User' : name}: ${m.content}`).join('\n'),
      400,
    );
    if (summary) await this.prisma.chatSession.update({ where: { id }, data: { summary, summarizedUpTo: older[older.length - 1].createdAt } });
  }

  private async learnBasics(id: string) {
    const session = await this.prisma.chatSession.findUnique({ where: { id } });
    if (!session) return;
    const pending = await this.prisma.message.findMany({
      where: { sessionId: id, role: 'USER', ...(session.basicsUpTo ? { createdAt: { gt: session.basicsUpTo } } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 60,
    });
    if (pending.length < BASICS_AFTER) return;
    const upTo = pending[0].createdAt;
    const basics = await this.ask(
      { kind: 'MEMORY', paidBy: 'FREE', userId: session.userId, companionId: session.companionId },
      'From a user’s chat messages, note only what they said about themselves: name, city, job or studies, and the language they like to chat in. One short line each, max 40 words in total, in English. Leave out anything they didn’t say. If there is nothing, answer "none".',
      session.basics,
      pending
        .reverse()
        .map((m) => m.content)
        .join('\n'),
      120,
    );
    const found = /^\W*none\W*$/i.test(basics) ? session.basics : basics;
    await this.prisma.chatSession.update({ where: { id }, data: { basics: found, basicsUpTo: upTo } });
  }

  private async ask(owner: CostOwner, system: string, known: string, messages: string, maxTokens: number) {
    const meter = this.costs.meter(owner);
    const call = this.ai.complete(
      [
        { role: 'system', content: system },
        { role: 'user', content: `Existing memory:\n${known || '(none)'}\n\nNew messages:\n${messages}` },
      ],
      { model: await this.aiSettings.summaryModel(), temperature: 0.3, maxTokens, onUsage: meter.add },
    );
    return call.finally(meter.save);
  }
}
