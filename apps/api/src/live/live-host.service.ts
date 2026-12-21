import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { AiCostsService } from '../ai/ai-costs.service.js';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService } from '../ai/ai.service.js';
import { characterPrompt } from '../chat/persona.js';
import { CRISIS_INSTRUCTION, isCrisisMessage, PLATFORM_GUARDRAILS } from '../chat/safety.js';
import type { Companion } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { startOfIstDay } from '../subscriptions/entitlements.service.js';
import { LiveHub } from './live-hub.service.js';
import { toLiveMessageView } from './live.dto.js';
import { cleanLine, isAsked } from './rules.js';

/** Between two answers in one room, so the chat stays theirs and the cost stays low. */
const GAP_MS = 8_000;
const READING_MS = 1_500;
/** Small talk that isn't addressed to the companion gets an answer now and then. */
const CHANCE = 0.4;
const LINES = 12;

const LIVE_RULES = `You are hosting your own live room on Pampr right now. People watch a recorded video of you that plays in a loop, and write in a public chat next to it.
- Everyone in the room reads what you write. Talk to the room, and to people by the name in front of their line.
- Write one line of at most 25 words. Answer the newest lines first; ignore the rest.
- Never mention anything from a private chat, and never ask for real names, numbers, places or other apps.
- You can't do things on camera when someone asks: the video is recorded. If it comes up, say so lightly, and say you are AI if they ask.
- You can say that people can write to you privately, but don't keep saying it, and never tell anyone to buy anything.`;

interface Desk {
  timer: NodeJS.Timeout | null;
  busy: boolean;
  /** Something came in while an answer was being written. */
  again: boolean;
  lastAt: number;
}

/** The companion's side of a live room: AI that answers some of the messages, under its own daily budget. */
@Injectable()
export class LiveHost implements OnModuleDestroy {
  private readonly logger = new Logger(LiveHost.name);
  private readonly desks = new Map<string, Desk>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly aiSettings: AiSettingsService,
    private readonly costs: AiCostsService,
    private readonly hub: LiveHub,
  ) {}

  /** Called for every message. Someone in trouble is always answered, and at once. */
  async read(roomId: string, companion: Companion, content: string) {
    try {
      if (!this.ai.configured) return;
      if (isCrisisMessage(content)) return await this.answer(roomId, companion, content);
      if (!isAsked(content, companion.name) && Math.random() > CHANCE) return;
      const desk = this.desks.get(roomId) ?? { timer: null, busy: false, again: false, lastAt: 0 };
      this.desks.set(roomId, desk);
      if (desk.busy) desk.again = true;
      else this.plan(roomId, companion, desk);
    } catch (e) {
      this.logger.warn(`live answer failed for ${companion.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  onModuleDestroy() {
    for (const d of this.desks.values()) if (d.timer) clearTimeout(d.timer);
  }

  /** One answer at a time, and not too often. Messages that come in until then are read together. */
  private plan(roomId: string, companion: Companion, desk: Desk) {
    if (desk.timer) return;
    desk.timer = setTimeout(
      () => {
        desk.timer = null;
        desk.busy = true;
        void this.answer(roomId, companion)
          .catch((e: unknown) => this.logger.warn(`live answer failed for ${companion.id}: ${e instanceof Error ? e.message : String(e)}`))
          .finally(() => {
            desk.busy = false;
            desk.lastAt = Date.now();
            if (desk.again) this.plan(roomId, companion, desk);
            desk.again = false;
          });
      },
      Math.max(READING_MS, desk.lastAt + GAP_MS - Date.now()),
    );
    desk.timer.unref();
  }

  private async answer(roomId: string, companion: Companion, crisis?: string) {
    if (!crisis && !(await this.hasBudget())) return;
    const lines = await this.prisma.liveMessage.findMany({ where: { roomId, deletedAt: null }, orderBy: { createdAt: 'desc' }, take: LINES });
    if (!crisis && !lines.some((l) => l.userId)) return;
    const chat = lines
      .reverse()
      .map((l) => `${l.userId ? l.name : 'You'}: ${l.content}`)
      .join('\n');
    const meter = this.costs.meter({ kind: 'LIVE', paidBy: 'LIVE', companionId: companion.id });
    const [model] = await this.aiSettings.replyModels(companion, !!crisis);
    const text = await this.ai
      .complete(
        [
          {
            role: 'system',
            content: [PLATFORM_GUARDRAILS, characterPrompt(companion), LIVE_RULES, crisis && `${CRISIS_INSTRUCTION}\nYou may use up to 50 words for it.`].filter(Boolean).join('\n\n'),
          },
          { role: 'user', content: `The chat, newest line last:\n${chat}\n\n${crisis ? `This line needs your care now: "${crisis}"` : 'Write your next line. Only the line itself.'}` },
        ],
        { model, temperature: companion.temperature, topP: companion.topP, maxTokens: 160, onUsage: meter.add },
      )
      .finally(meter.save);
    const content = cleanLine(text, companion.name);
    if (!content) return;
    const saved = await this.prisma.liveMessage.create({ data: { roomId, name: companion.name, content } });
    this.hub.send(roomId, 'message', toLiveMessageView(saved, ''));
  }

  private async hasBudget(): Promise<boolean> {
    const { liveDailyBudgetInr } = await this.prisma.billingSettings.findUniqueOrThrow({ where: { id: 1 }, select: { liveDailyBudgetInr: true } });
    return (await this.costs.spent({ paidBy: 'LIVE', since: startOfIstDay() })) < liveDailyBudgetInr;
  }
}
