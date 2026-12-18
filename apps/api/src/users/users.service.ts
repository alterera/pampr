import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type User } from '../generated/prisma/client.js';
import type { Role } from '../generated/prisma/enums.js';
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

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Emails in ADMIN_EMAILS become ADMIN when their account is created (founder bootstrap). */
  roleFor(email: string): Role {
    return this.adminEmails.has(email.trim().toLowerCase()) ? 'ADMIN' : 'USER';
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
