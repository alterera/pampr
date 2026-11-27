import { Controller, HttpStatus, Post } from '@nestjs/common';
import { Roles } from '../auth/decorators.js';
import { AppError } from '../common/errors.js';

/** Reserved for the future AI image/video generation pipeline (out of Phase 1 scope). */
@Controller('media')
export class MediaController {
  @Roles('ADMIN')
  @Post('generate')
  generate(): never {
    throw new AppError('NOT_IMPLEMENTED', 'Media generation is not available yet.', HttpStatus.NOT_IMPLEMENTED);
  }
}
