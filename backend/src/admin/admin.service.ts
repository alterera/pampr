import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import { AppError } from '../common/errors.js';
import { toPostView } from '../content/dto.js';
import { processBlurredPreview, processOriginal, processPhoto } from '../media/image-processor.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { toCategoryView } from '../content/dto.js';
import type { Companion } from '../generated/prisma/client.js';
import type { Tx } from '../prisma/prisma.service.js';
import type {
  categoryCreateSchema,
  categoryUpdateSchema,
  companionCreateSchema,
  companionUpdateSchema,
  grantCreditsSchema,
  postCreateSchema,
  postUpdateSchema,
} from './schemas.js';

const adminCompanionInclude = {
  _count: { select: { posts: true } },
  categories: { select: { categoryId: true } },
} as const;

/** Admin view: every field + a flat list of category ids. */
function toAdminCompanion<T extends Companion & { categories: { categoryId: string }[] }>({ categories, ...c }: T) {
  return { ...c, categoryIds: categories.map((x) => x.categoryId) };
}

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
    private readonly wallet: WalletService,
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

  async createCompanion({ categoryIds, ...data }: z.infer<typeof companionCreateSchema>) {
    const id = await this.prisma.$transaction(async (tx) => {
      const c = await tx.companion.create({ data: { ...data, llmModel: data.llmModel || null, profilePhotoUrl: '', coverPhotoUrl: '' } });
      if (categoryIds) await this.setCategories(tx, c.id, categoryIds);
      return c.id;
    });
    return this.getCompanion(id);
  }

  async updateCompanion(id: string, { categoryIds, ...data }: z.infer<typeof companionUpdateSchema>) {
    await this.getCompanion(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.companion.update({ where: { id }, data: data.llmModel === '' ? { ...data, llmModel: null } : data });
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
    const updated = await this.prisma.companion.update({ where: { id }, data: { [field]: url } });
    if (old) await this.storage.remove({ publicUrls: [old] }).catch(() => undefined);
    return updated;
  }

  // ----- Posts -----

  async listPosts(companionId: string) {
    await this.getCompanion(companionId);
    const posts = await this.prisma.post.findMany({
      where: { companionId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { unlocks: true } } },
    });
    return posts.map(({ _count, ...p }) => ({ ...toPostView(p, { unlocked: false }), unlockCount: _count.unlocks }));
  }

  /**
   * FREE   → original to the public bucket.
   * LOCKED → original to the PRIVATE bucket + server-side blurred preview to the public bucket.
   */
  async createPost(companionId: string, input: z.infer<typeof postCreateSchema>, file: UploadedImage) {
    await this.getCompanion(companionId);
    if (!file.mimetype.startsWith('image/')) {
      throw new AppError('INVALID_MEDIA', 'Only images are supported in Phase 1.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const id = randomUUID();
    const base = `companions/${companionId}/posts/${id}`;
    const original = await processOriginal(file.buffer);

    let publicMediaUrl: string;
    let privateMediaPath: string | null = null;
    if (input.visibility === 'FREE') {
      publicMediaUrl = await this.storage.uploadPublic(`${base}.webp`, original.buffer, original.contentType);
    } else {
      const preview = await processBlurredPreview(file.buffer, input.visibility);
      privateMediaPath = await this.storage.uploadPrivate(`${base}.webp`, original.buffer, original.contentType);
      publicMediaUrl = await this.storage.uploadPublic(`${base}-preview.webp`, preview.buffer, preview.contentType);
    }

    try {
      const post = await this.prisma.post.create({
        data: { id, companionId, mediaType: 'IMAGE', caption: input.caption, visibility: input.visibility, unlockPrice: input.unlockPrice, publicMediaUrl, privateMediaPath },
      });
      return { ...toPostView(post, { unlocked: false }), unlockCount: 0 };
    } catch (e) {
      await this.storage.remove({ privatePaths: privateMediaPath ? [privateMediaPath] : [], publicUrls: [publicMediaUrl] }).catch(() => undefined);
      throw e;
    }
  }

  async updatePost(postId: string, data: z.infer<typeof postUpdateSchema>) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    const updated = await this.prisma.post.update({
      where: { id: postId },
      data: { caption: data.caption, unlockPrice: post.visibility === 'FREE' ? undefined : data.unlockPrice },
    });
    return toPostView(updated, { unlocked: false });
  }

  async deletePost(postId: string) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Post not found.' });
    await this.prisma.post.delete({ where: { id: postId } });
    await this.storage
      .remove({ privatePaths: post.privateMediaPath ? [post.privateMediaPath] : [], publicUrls: post.publicMediaUrl ? [post.publicMediaUrl] : [] })
      .catch(() => undefined);
    return { deleted: true };
  }

  // ----- Credits (testing / support) -----

  async grantCredits(adminId: string, input: z.infer<typeof grantCreditsSchema>) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'No user with that email has signed in yet.' });
    const res = await this.wallet.credit({
      userId: user.id,
      amount: input.amount,
      type: 'ADMIN_ADJUST',
      idempotencyKey: `admin:${adminId}:${randomUUID()}`,
      refType: 'admin',
      refId: adminId,
    });
    return { email: user.email, granted: input.amount, balance: res.balance };
  }
}

function duplicateCategory(e: unknown) {
  if (e && typeof e === 'object' && 'code' in e && (e as { code?: string }).code === 'P2002') {
    return new AppError('CONFLICT', 'A category with that name or slug already exists.', HttpStatus.CONFLICT);
  }
  return e;
}
