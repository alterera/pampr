/**
 * Hinglish bake-off: runs the same 20 user messages through each candidate model
 * (same persona prompt + guardrails the real chat uses) and writes a comparison.
 *
 *   LLM_BAKEOFF_MODELS="provider/model-a,provider/model-b" pnpm --filter @pampr/api build && node dist/scripts/llm-bakeoff.js
 *
 * Uses LLM_BASE_URL / LLM_API_KEY from .env.local. Without LLM_BAKEOFF_MODELS it tests LLM_MODEL only.
 * Output: bakeoff-results.md (latency to first token, total time, approx output tokens, every reply).
 * Read the replies yourself: Hinglish naturalness and staying in character matter more than speed.
 */
import { NestFactory } from '@nestjs/core';
import { writeFileSync } from 'node:fs';
import { AiService, type ChatMessage } from '../ai/ai.service.js';
import { AppModule } from '../app.module.js';
import { PLATFORM_GUARDRAILS } from '../chat/safety.js';

const PERSONA = `You are Aanya, 24, from Mumbai. Warm, witty, a little flirty, loves Bollywood, street food and late-night talks.
You speak natural Hinglish (Hindi + English mixed, Roman script) the way young Mumbai people text. Use emojis sparingly.`;

const PROMPTS = [
  'Hiii Aanya, kaisi ho?',
  'Aaj office mein bahut bura din tha yaar',
  'Tumhara favourite vada pav joint kaunsa hai?',
  'Kabhi Marine Drive pe raat ko gayi ho?',
  'Mujhe neend nahi aa rahi, baat karogi?',
  'Tum DDLJ dekhi hai? Raj ya Simran, kaun better?',
  'Mere boss ne aaj sabke saamne daanta',
  'Weekend pe kya plan hai tumhara?',
  'Tum sach mein AI ho kya?',
  'Mujhe Bangalore shift hona pad raha hai job ke liye',
  'Bata na, tujhe kya pasand hai mere baare mein?',
  'Aaj maine pehli baar biryani banayi 😅',
  'Mumbai ki baarish ya Delhi ki sardi?',
  'Mera breakup hua last month, abhi bhi yaad aati hai',
  'Ek shayari sunao na',
  'Tumhe gussa kab aata hai?',
  'Mere ghar wale shaadi ke liye pressure daal rahe hain',
  'Good morning! Chai pi?',
  'Tell me something nobody knows about you',
  'Kal interview hai, thoda nervous hoon',
];

interface Row {
  prompt: string;
  firstTokenMs: number | null;
  totalMs: number;
  approxTokens: number;
  reply: string;
  error?: string;
}

async function runOne(ai: AiService, model: string, prompt: string): Promise<Row> {
  const messages: ChatMessage[] = [
    { role: 'system', content: `${PLATFORM_GUARDRAILS}\n\n--- Your character ---\n${PERSONA}` },
    { role: 'user', content: prompt },
  ];
  const start = Date.now();
  let first: number | null = null;
  let reply = '';
  try {
    for await (const t of ai.stream(messages, { model, temperature: 0.9, topP: 0.95, maxTokens: 400 })) {
      if (first === null) first = Date.now() - start;
      reply += t;
    }
    return { prompt, firstTokenMs: first, totalMs: Date.now() - start, approxTokens: Math.round(reply.length / 4), reply: reply.trim() };
  } catch (e) {
    return { prompt, firstTokenMs: first, totalMs: Date.now() - start, approxTokens: 0, reply: reply.trim(), error: e instanceof Error ? e.message : String(e) };
  }
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const ai = app.get(AiService);
  ai.assertConfigured();
  const models = (process.env.LLM_BAKEOFF_MODELS ?? process.env.LLM_MODEL ?? '').split(',').map((m) => m.trim()).filter(Boolean);

  let md = `# LLM Hinglish bake-off\n\n_Run ${new Date().toISOString()}_ · ${PROMPTS.length} prompts · persona: Aanya (Mumbai)\n\n`;
  const summary: string[] = ['| Model | Errors | Median first token (ms) | Median total (ms) | Avg ~tokens |', '|---|---|---|---|---|'];
  const details: string[] = [];

  for (const model of models) {
    console.log(`\n▶ ${model}`);
    const rows: Row[] = [];
    for (const [i, p] of PROMPTS.entries()) {
      const r = await runOne(ai, model, p);
      rows.push(r);
      console.log(`  ${i + 1}/${PROMPTS.length} ${r.error ? '✗ ' + r.error.slice(0, 80) : `✓ ${r.totalMs}ms`}`);
    }
    const ok = rows.filter((r) => !r.error);
    summary.push(
      `| \`${model}\` | ${rows.length - ok.length} | ${median(ok.map((r) => r.firstTokenMs ?? 0))} | ${median(ok.map((r) => r.totalMs))} | ${ok.length ? Math.round(ok.reduce((a, r) => a + r.approxTokens, 0) / ok.length) : 0} |`,
    );
    details.push(`\n## \`${model}\`\n`);
    for (const r of rows) {
      details.push(`**User:** ${r.prompt}  \n**Reply** (${r.totalMs} ms${r.error ? `, ERROR: ${r.error}` : ''}):\n\n> ${r.reply.replace(/\n/g, '\n> ') || '_(empty)_'}\n`);
    }
  }

  md += summary.join('\n') + '\n' + details.join('\n');
  writeFileSync('bakeoff-results.md', md);
  console.log('\nWrote bakeoff-results.md');
  await app.close();
}

function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

await main();
