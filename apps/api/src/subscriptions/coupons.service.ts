import { ConflictException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { AppError } from '../common/errors.js';
import { Prisma, type Coupon } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeCode, type PlanCode } from './pricing.js';

export interface CouponInput {
  code: string;
  description: string;
  type: 'PERCENT' | 'FLAT';
  value: number;
  maxDiscountInr: number | null;
  planCodes: string[];
  startsAt: Date | null;
  expiresAt: Date | null;
  maxRedemptions: number | null;
  perUserLimit: number;
  newSubscribersOnly: boolean;
  isActive: boolean;
}

/** Admin CRUD for promo codes, with usage counts. The redemption rules live in PromoService. */
@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const [coupons, counts] = await Promise.all([
      this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.couponRedemption.groupBy({
        by: ['couponId', 'status'],
        where: { OR: [{ status: 'REDEEMED' }, { status: 'RESERVED', reservedUntil: { gt: new Date() } }] },
        _count: { _all: true },
      }),
    ]);
    const usage = new Map<string, { redeemed: number; reserved: number }>();
    for (const c of counts) {
      const u = usage.get(c.couponId) ?? { redeemed: 0, reserved: 0 };
      if (c.status === 'REDEEMED') u.redeemed = c._count._all;
      else u.reserved = c._count._all;
      usage.set(c.couponId, u);
    }
    return coupons.map((c) => toCouponView(c, usage.get(c.id)));
  }

  async create(input: CouponInput, createdById: string) {
    this.validate(input);
    try {
      const c = await this.prisma.coupon.create({ data: { ...input, code: normalizeCode(input.code), createdById } });
      return toCouponView(c);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException({ code: 'COUPON_EXISTS', message: 'A coupon with that code already exists.' });
      }
      throw e;
    }
  }

  /** The code itself is fixed once created (it may already be printed or redeemed). */
  async update(id: string, input: Partial<Omit<CouponInput, 'code'>>) {
    const existing = await this.prisma.coupon.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Coupon not found.' });
    this.validate({ ...existing, ...input });
    const c = await this.prisma.coupon.update({ where: { id }, data: input });
    return toCouponView(c);
  }

  async redemptions(id: string) {
    const rows = await this.prisma.couponRedemption.findMany({
      where: { couponId: id },
      include: { user: { select: { email: true } }, subscription: { select: { plan: { select: { code: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const now = new Date();
    return rows.map((r) => ({
      id: r.id,
      userEmail: r.user.email,
      planCode: r.subscription.plan.code as PlanCode,
      discountInr: r.discountInr,
      // A reservation past its hold time no longer counts against limits.
      status: r.status === 'RESERVED' && r.reservedUntil <= now ? 'RELEASED' : r.status,
      createdAt: r.createdAt,
    }));
  }

  private validate(c: Pick<CouponInput, 'type' | 'value' | 'startsAt' | 'expiresAt'>) {
    if (c.type === 'PERCENT' && (c.value < 1 || c.value > 100)) {
      throw new AppError('VALIDATION_FAILED', 'Percent discounts must be between 1 and 100.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    if (c.startsAt && c.expiresAt && c.startsAt >= c.expiresAt) {
      throw new AppError('VALIDATION_FAILED', 'The end date must be after the start date.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
  }
}

function toCouponView(c: Coupon, usage = { redeemed: 0, reserved: 0 }) {
  return {
    id: c.id,
    code: c.code,
    description: c.description,
    type: c.type,
    value: c.value,
    maxDiscountInr: c.maxDiscountInr,
    planCodes: c.planCodes as PlanCode[],
    startsAt: c.startsAt,
    expiresAt: c.expiresAt,
    maxRedemptions: c.maxRedemptions,
    perUserLimit: c.perUserLimit,
    newSubscribersOnly: c.newSubscribersOnly,
    isActive: c.isActive,
    createdAt: c.createdAt,
    redeemedCount: usage.redeemed,
    reservedCount: usage.reserved,
  };
}
