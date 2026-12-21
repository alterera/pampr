import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppError } from '../common/errors.js';
import type { TokenPack } from '../generated/prisma/client.js';
import type { TokenReason } from '../generated/prisma/enums.js';
import { PrismaService, type Tx } from '../prisma/prisma.service.js';

const HISTORY = 50;

interface Change {
  reason: TokenReason;
  /** What they see next to it. */
  note: string;
  /** Names the purchase or pack. A second change with the same key fails, so nothing counts twice. */
  key: string;
}

const toPackView = ({ id, tokens, priceInr, isActive }: TokenPack) => ({ id, tokens, priceInr, isActive });
const notFound = (message: string) => new NotFoundException({ code: 'NOT_FOUND', message });

/** Token balances. `change` is the only place that touches `users.tokens`, and it always writes the reason next to it. */
@Injectable()
export class TokensService {
  constructor(private readonly prisma: PrismaService) {}

  /** Adds or takes tokens inside the caller's transaction and returns the new balance. Never goes below zero. */
  async change(tx: Tx, userId: string, amount: number, change: Change): Promise<number> {
    const { count } = await tx.user.updateMany({ where: { id: userId, tokens: { gte: -amount } }, data: { tokens: { increment: amount } } });
    if (!count) throw new AppError('NOT_ENOUGH_TOKENS', 'You don’t have enough tokens for this.', HttpStatus.PAYMENT_REQUIRED);
    const { tokens: balance } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { tokens: true } });
    await tx.tokenEntry.create({ data: { userId, amount, balance, ...change } });
    return balance;
  }

  async mine(userId: string) {
    const [user, packs, history] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { tokens: true } }),
      this.packs(),
      this.prisma.tokenEntry.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: HISTORY, select: { id: true, amount: true, reason: true, note: true, createdAt: true } }),
    ]);
    return { balance: user.tokens, packs, history };
  }

  async packs(all = false) {
    const rows = await this.prisma.tokenPack.findMany({ where: all ? {} : { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { tokens: 'asc' }] });
    return rows.map(toPackView);
  }

  async findPack(id: string) {
    const pack = await this.prisma.tokenPack.findFirst({ where: { id, isActive: true } });
    if (!pack) throw notFound('That token pack isn’t on sale any more.');
    return pack;
  }

  // ---------- Admin ----------

  async createPack(data: { tokens: number; priceInr: number }) {
    const { _max } = await this.prisma.tokenPack.aggregate({ _max: { sortOrder: true } });
    return toPackView(await this.prisma.tokenPack.create({ data: { ...data, sortOrder: (_max.sortOrder ?? 0) + 1 } }));
  }

  async updatePack(id: string, data: { tokens?: number; priceInr?: number; isActive?: boolean }) {
    if (!(await this.prisma.tokenPack.count({ where: { id } }))) throw notFound('Token pack not found.');
    return toPackView(await this.prisma.tokenPack.update({ where: { id }, data }));
  }

  /** Support: give tokens, or take some back after a refund. */
  async adjust(email: string, amount: number, note: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() }, select: { id: true, tokens: true } });
    if (!user) throw notFound('No user with that email. They must sign in once first.');
    if (user.tokens + amount < 0) throw new AppError('NOT_ENOUGH_TOKENS', `They only have ${user.tokens} tokens.`, HttpStatus.CONFLICT);
    const change: Change = { reason: 'ADMIN', note: note || (amount > 0 ? 'From Pampr' : 'Taken back by Pampr'), key: `admin:${randomUUID()}` };
    return { balance: await this.prisma.$transaction((tx) => this.change(tx, user.id, amount, change)) };
  }
}
