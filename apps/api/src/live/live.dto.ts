import type { LiveMessageView } from '@pampr/contracts';
import type { LiveMessage } from '../generated/prisma/client.js';

/** Nobody sees who is behind a nickname, only whether a line is their own. */
export function toLiveMessageView(m: LiveMessage, userId: string): LiveMessageView {
  return { id: m.id, name: m.name, fromCompanion: m.userId === null, mine: m.userId === userId, content: m.content, createdAt: m.createdAt.toISOString() };
}
