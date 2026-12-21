import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { AppError, PremiumRequiredError } from '../common/errors.js';
import { likedBy, miniSelect } from '../content/dto.js';
import { FilesService } from '../files/files.service.js';
import { Prisma } from '../generated/prisma/client.js';
import type { InterestedIn } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { TokensService } from '../tokens/tokens.service.js';

const packInclude = {
  companion: { select: miniSelect },
  items: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], include: { file: true } },
} satisfies Prisma.PackInclude;
type PackRow = Prisma.PackGetPayload<{ include: typeof packInclude }>;

/** Private content: a companion's photos and videos behind one token price. Only a blurred cover shows until it's bought. */
@Injectable()
export class PacksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly subs: SubscriptionsService,
    private readonly tokens: TokensService,
  ) {}

  /** Everything on sale from the companions they like. */
  async list(user: { id: string; interestedIn: InterestedIn | null }, take?: number) {
    return this.cards(user.id, { isLive: true, companion: likedBy(user.interestedIn) }, take);
  }

  /** What they bought, also when it isn't on sale any more. */
  owned(userId: string) {
    return this.cards(userId, { unlocks: { some: { userId } } });
  }

  async cards(userId: string, where: Prisma.PackWhereInput, take?: number) {
    const rows = await this.prisma.pack.findMany({ where: { AND: [where, { items: { some: {} } }] }, include: packInclude, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], take });
    const mine = await this.prisma.packUnlock.findMany({ where: { userId, packId: { in: rows.map((r) => r.id) } }, select: { packId: true } });
    const owned = new Set(mine.map((u) => u.packId));
    const open = await this.files.open(rows.filter((r) => owned.has(r.id)).map((r) => r.items[0].file));
    return rows.map((r) => toCard(r, owned.has(r.id), owned.has(r.id) ? open.still(r.items[0].file) : r.items[0].file.blurUrl));
  }

  async page(userId: string, id: string) {
    const unlock = await this.prisma.packUnlock.findUnique({ where: { userId_packId: { userId, packId: id } } });
    const row = await this.prisma.pack.findFirst({ where: { id, items: { some: {} }, ...(unlock ? {} : { isLive: true, companion: { isActive: true } }) }, include: packInclude });
    if (!row) throw notFound();
    const open = unlock && (await this.files.open(row.items.map((i) => i.file)));
    return {
      ...toCard(row, !!unlock, open ? open.still(row.items[0].file) : row.items[0].file.blurUrl),
      description: row.description,
      items: row.items.map(({ id: itemId, caption, file }) => ({
        id: itemId,
        fileId: file.id,
        type: file.type,
        caption,
        seconds: file.seconds,
        previewUrl: open ? open.still(file) : file.blurUrl,
        url: open ? open.url(file) : null,
      })),
    };
  }

  /**
   * Spends the tokens and opens the pack for good, in one transaction. `price` is what they saw, so a price that changed
   * in the meantime is never charged. Opening it a second time costs nothing.
   */
  async unlock(userId: string, id: string, price: number) {
    const key = { userId_packId: { userId, packId: id } };
    if (!(await this.prisma.packUnlock.findUnique({ where: key }))) {
      const pack = await this.prisma.pack.findFirst({ where: { id, isLive: true, companion: { isActive: true }, items: { some: {} } }, include: { companion: { select: { name: true } } } });
      if (!pack) throw notFound();
      if (!(await this.subs.isPremium(userId))) throw new PremiumRequiredError(`${pack.companion.name}’s private content is for Premium members. Tokens to open it come with Premium.`);
      if (pack.priceTokens !== price) throw new AppError('PRICE_CHANGED', `The price is now ${pack.priceTokens} tokens. Nothing was spent.`, HttpStatus.CONFLICT);
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.packUnlock.create({ data: { userId, packId: id, tokens: price } });
          await this.tokens.change(tx, userId, -price, { reason: 'PACK', note: `${pack.title}, ${pack.companion.name}`, key: `pack:${userId}:${id}` });
        });
      } catch (e) {
        // A double tap: the other request bought it.
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    const { tokens } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { tokens: true } });
    return { pack: await this.page(userId, id), tokens };
  }
}

function toCard(r: PackRow, owned: boolean, coverUrl: string | null) {
  const videos = r.items.filter((i) => i.file.type === 'VIDEO').length;
  return { id: r.id, title: r.title, companion: r.companion, coverUrl, photos: r.items.length - videos, videos, priceTokens: r.priceTokens, owned };
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'This pack isn’t here any more.' });
