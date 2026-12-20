import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppError } from '../common/errors.js';
import type { CompanionMedia } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { processBlurredPreview } from './image-processor.js';
import { MediaGenerationService, type GenerateImagesInput, type GenerateVideoInput } from './media-generation.service.js';
import { toAdminMediaView } from './media.dto.js';

/** Admin review links: long enough to watch a video. */
const REVIEW_URL_TTL = 15 * 60;
const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

export interface UploadedFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export interface MediaPatch {
  caption?: string;
  tags?: string[];
  isLive?: boolean;
  onProfile?: boolean;
}

const withCounts = { _count: { select: { unlocks: true, messages: true } } } as const;

/** A companion's photo/video library (admin side). */
@Injectable()
export class MediaLibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly gen: MediaGenerationService,
  ) {}

  async list(companionId: string) {
    await this.companion(companionId);
    const rows = await this.prisma.companionMedia.findMany({ where: { companionId }, orderBy: { createdAt: 'desc' }, include: withCounts });
    const paths = rows.filter((r) => r.status === 'READY' && r.privatePath).map((r) => r.privatePath!);
    const signed = await this.storage.signedUrls(paths, REVIEW_URL_TTL);
    return rows.map((r) => toAdminMediaView(r, r.privatePath ? (signed.get(r.privatePath) ?? null) : null));
  }

  /** Also advances a running video job, so the admin UI can poll this. */
  async get(id: string) {
    let row = await this.find(id);
    if (row.status === 'GENERATING') row = await this.gen.refresh(row);
    return this.view(row.id);
  }

  async upload(companionId: string, meta: { caption: string; tags: string[] }, file: UploadedFile, poster?: UploadedFile) {
    await this.companion(companionId);
    const id = randomUUID();

    if (file.mimetype.startsWith('image/')) {
      const stored = await this.gen.storeImage(companionId, id, file.buffer);
      await this.prisma.companionMedia.create({
        data: { id, companionId, type: 'IMAGE', source: 'UPLOAD', status: 'READY', caption: meta.caption, tags: meta.tags, ...stored },
      });
      return this.view(id);
    }

    const ext = VIDEO_TYPES[file.mimetype];
    if (!ext) throw new AppError('INVALID_MEDIA', 'Upload an image (JPEG, PNG, WebP) or a video (MP4, WebM, MOV).', HttpStatus.UNPROCESSABLE_ENTITY);
    const base = `companions/${companionId}/media/${id}`;
    const privatePath = await this.storage.uploadPrivate(`${base}.${ext}`, file.buffer, file.mimetype);
    let previewUrl: string | null = null;
    if (poster?.buffer?.length) {
      const preview = await processBlurredPreview(poster.buffer);
      previewUrl = await this.storage.uploadPublic(`${base}-preview.webp`, preview.buffer, preview.contentType);
    }
    await this.prisma.companionMedia.create({
      data: { id, companionId, type: 'VIDEO', source: 'UPLOAD', status: 'READY', caption: meta.caption, tags: meta.tags, privatePath, previewUrl },
    });
    return this.view(id);
  }

  async generateImages(companionId: string, input: GenerateImagesInput) {
    const created = await this.gen.generateImages(await this.companion(companionId), input);
    return Promise.all(created.map((m) => this.view(m.id)));
  }

  async generateVideo(companionId: string, input: GenerateVideoInput) {
    const row = await this.gen.startVideo(await this.companion(companionId), input);
    return this.view(row.id);
  }

  async update(id: string, { onProfile, ...patch }: MediaPatch) {
    const row = await this.find(id);
    const shown = onProfile ?? row.publicUrl !== null;
    if (shown && (patch.tags ?? row.tags).some((t) => t.toLowerCase() === 'explicit')) {
      throw new AppError('EXPLICIT_ON_PROFILE', 'Explicit photos stay in chat. Take it off the profile first, or remove the tag.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (shown && row.status !== 'READY') throw new AppError('MEDIA_NOT_READY', 'Only finished media can go on the profile.', HttpStatus.UNPROCESSABLE_ENTITY);
    if (patch.isLive && row.status !== 'READY') {
      throw new AppError('MEDIA_NOT_READY', 'Only finished media can go live.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (patch.isLive && !row.caption.trim() && !patch.caption?.trim()) {
      throw new AppError('CAPTION_REQUIRED', 'Add a caption first: the companion picks media by what the caption says.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    await this.prisma.companionMedia.update({ where: { id }, data: patch });
    if (shown !== (row.publicUrl !== null)) await (shown ? this.show(row) : this.hide(row));
    return this.view(id);
  }

  /** On the profile: a public copy of the file. The private original stays. */
  private async show(row: CompanionMedia) {
    const file = await this.storage.read({ privatePath: row.privatePath! });
    const ext = VIDEO_TYPES[file.contentType] ?? 'webp';
    // A new name every time, because public files are cached for a year.
    const publicUrl = await this.storage.uploadPublic(`companions/${row.companionId}/media/${row.id}-open-${randomUUID().slice(0, 8)}.${ext}`, file.buffer, file.contentType);
    await this.prisma.companionMedia.update({ where: { id: row.id }, data: { publicUrl } });
  }

  /** Back to chat only. Items that began as a free post have no private original yet, so they get one first. */
  private async hide(row: CompanionMedia) {
    let stored: { privatePath?: string; previewUrl?: string } = {};
    if (!row.privatePath) {
      const file = await this.storage.read({ publicUrl: row.publicUrl! });
      stored =
        row.type === 'IMAGE'
          ? await this.gen.storeImage(row.companionId, row.id, file.buffer)
          : { privatePath: await this.storage.uploadPrivate(`companions/${row.companionId}/media/${row.id}.${VIDEO_TYPES[file.contentType] ?? 'mp4'}`, file.buffer, file.contentType) };
    }
    await this.prisma.companionMedia.update({ where: { id: row.id }, data: { ...stored, publicUrl: null } });
    await this.storage.remove({ publicUrls: [row.publicUrl!] }).catch(() => undefined);
  }

  /** Hard delete, unless a user has opened it with a free try: then it's only taken offline so they keep access. */
  async remove(id: string) {
    const row = await this.prisma.companionMedia.findUnique({ where: { id }, include: withCounts });
    if (!row) throw notFound();
    if (row._count.unlocks > 0) {
      await this.prisma.companionMedia.update({ where: { id }, data: { isLive: false } });
      return { deleted: false, archived: true };
    }
    await this.prisma.companionMedia.delete({ where: { id } });
    await this.storage.remove({ privatePaths: row.privatePath ? [row.privatePath] : [], publicUrls: [row.previewUrl, row.publicUrl].filter((u) => u !== null) }).catch(() => undefined);
    return { deleted: true, archived: false };
  }

  private async view(id: string) {
    const row = await this.prisma.companionMedia.findUniqueOrThrow({ where: { id }, include: withCounts });
    const url = row.status === 'READY' && row.privatePath ? await this.storage.signedUrl(row.privatePath, REVIEW_URL_TTL) : null;
    return toAdminMediaView(row, url);
  }

  private async find(id: string): Promise<CompanionMedia> {
    const row = await this.prisma.companionMedia.findUnique({ where: { id } });
    if (!row) throw notFound();
    return row;
  }

  private async companion(id: string) {
    const c = await this.prisma.companion.findUnique({ where: { id } });
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Companion not found.' });
    return c;
  }
}

function notFound() {
  return new NotFoundException({ code: 'NOT_FOUND', message: 'Media not found.' });
}
