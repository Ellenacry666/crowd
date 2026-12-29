import { NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../types/authenticated-user';
import { OwnershipService } from './ownership.service';

const admin: AuthenticatedUser = { id: 'adm', name: 'A', email: 'a@x', role: Role.ADMIN };
const orgA: AuthenticatedUser = { id: 'orgA', name: 'OA', email: 'oa@x', role: Role.ORGANIZER };

// Fake Prisma: acara E1 milik orgA, E2 milik orgB, E3 tanpa pemilik (milik admin). Anak-anak mengikuti acaranya.
const events = [
  { id: 'E1', organizerId: 'orgA' },
  { id: 'E2', organizerId: 'orgB' },
  { id: 'E3', organizerId: null },
];
const children = [
  { id: 'C1', eventId: 'E1' }, { id: 'C2', eventId: 'E2' }, { id: 'C3', eventId: 'E3' },
];
const match = (e: { organizerId: string | null }, scope: any) => !scope.organizerId || e.organizerId === scope.organizerId;
const childModel = {
  findFirst: async ({ where }: any) => {
    const row = children.find((c) => c.id === where.id);
    const ev = row && events.find((e) => e.id === row.eventId);
    return row && ev && match(ev, where.event) ? { id: row.id } : null;
  },
};
const prisma: any = {
  event: {
    findFirst: async ({ where }: any) => {
      const e = events.find((x) => x.id === where.id);
      return e && match(e, where) ? { id: e.id } : null;
    },
  },
  ticketCategory: childModel,
  camera: childModel,
  lineup: childModel,
};
const svc = new OwnershipService(prisma);

describe('OwnershipService', () => {
  it('eventScope: admin tanpa batas, penyelenggara dibatasi ke dirinya', () => {
    expect(svc.eventScope(admin)).toEqual({});
    expect(svc.eventScope(orgA)).toEqual({ organizerId: 'orgA' });
  });

  it('admin boleh mengakses acara mana pun, termasuk yang tanpa pemilik', async () => {
    for (const id of ['E1', 'E2', 'E3']) await expect(svc.assertEvent(admin, id)).resolves.toBeUndefined();
  });

  it('penyelenggara hanya acara miliknya; acara orang lain, acara admin, dan acara tak ada dijawab 404', async () => {
    await expect(svc.assertEvent(orgA, 'E1')).resolves.toBeUndefined();
    for (const id of ['E2', 'E3', 'NOPE']) {
      await expect(svc.assertEvent(orgA, id)).rejects.toMatchObject({ response: { code: 'EVENT_NOT_FOUND' } });
      await expect(svc.assertEvent(orgA, id)).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it.each([
    ['assertCategory', 'CATEGORY_NOT_FOUND'],
    ['assertCamera', 'CAMERA_NOT_FOUND'],
    ['assertLineup', 'LINEUP_NOT_FOUND'],
  ] as const)('%s mengikuti kepemilikan acara induknya', async (method, code) => {
    await expect(svc[method](orgA, 'C1')).resolves.toBeUndefined(); // acara miliknya
    await expect(svc[method](orgA, 'C2')).rejects.toMatchObject({ response: { code } }); // acara orang lain
    await expect(svc[method](orgA, 'C3')).rejects.toMatchObject({ response: { code } }); // acara admin
    await expect(svc[method](admin, 'C2')).resolves.toBeUndefined(); // admin tidak dibatasi
  });
});
