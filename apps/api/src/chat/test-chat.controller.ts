import type { TestChatReply } from '@pampr/contracts';
import { Body, Controller, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { AiCostsService } from '../ai/ai-costs.service.js';
import { AiSettingsService } from '../ai/ai-settings.service.js';
import { AiService } from '../ai/ai.service.js';
import { Roles } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import type { CompanionMedia } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { countWords } from './director.js';
import { personaSchema } from './persona.js';
import { ReplyService } from './reply.service.js';

const TURNS = 40;
/** How many messages each stage of closeness pretends were sent. */
const SENT = { NEW: 0, FAMILIAR: 15, CLOSE: 80, ATTACHED: 300 } as const;

const testChatSchema = z.object({
  content: z.string().trim().min(1).max(1_000),
  history: z
    .array(z.object({ mine: z.boolean(), content: z.string().max(4_000), mediaId: z.string().uuid().nullish() }))
    .max(TURNS)
    .default([]),
  closeness: z.enum(['NEW', 'FAMILIAR', 'CLOSE', 'ATTACHED']).default('NEW'),
  /** An edited personality that isn't saved yet. */
  persona: personaSchema.optional(),
  model: z.string().trim().max(200).optional(),
});

/** Talk to a companion from Admin with the same engine people get. Nothing is saved, and no limits apply. */
@Roles('ADMIN')
@Controller('admin')
export class TestChatController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly aiSettings: AiSettingsService,
    private readonly costs: AiCostsService,
    private readonly replies: ReplyService,
    private readonly storage: StorageService,
  ) {}

  @Post('companions/:id/test-chat')
  @HttpCode(200)
  async reply(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() body: unknown): Promise<TestChatReply> {
    const input = parseInput(testChatSchema, body);
    this.ai.assertConfigured();
    const saved = await this.prisma.companion.findUnique({ where: { id } });
    if (!saved) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    const companion = { ...saved, persona: input.persona ? { ...input.persona } : saved.persona, llmModel: input.model || saved.llmModel };

    const ids = input.history.flatMap((t) => t.mediaId ?? []);
    const sent = new Map<string, CompanionMedia>((await this.prisma.companionMedia.findMany({ where: { id: { in: ids }, companionId: id } })).map((m) => [m.id, m]));
    const lastSent = input.history.findLastIndex((t) => t.mediaId);
    const prepared = await this.replies.prepare({
      companion,
      content: input.content,
      history: input.history.map((t) => ({ mine: t.mine, content: t.content, media: t.mediaId ? sent.get(t.mediaId) : null })),
      fromStart: input.history.length < TURNS,
      memory: '',
      messagesSent: Math.max(SENT[input.closeness], input.history.filter((t) => t.mine).length),
      sentMediaIds: [...sent.keys()],
      repliesSinceMedia: input.history.slice(lastSent + 1).filter((t) => !t.mine).length,
    });

    const started = Date.now();
    const meter = this.costs.meter({ kind: 'TEST', paidBy: 'ADMIN', companionId: id });
    const it = this.replies.write(companion, prepared, undefined, meter.add);
    const read = async () => {
      let r = await it.next();
      while (!r.done) r = await it.next();
      return r.value;
    };
    const { text, media } = await read().finally(meter.save);
    return {
      reply: text,
      media: media && { id: media.id, type: media.type, caption: media.caption, url: media.privatePath ? await this.storage.signedUrl(media.privatePath, 15 * 60) : media.publicUrl },
      mood: prepared.mood,
      photo: prepared.media.photo === 'OFFERED' && media ? 'SENT' : prepared.media.photo,
      words: countWords(text),
      ms: Date.now() - started,
      model: (await this.aiSettings.replyModels(companion, prepared.mood === 'CRISIS'))[0] ?? this.ai.envModel ?? null,
    };
  }
}
