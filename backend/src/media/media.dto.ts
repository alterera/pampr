import type { CompanionMedia } from '../generated/prisma/client.js';

/** What a chat user sees for a photo/video a companion sent. Never contains a private URL. */
export function toChatMediaView(m: CompanionMedia, unlocked: boolean) {
  return {
    id: m.id,
    type: m.type,
    caption: m.caption,
    previewUrl: m.previewUrl,
    unlockPrice: m.unlockPrice,
    unlocked,
  };
}

/** Admin library item. `mediaUrl` is a short-lived signed URL of the original (for review). */
export function toAdminMediaView(m: CompanionMedia & { _count?: { unlocks: number; messages: number } }, mediaUrl: string | null = null) {
  return {
    id: m.id,
    companionId: m.companionId,
    type: m.type,
    source: m.source,
    status: m.status,
    caption: m.caption,
    tags: m.tags,
    unlockPrice: m.unlockPrice,
    previewUrl: m.previewUrl,
    mediaUrl,
    prompt: m.prompt,
    model: m.model,
    sourceMediaId: m.sourceMediaId,
    error: m.error,
    isLive: m.isLive,
    sentCount: m._count?.messages ?? 0,
    unlockCount: m._count?.unlocks ?? 0,
    createdAt: m.createdAt,
  };
}
