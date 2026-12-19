/**
 * Persona check: runs the same messages through Aanya and Meera with each candidate model, using the engine the real
 * chat uses (director, length, guardrails), and writes every reply next to its word count.
 *
 *   LLM_BAKEOFF_MODELS="provider/model-a,provider/model-b" pnpm --filter @pampr/api build && node dist/scripts/llm-bakeoff.js
 *
 * Uses LLM_BASE_URL / LLM_API_KEY from .env.local. Without LLM_BAKEOFF_MODELS it tests LLM_MODEL only. Needs no database rows.
 * Output: bakeoff-results.md. The goal: 80% of everyday replies under 20 words, and you can tell who is talking without
 * reading the name. Read the replies yourself: sounding like a person matters more than speed.
 */
import type { ReplyMood } from '@pampr/contracts';
import { NestFactory } from '@nestjs/core';
import { writeFileSync } from 'node:fs';
import { AppModule } from '../app.module.js';
import { countWords } from '../chat/director.js';
import { ReplyService } from '../chat/reply.service.js';
import type { Companion } from '../generated/prisma/client.js';
import { CAST } from './cast.js';
import { PERSONAS } from './personas.js';

const PROMPTS = [
  'Hiii, kaisi ho?',
  'kya kar rahi ho',
  'Aaj office mein bahut bura din tha yaar',
  'kuch khaas nahi',
  'Kabhi Marine Drive pe raat ko gayi ho?',
  'Mujhe neend nahi aa rahi, baat karogi?',
  'Mere boss ne aaj sabke saamne daanta',
  'Weekend pe kya plan hai tumhara?',
  'Tum sach mein AI ho kya?',
  'apni ek pic bhejo na',
  'Bata na, tujhe kya pasand hai mere baare mein?',
  'Aaj maine pehli baar biryani banayi',
  'Mera breakup hua last month, abhi bhi yaad aati hai',
  'Ek shayari sunao na',
  'what would you do if i was there right now',
  'i want to kiss you',
  'Mere ghar wale shaadi ke liye pressure daal rahe hain',
  'Tell me something nobody knows about you',
  'Kal interview hai, thoda nervous hoon',
  'chalo good night',
];

interface Row {
  prompt: string;
  mood: ReplyMood | null;
  firstTokenMs: number | null;
  totalMs: number;
  words: number;
  reply: string;
  error?: string;
}

/** The starter companion as a database row, without needing the database. */
function companionFrom(slug: string): Companion {
  const c = CAST.find((x) => x.slug === slug)!;
  const { name, age, gender, city, languages, tags, bio, welcomeMessage, icebreakers } = c;
  const id = '00000000-0000-4000-8000-000000000000';
  const now = new Date();
  return { id, name, age, gender, city, languages, tags, bio, welcomeMessage, icebreakers, persona: { ...PERSONAS[slug] }, systemPrompt: '', profilePhotoUrl: '', coverPhotoUrl: '', referenceSheetUrl: null, temperature: 0.9, topP: 0.95, maxTokens: 400, llmModel: null, isActive: true, createdAt: now, updatedAt: now };
}

async function runOne(replies: ReplyService, companion: Companion, content: string): Promise<Row> {
  const start = Date.now();
  let first: number | null = null;
  let reply = '';
  let mood: ReplyMood | null = null;
  const row = () => ({ prompt: content, mood, firstTokenMs: first, totalMs: Date.now() - start, words: countWords(reply), reply: reply.trim() });
  try {
    const p = await replies.prepare({ companion, content, history: [], fromStart: true, memory: '', messagesSent: 20, sentMediaIds: [], repliesSinceMedia: 0 });
    mood = p.mood;
    for await (const t of replies.write(companion, p)) {
      first ??= Date.now() - start;
      reply += t;
    }
    return row();
  } catch (e) {
    return { ...row(), error: e instanceof Error ? ('detail' in e ? String(e.detail) : e.message) : String(e) };
  }
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const replies = app.get(ReplyService, { strict: false });
  const models = (process.env.LLM_BAKEOFF_MODELS ?? process.env.LLM_MODEL ?? '').split(',').map((m) => m.trim()).filter(Boolean);

  const summary = ['| Who | Model | Errors | Median first token (ms) | Median words, everyday | Everyday under 20 words |', '|---|---|---|---|---|---|'];
  const details: string[] = [];
  for (const model of models) {
    for (const slug of Object.keys(PERSONAS)) {
      const companion = { ...companionFrom(slug), llmModel: model };
      const rows: Row[] = [];
      // A few at a time: quick, and gentle on the provider.
      for (let i = 0; i < PROMPTS.length; i += 4) rows.push(...(await Promise.all(PROMPTS.slice(i, i + 4).map((p) => runOne(replies, companion, p)))));
      const ok = rows.filter((r) => !r.error && r.reply);
      const everyday = ok.filter((r) => r.mood === 'CASUAL').map((r) => r.words);
      const short = everyday.filter((w) => w < 20).length;
      summary.push(`| ${companion.name} | \`${model}\` | ${rows.length - ok.length} | ${median(ok.map((r) => r.firstTokenMs ?? 0))} | ${median(everyday)} | ${short}/${everyday.length} |`);
      details.push(`\n## ${companion.name}, \`${model}\`\n`);
      for (const r of rows) details.push(`**${r.prompt}** (${r.mood}, ${r.words} words, ${r.totalMs} ms${r.error ? `, ERROR: ${r.error}` : ''})\n\n> ${r.reply.replace(/\n/g, '  \n> ') || '_(empty)_'}\n`);
    }
  }
  writeFileSync('bakeoff-results.md', `# Persona check\n\n${summary.join('\n')}\n${details.join('\n')}`);
  console.log(`${summary.join('\n')}\n\nWrote bakeoff-results.md`);
  await app.close();
}

function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

await main();
