import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { bearer, createTestApp, createUser, login, resetDatabase, seedEvent, url } from './helpers';

/** Peran ORGANIZER: hanya mengelola acara, petugas, kamera, lineup, dan penjualan miliknya. */
describe('Penyelenggara (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let admin: string, orgA: string, orgB: string, customer: string, staff: string;
  let orgAId: string, orgBId: string;
  let eventA: string, eventB: string, eventAdmin: string;

  const get = (path: string, token: string) => request(server).get(url(path)).set(bearer(token));
  const send = (method: 'post' | 'patch' | 'put' | 'delete', path: string, token: string, body?: object) =>
    request(server)[method](url(path)).set(bearer(token)).send(body);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    server = app.getHttpServer();
    await resetDatabase(prisma);
    await createUser(prisma, 'admin@org.local', Role.ADMIN);
    orgAId = (await createUser(prisma, 'orga@org.local', Role.ORGANIZER)).id;
    orgBId = (await createUser(prisma, 'orgb@org.local', Role.ORGANIZER)).id;
    await createUser(prisma, 'cust@org.local', Role.CUSTOMER);
    await createUser(prisma, 'staff@org.local', Role.GATE_STAFF);
    [admin, orgA, orgB, customer, staff] = await Promise.all(
      ['admin', 'orga', 'orgb', 'cust', 'staff'].map((n) => login(app, `${n}@org.local`)),
    );
    eventA = (await seedEvent(prisma, { title: 'Acara A' })).event.id;
    eventB = (await seedEvent(prisma, { title: 'Acara B' })).event.id;
    eventAdmin = (await seedEvent(prisma, { title: 'Acara Admin' })).event.id;
    await prisma.event.update({ where: { id: eventA }, data: { organizerId: orgAId } });
    await prisma.event.update({ where: { id: eventB }, data: { organizerId: orgBId } });
  });
  afterAll(async () => { await resetDatabase(prisma); await app.close(); });

  describe('akun penyelenggara (hanya ADMIN)', () => {
    it('admin membuat penyelenggara; role-nya ORGANIZER dan bisa login', async () => {
      const res = await send('post', '/admin/organizers', admin, { name: 'Panitia Baru', email: 'baru@org.local', password: 'Panitia123' });
      expect(res.status).toBe(201);
      expect(res.body.role).toBe('ORGANIZER');
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
      const lg = await request(server).post(url('/auth/login')).send({ email: 'baru@org.local', password: 'Panitia123' });
      expect(lg.body.user.role).toBe('ORGANIZER');
    });

    it('penyelenggara, petugas, dan pelanggan tidak boleh mengelola akun penyelenggara (403)', async () => {
      for (const t of [orgA, staff, customer]) {
        expect((await get('/admin/organizers', t)).status).toBe(403);
        expect((await send('post', '/admin/organizers', t, { name: 'X Y', email: 'x@org.local', password: 'Panitia123' })).status).toBe(403);
      }
    });

    it('registrasi publik tidak bisa menghasilkan ORGANIZER', async () => {
      const res = await request(server).post(url('/auth/register')).send({ name: 'Hacker', email: 'h@org.local', password: 'Rahasia123', role: 'ORGANIZER' });
      expect(res.status).toBe(400); // forbidNonWhitelisted
    });
  });

  describe('acara', () => {
    it('daftar acara penyelenggara hanya miliknya; admin melihat semua', async () => {
      const mine = (await get('/admin/events?limit=100', orgA)).body.items.map((e: any) => e.id);
      expect(mine).toEqual([eventA]);
      const all = (await get('/admin/events?limit=100', admin)).body.items.map((e: any) => e.id);
      expect(all).toEqual(expect.arrayContaining([eventA, eventB, eventAdmin]));
    });

    it('acara milik penyelenggara lain atau milik admin dijawab 404 (bukan 403)', async () => {
      for (const id of [eventB, eventAdmin]) {
        expect((await get(`/admin/events/${id}`, orgA)).status).toBe(404);
        expect((await send('patch', `/admin/events/${id}`, orgA, { title: 'Dibajak' })).status).toBe(404);
        expect((await send('delete', `/admin/events/${id}`, orgA)).status).toBe(404);
      }
    });

    it('acara yang dibuat penyelenggara otomatis miliknya; ia tidak bisa mengubah pemiliknya', async () => {
      const start = new Date(Date.now() + 7 * 86400_000);
      const body = { title: 'Acara Baru A', category: 'Music', description: 'd', location: 'L', startAt: start, endAt: new Date(+start + 3 * 3600_000) };
      const created = await send('post', '/admin/events', orgA, body);
      expect(created.status).toBe(201);
      expect(created.body.organizerId).toBe(orgAId);
      const steal = await send('patch', `/admin/events/${created.body.id}`, orgA, { organizerId: orgBId });
      expect(steal.status).toBe(403);
    });

    it('admin dapat menetapkan penyelenggara; respons publik tidak memuat data penyelenggara', async () => {
      const res = await send('patch', `/admin/events/${eventAdmin}`, admin, { organizerId: orgAId });
      expect(res.status).toBe(200);
      expect(res.body.organizer.id).toBe(orgAId);
      await prisma.event.update({ where: { id: eventAdmin }, data: { status: 'PUBLISHED' } });
      const pub = await request(server).get(url(`/events/${eventAdmin}`));
      expect(JSON.stringify(pub.body)).not.toMatch(/organizer/);
      await send('patch', `/admin/events/${eventAdmin}`, admin, { organizerId: null }); // kembalikan
    });
  });

  describe('petugas gerbang milik penyelenggara', () => {
    let staffA: string;
    it('penyelenggara membuat petugas; hanya ia dan admin yang melihatnya', async () => {
      const c = await send('post', '/admin/staff', orgA, { name: 'Petugas A', email: 'pa@org.local', password: 'Petugas123' });
      expect(c.status).toBe(201);
      staffA = c.body.id;
      expect((await get('/admin/staff', orgA)).body.map((s: any) => s.id)).toEqual([staffA]);
      expect((await get('/admin/staff', orgB)).body).toEqual([]);
      expect((await get('/admin/staff', admin)).body.map((s: any) => s.id)).toContain(staffA);
    });

    it('menugaskan petugas miliknya ke acaranya berhasil, dan acara muncul di aplikasi petugas bila PUBLISHED', async () => {
      await prisma.event.update({ where: { id: eventA }, data: { status: 'PUBLISHED' } });
      expect((await send('put', `/admin/events/${eventA}/staff`, orgA, { staffIds: [staffA] })).status).toBe(200);
      const lg = await request(server).post(url('/auth/login')).send({ email: 'pa@org.local', password: 'Petugas123' });
      expect(lg.status).toBe(200);
      expect((await get('/staff/events', lg.body.accessToken)).body.map((e: any) => e.id)).toContain(eventA);
    });

    it('menugaskan ke acara orang lain (404) atau memakai petugas milik orang lain (400) ditolak', async () => {
      expect((await send('put', `/admin/events/${eventB}/staff`, orgA, { staffIds: [staffA] })).status).toBe(404);
      const foreign = await createUser(prisma, 'pb@org.local', Role.GATE_STAFF);
      await prisma.user.update({ where: { id: foreign.id }, data: { organizerId: orgBId } });
      expect((await send('put', `/admin/events/${eventA}/staff`, orgA, { staffIds: [foreign.id] })).status).toBe(400);
    });

    it('penugasan oleh admin pada acara itu tidak terhapus ketika penyelenggara mengganti daftarnya', async () => {
      const adminStaff = await createUser(prisma, 'sa@org.local', Role.GATE_STAFF);
      await prisma.staffAssignment.create({ data: { staffId: adminStaff.id, eventId: eventA } });
      await send('put', `/admin/events/${eventA}/staff`, orgA, { staffIds: [staffA] });
      expect(await prisma.staffAssignment.count({ where: { eventId: eventA, staffId: adminStaff.id } })).toBe(1);
    });

    it('penyelenggara tidak bisa mengubah petugas milik orang lain (404)', async () => {
      const foreign = await prisma.user.findFirstOrThrow({ where: { email: 'pb@org.local' } });
      expect((await send('patch', `/admin/staff/${foreign.id}`, orgA, { name: 'Dibajak' })).status).toBe(404);
    });
  });

  describe('monitoring crowd, lineup, tiket, dan penjualan', () => {
    let categoryA: string, categoryB: string, cameraB: string, lineupB: string;
    beforeAll(async () => {
      // seedEvent sudah membuat satu kategori bawaan untuk tiap acara.
      categoryA = (await prisma.ticketCategory.findFirstOrThrow({ where: { eventId: eventA } })).id;
      categoryB = (await prisma.ticketCategory.findFirstOrThrow({ where: { eventId: eventB } })).id;
      cameraB = (await send('post', `/admin/events/${eventB}/cameras`, orgB, { type: 'CROWD', name: 'Crowd B', capacity: 500 })).body.id;
      const ev = await prisma.event.findUniqueOrThrow({ where: { id: eventB } });
      lineupB = (await send('post', `/admin/events/${eventB}/lineups`, orgB, { artistName: 'Band B', startAt: ev.startAt, endAt: new Date(+ev.startAt + 3600_000) })).body.id;
    });

    it('penyelenggara mengelola kamera dan lineup acaranya sendiri', async () => {
      expect((await send('post', `/admin/events/${eventA}/cameras`, orgA, { type: 'GATE', name: 'Gate A' })).status).toBe(201);
      expect((await get(`/admin/events/${eventA}/crowd/dashboard`, orgA)).status).toBe(200);
      expect((await get(`/admin/events/${eventA}/lineups`, orgA)).status).toBe(200);
    });

    it('kamera, dashboard, lineup, dan kategori acara orang lain = 404', async () => {
      expect((await get(`/admin/events/${eventB}/crowd/dashboard`, orgA)).status).toBe(404);
      expect((await get(`/admin/events/${eventB}/cameras`, orgA)).status).toBe(404);
      expect((await send('post', `/admin/cameras/${cameraB}/rotate-key`, orgA)).status).toBe(404);
      expect((await send('delete', `/admin/lineups/${lineupB}`, orgA)).status).toBe(404);
      expect((await send('patch', `/admin/ticket-categories/${categoryB}`, orgA, { price: 1 })).status).toBe(404);
      expect((await send('post', `/admin/events/${eventB}/ticket-categories`, orgA, { name: 'X', price: 1, quota: 1 })).status).toBe(404);
    });

    it('laporan penjualan, statistik check-in, order, dan tiket hanya mencakup acara miliknya', async () => {
      const sales = (await get('/admin/reports/sales', orgA)).body;
      expect(sales.map((r: any) => r.ticketCategoryId)).toEqual([categoryA]);
      expect((await get(`/admin/reports/sales?eventId=${eventB}`, orgA)).status).toBe(404);
      expect((await get(`/admin/reports/events/${eventB}/checkin-stats`, orgA)).status).toBe(404);
      expect((await get(`/admin/reports/events/${eventA}/checkin-stats`, orgA)).status).toBe(200);
      const adminSales = (await get('/admin/reports/sales', admin)).body.map((r: any) => r.ticketCategoryId);
      expect(adminSales).toEqual(expect.arrayContaining([categoryA, categoryB]));
      expect((await get('/admin/orders', orgA)).status).toBe(200);
      expect((await get('/admin/tickets', orgA)).status).toBe(200);
    });

    it('petugas dan pelanggan tetap tidak punya akses ke endpoint admin (403)', async () => {
      for (const t of [staff, customer]) {
        expect((await get('/admin/events', t)).status).toBe(403);
        expect((await get('/admin/reports/sales', t)).status).toBe(403);
      }
    });
  });
});
