/**
 * Gives starter companions that already exist their structured personality (personas.ts). Anyone who has one is left
 * alone, so it's safe to run again and never overwrites an edit made in Admin.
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
for (const { slug, name } of CAST) {
  const persona = PERSONAS[slug];
  if (!persona) continue;
  const { count } = await prisma.companion.updateMany({ where: { name, persona: { equals: Prisma.DbNull } }, data: { persona: { ...persona } } });
  console.log(count ? `+ ${name} has a personality now` : `- ${name}: not found, or already has one`);
}
await app.close();
