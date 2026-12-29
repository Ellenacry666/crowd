import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Icon } from '../components/Icon';
import { useToast } from '../components/toast';
import { Alert, Card, Empty, EventBadge, Field, GradCard, Modal, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { dateTime, num, rupiah } from '../lib/format';
import { CHART } from '../lib/theme';
import { useFetch } from '../lib/useFetch';
import type { Organizer, ProfitDashboard, ProfitEvent } from '../lib/types';

const MAX_FEE = 1_000_000;

/** Khusus admin: keuntungan platform dari biaya yang ditambahkan ke setiap tiket, per acara. */
export default function ProfitPage() {
  const { data, error, reload } = useFetch<ProfitDashboard>('/admin/platform/profit');
  const [assigning, setAssigning] = useState<ProfitEvent | null>(null);

  function exportCsv() {
    if (!data) return;
    downloadCsv(`keuntungan-platform-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Acara', 'Penyelenggara', 'Tiket terjual', 'Pendapatan penyelenggara (Rp)', 'Biaya platform / keuntungan (Rp)', 'Total dibayar pembeli (Rp)'],
      ...data.events.map((e) => [e.title, e.organizer?.name ?? '', e.ticketsSold, e.organizerRevenue, e.platformFee, e.grossReceipts]),
    ]);
  }

  const top = (data?.events ?? []).filter((e) => e.platformFee > 0).sort((a, b) => b.platformFee - a.platformFee).slice(0, 8)
    .map((e) => ({ name: e.title.length > 18 ? `${e.title.slice(0, 17)}…` : e.title, fee: e.platformFee }));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Keuntungan Platform</h1>
          <p>Biaya platform dari tiket yang sudah dibayar, per acara. Pendapatan penyelenggara tidak termasuk di dalamnya.</p>
        </div>
        <button className="btn secondary" onClick={exportCsv} disabled={!data}><Icon name="download" size={16} /> Unduh CSV</button>
      </div>
      {error && <Alert>Gagal memuat data: {error}</Alert>}
      {!data ? (error ? null : <Spinner />) : (
        <>
          <div className="kpis">
            <GradCard tone="pink" icon="trending-up" label="Keuntungan Platform" value={rupiah(data.totals.platformFee)} foot={`Dari ${num(data.totals.ticketsSold)} tiket terjual`} />
            <GradCard tone="blue" icon="wallet" label="Pendapatan Penyelenggara" value={rupiah(data.totals.organizerRevenue)} foot="Harga tiket, tanpa biaya platform" />
            <GradCard tone="teal" icon="ticket" label="Total Dibayar Pembeli" value={rupiah(data.totals.grossReceipts)} foot={`${num(data.totals.eventsWithSales)} dari ${num(data.totals.eventCount)} acara ada penjualan`} />
          </div>

          <FeeCard fee={data.feePerTicket} onSaved={reload} />
          <div style={{ height: 18 }} />

          <Card icon="trending-up" title="Keuntungan per acara (8 teratas)">
            {top.length === 0 ? <Empty>Belum ada tiket yang terjual.</Empty> : (
              <div role="img" aria-label="Grafik keuntungan platform per acara" style={{ height: 260 }}>
                <ResponsiveContainer>
                  <BarChart data={top} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid stroke={CHART.grid} vertical={false} />
                    <XAxis dataKey="name" stroke={CHART.axis} fontSize={11} interval={0} />
                    <YAxis stroke={CHART.axis} fontSize={11} tickFormatter={(v) => num(v)} />
                    <Tooltip formatter={(v) => rupiah(Number(v))} />
                    <Bar dataKey="fee" name="Keuntungan platform" fill={CHART.pink} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
          <div style={{ height: 18 }} />

          <Card icon="ticket" title="Rincian per acara">
            {data.events.length === 0 ? <Empty>Belum ada acara.</Empty> : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Acara</th><th>Penyelenggara</th><th className="num">Tiket terjual</th><th className="num">Pendapatan penyelenggara</th>
                      <th className="num">Keuntungan platform</th><th className="num">Total dibayar</th></tr>
                  </thead>
                  <tbody>
                    {data.events.map((e) => (
                      <tr key={e.eventId}>
                        <td><b>{e.title}</b><br /><EventBadge status={e.status} /> <small>{dateTime(e.startAt)}</small></td>
                        <td>
                          {e.organizer ? <>{e.organizer.name} <button className="btn ghost sm" onClick={() => setAssigning(e)}>Ubah</button></>
                            : <button className="btn secondary sm" onClick={() => setAssigning(e)}>Tetapkan penyelenggara</button>}
                        </td>
                        <td className="num">{num(e.ticketsSold)}</td>
                        <td className="num">{rupiah(e.organizerRevenue)}</td>
                        <td className="num"><b>{rupiah(e.platformFee)}</b></td>
                        <td className="num">{rupiah(e.grossReceipts)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr><td colSpan={2}><b>Total</b></td><td className="num"><b>{num(data.totals.ticketsSold)}</b></td>
                      <td className="num"><b>{rupiah(data.totals.organizerRevenue)}</b></td><td className="num"><b>{rupiah(data.totals.platformFee)}</b></td>
                      <td className="num"><b>{rupiah(data.totals.grossReceipts)}</b></td></tr>
                  </tfoot>
                </table>
              </div>
            )}
            <small>Hanya order berstatus dibayar. Order sebelum fitur biaya platform tidak memiliki biaya, sehingga keuntungannya Rp0.</small>
          </Card>
        </>
      )}
      {assigning && <AssignOrganizerModal event={assigning} onClose={() => setAssigning(null)} onSaved={reload} />}
    </>
  );
}

function FeeCard({ fee, onSaved }: { fee: number; onSaved: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(String(fee));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= MAX_FEE;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!valid) return setError(`Biaya harus bilangan bulat Rupiah antara 0 dan ${num(MAX_FEE)}.`);
    setBusy(true);
    try {
      await api('/admin/platform/fee', { method: 'PATCH', body: { feePerTicket: n } });
      toast.success(`Biaya platform diubah menjadi ${rupiah(n)} per tiket. Berlaku untuk pembelian berikutnya.`);
      onSaved();
    } catch (err) {
      setError(errMsg(err));
      toast.error(`Gagal menyimpan biaya: ${errMsg(err)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card icon="wallet" title="Biaya platform per tiket">
      {error && <Alert>{error}</Alert>}
      <form onSubmit={submit} className="row" style={{ alignItems: 'flex-end' }}>
        <Field label="Biaya per tiket (Rp)">
          <input type="number" min={0} max={MAX_FEE} step={1} value={value} onChange={(e) => setValue(e.target.value)} style={{ width: 200 }} required />
        </Field>
        <button className="btn" style={{ marginBottom: 12 }} disabled={busy || String(fee) === value}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
      </form>
      <small>
        Contoh: harga tiket {rupiah(120_000)} + biaya {rupiah(valid ? n : fee)} → pembeli membayar {rupiah(120_000 + (valid ? n : fee))};
        penyelenggara menerima {rupiah(120_000)}, platform menerima {rupiah(valid ? n : fee)}. Berlaku untuk setiap tiket dan hanya untuk pembelian berikutnya;
        order yang sudah ada tidak berubah.
      </small>
    </Card>
  );
}

function AssignOrganizerModal({ event, onClose, onSaved }: { event: ProfitEvent; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const { data: organizers, error } = useFetch<Organizer[]>('/admin/organizers');
  const [choice, setChoice] = useState(event.organizer?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function save() {
    setBusy(true);
    setErr('');
    try {
      await api(`/admin/events/${event.eventId}`, { method: 'PATCH', body: { organizerId: choice || null } });
      toast.success(`Penyelenggara “${event.title}” disimpan.`);
      onSaved();
      onClose();
    } catch (e) {
      setErr(errMsg(e));
      toast.error(`Gagal menyimpan: ${errMsg(e)}`);
      setBusy(false);
    }
  }

  return (
    <Modal title={`Penyelenggara — ${event.title}`} onClose={onClose}>
      {(error || err) && <Alert>{error || err}</Alert>}
      {!organizers && !error && <Spinner />}
      {organizers && organizers.length === 0 && <p>Belum ada penyelenggara. <Link to="/organizers">Tambah penyelenggara</Link> terlebih dahulu.</p>}
      {organizers && organizers.length > 0 && (
        <>
          <Field label="Pemilik acara" hint="Penyelenggara ini yang mengelola tiket, petugas, kamera, dan penjualan acara.">
            <select value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="">Tanpa penyelenggara</option>
              {organizers.map((o) => <option key={o.id} value={o.id}>{o.name}{o.isActive ? '' : ' (nonaktif)'}</option>)}
            </select>
          </Field>
          <div className="row">
            <button className="btn" onClick={save} disabled={busy || choice === (event.organizer?.id ?? '')}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
            <button className="btn ghost" onClick={onClose}>Batal</button>
          </div>
        </>
      )}
    </Modal>
  );
}
