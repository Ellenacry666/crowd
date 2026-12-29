import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AccountFormModal } from '../components/AccountFormModal';
import { Icon } from '../components/Icon';
import { useToast } from '../components/toast';
import { Alert, Card, Empty, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';
import { dateTime, num } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Organizer } from '../lib/types';

/** Khusus admin: membuat dan mengelola akun penyelenggara acara. */
export default function OrganizersPage() {
  const toast = useToast();
  const { data: organizers, error, reload } = useFetch<Organizer[]>('/admin/organizers');
  const [form, setForm] = useState<{ organizer?: Organizer } | null>(null);

  async function setActive(o: Organizer, isActive: boolean) {
    if (!isActive && !window.confirm(`Nonaktifkan ${o.name}? Penyelenggara tidak dapat masuk, tetapi acara dan petugasnya tetap ada.`)) return;
    try {
      await api(`/admin/organizers/${o.id}`, { method: 'PATCH', body: { isActive } });
      toast.success(`${o.name} ${isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
      reload();
    } catch (e) {
      toast.error(`Gagal mengubah status: ${errMsg(e)}`);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Penyelenggara Acara</h1>
          <p>
            Penyelenggara mengelola acaranya sendiri: tiket, petugas gerbang, kamera, lineup, crowd monitoring, dan penjualan.
            Tetapkan pemilik acara yang sudah ada lewat <Link to="/profit">Keuntungan Platform</Link>.
          </p>
        </div>
        <button className="btn" onClick={() => setForm({})}><Icon name="user-plus" size={16} /> Tambah penyelenggara</button>
      </div>
      {error && <Alert>{error}</Alert>}
      <Card>
        {!organizers ? (error ? null : <Spinner />) : organizers.length === 0 ? <Empty>Belum ada penyelenggara. Klik “Tambah penyelenggara”.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Nama</th><th>Email</th><th>Status</th><th className="num">Acara</th><th className="num">Petugas</th><th>Dibuat</th><th /></tr></thead>
              <tbody>
                {organizers.map((o) => (
                  <tr key={o.id}>
                    <td><b>{o.name}</b></td>
                    <td>{o.email}</td>
                    <td><span className={`badge ${o.isActive ? 'ok' : 'muted'}`}>{o.isActive ? 'Aktif' : 'Nonaktif'}</span></td>
                    <td className="num">{num(o.eventCount)}</td>
                    <td className="num">{num(o.staffCount)}</td>
                    <td>{dateTime(o.createdAt)}</td>
                    <td>
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn secondary sm" onClick={() => setForm({ organizer: o })}>Ubah</button>
                        {o.isActive
                          ? <button className="btn danger sm" onClick={() => setActive(o, false)}>Nonaktifkan</button>
                          : <button className="btn secondary sm" onClick={() => setActive(o, true)}>Aktifkan</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {form && (
        <AccountFormModal basePath="/admin/organizers" account={form.organizer} onClose={() => setForm(null)} onSaved={reload}
          labels={{
            addTitle: 'Tambah penyelenggara',
            editTitle: (n) => `Ubah penyelenggara — ${n}`,
            createdToast: (n) => `Akun penyelenggara ${n} dibuat. Berikan email dan password kepadanya.`,
          }} />
      )}
    </>
  );
}
