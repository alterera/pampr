import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppError } from '../common/errors.js';
import type { MediaFile } from '../generated/prisma/client.js';
import type { MediaType } from '../generated/prisma/enums.js';
import { processBlurredPreview, processOriginal } from '../media/image-processor.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

export const VIDEO_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' } as const;
export type VideoType = keyof typeof VIDEO_TYPES;
/** Long videos go straight to storage. */
export const MAX_VIDEO_BYTES = 4 * 1024 ** 3;
const FORGOTTEN_MS = 24 * 3_600_000;
const UNUSED = { banner: null, packItem: null, seriesCover: null, episode: null, clip: null, liveRoom: null };

/** The files behind banners, packs, series, clips and live rooms. Each one belongs to exactly one of them. */
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async addImage(buffer: Buffer) {
    const id = randomUUID();
    const [image, blur] = await Promise.all([processOriginal(buffer), processBlurredPreview(buffer)]);
    const [path, blurUrl] = await Promise.all([
      this.storage.uploadPrivate(`files/${id}.webp`, image.buffer, image.contentType),
      this.storage.uploadPublic(`files/${id}-blur.webp`, blur.buffer, blur.contentType),
    ]);
    return this.view(await this.prisma.mediaFile.create({ data: { id, type: 'IMAGE', path, blurUrl, readyAt: new Date() } }));
  }

  /** Small videos can come through the API. */
  async addVideo(buffer: Buffer, type: VideoType) {
    const id = randomUUID();
    const path = await this.storage.uploadPrivate(`files/${id}.${VIDEO_TYPES[type]}`, buffer, type);
    await this.prisma.mediaFile.create({ data: { id, type: 'VIDEO', path } });
    return { id };
  }

  /** Big videos: the browser sends them to the returned address, then calls `finish`. */
  async startVideo(type: VideoType, size: number) {
    void this.sweep().catch((e: unknown) => this.logger.warn(`sweep failed: ${String(e)}`));
    const id = randomUUID();
    const { path, url } = await this.storage.uploadUrl(`files/${id}.${VIDEO_TYPES[type]}`, type, size);
    await this.prisma.mediaFile.create({ data: { id, type: 'VIDEO', path } });
    return { id, url };
  }

  /** The video has arrived. The still picture comes from the browser, which has the video open anyway. */
  async finish(id: string, seconds: number | null, poster: Buffer) {
    const file = await this.prisma.mediaFile.findUnique({ where: { id } });
    if (!file || file.type !== 'VIDEO' || file.readyAt) throw new NotFoundException({ code: 'NOT_FOUND', message: 'File not found.' });
    if (!(await this.storage.size(file.path))) throw new AppError('UPLOAD_INCOMPLETE', 'The video didn’t arrive. Please try again.', HttpStatus.CONFLICT);
    const [still, blur] = await Promise.all([processOriginal(poster), processBlurredPreview(poster)]);
    const [posterPath, blurUrl] = await Promise.all([
      this.storage.uploadPrivate(`files/${id}-poster.webp`, still.buffer, still.contentType),
      this.storage.uploadPublic(`files/${id}-blur.webp`, blur.buffer, blur.contentType),
    ]);
    return this.view(await this.prisma.mediaFile.update({ where: { id }, data: { posterPath, blurUrl, seconds, readyAt: new Date() } }));
  }

  /** Throws unless these files are finished, of the right kind and not used anywhere yet. */
  async assertFree(ids: string[], type?: MediaType) {
    const found = await this.prisma.mediaFile.count({ where: { id: { in: ids }, type, readyAt: { not: null }, ...UNUSED } });
    if (found !== new Set(ids).size) {
      const what = type === 'VIDEO' ? 'a video' : type === 'IMAGE' ? 'a picture' : 'the files';
      throw new AppError('INVALID_FILE', `Upload ${what} first.`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
  }

  /** Removes files nothing uses any more. Files that are still in use stay. */
  async remove(ids: string[]) {
    const files = await this.prisma.mediaFile.findMany({ where: { id: { in: ids }, ...UNUSED } });
    if (!files.length) return;
    await this.prisma.mediaFile.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
    await this.storage
      .remove({ privatePaths: files.flatMap((f) => [f.path, f.posterPath ?? '']), publicUrls: files.flatMap((f) => f.blurUrl ?? []) })
      .catch((e: unknown) => this.logger.warn(`files not removed: ${String(e)}`));
  }

  /** Signs what is needed for these files in one go. */
  async open(files: MediaFile[]) {
    const signed = await this.storage.links(files.flatMap((f) => [f.path, ...(f.posterPath ? [f.posterPath] : [])]));
    const poster = (f: MediaFile) => (f.posterPath ? signed.get(f.posterPath)! : null);
    return {
      url: (f: MediaFile) => signed.get(f.path)!,
      /** The picture itself, or the still of a video. */
      still: (f: MediaFile) => (f.type === 'IMAGE' ? signed.get(f.path)! : poster(f)),
      admin: (f: MediaFile) => ({ id: f.id, type: f.type, url: signed.get(f.path)!, posterUrl: poster(f), seconds: f.seconds }),
    };
  }

  private async view(f: MediaFile) {
    return (await this.open([f])).admin(f);
  }

  /** Uploads that never ended up anywhere. */
  private async sweep() {
    const old = await this.prisma.mediaFile.findMany({ where: { createdAt: { lt: new Date(Date.now() - FORGOTTEN_MS) }, ...UNUSED }, select: { id: true }, take: 50 });
    await this.remove(old.map((f) => f.id));
  }
}
