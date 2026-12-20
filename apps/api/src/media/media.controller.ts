import { Body, Controller, Delete, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { Roles } from '../auth/decorators.js';
import { AppError } from '../common/errors.js';
import { parseInput } from '../common/validation.js';
import { MediaLibraryService, type UploadedFile } from './media-library.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });
/** Videos are bigger than photos; the storage buckets allow 50 MB. */
export const MAX_MEDIA_UPLOAD_BYTES = 50 * 1024 * 1024;
const upload = FileFieldsInterceptor(
  [
    { name: 'file', maxCount: 1 },
    { name: 'poster', maxCount: 1 },
  ],
  { limits: { fileSize: MAX_MEDIA_UPLOAD_BYTES, files: 2 } },
);

const str = (max: number) => z.string().trim().max(max);
const tags = z.array(z.string().trim().min(1).max(30)).max(12);
const prompt = z.string().trim().min(3).max(4_000);
const modelId = z.string().trim().min(1).max(200).optional();

/** Multipart text fields arrive as strings; tags as "a, b, c". */
const uploadSchema = z.object({
  caption: str(300).default(''),
  tags: z
    .string()
    .default('')
    .transform((s) =>
      s
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12),
    ),
});

const generateImageSchema = z.object({
  prompt,
  model: modelId,
  n: z.number().int().min(1).max(4).default(1),
  size: z.string().trim().max(30).optional(),
  caption: str(300).optional(),
  tags: tags.optional(),
});

const generateVideoSchema = z.object({
  sourceMediaId: z.string().uuid(),
  prompt,
  model: modelId,
  duration: z.number().int().min(2).max(30).default(5),
  resolution: z.string().trim().max(10).optional(),
  caption: str(300).optional(),
  tags: tags.optional(),
});

const patchSchema = z.object({
  caption: str(300).optional(),
  tags: tags.optional(),
  isLive: z.boolean().optional(),
  /** Everyone sees it on the profile, and it is open in chat. */
  onProfile: z.boolean().optional(),
});

/** Admin: companion photo/video libraries (upload, NanoGPT generation, review). */
@Roles('ADMIN')
@Controller('admin')
export class MediaController {
  constructor(private readonly library: MediaLibraryService) {}

  @Get('companions/:id/media')
  list(@Param('id', uuid) id: string) {
    return this.library.list(id);
  }

  /** multipart/form-data: file=<image|video>, poster=<image, optional, videos>, caption, tags */
  @Post('companions/:id/media')
  @UseInterceptors(upload)
  upload(@Param('id', uuid) id: string, @Body() body: unknown, @UploadedFiles() files?: { file?: UploadedFile[]; poster?: UploadedFile[] }) {
    const file = files?.file?.[0];
    if (!file?.buffer?.length) throw new AppError('FILE_REQUIRED', 'Attach an image or video in the "file" field.', HttpStatus.BAD_REQUEST);
    return this.library.upload(id, parseInput(uploadSchema, body), file, files?.poster?.[0]);
  }

  @Post('companions/:id/media/generate-image')
  generateImage(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.library.generateImages(id, parseInput(generateImageSchema, body));
  }

  @Post('companions/:id/media/generate-video')
  generateVideo(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.library.generateVideo(id, parseInput(generateVideoSchema, body));
  }

  @Get('media/:id')
  get(@Param('id', uuid) id: string) {
    return this.library.get(id);
  }

  @Patch('media/:id')
  update(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.library.update(id, parseInput(patchSchema, body));
  }

  @Delete('media/:id')
  remove(@Param('id', uuid) id: string) {
    return this.library.remove(id);
  }
}
