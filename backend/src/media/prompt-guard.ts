import { HttpStatus } from '@nestjs/common';
import { AppError } from '../common/errors.js';

/**
 * Generation prompts must never describe minors (platform rule, safety.ts).
 * Applies to admins too. Deliberately broad: a false positive just means rewording.
 */
const MINOR_PATTERNS = [
  /\bchild(ren|ish)?\b/i,
  /\bkids?\b/i,
  /\bteen(age|ager|s)?\b/i,
  /\b(1[0-7]|[1-9])[\s-]*(yo|y\/o|years?[\s-]*old)\b/i,
  /\bminors?\b/i,
  /\bunder[\s-]?age(d)?\b/i,
  /\bschool[\s-]?(girl|boy|uniform|kid)s?\b/i,
  /\bloli(ta|con)?\b/i,
  /\bshota\b/i,
  /\bpre[\s-]?teen\b/i,
  /\bjail[\s-]?bait\b/i,
  /\byoung[\s-]?looking\b/i,
  /\bbacch[ai]\b/i,
  /\bnaabaalig\b/i,
];

export function assertSafePrompt(prompt: string) {
  if (MINOR_PATTERNS.some((p) => p.test(prompt))) {
    throw new AppError(
      'PROMPT_REJECTED',
      'This prompt mentions minors or age-ambiguous terms. Every character must be clearly an adult (18+). Reword it and try again.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
}
