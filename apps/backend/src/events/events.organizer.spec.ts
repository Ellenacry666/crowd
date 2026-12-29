import { Role } from '@prisma/client';
import { OwnershipService } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { EventsService, toEventResponse } from './events.service';

const admin: AuthenticatedUser = { id: 'adm', name: 'A', email: 'a@x', role: Role.ADMIN };
const org: AuthenticatedUser = { id: 'orgA', name: 'OA', email: 'oa@x', role: Role.ORGANIZER };
const base = new Date('2026-12-01T10:00:00Z');
const dto = (extra: object = {}): any => ({
  title: 'Konser', category: 'Music', description: 'd', location: 'L',
  startAt: base, endAt: new Date(base.getTime() + 3600_000), ...extra,
});

function make() {
  const calls: any = { created: [], updated: [], findMany: [] };
  const events: any[] = [{ id: 'E1', organizerId: 'orgA', ticketCategories: [] }, { id: 'E2', organizerId: 'orgB', ticketCategories: [] }];
  const prisma: any = {
    user: { findFirst: async ({ where }: any) => (where.id === 'orgA' && where.role === 'ORGANIZER' ? { id: 'orgA' } : null) },
    event: {
      findFirst: async ({ where }: any) => {
        const e = events.find((x) => x.id === where.id && (!where.organizerId || x.organizerId === where.organizerId));
        return e ? { ...e, startAt: base, endAt: new Date(base.getTime() + 3600_000) } : null;
      },
      create: async (a: any) => { calls.created.push(a); return { id: 'N', ticketCategories: [], ...a.data }; },
      update: async (a: any) => { calls.updated.push(a); return { id: a.where.id, ticketCategories: [], organizerId: 'x' }; },
      count: async () => 0,
      findMany: async (a: any) => { calls.findMany.push(a); return []; },
    },
    $transaction: async (ops: any[]) => Promise.all(ops),
  };
  const svc = new EventsService(prisma, new OwnershipService(prisma));
  return { svc, calls };
}

describe('EventsService — kepemilikan penyelenggara', () => {
  it('penyelenggara yang membuat acara otomatis menjadi pemiliknya (organizerId dari dto diabaikan)', async () => {
    const { svc, calls } = make();
    await svc.create(dto({ organizerId: 'orgB' }), org);
    expect(calls.created[0].data.organizerId).toBe('orgA');
  });

  it('admin: tanpa organizerId = acara milik admin; dengan organizerId valid = milik penyelenggara itu', async () => {
    const { svc, calls } = make();
    await svc.create(dto(), admin);
    await svc.create(dto({ organizerId: 'orgA' }), admin);
    expect(calls.created.map((c: any) => c.data.organizerId)).toEqual([null, 'orgA']);
  });

  it('admin: organizerId yang bukan akun ORGANIZER ditolak 400 INVALID_ORGANIZER', async () => {
    const { svc } = make();
    await expect(svc.create(dto({ organizerId: 'orang-lain' }), admin)).rejects.toMatchObject({
      response: { code: 'INVALID_ORGANIZER' },
    });
  });

  it('penyelenggara: tidak boleh mengubah penyelenggara acara (403), meski acara miliknya', async () => {
    const { svc, calls } = make();
    await expect(svc.update('E1', { organizerId: 'orgB' } as any, org)).rejects.toMatchObject({ response: { code: 'FORBIDDEN' } });
    expect(calls.updated).toHaveLength(0);
    await expect(svc.update('E1', { title: 'Baru' } as any, org)).resolves.toBeDefined();
  });

  it('penyelenggara: mengubah/menghapus/melihat acara orang lain = 404', async () => {
    const { svc } = make();
    await expect(svc.update('E2', { title: 'x' } as any, org)).rejects.toMatchObject({ response: { code: 'EVENT_NOT_FOUND' } });
    await expect(svc.findAdmin('E2', org)).rejects.toMatchObject({ response: { code: 'EVENT_NOT_FOUND' } });
    await expect(svc.remove('E2', org)).rejects.toMatchObject({ response: { code: 'EVENT_NOT_FOUND' } });
  });

  it('admin boleh melepas kepemilikan (organizerId null)', async () => {
    const { svc, calls } = make();
    await svc.update('E1', { organizerId: null } as any, admin);
    expect(calls.updated[0].data.organizerId).toBeNull();
  });

  it('daftar acara: penyelenggara difilter organizerId, admin tidak', async () => {
    const { svc, calls } = make();
    await svc.listAdmin({ page: 1, limit: 10 } as any, org);
    await svc.listAdmin({ page: 1, limit: 10 } as any, admin);
    expect(calls.findMany[0].where.organizerId).toBe('orgA');
    expect(calls.findMany[1].where.organizerId).toBeUndefined();
  });

  it('respons publik tidak membocorkan penyelenggara; respons admin memuatnya', () => {
    const e: any = { id: 'E', slug: 's', title: 't', category: 'c', description: 'd', location: 'l', startAt: base, endAt: base,
      posterUrl: null, status: 'PUBLISHED', ticketCategories: [], organizerId: 'orgA', organizer: { id: 'orgA', name: 'OA' } };
    expect(JSON.stringify(toEventResponse(e, false))).not.toMatch(/organizer/);
    expect(toEventResponse(e, true)).toMatchObject({ organizerId: 'orgA', organizer: { name: 'OA' } });
  });
});
