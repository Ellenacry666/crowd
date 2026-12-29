import { FormEvent, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { generatePassword, passwordError } from '../lib/password';
import { Alert, Field, Modal } from './ui';
import { useToast } from './toast';

export interface AccountLabels {
  addTitle: string;
  editTitle: (name: string) => string;
  createdToast: (name: string) => string;
}

interface Props {
  /** Endpoint dasar, mis. /admin/staff atau /admin/organizers (POST membuat, PATCH /:id mengubah). */
  basePath: string;
  labels: AccountLabels;
  account?: { id: string; name: string; email: string };
  onClose: () => void;
  onSaved: () => void;
}

/** Formulir tambah/ubah akun (nama, email, password) yang dipakai untuk petugas dan penyelenggara. */
export function AccountFormModal({ basePath, labels, account, onClose, onSaved }: Props) {
  const toast = useToast();
  const editing = Boolean(account);
  const [name, setName] = useState(account?.name ?? '');
  const [email, setEmail] = useState(account?.email ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) return setError('Nama minimal 2 karakter.');
    // Saat membuat, password wajib; saat mengubah, kosong berarti password tidak diganti.
    const pwErr = !editing || password ? passwordError(password) : null;
    if (pwErr) return setError(pwErr);
    setBusy(true);
    try {
      if (account) {
        await api(`${basePath}/${account.id}`, { method: 'PATCH', body: { name: name.trim(), ...(password ? { password } : {}) } });
        toast.success(`Akun ${name.trim()} diperbarui${password ? ' (password diganti)' : ''}.`);
      } else {
        await api(basePath, { method: 'POST', body: { name: name.trim(), email: email.trim(), password } });
        toast.success(labels.createdToast(name.trim()));
      }
      onSaved();
      onClose();
    } catch (err) {
      const m = errMsg(err);
      setError(m);
      toast.error(`Gagal menyimpan: ${m}`);
      setBusy(false);
    }
  }

  return (
    <Modal title={account ? labels.editTitle(account.name) : labels.addTitle} onClose={onClose}>
      {error && <Alert>{error}</Alert>}
      <form onSubmit={submit}>
        <Field label="Nama lengkap"><input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus /></Field>
        <Field label="Email" hint={editing ? 'Email tidak dapat diubah.' : 'Dipakai untuk masuk.'}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} disabled={editing} required autoComplete="off" />
        </Field>
        <Field label={editing ? 'Password baru (opsional)' : 'Password'} hint="Minimal 8 karakter, mengandung huruf dan angka.">
          <div className="keybox">
            <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128}
              autoComplete="new-password" required={!editing} aria-label="Password" />
            <button type="button" className="btn secondary" onClick={() => setShow((v) => !v)}>{show ? 'Sembunyikan' : 'Tampilkan'}</button>
            <button type="button" className="btn secondary" onClick={() => { setPassword(generatePassword()); setShow(true); }}>Acak</button>
          </div>
        </Field>
        <div className="row">
          <button className="btn" disabled={busy}>{busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Buat akun'}</button>
          <button type="button" className="btn ghost" onClick={onClose}>Batal</button>
        </div>
      </form>
    </Modal>
  );
}
