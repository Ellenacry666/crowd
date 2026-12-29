import type { ReactNode } from 'react';
import { AuthContext } from './lib/auth';
import type { Role } from './lib/types';

/** Membungkus UI dengan pengguna yang sudah masuk berperan tertentu (tanpa memanggil API). */
export function asRole(role: Role, ui: ReactNode, name = 'Tester') {
  return (
    <AuthContext.Provider value={{ user: { id: 'u1', name, email: 'tester@x.id', role }, loading: false, login: async () => {}, logout: () => {} }}>
      {ui}
    </AuthContext.Provider>
  );
}
