import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { OwnershipService } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { isUniqueViolation } from '../common/utils/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto, UpdateStaffDto } from './dto/staff.dto';

const STAFF_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  organizerId: true,
  organizer: { select: { id: true, name: true } },
  staffAssignments: { select: { eventId: true } },
} as const;

@Injectable()
export class StaffAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: OwnershipService,
  ) {}

  /** Penyelenggara hanya boleh menyentuh petugas miliknya; admin tidak dibatasi. */
  private staffScope(actor: AuthenticatedUser): Prisma.UserWhereInput {
    return actor.role === Role.ORGANIZER ? { organizerId: actor.id } : {};
  }

  private shape<T extends { staffAssignments: { eventId: string }[] }>(u: T) {
    const { staffAssignments, ...rest } = u;
    return { ...rest, eventIds: staffAssignments.map((a) => a.eventId) };
  }

  async create(dto: CreateStaffDto, actor: AuthenticatedUser) {
    const passwordHash = await argon2.hash(dto.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          name: dto.name,
          email: dto.email,
          passwordHash,
          role: Role.GATE_STAFF,
          // Akun yang dibuat penyelenggara menjadi miliknya; buatan admin tetap tanpa pemilik (perilaku lama).
          organizerId: actor.role === Role.ORGANIZER ? actor.id : null,
        },
        select: STAFF_SELECT,
      });
      return this.shape(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException({ message: 'Email sudah terdaftar', code: 'EMAIL_ALREADY_REGISTERED' });
      }
      throw error;
    }
  }

  async list(actor: AuthenticatedUser) {
    const users = await this.prisma.user.findMany({
      where: { role: Role.GATE_STAFF, ...this.staffScope(actor) },
      select: STAFF_SELECT,
      orderBy: { createdAt: 'desc' },
    });
    return users.map((u) => this.shape(u));
  }

  async update(id: string, dto: UpdateStaffDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.user.findFirst({
      where: { id, role: Role.GATE_STAFF, ...this.staffScope(actor) },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException({ message: 'Petugas tidak ditemukan', code: 'STAFF_NOT_FOUND' });
    }
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name,
        isActive: dto.isActive,
        passwordHash: dto.password ? await argon2.hash(dto.password) : undefined,
      },
      select: STAFF_SELECT,
    });
    return this.shape(user);
  }

  async assign(eventId: string, staffIds: string[], actor: AuthenticatedUser) {
    await this.ownership.assertEvent(actor, eventId); // 404 bila bukan acara miliknya
    const staff = await this.prisma.user.findMany({
      where: { id: { in: staffIds }, role: Role.GATE_STAFF, ...this.staffScope(actor) },
      select: { id: true },
    });
    if (staff.length !== staffIds.length) {
      throw new BadRequestException({
        message: 'Beberapa id bukan akun petugas (GATE_STAFF)',
        code: 'INVALID_STAFF',
      });
    }
    await this.prisma.$transaction([
      // PUT mengganti daftar. Admin mengganti seluruhnya (perilaku lama); penyelenggara hanya mengganti
      // penugasan petugas miliknya, sehingga penugasan petugas lain pada acara itu tidak terhapus.
      this.prisma.staffAssignment.deleteMany({
        where: actor.role === Role.ORGANIZER ? { eventId, staff: { organizerId: actor.id } } : { eventId },
      }),
      this.prisma.staffAssignment.createMany({
        data: staffIds.map((staffId) => ({ staffId, eventId })),
      }),
    ]);
    return { eventId, staffIds };
  }
}
