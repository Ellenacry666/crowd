import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { isUniqueViolation } from '../common/utils/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrganizerDto, UpdateOrganizerDto } from './dto/organizer.dto';

const SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  _count: { select: { organizedEvents: true, ownedStaff: true } },
} as const;

function shape<T extends { _count: { organizedEvents: number; ownedStaff: number } }>(u: T) {
  const { _count, ...rest } = u;
  return { ...rest, eventCount: _count.organizedEvents, staffCount: _count.ownedStaff };
}

/** Akun penyelenggara hanya dibuat dan diubah oleh ADMIN (controller dibatasi @Roles(ADMIN)). */
@Injectable()
export class OrganizersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateOrganizerDto) {
    const passwordHash = await argon2.hash(dto.password);
    try {
      const user = await this.prisma.user.create({
        data: { name: dto.name, email: dto.email, passwordHash, role: Role.ORGANIZER },
        select: SELECT,
      });
      return shape(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({ message: 'Email sudah terdaftar', code: 'EMAIL_ALREADY_REGISTERED' });
      }
      throw error;
    }
  }

  async list() {
    const users = await this.prisma.user.findMany({
      where: { role: Role.ORGANIZER },
      select: SELECT,
      orderBy: { createdAt: 'desc' },
    });
    return users.map(shape);
  }

  async update(id: string, dto: UpdateOrganizerDto) {
    const existing = await this.prisma.user.findFirst({ where: { id, role: Role.ORGANIZER }, select: { id: true } });
    if (!existing) {
      throw new NotFoundException({ message: 'Penyelenggara tidak ditemukan', code: 'ORGANIZER_NOT_FOUND' });
    }
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name,
        isActive: dto.isActive,
        passwordHash: dto.password ? await argon2.hash(dto.password) : undefined,
      },
      select: SELECT,
    });
    return shape(user);
  }
}
