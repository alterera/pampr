import type { ReplyMood, TestChatReply } from '@pampr/contracts';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PremiumRequiredError } from '../common/errors.js';
import type { CompanionMedia } from '../generated/prisma/client.js';
import { toChatMediaView } from '../media/media.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { LockService } from '../redis/lock.service.js';
import { StorageService } from '../storage/storage.service.js';
import { EntitlementsService } from '../subscriptions/entitlements.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { fitScore, playsAlong, readMediaRequest } from './media-request.js';

/** Items offered to the LLM when nobody asked (keeps the prompt short). */
const OFFER_SIZE = 8;
/** Without a request, the companion may send media at most every N replies. */
const MIN_REPLIES_BETWEEN_MEDIA = 4;
const VIDEO_URL_TTL = 15 * 60;
/** Photos inside a chat or a gallery: long enough to scroll through them. The app asks for a fresh link after that. */
const VIEW_URL_TTL = 15 * 60;
const PHOTOS_PAGE = 60;

export interface MediaContext {
  companionId: string;
  content: string;
  /** Teases once before the first photo in a chat. */
  tease: boolean;
  mood: ReplyMood;
  /** Library items this chat already has. */
  sentIds: string[];
  repliesSinceMedia: number;
  /** Their message before this one. */
  previous?: string;
}

/**
 * What happens with photos in this reply. When they ask, the code picks the item and attaches it; the model only writes
 * the words, so it can't forget. When nobody asked, the model may choose from a short list (see media-tag.ts).
 */
export interface MediaPlan {
  photo: TestChatReply['photo'];
  instructions: string;
  /** Goes out with the reply, whatever the model writes. */
  attach: CompanionMedia | null;
  /** Short code (m1…) → item the model may send by itself. */
  offered: Map<string, CompanionMedia>;
}

const plan = (photo: MediaPlan['photo'], instructions = '', attach: CompanionMedia | null = null, offered = new Map<string, CompanionMedia>()): MediaPlan => ({ photo, instructions, attach, offered });
const kindOf = (m: CompanionMedia) => (m.type === 'VIDEO' ? 'video' : 'photo');

/**
 * Photos/videos inside chat: which library items the companion may send, the
 * per-user locked/unlocked view, and opening it (Premium, or a free try).
 */
@Injectable()
export class ChatMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly locks: LockService,
    private readonly subs: SubscriptionsService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async plan(c: MediaContext): Promise<MediaPlan> {
    if (c.mood === 'CRISIS') return plan('NONE');
    const before = c.previous ? readMediaRequest(c.previous) : null;
    let request = readMediaRequest(c.content);
    const first = c.sentIds.length === 0;
    // She teased last time and they went along with it, so now it comes.
    const teased = c.tease && first && before !== null && c.repliesSinceMedia > 0;
    if (!request && teased && playsAlong(c.content)) request = before;

    if (!request && (c.repliesSinceMedia < MIN_REPLIES_BETWEEN_MEDIA || (c.mood !== 'CASUAL' && c.mood !== 'INTIMATE'))) return plan('NONE');

    const items = await this.prisma.companionMedia.findMany({
      where: { companionId: c.companionId, isLive: true, status: 'READY', id: { notIn: c.sentIds } },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    if (!request) {
      const offer = shuffle(items.filter((m) => c.mood === 'INTIMATE' || !m.tags.some((t) => t.toLowerCase() === 'explicit'))).slice(0, OFFER_SIZE);
      if (!offer.length) return plan('NONE');
      const offered = new Map(offer.map((m, i) => [`m${i + 1}`, m]));
      const list = [...offered].map(([code, m]) => `${code}: ${m.caption || 'untitled'} (${kindOf(m)})`).join('\n');
      return plan(
        'OFFERED',
        `--- Photos and videos you can send ---
${list}
Only if one fits this moment naturally, send it by starting your reply with its tag, e.g. [[SEND:m1]]. Most replies need none.`,
        null,
        offered,
      );
    }

    if (!items.length) {
      return plan(
        'EMPTY',
        `--- Photos ---
They want to see a photo and you have none to send right now. Stay in character and dodge it playfully with something from your day. Don't promise one, and don't pretend to send one.`,
      );
    }
    if (c.tease && first && !teased) {
      return plan('TEASED', `--- Photos ---\nThey asked to see you. Tease them once before you send it: make them say please, or ask what they'd do for it. Nothing is being sent with this reply.`);
    }
    const wanted = request;
    const text = `${teased ? c.previous : ''} ${c.content}`;
    const [best] = shuffle(items)
      .map((m) => ({ m, score: fitScore(m, wanted, text, c.mood === 'INTIMATE') - (m.publicUrl ? 1 : 0) })) // they may have seen the profile already
      .sort((x, y) => y.score - x.score);
    return plan(
      'SENT',
      `--- Photos ---
This ${kindOf(best.m)} of you goes out with your reply: "${best.m.caption}".
Write one short line to go with it, as if you just sent it. Don't describe it. If it isn't quite what they asked for, be playful about that.`,
      best.m,
    );
  }

  /** Per-user view for messages that carry media. */
  async views(userId: string, media: CompanionMedia[]) {
    const ids = [...new Set(media.map((m) => m.id))];
    const premium = ids.length > 0 && (await this.subs.isPremium(userId));
    const owned =
      ids.length && !premium ? new Set((await this.prisma.chatMediaUnlock.findMany({ where: { userId, mediaId: { in: ids } }, select: { mediaId: true } })).map((u) => u.mediaId)) : new Set<string>();
    const open = media.filter((m) => premium || m.publicUrl || owned.has(m.id));
    const signed = await this.storage.signedUrls(
      open.flatMap((m) => (m.publicUrl ? [] : (m.privatePath ?? []))),
      VIEW_URL_TTL,
    );
    const urls = new Map(open.map((m) => [m.id, m.publicUrl ?? signed.get(m.privatePath ?? '') ?? null]));
    return new Map(media.map((m) => [m.id, toChatMediaView(m, urls.get(m.id) ?? null)]));
  }

  /** Everything companions have sent this user, newest first. `before` is the id of the last message already shown. */
  async mine(userId: string, before?: string) {
    const last = before ? await this.prisma.message.findFirst({ where: { id: before, session: { userId } }, select: { id: true, createdAt: true } }) : null;
    if (before && !last) throw new NotFoundException({ code: 'NOT_FOUND', message: 'That photo isn’t here any more.' });
    const rows = await this.prisma.message.findMany({
      where: {
        mediaId: { not: null },
        session: { userId },
        ...(last && { OR: [{ createdAt: { lt: last.createdAt } }, { createdAt: last.createdAt, id: { lt: last.id } }] }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PHOTOS_PAGE + 1,
      include: { media: true, session: { select: { companion: { select: { id: true, name: true, profilePhotoUrl: true } } } } },
    });
    const shown = rows.slice(0, PHOTOS_PAGE);
    const [views, freeMediaLeft] = await Promise.all([
      this.views(
        userId,
        shown.map((r) => r.media!),
      ),
      this.entitlements.freeMediaLeft(userId),
    ]);
    return {
      items: shown.map((r) => ({ id: r.id, companion: r.session.companion, media: views.get(r.mediaId!)!, sentAt: r.createdAt })),
      nextCursor: rows.length > PHOTOS_PAGE ? shown.at(-1)!.id : null,
      freeMediaLeft,
    };
  }

  /** Free users can open a few items, once each. Premium opens everything, so it needs no record. */
  async unlock(userId: string, mediaId: string) {
    const media = await this.findSentToUser(userId, mediaId);
    if (!(await this.canOpen(userId, media))) {
      await this.locks.withLock(
        `unlock:${userId}`,
        15_000,
        async () => {
          if ((await this.entitlements.freeMediaLeft(userId)) < 1) throw new PremiumRequiredError('Go Premium to open every photo and video in your chats.');
          await this.prisma.chatMediaUnlock.upsert({ where: { userId_mediaId: { userId, mediaId } }, create: { userId, mediaId }, update: {} });
        },
        'One moment, still opening the last one.',
      );
    }
    const url = await this.link(media);
    return {
      media: toChatMediaView(media, url),
      url,
      expiresIn: this.ttl(media),
      freeMediaLeft: await this.entitlements.freeMediaLeft(userId),
    };
  }

  /** Fresh short-lived URL for media this user can open. */
  async url(userId: string, mediaId: string) {
    const media = await this.findSentToUser(userId, mediaId);
    if (!(await this.canOpen(userId, media))) throw new PremiumRequiredError();
    return { url: await this.link(media), expiresIn: this.ttl(media) };
  }

  private async canOpen(userId: string, { id: mediaId, publicUrl }: CompanionMedia) {
    if (publicUrl || (await this.subs.isPremium(userId))) return true;
    return (await this.prisma.chatMediaUnlock.findUnique({ where: { userId_mediaId: { userId, mediaId } } })) !== null;
  }

  private async findSentToUser(userId: string, mediaId: string) {
    const msg = await this.prisma.message.findFirst({ where: { mediaId, session: { userId } }, include: { media: true } });
    if (!msg?.media?.privatePath && !msg?.media?.publicUrl) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Media not found.' });
    return msg.media;
  }

  private async link(m: CompanionMedia) {
    return m.publicUrl ?? (await this.storage.signedUrl(m.privatePath!, this.ttl(m)));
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
