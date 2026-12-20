import { HttpStatus } from '@nestjs/common';
import sharp from 'sharp';
import { AppError } from '../common/errors.js';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heif', 'gif']);

export interface ProcessedImage {
  buffer: Buffer;
  contentType: 'image/webp';
}

async function assertImage(input: Buffer) {
  try {
    const meta = await sharp(input).metadata();
    if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) throw new Error(`unsupported format ${meta.format}`);
    return meta;
  } catch {
    throw new AppError('INVALID_MEDIA', 'Upload a JPEG, PNG, WebP or AVIF image.', HttpStatus.UNPROCESSABLE_ENTITY);
  }
}

/** Full-quality version: auto-rotated, EXIF/GPS metadata stripped, capped at 2048px. */
export async function processOriginal(input: Buffer): Promise<ProcessedImage> {
  await assertImage(input);
  const buffer = await sharp(input).rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  return { buffer, contentType: 'image/webp' };
}

/**
 * Lightweight blurred preview of a locked photo (served publicly).
 * Downscaled first so no recoverable detail survives.
 */
export async function processBlurredPreview(input: Buffer): Promise<ProcessedImage> {
  await assertImage(input);
  const sigma = 30;
  const buffer = await sharp(input)
    .rotate()
    .resize({ width: 96, height: 128, fit: 'cover' }) // destroy detail before blurring
    .blur(Math.max(4, sigma / 4))
    .resize({ width: 480, height: 640, fit: 'cover', kernel: 'cubic' })
    .blur(sigma)
    .modulate({ brightness: 0.85 })
    .webp({ quality: 50 })
    .toBuffer();
  return { buffer, contentType: 'image/webp' };
}

/** Profile (square) and cover (wide) photos. */
export async function processPhoto(input: Buffer, kind: 'profile' | 'cover'): Promise<ProcessedImage> {
  await assertImage(input);
  const size = kind === 'profile' ? { width: 512, height: 512 } : { width: 1500, height: 500 };
  const buffer = await sharp(input)
    .rotate()
    .resize({ ...size, fit: 'cover' })
    .webp({ quality: 85 })
    .toBuffer();
  return { buffer, contentType: 'image/webp' };
}
