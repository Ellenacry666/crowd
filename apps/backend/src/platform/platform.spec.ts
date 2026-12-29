import { DEFAULT_FEE_PER_TICKET, PlatformSettingsService } from './platform-settings.service';
import { ProfitService } from './profit.service';

function makeSettings(initial?: string) {
  let stored = initial;
  const prisma: any = {
    platformSetting: {
      findUnique: async () => (stored === undefined ? null : { key: 'platformFeePerTicket', value: stored }),
      upsert: async ({ create, update }: any) => { stored = stored === undefined ? create.value : update.value; return {}; },
    },
  };
  return new PlatformSettingsService(prisma);
}

describe('PlatformSettingsService', () => {
  const OLD = process.env.PLATFORM_FEE_PER_TICKET;
  afterEach(() => { if (OLD === undefined) delete process.env.PLATFORM_FEE_PER_TICKET; else process.env.PLATFORM_FEE_PER_TICKET = OLD; });

  it('tanpa pengaturan dan tanpa env: memakai nilai awal', async () => {
    delete process.env.PLATFORM_FEE_PER_TICKET;
    expect(await makeSettings().getFeePerTicket()).toBe(DEFAULT_FEE_PER_TICKET);
  });

  it('env dipakai bila belum ada pengaturan dari admin; env rusak diabaikan', async () => {
    process.env.PLATFORM_FEE_PER_TICKET = '7500';
    expect(await makeSettings().getFeePerTicket()).toBe(7500);
    for (const bad of ['abc', '-5', '2.5', '99999999', '']) {
      process.env.PLATFORM_FEE_PER_TICKET = bad;
      expect(await makeSettings().getFeePerTicket()).toBe(DEFAULT_FEE_PER_TICKET);
    }
  });

  it('pengaturan admin (database) mengalahkan env, termasuk nilai 0', async () => {
    process.env.PLATFORM_FEE_PER_TICKET = '7500';
    expect(await makeSettings('5').getFeePerTicket()).toBe(5);
    expect(await makeSettings('0').getFeePerTicket()).toBe(0);
  });

  it('menyimpan lalu membaca kembali; nilai tidak valid ditolak', async () => {
    const svc = makeSettings();
    await expect(svc.setFeePerTicket(6000)).resolves.toBe(6000);
    expect(await svc.getFeePerTicket()).toBe(6000);
    await svc.setFeePerTicket(0);
    expect(await svc.getFeePerTicket()).toBe(0);
    for (const bad of [-1, 1.5, 1_000_001, NaN]) await expect(svc.setFeePerTicket(bad)).rejects.toThrow(RangeError);
    expect(await svc.getFeePerTicket()).toBe(0); // tidak berubah oleh percobaan yang gagal
  });
});

describe('ProfitService — keuntungan platform per acara', () => {
  const events = [
    { id: 'E1', title: 'Konser A', status: 'PUBLISHED', startAt: new Date('2026-12-02'), organizer: { id: 'o1', name: 'Panitia A' }, ticketCategories: [{ id: 'C1' }, { id: 'C2' }] },
    { id: 'E2', title: 'Konser B', status: 'DRAFT', startAt: new Date('2026-12-01'), organizer: null, ticketCategories: [{ id: 'C3' }] },
    { id: 'E3', title: 'Tanpa Kategori', status: 'DRAFT', startAt: new Date('2026-11-01'), organizer: null, ticketCategories: [] },
  ];
  // Hanya order PAID yang masuk hasil groupBy (difilter di query).
  const sums = [
    { ticketCategoryId: 'C1', _sum: { quantity: 10, subtotal: 1_200_000, feeSubtotal: 50_000 } },
    { ticketCategoryId: 'C2', _sum: { quantity: 2, subtotal: 600_000, feeSubtotal: 10_000 } },
  ];
  function make() {
    const calls: any[] = [];
    const prisma: any = {
      orderItem: { groupBy: async (a: any) => { calls.push(a); return sums; } },
      event: { findMany: async () => events },
      platformSetting: { findUnique: async () => ({ value: '5000' }) },
    };
    return { svc: new ProfitService(prisma, new PlatformSettingsService(prisma)), calls };
  }

  it('hanya menghitung order PAID', async () => {
    const { svc, calls } = make();
    await svc.dashboard();
    expect(calls[0].where).toEqual({ order: { status: 'PAID' } });
  });

  it('menjumlahkan semua kategori per acara; keuntungan platform terpisah dari pendapatan penyelenggara', async () => {
    const { svc } = make();
    const d = await svc.dashboard();
    const e1 = d.events.find((e) => e.eventId === 'E1')!;
    expect(e1).toMatchObject({ ticketsSold: 12, organizerRevenue: 1_800_000, platformFee: 60_000, grossReceipts: 1_860_000 });
    expect(e1.organizer).toEqual({ id: 'o1', name: 'Panitia A' });
  });

  it('acara tanpa penjualan atau tanpa kategori tetap tampil dengan nilai 0, dan acara tanpa penyelenggara = null', async () => {
    const { svc } = make();
    const d = await svc.dashboard();
    expect(d.events).toHaveLength(3);
    expect(d.events.find((e) => e.eventId === 'E2')).toMatchObject({ ticketsSold: 0, platformFee: 0, organizer: null });
    expect(d.events.find((e) => e.eventId === 'E3')).toMatchObject({ ticketsSold: 0, grossReceipts: 0 });
  });

  it('total = jumlah seluruh acara dan memuat tarif saat ini', async () => {
    const { svc } = make();
    const d = await svc.dashboard();
    expect(d.totals).toEqual({ platformFee: 60_000, organizerRevenue: 1_800_000, grossReceipts: 1_860_000, ticketsSold: 12, eventCount: 3, eventsWithSales: 1 });
    expect(d.feePerTicket).toBe(5000);
  });
});
