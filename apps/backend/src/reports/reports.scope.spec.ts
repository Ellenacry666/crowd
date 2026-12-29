import { ReportsService } from './reports.service';

function make() {
  const calls: Record<string, any[]> = {};
  const rec = (name: string, ret: any) => async (a: any) => { (calls[name] ??= []).push(a); return ret; };
  const prisma: any = {
    event: { groupBy: rec('eventGroup', []) },
    order: { groupBy: rec('orderGroup', []), aggregate: rec('orderAgg', { _sum: { totalAmount: 0 } }) },
    ticket: { groupBy: rec('ticketGroup', []), count: rec('ticketCount', 0) },
    ticketCategory: { findMany: rec('categories', []) },
    orderItem: { groupBy: rec('items', []), aggregate: rec('itemAgg', { _sum: { subtotal: 0 } }) },
    checkInLog: { groupBy: rec('logGroup', []), findMany: rec('logs', []) },
  };
  return { svc: new ReportsService(prisma), calls };
}
const scope = { organizerId: 'orgA' };

describe('ReportsService — pembatasan penyelenggara', () => {
  it('admin (scope kosong): query laporan penjualan sama seperti sebelumnya, tanpa filter tambahan', async () => {
    const { svc, calls } = make();
    await svc.sales(undefined, {});
    expect(calls.categories[0].where).toEqual({});
    expect(calls.items[0].where).toEqual({ order: { status: 'PAID' } });
  });

  it('penyelenggara: penjualan hanya kategori dari acara miliknya (kategori dan order dibayar)', async () => {
    const { svc, calls } = make();
    await svc.sales(undefined, scope);
    expect(calls.categories[0].where).toEqual({ event: scope });
    expect(calls.items[0].where.ticketCategory).toEqual({ event: scope });
  });

  it('penyelenggara + eventId: kedua filter berlaku bersamaan', async () => {
    const { svc, calls } = make();
    await svc.sales('E1', scope);
    expect(calls.categories[0].where).toEqual({ eventId: 'E1', event: scope });
  });

  it('ringkasan: acara, order, pendapatan, dan tiket semuanya dibatasi; admin tidak', async () => {
    const { svc, calls } = make();
    await svc.summary(scope);
    expect(calls.eventGroup[0].where).toEqual(scope);
    const orderScope = { items: { some: { ticketCategory: { event: scope } } } };
    expect(calls.orderGroup[0].where).toEqual(orderScope);
    // Pendapatan = subtotal item (harga tiket), bukan totalAmount yang memuat biaya platform.
    expect(calls.itemAgg[0].where).toEqual({ order: { status: 'PAID' }, ticketCategory: { event: scope } });
    expect(calls.orderAgg).toBeUndefined();
    expect(calls.ticketGroup[0].where).toEqual({ event: scope });

    const adminRun = make();
    await adminRun.svc.summary({});
    expect(adminRun.calls.orderGroup[0].where).toEqual({});
    expect(adminRun.calls.ticketGroup[0].where).toEqual({});
    expect(adminRun.calls.itemAgg[0].where).toEqual({ order: { status: 'PAID' } });
  });

  it('pendapatan di ringkasan = jumlah harga tiket (subtotal item), tanpa biaya platform', async () => {
    const { svc, calls } = make();
    // Order Rp125.000 = tiket Rp120.000 + biaya Rp5.000: yang dilaporkan sebagai pendapatan hanya Rp120.000.
    (svc as any).prisma.orderItem.aggregate = async (a: any) => { (calls.itemAgg ??= []).push(a); return { _sum: { subtotal: 120_000, totalAmount: 125_000 } }; };
    const r = await svc.summary(scope);
    expect(r.simulatedRevenue).toBe(120_000);
  });

  it('check-in: tiket dan log dibatasi ke acara milik penyelenggara', async () => {
    const { svc, calls } = make();
    await svc.checkins(undefined, scope);
    expect(calls.ticketCount[0].where).toEqual({ event: scope });
    expect(calls.logGroup[0].where).toEqual({ event: scope });
    expect(calls.logs[0].where).toEqual({ event: scope });
  });
});
