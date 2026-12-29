import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from './api';
import type { AuthUser, LoginResponse, Role } from './types';

/** Web ini hanya untuk admin dan penyelenggara. */
export const isManagerRole = (role: Role) => role === 'ADMIN' || role === 'ORGANIZER';
/** Halaman awal tiap peran: admin ke keuntungan platform, penyelenggara ke dashboard acaranya. */
export const homePath = (role: Role) => (role === 'ADMIN' ? '/profit' : '/dashboard');
export const roleLabel = (role: Role) => (role === 'ADMIN' ? 'Administrator' : role === 'ORGANIZER' ? 'Penyelenggara' : role);

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export type { AuthState };
export const AuthContext = createContext<AuthState | null>(null);
const Ctx = AuthContext;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    api<AuthUser>('/auth/me')
      .then((u) => (isManagerRole(u.role) ? setUser(u) : logout()))
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
      skipAuthRedirect: true,
    });
    if (!isManagerRole(res.user.role)) {
      throw new Error('Akun ini bukan admin atau penyelenggara. Web ini hanya untuk admin dan penyelenggara.');
    }
    tokenStore.set(res.accessToken);
    setUser(res.user);
  }, []);

  return <Ctx.Provider value={{ user, loading, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth harus di dalam AuthProvider');
  return v;
}

/** Seperti useAuth, tetapi tidak melempar error di luar AuthProvider (mengembalikan null). */
export function useOptionalAuth() {
  return useContext(Ctx);
}
