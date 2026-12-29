import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AccountFormModal } from '../components/AccountFormModal';
import { Icon } from '../components/Icon';
import { useToast } from '../components/toast';
import { Alert, Card, Empty, Spinner } from '../components/ui';
import { api, errMsg } from '../lib/api';
import { dateTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { StaffMember } from '../lib/types';

export default function StaffAccountsPage() {
  const toast = useToast();
  const { data: staff, error, reload } = useFetch<StaffMember[]>('/admin/staff');
  const [form, setForm] = useState<{ staff?: StaffMember } | null>(null);

  async function setActive(s: StaffMember, isActive: boolean) {
    if (!isActive && !window.confirm(`Nonaktifkan ${s.name}? Petugas tidak dapat masuk sampai diaktifkan kembali.`)) return;
    try {
      await api(`/admin/staff/${s.id}`, { method: 'PATCH', body: { isActive } });
      toast.success(`${s.name} ${isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
      reload();
    } catch (e) {
      toast.error(`Gagal mengubah status: ${errMsg(e)}`);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Akun Petugas Gerbang</h1>
          <p>Buat akun petugas untuk aplikasi pemindai. Setelah dibuat, <Link to="/staff">tugaskan ke acara</Link> agar acara muncul di aplikasi mereka.</p>
        </div>
        <button className="btn" onClick={() => setForm({})}><Icon name="user-plus" size={16} /> Tambah petugas</button>
      </div>
      {error && <Alert>{error}</Alert>}
      <Card>
        {!staff ? (error ? null : <Spinner />) : staff.length === 0 ? <Empty>Belum ada akun petugas. Klik “Tambah petugas”.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Nama</th><th>Email</th><th>Status</th><th className="num">Acara</th><th>Dibuat</th><th /></tr></thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td><b>{s.name}</b></td>
                    <td>{s.email}</td>
                    <td><span className={`badge ${s.isActive ? 'ok' : 'muted'}`}>{s.isActive ? 'Aktif' : 'Nonaktif'}</span></td>
                    <td className="num">{s.eventIds.length}</td>
                    <td>{s.createdAt ? dateTime(s.createdAt) : '–'}</td>
                    <td>
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button className="btn secondary sm" onClick={() => setForm({ staff: s })}>Ubah</button>
                        {s.isActive
                          ? <button className="btn danger sm" onClick={() => setActive(s, false)}>Nonaktifkan</button>
                          : <button className="btn secondary sm" onClick={() => setActive(s, true)}>Aktifkan</button>}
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
        <AccountFormModal basePath="/admin/staff" account={form.staff} onClose={() => setForm(null)} onSaved={reload}
          labels={{
            addTitle: 'Tambah petugas gerbang',
            editTitle: (n) => `Ubah petugas — ${n}`,
            createdToast: (n) => `Akun petugas ${n} dibuat. Berikan email dan password kepada petugas.`,
          }} />
      )}
    </>
  );
}
