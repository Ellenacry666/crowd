import type { ReactNode } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { Icon } from './components/Icon';
import { ThemeToggle } from './components/ThemeToggle';
import { Spinner } from './components/ui';
import { homePath, roleLabel, useAuth } from './lib/auth';
import type { Role } from './lib/types';
import DashboardPage from './pages/DashboardPage';
import EventDetailPage from './pages/EventDetailPage';
import EventFormPage from './pages/EventFormPage';
import EventsPage from './pages/EventsPage';
import LoginPage from './pages/LoginPage';
import OrganizersPage from './pages/OrganizersPage';
import ProfitPage from './pages/ProfitPage';
import SalesPage from './pages/SalesPage';
import StaffAccountsPage from './pages/StaffAccountsPage';
import StaffPage from './pages/StaffPage';

// Pembagian tugas: ADMIN hanya mengelola penyelenggara dan melihat keuntungan platform;
// PENYELENGGARA mengelola acara, tiket, petugas, crowd monitoring, dan penjualan acaranya sendiri.
const NAV: { to: string; label: string; icon: string; roles: Role[]; end?: boolean }[] = [
  { to: '/profit', label: 'Keuntungan Platform', icon: 'trending-up', roles: ['ADMIN'] },
  { to: '/organizers', label: 'Penyelenggara', icon: 'briefcase', roles: ['ADMIN'] },
  { to: '/dashboard', label: 'Dashboard', icon: 'home', roles: ['ORGANIZER'] },
  { to: '/events', label: 'Acara & Lineup', icon: 'calendar', roles: ['ORGANIZER'] },
  { to: '/sales', label: 'Penjualan Tiket', icon: 'wallet', roles: ['ORGANIZER'] },
  { to: '/staff/accounts', label: 'Akun Petugas', icon: 'user-plus', roles: ['ORGANIZER'] },
  { to: '/staff', label: 'Penugasan Petugas', icon: 'shield', roles: ['ORGANIZER'], end: true },
];
const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'A';

function Layout() {
  const { user, logout } = useAuth();
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><span className="logo"><Icon name="layers" size={20} /></span>CrowdPulse</div>
        <div className="profile">
          <span className="avatar" aria-hidden="true">{initials(user?.name ?? '')}</span>
          <div><b>{user?.name}</b><small>{user ? roleLabel(user.role) : ''}</small></div>
        </div>
        <nav className="nav" aria-label="Menu utama">
          {NAV.filter((n) => user && n.roles.includes(user.role)).map((n) => (
            <NavLink key={n.to} to={n.to} end={Boolean(n.end)}>
              <span>{n.label}</span>
              <Icon name={n.icon} size={18} />
            </NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <button className="btn ghost nav-out" onClick={logout}><span>Keluar</span><Icon name="log-out" size={18} /></button>
      </aside>
      <div className="content">
        <header className="topbar">
          <span className="greet">Selamat datang, <b>{user?.name}</b></span>
          <span className="user-chip">
            <ThemeToggle />
            <span className="avatar sm" aria-hidden="true">{initials(user?.name ?? '')}</span>
            <span className="who-mail">{user?.email}</span>
            <button className="icon-btn" onClick={logout} aria-label="Keluar" title="Keluar"><Icon name="log-out" size={18} /></button>
          </span>
        </header>
        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Halaman khusus satu peran; peran lain diarahkan ke halaman awalnya sendiri. */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === role ? <>{children}</> : <Navigate to={homePath(user.role)} replace />;
}

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return user ? <Layout /> : <Navigate to="/login" replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={homePath(user.role)} replace /> : <LoginPage />} />
      <Route element={<Protected />}>
        <Route path="/profit" element={<RequireRole role="ADMIN"><ProfitPage /></RequireRole>} />
        <Route path="/organizers" element={<RequireRole role="ADMIN"><OrganizersPage /></RequireRole>} />
        <Route path="/dashboard" element={<RequireRole role="ORGANIZER"><DashboardPage /></RequireRole>} />
        <Route path="/events" element={<RequireRole role="ORGANIZER"><EventsPage /></RequireRole>} />
        <Route path="/events/new" element={<RequireRole role="ORGANIZER"><EventFormPage /></RequireRole>} />
        <Route path="/events/:id" element={<RequireRole role="ORGANIZER"><EventDetailPage /></RequireRole>} />
        <Route path="/events/:id/edit" element={<RequireRole role="ORGANIZER"><EventFormPage /></RequireRole>} />
        <Route path="/sales" element={<RequireRole role="ORGANIZER"><SalesPage /></RequireRole>} />
        <Route path="/staff" element={<RequireRole role="ORGANIZER"><StaffPage /></RequireRole>} />
        <Route path="/staff/accounts" element={<RequireRole role="ORGANIZER"><StaffAccountsPage /></RequireRole>} />
      </Route>
      <Route path="*" element={<Navigate to={user ? homePath(user.role) : '/login'} replace />} />
    </Routes>
  );
}
