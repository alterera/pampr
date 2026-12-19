import { HttpStatus } from '@nestjs/common';
import { z } from 'zod';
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

type WithoutDefaults<S extends z.ZodRawShape> = { [K in keyof S]: z.ZodOptional<S[K] extends z.ZodDefault<infer Inner> ? Inner : S[K]> };

/**
 * The PATCH version of a create schema: every field optional, and no defaults. Plain `.partial()` keeps the defaults,
 * so a field that was left out would be reset to its default instead of staying as it is.
 */
export function patchOf<S extends z.ZodRawShape>(schema: z.ZodObject<S>): z.ZodObject<WithoutDefaults<S>> {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([k, field]) => [k, ((field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType).optional()]),
  );
  return z.object(shape) as unknown as z.ZodObject<WithoutDefaults<S>>;
}
