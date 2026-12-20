/**
 * Adds the starter companions from cast.ts with their photos. Companions that already exist (by name) are left alone,
 * so it's safe to run again.
 *
 *   locally:   pnpm --filter @pampr/api build && node dist/scripts/seed-companions.js   (from apps/api)
 *   on a VPS:  docker exec <api container> node dist/scripts/seed-companions.js
 */
import { NestFactory } from '@nestjs/core';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AdminService } from '../admin/admin.service.js';
import { AppModule } from '../app.module.js';
import { MediaLibraryService } from '../media/media-library.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CAST, type CastMember } from './cast.js';
import { PERSONAS } from './personas.js';

async function photo(c: CastMember, file: string) {
  const buffer = await readFile(resolve('seed', c.slug, `${file}.webp`));
  return { buffer, mimetype: 'image/webp', size: buffer.length };
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const admin = app.get(AdminService);
const library = app.get(MediaLibraryService, { strict: false });
const prisma = app.get(PrismaService);

const slugs = [...new Set(CAST.flatMap((c) => c.categories))];
const known = new Map((await prisma.category.findMany({ where: { slug: { in: slugs } } })).map((c) => [c.slug, c.id]));

for (const c of CAST) {
  if (await prisma.companion.findFirst({ where: { name: c.name } })) {
    console.log(`- ${c.name} already exists, skipping`);
    continue;
  }
  const { name, age, gender, city, languages, tags, bio, situation, relationship, story, welcomeMessage, icebreakers } = c;
  const profile = await photo(c, 'profile');
  const created = await admin.createCompanion({
    name,
    age,
    gender,
    city,
    languages,
    tags,
    bio,
    situation,
    relationship,
    story,
    welcomeMessage,
    icebreakers,
    persona: PERSONAS[c.slug],
    systemPrompt: '',
    temperature: 0.9,
    topP: 0.95,
    maxTokens: 400,
    isActive: true,
    categoryIds: c.categories.flatMap((s) => known.get(s) ?? []),
  });
  await admin.setCompanionPhoto(created.id, 'profile', profile);

  const shots = [{ file: profile, caption: c.profileDescription, onProfile: true }];
  for (const [i, s] of c.shots.entries()) shots.push({ file: await photo(c, String(i + 1)), caption: s.description, onProfile: !s.premium });
  for (const { file, caption, onProfile } of shots) {
    const item = await library.upload(created.id, { caption, tags: [] }, file);
    await library.update(item.id, { isLive: true, onProfile });
  }
  console.log(`+ ${c.name}`);
}
await app.close();
