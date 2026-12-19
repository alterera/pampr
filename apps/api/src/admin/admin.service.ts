import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Persona } from '@pampr/contracts';
import type { z } from 'zod';
import { AppError } from '../common/errors.js';
import { processOriginal, processPhoto } from '../media/image-processor.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { toCategoryView } from '../content/dto.js';
import { readPersona } from '../chat/persona.js';
import { Prisma, type Companion } from '../generated/prisma/client.js';
import type { Tx } from '../prisma/prisma.service.js';
import type {
  categoryCreateSchema,
  categoryUpdateSchema,
  companionCreateSchema,
  companionUpdateSchema,
} from './schemas.js';

const adminCompanionInclude = {
  _count: { select: { posts: true, media: { where: { isLive: true } } } },
  categories: { select: { categoryId: true } },
} as const;

/** Admin view: every field + a flat list of category ids. */
function toAdminCompanion<T extends Companion & { categories: { categoryId: string }[] }>({ categories, persona, ...c }: T) {
  return { ...c, persona: readPersona(persona), categoryIds: categories.map((x) => x.categoryId) };
}

/** Prisma tells "JSON null" and "no value" apart; here null always means there is no persona. */
const personaData = (persona: Persona | null | undefined) => (persona === undefined ? {} : { persona: persona ? { ...persona } : Prisma.DbNull });

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ----- Companions -----

  async listCompanions() {
    const rows = await this.prisma.companion.findMany({ orderBy: { createdAt: 'asc' }, include: adminCompanionInclude });
    return rows.map(toAdminCompanion);
  }

  async getCompanion(id: string) {
    const c = await this.prisma.companion.findUnique({ where: { id }, include: adminCompanionInclude });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    return toAdminCompanion(c);
  }

  async createCompanion({ categoryIds, persona, ...data }: z.infer<typeof companionCreateSchema>) {
    const id = await this.prisma.$transaction(async (tx) => {
      const c = await tx.companion.create({ data: { ...data, ...personaData(persona), llmModel: data.llmModel || null, profilePhotoUrl: '', coverPhotoUrl: '' } });
      if (categoryIds) await this.setCategories(tx, c.id, categoryIds);
      return c.id;
    });
    return this.getCompanion(id);
  }

  async updateCompanion(id: string, { categoryIds, persona, ...data }: z.infer<typeof companionUpdateSchema>) {
    const before = await this.getCompanion(id);
    if (!(persona === undefined ? before.persona : persona) && !(data.systemPrompt ?? before.systemPrompt)) {
      throw new AppError('VALIDATION_FAILED', 'persona: Give them a personality or a prompt', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.companion.update({ where: { id }, data: { ...data, ...personaData(persona), ...(data.llmModel === '' ? { llmModel: null } : {}) } });
      if (categoryIds) await this.setCategories(tx, id, categoryIds);
    });
    return this.getCompanion(id);
  }

  /** Replace a companion's categories atomically; unknown ids are a 422, never silently dropped. */
  private async setCategories(tx: Tx, companionId: string, categoryIds: string[]) {
    const ids = [...new Set(categoryIds)];
    const found = await tx.category.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw new AppError('VALIDATION_FAILED', 'categoryIds: unknown category', HttpStatus.UNPROCESSABLE_ENTITY);
    await tx.companionCategory.deleteMany({ where: { companionId } });
    if (ids.length) await tx.companionCategory.createMany({ data: ids.map((categoryId) => ({ companionId, categoryId })) });
  }

  // ----- Categories (data model + assignment; no full taxonomy UI yet) -----

  async listCategories() {
    const rows = await this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { companions: true } } },
    });
    return rows.map((c) => ({ ...toCategoryView(c), isActive: c.isActive }));
  }

  async createCategory(data: z.infer<typeof categoryCreateSchema>) {
    try {
      const c = await this.prisma.category.create({ data });
      return { ...toCategoryView(c), isActive: c.isActive };
    } catch (e) {
      throw duplicateCategory(e);
    }
  }

  async updateCategory(id: string, data: z.infer<typeof categoryUpdateSchema>) {
    if (!(await this.prisma.category.findUnique({ where: { id } }))) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Category not found.' });
    try {
      const c = await this.prisma.category.update({ where: { id }, data });
      return { ...toCategoryView(c), isActive: c.isActive };
    } catch (e) {
      throw duplicateCategory(e);
    }
  }

  async setCompanionPhoto(id: string, kind: 'profile' | 'cover' | 'reference', file: UploadedImage) {
    const c = await this.getCompanion(id);
    const img = kind === 'reference' ? await processOriginal(file.buffer) : await processPhoto(file.buffer, kind);
    const url = await this.storage.uploadPublic(`companions/${id}/${kind}-${randomUUID()}.webp`, img.buffer, img.contentType);
    const field = ({ profile: 'profilePhotoUrl', cover: 'coverPhotoUrl', reference: 'referenceSheetUrl' } as const)[kind];
    const old = c[field];
    await this.prisma.companion.update({ where: { id }, data: { [field]: url } });
    if (old) await this.storage.remove({ publicUrls: [old] }).catch(() => undefined);
    return this.getCompanion(id);
  }
}

function duplicateCategory(e: unknown) {
  if (e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'P2002') {
    return new AppError('CONFLICT', 'A category with that name or slug already exists.', HttpStatus.CONFLICT);
  }
  return e;
}
