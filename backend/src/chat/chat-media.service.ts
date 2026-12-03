import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type CompanionMedia } from '../generated/prisma/client.js';
import { toChatMediaView } from '../media/media.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LockService } from '../redis/lock.service.js';
import { StorageService } from '../storage/storage.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { WalletService } from '../wallet/wallet.service.js';

/** Items offered to the LLM per reply (keeps the prompt short). */
const CATALOG_SIZE = 12;
/** Without an explicit request, the companion may send media at most every N replies. */
const MIN_REPLIES_BETWEEN_MEDIA = 4;
const VIDEO_URL_TTL = 15 * 60;
/** The user seems to be asking for a photo/video (English + Hinglish). */
const ASKS_FOR_MEDIA = /\b(pics?|pictures?|photos?|selfies?|snaps?|videos?|clips?|vids?|send|show|dikha\w*|bhej\w*|tasveer|tasvir|photu)\b|📸|📷|🤳/i;

export interface MediaCatalog {
  /** Short code (m1…) → library item. */
  byCode: Map<string, CompanionMedia>;
  instructions: string;
}

/**
 * Photos/videos inside chat: which library items the companion may send, the
 * per-user locked/unlocked view, and unlocking (Premium allowance first, then credits).
 */
@Injectable()
export class ChatMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly wallet: WalletService,
    private readonly locks: LockService,
    private readonly subs: SubscriptionsService,
  ) {}

  /** Library items the companion may send in this reply, or null (then the prompt doesn't mention media). */
  async catalogFor(companionId: string, sessionId: string, userMessage: string): Promise<MediaCatalog | null> {
    const sent = await this.prisma.message.findMany({
      where: { sessionId, mediaId: { not: null } },
      select: { mediaId: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!ASKS_FOR_MEDIA.test(userMessage)) {
      const since = sent[0]?.createdAt;
      const replies = await this.prisma.message.count({ where: { sessionId, role: 'COMPANION', ...(since ? { createdAt: { gt: since } } : {}) } });
      if (replies < MIN_REPLIES_BETWEEN_MEDIA) return null;
    }
    const items = await this.prisma.companionMedia.findMany({
      where: { companionId, isLive: true, status: 'READY', id: { notIn: sent.map((s) => s.mediaId!) } },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
    if (!items.length) return null;
    const picked = shuffle(items).slice(0, CATALOG_SIZE);
    const byCode = new Map(picked.map((m, i) => [`m${i + 1}`, m]));
    const list = [...byCode].map(([code, m]) => `${code}: ${m.caption || 'untitled'} (${m.type === 'VIDEO' ? 'video' : 'photo'})`).join('\n');
    const instructions = `--- Photos and videos you can send ---
${list}
If the user asks for a photo/video, or one fits the moment naturally, you may send ONE of these by ending your reply with its tag, e.g. [[SEND:m1]]. Write your message as if you are sending it. Never send more than one, never invent other photos, and never describe a photo you didn't send. If none fits, just reply normally.`;
    return { byCode, instructions };
  }

  /** Per-user view for messages that carry media. */
  async views(userId: string, media: CompanionMedia[]) {
    const ids = [...new Set(media.map((m) => m.id))];
    const owned = ids.length
      ? new Set((await this.prisma.chatMediaUnlock.findMany({ where: { userId, mediaId: { in: ids } }, select: { mediaId: true } })).map((u) => u.mediaId))
      : new Set<string>();
    return new Map(media.map((m) => [m.id, toChatMediaView(m, owned.has(m.id))]));
  }

  allowance(userId: string) {
    return this.subs.mediaAllowance(userId);
  }

  /**
   * Unlock media the companion sent this user. Idempotent. Premium users spend
   * their monthly allowance first; everyone else (or once it runs out) pays credits.
   * The signed URL is generated BEFORE charging, so a storage failure never costs anything.
   */
  async unlock(userId: string, mediaId: string) {
    const media = await this.findSentToUser(userId, mediaId);
    const already = await this.prisma.chatMediaUnlock.findUnique({ where: { userId_mediaId: { userId, mediaId } } });
    if (already) return this.result(userId, media, 0);

    return this.locks.withLock(
      `unlock:${userId}`,
      15_000,
      async () => {
        const url = await this.signed(media);
        let charged = 0;
        try {
          const allowance = await this.subs.mediaAllowance(userId);
          if (allowance && allowance.remaining > 0) {
            await this.prisma.chatMediaUnlock.create({ data: { userId, mediaId, paidWith: 'ALLOWANCE', credits: 0 } });
          } else {
            await this.prisma.$transaction(async (tx) => {
              if (media.unlockPrice > 0) {
                await this.wallet.debit(
                  { userId, amount: media.unlockPrice, type: 'CHAT_MEDIA_UNLOCK', idempotencyKey: `chatmedia:${userId}:${mediaId}`, refType: 'chat_media', refId: mediaId },
                  tx,
                );
              }
              await tx.chatMediaUnlock.create({ data: { userId, mediaId, paidWith: 'CREDITS', credits: media.unlockPrice } });
            });
            charged = media.unlockPrice;
          }
        } catch (e) {
          // Another device unlocked it at the same moment: not charged twice.
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return this.result(userId, media, 0);
          throw e;
        }
        return this.result(userId, media, charged, url);
      },
      'Unlock already in progress. Please wait a moment.',
    );
  }

  /** Fresh short-lived URL for media this user has unlocked. */
  async url(userId: string, mediaId: string) {
    const media = await this.findSentToUser(userId, mediaId);
    const owned = await this.prisma.chatMediaUnlock.findUnique({ where: { userId_mediaId: { userId, mediaId } } });
    if (!owned) throw new NotFoundException({ code: 'NOT_UNLOCKED', message: 'Unlock this to view it.' });
    return { url: await this.signed(media), expiresIn: this.ttl(media) };
  }

  private async result(userId: string, media: CompanionMedia, charged: number, url?: string) {
    const [balance, allowance] = await Promise.all([this.wallet.getBalance(userId), this.subs.mediaAllowance(userId)]);
    return {
      media: toChatMediaView(media, true),
      url: url ?? (await this.signed(media)),
      expiresIn: this.ttl(media),
      charged,
      balance,
      allowance,
    };
  }

  private async findSentToUser(userId: string, mediaId: string) {
    const msg = await this.prisma.message.findFirst({ where: { mediaId, session: { userId } }, include: { media: true } });
    if (!msg?.media?.privatePath) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Media not found.' });
    return msg.media;
  }

  private signed(m: CompanionMedia) {
    return this.storage.signedUrl(m.privatePath!, this.ttl(m));
  }

  private ttl(m: CompanionMedia) {
    return m.type === 'VIDEO' ? VIDEO_URL_TTL : this.storage.signedUrlTtl;
  }
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
