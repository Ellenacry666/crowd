import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../types/authenticated-user';

/** Peran yang boleh memakai endpoint /admin/* untuk mengelola acara. */
export const MANAGER_ROLES = [Role.ADMIN, Role.ORGANIZER] as const;

/**
 * Batas kepemilikan data untuk peran pengelola.
 *  - ADMIN: seluruh data (perilaku lama tidak berubah).
 *  - ORGANIZER: hanya acara yang `organizerId`-nya dirinya, beserta turunannya (kategori tiket, kamera, lineup, order, tiket).
 * Sumber daya milik orang lain dijawab 404 (bukan 403) agar keberadaannya tidak bocor.
 */
@Injectable()
export class OwnershipService {
  constructor(private readonly prisma: PrismaService) {}

  isAdmin(user: AuthenticatedUser): boolean {
    return user.role === Role.ADMIN;
  }

  /** Filter Prisma untuk acara yang boleh dikelola; kosong untuk admin. */
  eventScope(user: AuthenticatedUser): Prisma.EventWhereInput {
    return this.isAdmin(user) ? {} : { organizerId: user.id };
  }

  async assertEvent(user: AuthenticatedUser, eventId: string): Promise<void> {
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, ...this.eventScope(user) },
      select: { id: true },
    });
    if (!event) throw new NotFoundException({ message: 'Acara tidak ditemukan', code: 'EVENT_NOT_FOUND' });
  }

  async assertCategory(user: AuthenticatedUser, categoryId: string): Promise<void> {
    const row = await this.prisma.ticketCategory.findFirst({
      where: { id: categoryId, event: this.eventScope(user) },
      select: { id: true },
    });
    if (!row) throw new NotFoundException({ message: 'Kategori tiket tidak ditemukan', code: 'CATEGORY_NOT_FOUND' });
  }

  async assertCamera(user: AuthenticatedUser, cameraId: string): Promise<void> {
    const row = await this.prisma.camera.findFirst({
      where: { id: cameraId, event: this.eventScope(user) },
      select: { id: true },
    });
    if (!row) throw new NotFoundException({ message: 'Kamera tidak ditemukan', code: 'CAMERA_NOT_FOUND' });
  }

  async assertLineup(user: AuthenticatedUser, lineupId: string): Promise<void> {
    const row = await this.prisma.lineup.findFirst({
      where: { id: lineupId, event: this.eventScope(user) },
      select: { id: true },
    });
    if (!row) throw new NotFoundException({ message: 'Lineup tidak ditemukan', code: 'LINEUP_NOT_FOUND' });
  }
}
