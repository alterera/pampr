/**
 * Gives starter companions that already exist their personality (personas.ts) and their story with the user (cast.ts).
 * Only empty ones are filled, so it's safe to run again and never overwrites an edit made in Admin.
 *
 *   locally:   pnpm --filter @pampr/api build && node dist/scripts/apply-personas.js   (from apps/api)
 *   on a VPS:  docker exec <api container> node dist/scripts/apply-personas.js
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CAST } from './cast.js';
import { PERSONAS } from './personas.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const prisma = app.get(PrismaService);
for (const { slug, name, situation, relationship, story } of CAST) {
  const { count } = await prisma.companion.updateMany({ where: { name, persona: { equals: Prisma.DbNull } }, data: { persona: { ...PERSONAS[slug] } } });
  const told = await prisma.companion.updateMany({ where: { name, situation: '', relationship: '', story: '' }, data: { situation, relationship, story } });
  console.log(`${name}: ${count ? 'personality added' : 'personality left alone'}, ${told.count ? 'story added' : 'story left alone'}`);
}
await app.close();
