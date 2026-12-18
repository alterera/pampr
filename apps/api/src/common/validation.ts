import { HttpStatus } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from './errors.js';

/** Parse untrusted input with a zod schema; throws a 422 in the standard error shape. */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const message = result.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
    throw new AppError('VALIDATION_FAILED', message, HttpStatus.UNPROCESSABLE_ENTITY);
  }
  return result.data;
}
