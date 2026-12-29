import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { OrganizersService } from './organizers.service';

function make(createImpl?: (a: any) => any) {
  const calls: any = { created: [], list: [], updated: [] };
  const prisma: any = {
    user: {
      create: async (a: any) => { calls.created.push(a); if (createImpl) return createImpl(a); return { id: 'o1', _count: { organizedEvents: 0, ownedStaff: 0 }, ...a.data }; },
      findMany: async (a: any) => { calls.list.push(a); return [{ id: 'o1', _count: { organizedEvents: 2, ownedStaff: 3 } }]; },
      findFirst: async ({ where }: any) => (where.id === 'o1' && where.role === 'ORGANIZER' ? { id: 'o1' } : null),
      update: async (a: any) => { calls.updated.push(a); return { id: 'o1', _count: { organizedEvents: 0, ownedStaff: 0 } }; },
    },
  };
  return { svc: new OrganizersService(prisma), calls };
}

describe('OrganizersService', () => {
  it('membuat akun dengan role ORGANIZER dan menyimpan password sebagai hash', async () => {
    const { svc, calls } = make();
    await svc.create({ name: 'Panitia A', email: 'a@x.id', password: 'Panitia123' });
    const data = calls.created[0].data;
    expect(data.role).toBe('ORGANIZER');
    expect(data.passwordHash).toMatch(/^\$argon2/);
    expect(JSON.stringify(calls.created[0])).not.toContain('Panitia123');
  });

  it('email sudah terdaftar menjadi 409', async () => {
    const { svc } = make(() => { throw new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }); });
    await expect(svc.create({ name: 'Panitia A', email: 'a@x.id', password: 'Panitia123' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('daftar hanya ORGANIZER, dengan jumlah acara dan petugas', async () => {
    const { svc, calls } = make();
    const rows = await svc.list();
    expect(calls.list[0].where).toEqual({ role: 'ORGANIZER' });
    expect(rows[0]).toMatchObject({ eventCount: 2, staffCount: 3 });
  });

  it('mengubah akun yang bukan penyelenggara (mis. petugas atau pelanggan) = 404', async () => {
    const { svc } = make();
    await expect(svc.update('u-lain', { name: 'x' })).rejects.toMatchObject({ response: { code: 'ORGANIZER_NOT_FOUND' } });
    await expect(svc.update('o1', { isActive: false })).resolves.toBeDefined();
  });
});
