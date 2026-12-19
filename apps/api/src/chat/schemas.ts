import { z } from 'zod';

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message is empty').max(1_000, 'Message is too long (max 1000 characters)'),
  /** Client-generated id so a retried request is never answered twice. */
  clientMessageId: z.string().uuid(),
  /** The post or story this message answers. */
  replyToPostId: z.string().uuid().optional(),
});
