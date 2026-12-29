import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { ToastProvider } from './components/toast';
import { AuthProvider, isManagerRole } from './lib/auth';
import EventFormPage from './pages/EventFormPage';
import LoginPage from './pages/LoginPage';
import OrganizersPage from './pages/OrganizersPage';
import { asRole } from './test-auth';
import { mockApi } from './test-utils';
import { useAuth } from './lib/auth';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const emptyEvents = { 'GET /admin/events?limit=100': () => ({ body: { items: [], meta: {} } }) };
const org = (o: Record<string, unknown> = {}) => ({ id: 'o1', name: 'Panitia A', email: 'a@x.id', role: 'ORGANIZER', isActive: true, createdAt: '2026-11-01T08:00:00Z', eventCount: 2, staffCount: 3, ...o });

describe('Login berdasarkan peran', () => {
  function Probe() { const { user } = useAuth(); return <div data-testid="role">{user?.role ?? 'none'}</div>; }
  async function loginAs(role: string) {
    mockApi({ 'POST /auth/login': () => ({ body: { accessToken: 'tok', user: { id: 'u', name: 'N', email: 'n@x.id', role } } }) });
    render(<AuthProvider><LoginPage /><Probe /></AuthProvider>);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'n@x.id' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Rahasia123' } });
    fireEvent.click(screen.getByText('Masuk', { selector: 'button' }));
  }

  it.each(['ADMIN', 'ORGANIZER'])('%s boleh masuk', async (role) => {
    await loginAs(role);
    await waitFor(() => expect(screen.getByTestId('role').textContent).toBe(role));
  });

  it.each(['CUSTOMER', 'GATE_STAFF'])('%s ditolak dan token tidak disimpan', async (role) => {
    await loginAs(role);
    expect(await screen.findByText(/bukan admin atau penyelenggara/)).toBeTruthy();
    expect(screen.getByTestId('role').textContent).toBe('none');
    expect(localStorage.length).toBe(0);
  });

  it('isManagerRole', () => {
    expect(['ADMIN', 'ORGANIZER'].every((r) => isManagerRole(r as any))).toBe(true);
    expect(['CUSTOMER', 'GATE_STAFF'].some((r) => isManagerRole(r as any))).toBe(false);
  });
});


describe('Pembagian tugas: menu dan rute menurut peran', () => {
  const open = (role: 'ADMIN' | 'ORGANIZER', path: string) => {
    mockApi({
      ...emptyEvents,
      'GET /admin/organizers': () => ({ body: [org()] }),
      'GET /admin/platform/profit': () => ({ body: { generatedAt: '2026-11-01T00:00:00Z', feePerTicket: 5000, totals: { platformFee: 0, organizerRevenue: 0, grossReceipts: 0, ticketsSold: 0, eventCount: 0, eventsWithSales: 0 }, events: [] } }),
    });
    return render(asRole(role, <ToastProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></ToastProvider>));
  };
  const ORGANIZER_ONLY = ['Dashboard', 'Acara & Lineup', 'Penjualan Tiket', 'Akun Petugas', 'Penugasan Petugas'];

  it('admin hanya melihat Keuntungan Platform dan Penyelenggara (monitoring, petugas, dan penugasan tidak ada)', async () => {
    open('ADMIN', '/profit');
    expect(await screen.findByRole('link', { name: /Keuntungan Platform/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Penyelenggara/ })).toBeTruthy();
    for (const l of ORGANIZER_ONLY) expect(screen.queryByRole('link', { name: new RegExp(`^${l}`) })).toBeNull();
    expect(screen.getByText('Administrator')).toBeTruthy();
  });

  it('penyelenggara melihat menu pengelolaan acaranya, tanpa menu admin', async () => {
    open('ORGANIZER', '/dashboard');
    await screen.findByText('Dashboard Acara');
    for (const l of ORGANIZER_ONLY) expect(screen.getByRole('link', { name: new RegExp(`^${l}`) })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Keuntungan Platform/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Penyelenggara$/ })).toBeNull();
    expect(screen.getByText('Penyelenggara', { selector: 'small' })).toBeTruthy(); // label peran
  });

  it.each(['/dashboard', '/events', '/events/new', '/sales', '/staff', '/staff/accounts'])('admin yang membuka %s dialihkan ke Keuntungan Platform', async (path) => {
    open('ADMIN', path);
    expect(await screen.findByRole('heading', { name: 'Keuntungan Platform' })).toBeTruthy();
    expect(screen.queryByText('Dashboard Acara')).toBeNull();
  });

  it.each(['/profit', '/organizers'])('penyelenggara yang membuka %s dialihkan ke dashboard', async (path) => {
    open('ORGANIZER', path);
    expect(await screen.findByText('Dashboard Acara')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Keuntungan Platform' })).toBeNull();
  });

  it('admin dapat membuka daftar penyelenggara', async () => {
    open('ADMIN', '/organizers');
    expect(await screen.findByText('Penyelenggara Acara')).toBeTruthy();
    expect(await screen.findByText('Panitia A')).toBeTruthy();
  });
});

describe('Halaman Penyelenggara (admin)', () => {
  const render_ = () => render(asRole('ADMIN', <ToastProvider><MemoryRouter><OrganizersPage /></MemoryRouter></ToastProvider>));
  const fill = (label: RegExp | string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });

  it('menampilkan jumlah acara dan petugas tiap penyelenggara', async () => {
    mockApi({ 'GET /admin/organizers': () => ({ body: [org()] }) });
    render_();
    const row = (await screen.findByText('Panitia A')).closest('tr')!;
    expect(row.textContent).toContain('Aktif');
    expect(row.textContent).toContain('2');
    expect(row.textContent).toContain('3');
  });

  it('membuat penyelenggara: POST berisi nama, email, password', async () => {
    const { calls } = mockApi({ 'GET /admin/organizers': () => ({ body: [] }), 'POST /admin/organizers': ({ body }) => ({ status: 201, body: { ...org(), ...body } }) });
    render_();
    fireEvent.click(await screen.findByText(/Tambah penyelenggara/, { selector: 'button' }));
    fill(/Nama lengkap/, 'Panitia B');
    fill(/^Email/, ' b@x.id ');
    fill('Password', 'Panitia123');
    fireEvent.click(screen.getByText('Buat akun'));
    await waitFor(() => expect(calls.find((c) => c.key === 'POST /admin/organizers')).toBeTruthy());
    expect(calls.find((c) => c.key === 'POST /admin/organizers')!.body).toEqual({ name: 'Panitia B', email: 'b@x.id', password: 'Panitia123' });
    expect(await screen.findByText(/Akun penyelenggara Panitia B dibuat/)).toBeTruthy();
  });

  it('menonaktifkan butuh konfirmasi', async () => {
    const { calls } = mockApi({ 'GET /admin/organizers': () => ({ body: [org()] }), 'PATCH /admin/organizers/o1': ({ body }) => ({ body: { ...org(), ...body } }) });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render_();
    fireEvent.click(await screen.findByText('Nonaktifkan'));
    expect(calls.some((c) => c.key.startsWith('PATCH'))).toBe(false);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByText('Nonaktifkan'));
    await waitFor(() => expect(calls.find((c) => c.key === 'PATCH /admin/organizers/o1')?.body).toEqual({ isActive: false }));
  });

  it('email sudah terdaftar: pesan server tampil dan modal tetap terbuka', async () => {
    mockApi({ 'GET /admin/organizers': () => ({ body: [] }), 'POST /admin/organizers': () => ({ status: 409, body: { message: 'Email sudah terdaftar' } }) });
    render_();
    fireEvent.click(await screen.findByText(/Tambah penyelenggara/, { selector: 'button' }));
    fill(/Nama lengkap/, 'Panitia B'); fill(/^Email/, 'a@x.id'); fill('Password', 'Panitia123');
    fireEvent.click(screen.getByText('Buat akun'));
    expect((await screen.findAllByText(/Email sudah terdaftar/)).length).toBeGreaterThan(0);
    expect(screen.getByText('Buat akun')).toBeTruthy();
  });
});


describe('Form acara oleh penyelenggara', () => {
  const event = {
    id: 'e1', slug: 'konser-a', title: 'Konser A', category: 'Music', description: 'Deskripsi', location: 'Bandung',
    startAt: '2026-12-01T10:00:00Z', endAt: '2026-12-01T13:00:00Z', posterUrl: null, status: 'DRAFT', ticketCategories: [],
  };
  function openForm(path: string) {
    const api = mockApi({
      'GET /admin/events/e1': () => ({ body: event }),
      'POST /admin/events': ({ body }) => ({ status: 201, body: { id: 'new', ...body } }),
      'PATCH /admin/events/e1': ({ body }) => ({ body: { ...event, ...body } }),
    });
    render(asRole('ORGANIZER', (
      <ToastProvider><MemoryRouter initialEntries={[path]}><Routes>
        <Route path="/events/new" element={<EventFormPage />} />
        <Route path="/events/:id/edit" element={<EventFormPage />} />
        <Route path="/events/:id" element={<div>detail-acara</div>} />
      </Routes></MemoryRouter></ToastProvider>
    )));
    return api;
  }

  it('membuat acara: body tidak memuat organizerId (pemilik ditetapkan server)', async () => {
    const { calls } = openForm('/events/new');
    fireEvent.change(await screen.findByLabelText('Judul acara'), { target: { value: 'Konser Baru' } });
    fireEvent.change(screen.getByLabelText('Lokasi'), { target: { value: 'Bandung' } });
    fireEvent.change(screen.getByLabelText('Deskripsi'), { target: { value: 'Deskripsi' } });
    fireEvent.click(screen.getByText('Simpan'));
    await waitFor(() => expect(calls.find((c) => c.key === 'POST /admin/events')).toBeTruthy());
    expect('organizerId' in calls.find((c) => c.key === 'POST /admin/events')!.body).toBe(false);
    expect(calls.some((c) => c.key.includes('/admin/organizers'))).toBe(false);
  });

  it('mengubah acara: PATCH tidak memuat organizerId (server menjawab 403 bila penyelenggara mengirimnya)', async () => {
    const { calls } = openForm('/events/e1/edit');
    await screen.findByDisplayValue('Konser A');
    fireEvent.click(screen.getByText('Simpan'));
    await waitFor(() => expect(calls.find((c) => c.key === 'PATCH /admin/events/e1')).toBeTruthy());
    expect('organizerId' in calls.find((c) => c.key === 'PATCH /admin/events/e1')!.body).toBe(false);
  });
});
