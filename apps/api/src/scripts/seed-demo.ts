/**
 * Seeds 3 PLACEHOLDER companions with generated placeholder images so the GUI can be
 * tested end to end. Idempotent: companions that already exist (by name) are skipped.
 *
 *   pnpm --filter @pampr/api build && node dist/scripts/seed-demo.js
 *
 * Real content replaces this later through the Admin panel.
 */
import { NestFactory } from '@nestjs/core';
import sharp from 'sharp';
import { AdminService } from '../admin/admin.service.js';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

type Vis = 'FREE' | 'SOFT_LOCKED' | 'HARD_LOCKED';

const COMPANIONS = [
  {
    name: 'Aanya',
    age: 24,
    gender: 'Female',
    city: 'Mumbai',
    languages: ['Hinglish', 'Hindi', 'English'],
    tags: ['Bollywood', 'Foodie', 'Night owl'],
    bio: 'Marine Drive sunsets, vada pav at 2am, and way too many Bollywood references. Tell me about your day?',
    welcomeMessage: 'Heyy! Finally you showed up 😄 Main Aanya. Aaj ka din kaisa tha?',
    icebreakers: ['Best street food in your city?', 'Favourite Bollywood movie?', 'Night owl ya early bird?'],
    colors: ['#ff6a88', '#ff99ac', '#fcb69f'],
  },
  {
    name: 'Meera',
    age: 26,
    gender: 'Female',
    city: 'Bengaluru',
    languages: ['English', 'Kannada', 'Hindi'],
    tags: ['Techie', 'Yoga', 'Filter coffee'],
    bio: 'Product designer by day, yoga and filter coffee by morning. Big on deep talks and bad puns.',
    welcomeMessage: 'Hi there ☕ I’m Meera. Coffee or chai person? Choose wisely.',
    icebreakers: ['Coffee or chai?', 'What are you building these days?', 'Weekend plans?'],
    colors: ['#43cea2', '#185a9d', '#89f7fe'],
  },
  {
    name: 'Riya',
    age: 23,
    gender: 'Female',
    city: 'Delhi',
    languages: ['Hindi', 'Punjabi', 'English'],
    tags: ['Fashion', 'Travel', 'Banter'],
    bio: 'Delhi girl with a passport full of dreams. Sarojini finds, mountain trips, and endless banter.',
    welcomeMessage: 'Oye hoye, look who’s here 😏 Main Riya. Batao, last trip kahan gaye the?',
    icebreakers: ['Mountains or beaches?', 'Your best shopping find?', 'Tell me a fun fact about you'],
    colors: ['#f7971e', '#ffd200', '#ee0979'],
  },
];

// 30% free / 70% locked, mix of soft and hard
const POSTS: Array<{ v: Vis; price: number; caption: string }> = [
  { v: 'FREE', price: 0, caption: 'Hello from my favourite spot ✨' },
  { v: 'SOFT_LOCKED', price: 15, caption: 'Golden hour hits different' },
  { v: 'FREE', price: 0, caption: 'Weekend mood' },
  { v: 'SOFT_LOCKED', price: 20, caption: 'Guess where I am?' },
  { v: 'HARD_LOCKED', price: 50, caption: 'Just for you 💌' },
  { v: 'SOFT_LOCKED', price: 15, caption: 'New look, thoughts?' },
  { v: 'FREE', price: 0, caption: 'Chai break' },
  { v: 'HARD_LOCKED', price: 75, caption: 'Behind the scenes' },
  { v: 'SOFT_LOCKED', price: 25, caption: 'Late night vibes' },
  { v: 'HARD_LOCKED', price: 100, caption: 'Exclusive ✨' },
];

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

async function placeholder(w: number, h: number, colors: string[], title: string, subtitle: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${colors[0]}"/><stop offset="0.55" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[2]}"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${w * 0.78}" cy="${h * 0.22}" r="${Math.min(w, h) * 0.18}" fill="#ffffff" fill-opacity="0.18"/>
    <circle cx="${w * 0.2}" cy="${h * 0.8}" r="${Math.min(w, h) * 0.28}" fill="#000000" fill-opacity="0.08"/>
    <text x="50%" y="48%" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(Math.min(w, h) / 7)}" font-weight="700" fill="#ffffff">${esc(title)}</text>
    <text x="50%" y="60%" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(Math.min(w, h) / 18)}" fill="#ffffff" fill-opacity="0.9">${esc(subtitle)}</text>
  </svg>`;
  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();
  return { buffer, mimetype: 'image/png', size: buffer.length };
}

function systemPrompt(c: (typeof COMPANIONS)[number]) {
  return [
    `You are ${c.name}, a ${c.age}-year-old from ${c.city}. You are an adult AI companion on Pampr.`,
    `Languages: ${c.languages.join(', ')}. Reply in the language the user uses; default to natural Hinglish if unsure.`,
    `Personality: ${c.tags.join(', ')}. ${c.bio}`,
    'Stay in character. Keep replies short (1-3 sentences), warm and playful, and ask follow-up questions.',
    'Never claim to be human if sincerely asked. If the user mentions self-harm or a crisis, respond with care and suggest reaching out to someone they trust or a helpline.',
    '[PLACEHOLDER PROMPT — replace with the full character prompt via the Admin panel.]',
  ].join('\n');
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  const admin = app.get(AdminService);
  const prisma = app.get(PrismaService);

  for (const c of COMPANIONS) {
    if (await prisma.companion.findFirst({ where: { name: c.name } })) {
      console.log(`- ${c.name} already exists, skipping`);
      continue;
    }
    const { colors, ...data } = c;
    const created = await admin.createCompanion({ ...data, systemPrompt: systemPrompt(c), messageCost: 1, temperature: 0.9, topP: 0.95, maxTokens: 400, isActive: true });
    await admin.setCompanionPhoto(created.id, 'profile', await placeholder(512, 512, colors, c.name, c.city));
    await admin.setCompanionPhoto(created.id, 'cover', await placeholder(1500, 500, [colors[2], colors[1], colors[0]], c.name, c.tags.join(' · ')));
    // Upload oldest first so the feed (newest first) starts with post #1
    for (let i = POSTS.length - 1; i >= 0; i--) {
      const p = POSTS[i];
      const shuffled = i % 2 ? colors : [colors[1], colors[2], colors[0]];
      await admin.createPost(created.id, { caption: p.caption, visibility: p.v, unlockPrice: p.price }, await placeholder(1080, 1350, shuffled, `${c.name} #${i + 1}`, p.v.replace('_', ' ').toLowerCase()));
    }
    console.log(`+ ${c.name}: profile, cover and ${POSTS.length} posts`);
  }
  await app.close();
}

await main();
