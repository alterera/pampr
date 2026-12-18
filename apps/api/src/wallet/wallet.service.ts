import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type CreditLedger } from '../generated/prisma/client.js';
import type { LedgerType } from '../generated/prisma/enums.js';
import { InsufficientCreditsError } from '../common/errors.js';
import { PrismaService, type Tx } from '../prisma/prisma.service.js';

export interface CreditMutation {
  userId: string;
  amount: number; // always positive; direction comes from credit()/debit()
  type: LedgerType;
  /** Unique per logical operation, e.g. `payment:cashfree:<cf_payment_id>` or `unlock:<user>:<post>`. */
  idempotencyKey: string;
  refType?: string;
  refId?: string;
}

export interface MutationResult {
  entry: CreditLedger;
  balance: number;
  /** true if this idempotency key was already applied and nothing changed. */
  replayed: boolean;
}

/**
 * The only code allowed to change credit balances.
 *
 * Guarantees (enforced by Postgres, not by the caller):
 *  - Every change writes exactly one append-only ledger row in the same transaction.
 *  - Debits use a conditional UPDATE (balance >= amount), so concurrent spends can never
 *    push a balance below zero; a CHECK constraint backs this up.
 *  - Idempotency keys are UNIQUE, so retries (webhooks, double-clicks) apply once.
 */
@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  credit(m: CreditMutation, tx?: Tx): Promise<MutationResult> {
    return this.apply(m, +1, tx);
  }

  debit(m: CreditMutation, tx?: Tx): Promise<MutationResult> {
    return this.apply(m, -1, tx);
  }

  async getBalance(userId: string): Promise<number> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { creditBalance: true } });
    if (!u) throw new NotFoundException();
    return u.creditBalance;
  }

  async listLedger(userId: string, limit = 50, cursor?: string) {
    const take = Math.min(Math.max(limit, 1), 100);
    const rows = await this.prisma.creditLedger.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, type: true, amount: true, balanceAfter: true, refType: true, refId: true, createdAt: true },
    });
    const hasMore = rows.length > take;
    const items = hasMore ? rows.slice(0, take) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
  }

  private async apply(m: CreditMutation, sign: 1 | -1, outerTx?: Tx): Promise<MutationResult> {
    if (!Number.isInteger(m.amount) || m.amount <= 0) {
      throw new BadRequestException('amount must be a positive integer');
    }
    const db = outerTx ?? this.prisma;

    // Fast path for retries (webhook redelivery, double-click).
    const existing = await db.creditLedger.findUnique({ where: { idempotencyKey: m.idempotencyKey } });
    if (existing) return this.toReplay(existing, m);

    const delta = sign * m.amount;
    let rows: CreditLedger[];
    try {
      // ONE statement = atomic, one round trip, row lock held only for the statement.
      // If the ledger INSERT fails (duplicate idempotency key) the whole statement,
      // including the balance UPDATE, is rolled back by Postgres.
      rows = await db.$queryRaw<CreditLedger[]>`
        WITH upd AS (
          UPDATE "users"
             SET "creditBalance" = "creditBalance" + ${delta}, "updatedAt" = now()
           WHERE "id" = ${m.userId}::uuid
             AND "creditBalance" + ${delta} >= 0
       RETURNING "creditBalance"
        )
        INSERT INTO "credit_ledger" ("id", "userId", "type", "amount", "balanceAfter", "idempotencyKey", "refType", "refId")
        SELECT gen_random_uuid(), ${m.userId}::uuid, ${m.type}::"LedgerType", ${delta}, upd."creditBalance",
               ${m.idempotencyKey}, ${m.refType ?? null}, ${m.refId ?? null}
          FROM upd
     RETURNING *`;
    } catch (e) {
      // Same key applied concurrently and the other request won. Inside an outer
      // transaction we cannot recover (it is aborted), so let the caller retry.
      if (!outerTx && isUniqueViolation(e)) return this.replay(this.prisma, m);
      throw e;
    }

    if (rows.length === 0) {
      const user = await db.user.findUnique({ where: { id: m.userId }, select: { creditBalance: true } });
      if (!user) throw new NotFoundException('User not found');
      throw new InsufficientCreditsError(m.amount, user.creditBalance);
    }
    const entry = rows[0];
    return { entry, balance: entry.balanceAfter, replayed: false };
  }

  private async replay(db: PrismaService | Tx, m: CreditMutation): Promise<MutationResult> {
    const existing = await db.creditLedger.findUniqueOrThrow({ where: { idempotencyKey: m.idempotencyKey } });
    return this.toReplay(existing, m);
  }

  private async toReplay(existing: CreditLedger, m: CreditMutation): Promise<MutationResult> {
    if (existing.userId !== m.userId) {
      throw new BadRequestException('idempotency key already used by another user');
    }
    const balance = await this.getBalance(m.userId);
    return { entry: existing, balance, replayed: true };
  }
}

/** Postgres unique_violation (23505), however the driver adapter surfaces it. */
function isUniqueViolation(e: unknown): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') return true;
    const meta = e.meta as { code?: string; driverAdapterError?: { cause?: { code?: string; originalCode?: string } } } | undefined;
    const cause = meta?.driverAdapterError?.cause;
    if (meta?.code === '23505' || cause?.code === '23505' || cause?.originalCode === '23505') return true;
  }
  return /23505|unique constraint/i.test(String((e as Error)?.message ?? ''));
}
