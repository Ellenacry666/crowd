import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { bearer, createTestApp, createUser, login, purchaseTickets, resetDatabase, seedEvent, url } from './helpers';

/** Biaya platform: ditambahkan di atas harga tiket, per tiket; keuntungan terlihat di dashboard admin saja. */
describe('Biaya platform (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let admin: string, organizer: string, custA: string, custB: string;
  let eventId: string, categoryId: string;

  const get = (path: string, t: string) => request(server).get(url(path)).set(bearer(t));
  const send = (m: 'post' | 'patch', path: string, t: string, body?: object) => request(server)[m](url(path)).set(bearer(t)).send(body);
  const setFee = (value: number) => send('patch', '/admin/platform/fee', admin, { feePerTicket: value });
  const profitRow = async () => (await get('/admin/platform/profit', admin)).body.events.find((e: any) => e.eventId === eventId);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    server = app.getHttpServer();
    await resetDatabase(prisma);
    await createUser(prisma, 'admin@fee.local', Role.ADMIN);
    const org = await createUser(prisma, 'org@fee.local', Role.ORGANIZER);
    await createUser(prisma, 'a@fee.local', Role.CUSTOMER);
    await createUser(prisma, 'b@fee.local', Role.CUSTOMER);
    [admin, organizer, custA, custB] = await Promise.all(['admin', 'org', 'a', 'b'].map((n) => login(app, `${n}@fee.local`)));
    const seeded = await seedEvent(prisma, { title: 'Konser Biaya' });
    eventId = seeded.event.id;
    categoryId = seeded.categories[0].id;
    await prisma.event.update({ where: { id: eventId }, data: { organizerId: org.id } });
    await prisma.ticketCategory.update({ where: { id: categoryId }, data: { price: 120_000, quota: 100 } });
  });
  afterAll(async () => { await resetDatabase(prisma); await app.close(); });

  describe('pengaturan biaya', () => {
    it('admin menyetel biaya; penyelenggara dan pelanggan tidak boleh mengubahnya', async () => {
      expect((await setFee(5_000)).body).toEqual({ feePerTicket: 5_000 });
      expect((await send('patch', '/admin/platform/fee', organizer, { feePerTicket: 1 })).status).toBe(403);
      expect((await send('patch', '/admin/platform/fee', custA, { feePerTicket: 1 })).status).toBe(403);
    });

    it('nilai tidak valid ditolak (negatif, pecahan, terlalu besar)', async () => {
      for (const bad of [-1, 1.5, 1_000_001]) expect((await setFee(bad)).status).toBe(400);
      expect((await get('/admin/platform/fee', admin)).body.feePerTicket).toBe(5_000); // tidak berubah
    });

    it('penyelenggara boleh membaca biaya; pelanggan tidak', async () => {
      expect((await get('/admin/platform/fee', organizer)).body).toEqual({ feePerTicket: 5_000 });
      expect((await get('/admin/platform/fee', custA)).status).toBe(403);
    });
  });

  describe('pembelian tiket', () => {
    it('harga tiket 120.000 + biaya 5.000: pembeli membayar 125.000 per tiket; rinciannya tercatat', async () => {
      const res = await send('post', '/orders', custA, { items: [{ ticketCategoryId: categoryId, quantity: 2 }] });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ totalAmount: 250_000, ticketAmount: 240_000, platformFeeAmount: 10_000 });
      expect(res.body.items[0]).toMatchObject({ unitPrice: 120_000, subtotal: 240_000, feePerTicket: 5_000, feeSubtotal: 10_000 });
    });

    it('mengubah biaya hanya berlaku untuk pembelian berikutnya; order lama tetap', async () => {
      const first = await send('post', '/orders', custB, { items: [{ ticketCategoryId: categoryId, quantity: 1 }] });
      expect(first.body.platformFeeAmount).toBe(5_000);
      await setFee(7_000);
      const old = await get(`/orders/${first.body.id}`, custB);
      expect(old.body).toMatchObject({ totalAmount: 125_000, platformFeeAmount: 5_000 });
      const fresh = await send('post', '/orders', custB, { items: [{ ticketCategoryId: categoryId, quantity: 1 }] });
      expect(fresh.body).toMatchObject({ totalAmount: 127_000, platformFeeAmount: 7_000 });
      await setFee(5_000);
    });

    it('order yang dibayar menyimpan total yang sudah memuat biaya (125.000 = 120.000 + 5.000)', async () => {
      const { tickets } = await purchaseTickets(app, custA, categoryId, 1);
      expect(tickets).toHaveLength(1);
      const paid = await prisma.order.findFirstOrThrow({ where: { status: 'PAID' }, orderBy: { createdAt: 'desc' } });
      expect(paid).toMatchObject({ totalAmount: 125_000, platformFeeAmount: 5_000 });
    });
  });

  describe('dashboard keuntungan', () => {
    it('hanya admin yang boleh membukanya', async () => {
      expect((await get('/admin/platform/profit', organizer)).status).toBe(403);
      expect((await get('/admin/platform/profit', custA)).status).toBe(403);
      expect((await get('/admin/platform/profit', admin)).status).toBe(200);
    });

    it('hanya order dibayar yang dihitung; order menunggu pembayaran tidak menambah keuntungan', async () => {
      const row = await profitRow();
      // Hanya 1 tiket yang dibayar (purchaseTickets): pendapatan penyelenggara 120.000, biaya platform 5.000.
      expect(row).toMatchObject({ ticketsSold: 1, organizerRevenue: 120_000, platformFee: 5_000, grossReceipts: 125_000 });
      expect(row.organizer.name).toBeTruthy();
    });

    it('pendapatan di laporan penjualan penyelenggara = harga tiket saja (tanpa biaya platform)', async () => {
      const sales = (await get('/admin/reports/sales', organizer)).body.find((r: any) => r.ticketCategoryId === categoryId);
      expect(sales.simulatedRevenue).toBe(120_000);
      const summary = (await get('/admin/reports/summary', organizer)).body;
      expect(summary.simulatedRevenue).toBe(120_000);
    });
  });
});
