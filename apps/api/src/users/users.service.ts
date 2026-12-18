import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type User } from '../generated/prisma/client.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UsersService {
  private readonly adminEmails: Set<string>;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.adminEmails = new Set(
      config
        .get('ADMIN_EMAILS', { infer: true })
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    );
  }

  /** Returns our user row for a Supabase auth user, creating it on first sign-in. */
  async findOrCreate(id: string, email: string): Promise<User> {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (existing) return existing;
    try {
      return await this.prisma.user.create({
        data: { id, email, role: this.adminEmails.has(email) ? 'ADMIN' : 'USER' },
      });
    } catch (e) {
      // Two first requests raced; the other one created the row.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return this.prisma.user.findUniqueOrThrow({ where: { id } });
      }
      throw e;
    }
  }

  async confirmAge(id: string): Promise<User> {
    return this.prisma.user.update({
      where: { id, ageConfirmedAt: null },
      data: { ageConfirmedAt: new Date() },
    }).catch(async (e: unknown) => {
      // Already confirmed — idempotent.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        return this.prisma.user.findUniqueOrThrow({ where: { id } });
      }
      throw e;
    });
  }
}

export function toMeDto(u: User) {
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    creditBalance: u.creditBalance,
    ageConfirmed: u.ageConfirmedAt !== null,
  };
}
