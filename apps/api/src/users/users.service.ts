import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppError } from '../common/errors.js';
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

  async updatePreferences(id: string, data: { interestedIn?: User['interestedIn']; allowPings?: boolean; nickname?: string }): Promise<User> {
    // In a live room it would look as if the companion wrote it.
    if (data.nickname && (await this.prisma.companion.count({ where: { name: { equals: data.nickname, mode: 'insensitive' } } }))) {
      throw new AppError('VALIDATION_FAILED', 'nickname: That’s the name of a companion. Pick another one.', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    return this.prisma.user.update({ where: { id }, data });
  }

  /** How many messages wait for them. */
  async unread(id: string) {
    const { _sum } = await this.prisma.chatSession.aggregate({ where: { userId: id, companion: { isActive: true } }, _sum: { unread: true } });
    return _sum.unread ?? 0;
  }

  async confirmAge(id: string): Promise<User> {
    return this.prisma.user
      .update({
        where: { id, ageConfirmedAt: null },
        data: { ageConfirmedAt: new Date() },
      })
      .catch(async (e: unknown) => {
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
    ageConfirmed: u.ageConfirmedAt !== null,
    interestedIn: u.interestedIn,
    allowPings: u.allowPings,
    tokens: u.tokens,
    nickname: u.nickname,
  };
}
