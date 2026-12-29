import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from './components/toast';
import ProfitPage from './pages/ProfitPage';
import SalesPage from './pages/SalesPage';
import { asRole } from './test-auth';
import { mockApi } from './test-utils';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const ev = (o: Record<string, unknown>) => ({ eventId: 'e1', title: 'Konser A', status: 'PUBLISHED', startAt: '2026-12-01T10:00:00Z', organizer: { id: 'o1', name: 'Panitia A' },
  ticketsSold: 12, organizerRevenue: 1_800_000, platformFee: 60_000, grossReceipts: 1_860_000, ...o });
const profit = (fee = 5000) => ({
  generatedAt: '2026-12-02T00:00:00Z', feePerTicket: fee,
  totals: { platformFee: 60_000, organizerRevenue: 1_800_000, grossReceipts: 1_860_000, ticketsSold: 12, eventCount: 2, eventsWithSales: 1 },
  events: [ev({}), ev({ eventId: 'e2', title: 'Acara Lama', status: 'DRAFT', organizer: null, ticketsSold: 0, organizerRevenue: 0, platformFee: 0, grossReceipts: 0 })],
});
const org = (id: string, name: string, isActive = true) => ({ id, name, email: `${id}@x.id`, role: 'ORGANIZER', isActive, createdAt: '2026-11-01T08:00:00Z', eventCount: 0, staffCount: 0 });

function setup(extra: Record<string, any> = {}, fee = 5000) {
  const api = mockApi({
    'GET /admin/platform/profit': () => ({ body: profit(fee) }),
    'GET /admin/organizers': () => ({ body: [org('o1', 'Panitia A'), org('o2', 'Panitia Nonaktif', false)] }),
    'PATCH /admin/platform/fee': ({ body }) => ({ body }),
    'PATCH /admin/events/e2': ({ body }) => ({ body }),
    ...extra,
  });
  render(asRole('ADMIN', <ToastProvider><MemoryRouter><ProfitPage /></MemoryRouter></ToastProvider>));
  return api;
}
const kpi = (tone: string) => document.querySelector(`.kpi.${tone}`)!.textContent ?? '';
const call = (calls: Array<{ key: string; body: any }>, key: string) => calls.filter((c) => c.key === key);

describe('Dashboard keuntungan platform', () => {
  it('menampilkan keuntungan platform terpisah dari pendapatan penyelenggara', async () => {
    setup();
    await screen.findByText('Rincian per acara');
    expect(kpi('pink')).toContain('Rp60.000');
    expect(kpi('pink')).toContain('12 tiket');
    expect(kpi('blue')).toContain('Rp1.800.000');
    expect(kpi('teal')).toContain('Rp1.860.000');
    expect(kpi('teal')).toContain('1 dari 2 acara');
  });

  it('rincian per acara: tiap acara punya angka sendiri; acara tanpa penjualan Rp0 dan tanpa penyelenggara', async () => {
    setup();
    const row = (await screen.findByText('Konser A')).closest('tr')!;
    expect(row.textContent).toContain('Panitia A');
    expect(row.textContent).toContain('Rp60.000');
    expect(row.textContent).toContain('Rp1.800.000');
    const empty = screen.getByText('Acara Lama').closest('tr')!;
    expect(empty.textContent).toContain('Rp0');
    expect(within(empty).getByText('Tetapkan penyelenggara')).toBeTruthy();
    expect(document.body.textContent).not.toContain('NaN');
  });

  it('contoh perhitungan mengikuti tarif: 120.000 + 5.000 = 125.000', async () => {
    setup();
    expect(await screen.findByText(/pembeli membayar Rp125\.000/)).toBeTruthy();
    expect(screen.getByText(/penyelenggara menerima Rp120\.000, platform menerima Rp5\.000/)).toBeTruthy();
  });

  it('mengubah biaya per tiket: PATCH berisi angka, dan tombol nonaktif bila tidak berubah', async () => {
    const { calls } = setup();
    const input = (await screen.findByLabelText(/Biaya per tiket/)) as HTMLInputElement;
    const save = screen.getByText('Simpan', { selector: 'button' }) as HTMLButtonElement;
    expect(input.value).toBe('5000');
    expect(save.disabled).toBe(true);
    fireEvent.change(input, { target: { value: '7500' } });
    expect(screen.getByText(/pembeli membayar Rp127\.500/)).toBeTruthy(); // pratinjau langsung
    fireEvent.click(save);
    await waitFor(() => expect(call(calls, 'PATCH /admin/platform/fee')).toHaveLength(1));
    expect(call(calls, 'PATCH /admin/platform/fee')[0].body).toEqual({ feePerTicket: 7500 });
    expect(await screen.findByText(/Biaya platform diubah menjadi Rp7\.500/)).toBeTruthy();
  });

  it.each(['-1', '2.5', '1000001'])('biaya %s ditolak di browser tanpa memanggil API', async (bad) => {
    const { calls } = setup();
    const input = (await screen.findByLabelText(/Biaya per tiket/)) as HTMLInputElement;
    fireEvent.change(input, { target: { value: bad } });
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByText(/bilangan bulat Rupiah antara 0 dan/)).toBeTruthy();
    expect(call(calls, 'PATCH /admin/platform/fee')).toHaveLength(0);
  });

  it('biaya 0 diperbolehkan (tanpa biaya platform)', async () => {
    const { calls } = setup();
    const input = (await screen.findByLabelText(/Biaya per tiket/)) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.click(screen.getByText('Simpan', { selector: 'button' }));
    await waitFor(() => expect(call(calls, 'PATCH /admin/platform/fee')[0]?.body).toEqual({ feePerTicket: 0 }));
  });

  it('menetapkan penyelenggara untuk acara lama: PATCH hanya berisi organizerId', async () => {
    const { calls } = setup();
    fireEvent.click(await screen.findByText('Tetapkan penyelenggara'));
    expect(await screen.findByText('Panitia Nonaktif (nonaktif)')).toBeTruthy();
    const save = within(screen.getByRole('dialog')).getByText('Simpan') as HTMLButtonElement; // ada juga tombol Simpan di kartu biaya
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByDisplayValue('Tanpa penyelenggara'), { target: { value: 'o1' } });
    fireEvent.click(save);
    await waitFor(() => expect(call(calls, 'PATCH /admin/events/e2')).toHaveLength(1));
    expect(call(calls, 'PATCH /admin/events/e2')[0].body).toEqual({ organizerId: 'o1' });
  });

  it('belum ada penyelenggara: diarahkan untuk menambahkannya', async () => {
    setup({ 'GET /admin/organizers': () => ({ body: [] }) });
    fireEvent.click(await screen.findByText('Tetapkan penyelenggara'));
    expect(await screen.findByText(/Belum ada penyelenggara/)).toBeTruthy();
  });

  it('data gagal dimuat: pesan error, bukan halaman kosong', async () => {
    mockApi({ 'GET /admin/platform/profit': () => ({ status: 500, body: { message: 'database error' } }) });
    render(asRole('ADMIN', <ToastProvider><MemoryRouter><ProfitPage /></MemoryRouter></ToastProvider>));
    expect(await screen.findByText(/Gagal memuat data: database error/)).toBeTruthy();
  });
});

describe('Catatan biaya platform untuk penyelenggara (halaman penjualan)', () => {
  const sales = { 'GET /admin/reports/sales': () => ({ body: [] }), 'GET /admin/reports/summary': () => ({ body: { orders: { total: 0, byStatus: {} }, simulatedRevenue: 0 } }),
    'GET /admin/orders': () => ({ body: { items: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } } }), 'GET /admin/events?limit=100': () => ({ body: { items: [], meta: {} } }) };

  it('menjelaskan bahwa biaya ditambahkan ke pembeli dan tidak mengurangi pendapatan penyelenggara', async () => {
    mockApi({ ...sales, 'GET /admin/platform/fee': () => ({ body: { feePerTicket: 5000 } }) });
    render(asRole('ORGANIZER', <ToastProvider><MemoryRouter><SalesPage /></MemoryRouter></ToastProvider>));
    expect(await screen.findByText(/Biaya platform Rp5\.000 per tiket/)).toBeTruthy();
    expect(screen.getByText(/dibayar pembeli Rp125\.000, dan Anda menerima Rp120\.000/)).toBeTruthy();
  });

  it('biaya 0: catatan tidak ditampilkan', async () => {
    mockApi({ ...sales, 'GET /admin/platform/fee': () => ({ body: { feePerTicket: 0 } }) });
    render(asRole('ORGANIZER', <ToastProvider><MemoryRouter><SalesPage /></MemoryRouter></ToastProvider>));
    await screen.findByText('Penjualan Tiket');
    await waitFor(() => expect(screen.queryByText(/Biaya platform/)).toBeNull());
  });
});
