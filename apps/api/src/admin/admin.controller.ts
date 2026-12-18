import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser, Roles, type AuthUser } from '../auth/decorators.js';
import { AppError } from '../common/errors.js';
import { parseInput } from '../common/validation.js';
import { MAX_UPLOAD_BYTES } from '../media/image-processor.js';
import { AdminService, type UploadedImage } from './admin.service.js';
import {
  categoryCreateSchema,
  categoryUpdateSchema,
  companionCreateSchema,
  companionUpdateSchema,
  grantCreditsSchema,
  photoKindSchema,
  postCreateSchema,
  postUpdateSchema,
} from './schemas.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const upload = FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });

function requireFile(file: UploadedImage | undefined): UploadedImage {
  if (!file?.buffer?.length) throw new AppError('FILE_REQUIRED', 'Attach an image in the "file" field.', HttpStatus.BAD_REQUEST);
  return file;
}

@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('companions')
  listCompanions() {
    return this.admin.listCompanions();
  }

  @Get('companions/:id')
  getCompanion(@Param('id', uuid) id: string) {
    return this.admin.getCompanion(id);
  }

  @Post('companions')
  createCompanion(@Body() body: unknown) {
    return this.admin.createCompanion(parseInput(companionCreateSchema, body));
  }

  @Patch('companions/:id')
  updateCompanion(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.admin.updateCompanion(id, parseInput(companionUpdateSchema, body));
  }

  @Get('categories')
  listCategories() {
    return this.admin.listCategories();
  }

  @Post('categories')
  createCategory(@Body() body: unknown) {
    return this.admin.createCategory(parseInput(categoryCreateSchema, body));
  }

  @Patch('categories/:id')
  updateCategory(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.admin.updateCategory(id, parseInput(categoryUpdateSchema, body));
  }

  /** multipart/form-data: file=<image>; ?kind=profile|cover|reference */
  @Post('companions/:id/photo')
  @UseInterceptors(upload)
  setPhoto(@Param('id', uuid) id: string, @Query('kind') kind: unknown, @UploadedFile() file?: UploadedImage) {
    return this.admin.setCompanionPhoto(id, parseInput(photoKindSchema, kind), requireFile(file));
  }

  @Get('companions/:id/posts')
  listPosts(@Param('id', uuid) id: string) {
    return this.admin.listPosts(id);
  }

  /** multipart/form-data: file=<image>, caption, visibility, unlockPrice */
  @Post('companions/:id/posts')
  @UseInterceptors(upload)
  createPost(@Param('id', uuid) id: string, @Body() body: unknown, @UploadedFile() file?: UploadedImage) {
    return this.admin.createPost(id, parseInput(postCreateSchema, body), requireFile(file));
  }

  @Patch('posts/:id')
  updatePost(@Param('id', uuid) id: string, @Body() body: unknown) {
    return this.admin.updatePost(id, parseInput(postUpdateSchema, body));
  }

  @Delete('posts/:id')
  deletePost(@Param('id', uuid) id: string) {
    return this.admin.deletePost(id);
  }

  /** Testing/support: add credits to a user (recorded as ADMIN_ADJUST in the ledger). */
  @Post('credits/grant')
  grant(@CurrentUser() admin: AuthUser, @Body() body: unknown) {
    return this.admin.grantCredits(admin.id, parseInput(grantCreditsSchema, body));
  }
}
