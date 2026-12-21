import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { Roles } from '../auth/decorators.js';
import { AppError } from '../common/errors.js';
import { parseInput } from '../common/validation.js';
import { MAX_UPLOAD_BYTES } from '../media/image-processor.js';
import { MAX_MEDIA_UPLOAD_BYTES } from '../media/media.controller.js';
import { FilesService, MAX_VIDEO_BYTES, VIDEO_TYPES, type VideoType } from './files.service.js';

const videoType = z.enum(Object.keys(VIDEO_TYPES) as [VideoType, ...VideoType[]], 'Use an MP4, WebM or MOV video');
const startSchema = z.object({ type: videoType, size: z.number().int().min(1).max(MAX_VIDEO_BYTES, 'Videos can be 4 GB at most') });
const finishSchema = z.object({ seconds: z.coerce.number().min(0).max(86_400).optional() });

interface Upload {
  buffer: Buffer;
  mimetype: string;
}

function sent(file?: Upload): Upload {
  if (!file?.buffer?.length) throw new AppError('FILE_REQUIRED', 'Attach a file in the "file" field.', HttpStatus.BAD_REQUEST);
  return file;
}

/**
 * Admin uploads. Pictures and small videos come through here; long videos go straight to storage:
 * start → the browser sends the file → finish with a still picture.
 */
@Roles('ADMIN')
@Controller('admin/files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  /** multipart: file. A picture is ready at once; a video still needs `finish`. */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_MEDIA_UPLOAD_BYTES, files: 1 } }))
  add(@UploadedFile() file?: Upload) {
    const { buffer, mimetype } = sent(file);
    return mimetype.startsWith('video/') ? this.files.addVideo(buffer, parseInput(videoType, mimetype)) : this.files.addImage(buffer);
  }

  @Post('start')
  @HttpCode(200)
  start(@Body() body: unknown) {
    const { type, size } = parseInput(startSchema, body);
    return this.files.startVideo(type, size);
  }

  /** multipart: file=<still picture>, seconds */
  @Post(':id/finish')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  finish(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() body: unknown, @UploadedFile() file?: Upload) {
    const { seconds } = parseInput(finishSchema, body ?? {});
    return this.files.finish(id, seconds === undefined ? null : Math.round(seconds), sent(file).buffer);
  }
}
