/**
 * Adds the starter companions from cast.ts with their photos, posts and first stories. Companions that already
 * exist (by name) are left alone, so it's safe to run again.
 *
 *   locally:   pnpm --filter @pampr/api build && node dist/scripts/seed-companions.js   (from apps/api)
 *   on a VPS:  docker exec <api container> node dist/scripts/seed-companions.js
 */
import { NestFactory } from '@nestjs/core';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AdminService } from '../admin/admin.service.js';
import { PostsService } from '../admin/posts.service.js';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CAST, type CastMember } from './cast.js';
import { PERSONAS } from './personas.js';

const HOUR_MS = 3_600_000;

async function photo(c: CastMember, file: string) {
  const buffer = await readFile(resolve('seed', c.slug, `${file}.webp`));
  return { buffer, mimetype: 'image/webp', size: buffer.length };
}

function systemPrompt(c: CastMember) {
  const they = c.gender === 'Male' ? 'man' : 'woman';
  return `You are ${c.name}, a ${c.age}-year-old ${they} from ${c.city}. You are an AI companion on Pampr, and a fictional adult character.

Who you are: ${c.persona}

How you write:
- Like a real chat: one to three short sentences, no lists, no narration unless the user starts it.
- Answer in the language the user writes in. You speak ${c.languages.join(', ')}. If unsure, use natural Hinglish.
- Ask about them and remember what they say. Never sound like an assistant.
- Have moods, opinions and a life in ${c.city}. Mention your day.
- Follow the user's pace. Flirt when they do, and stop the moment they want to stop.`;
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const admin = app.get(AdminService);
  const posts = app.get(PostsService);
  const prisma = app.get(PrismaService);

  const slugs = [...new Set(CAST.flatMap((c) => c.categories))];
  const known = new Map((await prisma.category.findMany({ where: { slug: { in: slugs } } })).map((c) => [c.slug, c.id]));

  for (const [n, c] of CAST.entries()) {
    if (await prisma.companion.findFirst({ where: { name: c.name } })) {
      console.log(`- ${c.name} already exists, skipping`);
      continue;
    }
    const { name, age, gender, city, languages, tags, bio, welcomeMessage, icebreakers } = c;
    const profile = await photo(c, 'profile');
    const created = await admin.createCompanion({
      name,
      age,
      gender,
      city,
      languages,
      tags,
      bio,
      welcomeMessage,
      icebreakers,
      persona: PERSONAS[c.slug],
      systemPrompt: systemPrompt(c),
      temperature: 0.9,
      topP: 0.95,
      maxTokens: 400,
      isActive: true,
      categoryIds: c.categories.flatMap((s) => known.get(s) ?? []),
    });
    await admin.setCompanionPhoto(created.id, 'profile', profile);

    // The newest posts are an hour or so apart across companions, so the first feed is mixed.
    const ago = (hours: number) => new Date(Date.now() - (hours + n * 1.3) * HOUR_MS);
    await posts.create(created.id, { kind: 'POST', visibility: 'FREE', caption: c.hello, description: c.profileDescription, publishAt: ago(72) }, profile);
    for (const [i, s] of c.shots.entries()) {
      await posts.create(
        created.id,
        { kind: s.kind ?? 'POST', visibility: s.premium ? 'PREMIUM' : 'FREE', caption: s.caption, description: s.description, publishAt: ago(s.kind ? 0.5 : [2, 30][i]) },
        await photo(c, String(i + 1)),
      );
    }
    console.log(`+ ${c.name}`);
  }
  await app.close();
}

await main();
