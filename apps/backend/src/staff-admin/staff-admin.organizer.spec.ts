import { Role } from '@prisma/client';
import { OwnershipService } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { StaffAdminService } from './staff-admin.service';

const admin: AuthenticatedUser = { id: 'adm', name: 'A', email: 'a@x', role: Role.ADMIN };
const org: AuthenticatedUser = { id: 'orgA', name: 'OA', email: 'oa@x', role: Role.ORGANIZER };

// Staf: s1 & s2 milik orgA, s3 milik orgB, s4 milik admin (tanpa pemilik). Acara E1 milik orgA, E2 milik orgB.
const staff = [
  { id: 's1', organizerId: 'orgA' }, { id: 's2', organizerId: 'orgA' },
  { id: 's3', organizerId: 'orgB' }, { id: 's4', organizerId: null },
];
const events = [{ id: 'E1', organizerId: 'orgA' }, { id: 'E2', organizerId: 'orgB' }];

function make() {
  const calls: any = { created: [], findMany: [], deleteMany: [], createMany: [], updated: [] };
  const prisma: any = {
    event: { findFirst: async ({ where }: any) => {
      const e = events.find((x) => x.id === where.id && (!where.organizerId || x.organizerId === where.organizerId));
      return e ? { id: e.id } : null;
    } },
    user: {
      create: async (a: any) => { calls.created.push(a); return { id: 'new', staffAssignments: [], ...a.data }; },
      findMany: async (a: any) => {
        calls.findMany.push(a);
        const ids = a.where.id?.in;
        return staff.filter((s) => (!ids || ids.includes(s.id)) && (!a.where.organizerId || s.organizerId === a.where.organizerId)).map((s) => ({ id: s.id, staffAssignments: [] }));
      },
      findFirst: async ({ where }: any) => {
        const s = staff.find((x) => x.id === where.id && (!where.organizerId || x.organizerId === where.organizerId));
        return s ? { id: s.id } : null;
      },
      update: async (a: any) => { calls.updated.push(a); return { id: a.where.id, staffAssignments: [] }; },
    },
    staffAssignment: {
      deleteMany: async (a: any) => { calls.deleteMany.push(a); return { count: 0 }; },
      createMany: async (a: any) => { calls.createMany.push(a); return { count: a.data.length }; },
    },
    $transaction: async (ops: any[]) => Promise.all(ops),
  };
  return { svc: new StaffAdminService(prisma, new OwnershipService(prisma)), calls };
}

describe('StaffAdminService — penyelenggara', () => {
  it('petugas buatan penyelenggara menjadi miliknya; buatan admin tanpa pemilik (perilaku lama)', async () => {
    const { svc, calls } = make();
    await svc.create({ name: 'Budi', email: 'b@x.id', password: 'Petugas123' }, org);
    await svc.create({ name: 'Cici', email: 'c@x.id', password: 'Petugas123' }, admin);
    expect(calls.created.map((c: any) => c.data.organizerId)).toEqual(['orgA', null]);
    expect(calls.created[0].data.role).toBe('GATE_STAFF'); // peran tetap petugas, bukan bisa menjadi admin
  });

  it('daftar petugas: penyelenggara hanya miliknya, admin semua', async () => {
    const { svc, calls } = make();
    await svc.list(org);
    await svc.list(admin);
    expect(calls.findMany[0].where).toMatchObject({ role: 'GATE_STAFF', organizerId: 'orgA' });
    expect(calls.findMany[1].where.organizerId).toBeUndefined();
  });

  it('mengubah petugas milik penyelenggara lain atau milik admin = 404', async () => {
    const { svc } = make();
    await expect(svc.update('s1', { name: 'Baru' }, org)).resolves.toBeDefined();
    await expect(svc.update('s3', { name: 'x' }, org)).rejects.toMatchObject({ response: { code: 'STAFF_NOT_FOUND' } });
    await expect(svc.update('s4', { name: 'x' }, org)).rejects.toMatchObject({ response: { code: 'STAFF_NOT_FOUND' } });
    await expect(svc.update('s3', { name: 'x' }, admin)).resolves.toBeDefined(); // admin tidak dibatasi
  });

  it('menugaskan ke acara orang lain = 404, dan tidak ada yang tersimpan', async () => {
    const { svc, calls } = make();
    await expect(svc.assign('E2', ['s1'], org)).rejects.toMatchObject({ response: { code: 'EVENT_NOT_FOUND' } });
    expect(calls.createMany).toHaveLength(0);
  });

  it('menugaskan petugas yang bukan miliknya (milik penyelenggara lain atau admin) = 400 INVALID_STAFF', async () => {
    const { svc, calls } = make();
    await expect(svc.assign('E1', ['s1', 's3'], org)).rejects.toMatchObject({ response: { code: 'INVALID_STAFF' } });
    await expect(svc.assign('E1', ['s4'], org)).rejects.toMatchObject({ response: { code: 'INVALID_STAFF' } });
    expect(calls.deleteMany).toHaveLength(0);
  });

  it('penyelenggara mengganti daftar hanya untuk petugas miliknya: penugasan petugas lain pada acara itu tidak dihapus', async () => {
    const { svc, calls } = make();
    await expect(svc.assign('E1', ['s1', 's2'], org)).resolves.toEqual({ eventId: 'E1', staffIds: ['s1', 's2'] });
    expect(calls.deleteMany[0].where).toEqual({ eventId: 'E1', staff: { organizerId: 'orgA' } });
    expect(calls.createMany[0].data).toEqual([{ staffId: 's1', eventId: 'E1' }, { staffId: 's2', eventId: 'E1' }]);
  });

  it('admin tetap mengganti seluruh daftar acara (perilaku lama) dan boleh memilih petugas siapa pun', async () => {
    const { svc, calls } = make();
    await svc.assign('E2', ['s1', 's3', 's4'], admin);
    expect(calls.deleteMany[0].where).toEqual({ eventId: 'E2' });
    expect(calls.createMany[0].data).toHaveLength(3);
  });
});
