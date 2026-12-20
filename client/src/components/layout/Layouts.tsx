import React from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  ClipboardCheck,
  FileBarChart2,
  FileText,
  GitBranch,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Map,
  MapPin,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { UserRole } from '@civicsense/shared';
import { useAuth, getHomePathForRole } from '@/hooks/useAuth';
import { useAppStore } from '@/store/useAppStore';
import { api } from '@/services/api';
import { CivicLogo } from '@/components/ui/CivicLogo';
import { Button, DemoBadge } from '@/components/ui/primitives';
import { cn } from '@/utils/cn';
import i18n from '@/locales/i18n';

export function ProtectedRoute({ roles }: { roles?: UserRole[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-[13.5px] text-text-secondary">
        Checking session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }
  return <Outlet />;
}

function LanguageSwitcher({ dark = false }: { dark?: boolean }) {
  const { language, setLanguage } = useAppStore();
  const change = (l: 'en' | 'hi' | 'mr') => {
    setLanguage(l);
    i18n.changeLanguage(l);
  };
  return (
    <select
      aria-label="Language"
      value={language}
      onChange={(e) => change(e.target.value as 'en' | 'hi' | 'mr')}
      className={cn(
        'h-8 rounded-md border px-2 text-[12px] font-medium focus:outline-none',
        dark
          ? 'border-nav-border bg-nav-hover text-nav-text'
          : 'border-border bg-surface text-text-primary'
      )}
    >
      <option value="en">EN</option>
      <option value="hi">हिं</option>
      <option value="mr">मरा</option>
    </select>
  );
}

function NotificationBell({ to }: { to: string }) {
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<Array<unknown>>('/notifications'),
    refetchInterval: 45000,
  });
  const unread = Number(data?.meta?.unreadCount ?? 0);
  return (
    <Link
      to={to}
      aria-label={`Notifications (${unread} unread)`}
      className="relative flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-text-secondary hover:bg-surface-muted hover:text-text-primary"
    >
      <Bell className="h-4 w-4" />
      {unread > 0 && (
        <span className="mono-id absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );
}

export function PublicLayout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useAppStore();
  const [mobileMenu, setMobileMenu] = React.useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-bg text-text-primary">
      <header className="sticky top-0 z-[500] border-b border-border bg-surface/95 backdrop-blur-sm no-print">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="shrink-0">
            <CivicLogo darkText />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/explore" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors', isActive ? 'bg-brand-tint text-brand' : 'text-text-secondary hover:text-text-primary')}>
              {t('nav.explore')}
            </NavLink>
            <NavLink to="/track" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors', isActive ? 'bg-brand-tint text-brand' : 'text-text-secondary hover:text-text-primary')}>
              {t('nav.track')}
            </NavLink>
            <NavLink to="/transparency" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors', isActive ? 'bg-brand-tint text-brand' : 'text-text-secondary hover:text-text-primary')}>
              {t('nav.transparency')}
            </NavLink>
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-text-secondary hover:bg-surface-muted hover:text-text-primary"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {user ? (
              <>
                <Link to={getHomePathForRole(user.role)}>
                  <Button size="sm" variant="secondary">Portal</Button>
                </Link>
                <Button size="sm" variant="ghost" onClick={logout}>Sign Out</Button>
              </>
            ) : (
              <Link to="/login">
                <Button size="sm" variant="ghost">{t('nav.login')}</Button>
              </Link>
            )}
            <Link to={user ? '/citizen/report' : '/login?next=/citizen/report'}>
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" />
                {t('nav.report')}
              </Button>
            </Link>
          </div>

          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-border md:hidden"
            onClick={() => setMobileMenu(!mobileMenu)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>

        {mobileMenu && (
          <div className="space-y-1 border-t border-border bg-surface px-4 py-3 md:hidden">
            <Link to="/explore" onClick={() => setMobileMenu(false)} className="block rounded-md px-3 py-2 text-[14px] font-medium hover:bg-surface-muted">{t('nav.explore')}</Link>
            <Link to="/track" onClick={() => setMobileMenu(false)} className="block rounded-md px-3 py-2 text-[14px] font-medium hover:bg-surface-muted">{t('nav.track')}</Link>
            <Link to="/transparency" onClick={() => setMobileMenu(false)} className="block rounded-md px-3 py-2 text-[14px] font-medium hover:bg-surface-muted">{t('nav.transparency')}</Link>
            <div className="flex items-center gap-2 pt-2">
              <LanguageSwitcher />
              <button onClick={toggleTheme} className="flex h-8 w-8 items-center justify-center rounded-md border border-border" aria-label="Toggle theme">
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <Link to={user ? getHomePathForRole(user.role) : '/login'} className="flex-1" onClick={() => setMobileMenu(false)}>
                <Button variant="secondary" size="sm" className="w-full">{user ? 'Open Portal' : t('nav.login')}</Button>
              </Link>
              <Link to={user ? '/citizen/report' : '/login?next=/citizen/report'} className="flex-1" onClick={() => setMobileMenu(false)}>
                <Button size="sm" className="w-full">{t('nav.report')}</Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-surface py-8 text-[12.5px] text-text-secondary no-print">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex flex-col gap-1">
            <CivicLogo darkText />
            <p className="mt-1">See the problem. Predict the risk. Fix the city.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/explore" className="hover:text-text-primary">Explore Map</Link>
            <Link to="/transparency" className="hover:text-text-primary">Transparency</Link>
            <Link to="/track" className="hover:text-text-primary">Track ID</Link>
            <Link to="/login" className="hover:text-text-primary">Demo Access</Link>
          </div>
          <div className="flex items-center gap-2">
            <DemoBadge label="Pune Demonstration Dataset — Prototype Only" />
          </div>
        </div>
      </footer>
    </div>
  );
}

interface SidebarLink {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

function SidebarShell({
  roleTitle,
  links,
  fullBleed = false,
}: {
  roleTitle: string;
  links: SidebarLink[];
  fullBleed?: boolean;
}) {
  const { user, logout } = useAuth();
  const { sidebarCollapsed, toggleSidebar, theme, toggleTheme, setCommandOpen } = useAppStore();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navContent = (
    <div className="flex h-full flex-col bg-nav text-nav-text">
      <div className="flex h-14 items-center justify-between border-b border-nav-border px-3.5">
        <Link to="/" className="min-w-0">
          <CivicLogo compact={sidebarCollapsed} />
        </Link>
        <button
          type="button"
          onClick={toggleSidebar}
          className="hidden h-7 w-7 items-center justify-center rounded-md text-nav-muted hover:bg-nav-hover hover:text-nav-text lg:flex"
          aria-label="Collapse sidebar"
        >
          {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <div className="px-3 pt-3">
        {!sidebarCollapsed && (
          <p className="mb-2 px-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-nav-muted">
            {roleTitle}
          </p>
        )}
        <nav className="space-y-0.5">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'bg-[#0F766E] text-white'
                      : 'text-nav-muted hover:bg-nav-hover hover:text-nav-text',
                    sidebarCollapsed && 'justify-center px-0'
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto border-t border-nav-border p-3">
        {!sidebarCollapsed && user && (
          <div className="mb-2 rounded-md bg-nav-hover px-2.5 py-2">
            <div className="truncate text-[12.5px] font-semibold text-nav-text">{user.name}</div>
            <div className="truncate text-[11px] text-nav-muted">{user.email}</div>
          </div>
        )}
        <div className={cn('flex items-center gap-1.5', sidebarCollapsed && 'flex-col')}>
          <LanguageSwitcher dark />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-nav-border text-nav-muted hover:bg-nav-hover hover:text-nav-text"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
            className="ml-auto flex h-8 w-8 items-center justify-center rounded-md border border-nav-border text-nav-muted hover:bg-red-900/50 hover:text-red-200"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-bg">
      {/* Desktop Sidebar */}
      <aside className={cn('hidden shrink-0 transition-[width] duration-200 lg:block no-print', sidebarCollapsed ? 'w-16' : 'w-[228px]')}>
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[1000] flex lg:hidden">
          <div className="w-[240px] shadow-xl">{navContent}</div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 sm:px-5 no-print">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex h-8 items-center gap-2 rounded-md border border-border bg-bg px-2.5 text-[12.5px] text-text-secondary hover:border-border-strong sm:w-64"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden truncate sm:inline">Search IDs, wards, tasks...</span>
              <kbd className="ml-auto hidden rounded border border-border bg-surface px-1 font-mono text-[10px] sm:inline">
                Ctrl K
              </kbd>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <DemoBadge className="hidden sm:inline-flex" />
            <NotificationBell to={user?.role === 'citizen' ? '/citizen/notifications' : '/officer/dashboard'} />
          </div>
        </header>

        <main className={cn('flex-1 overflow-y-auto', fullBleed ? 'overflow-hidden p-0' : 'p-4 sm:p-6')}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

const OFFICER_LINKS: SidebarLink[] = [
  { to: '/officer/command-center', label: 'Command Center', icon: Map },
  { to: '/officer/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/officer/complaints', label: 'Complaints', icon: FileText },
  { to: '/officer/assignments', label: 'Assignments', icon: CheckSquare },
  { to: '/officer/verification', label: 'Verification', icon: ClipboardCheck },
  { to: '/officer/hotspots', label: 'Hotspots & Root Cause', icon: GitBranch },
  { to: '/officer/predictions', label: 'Failure Risk Engine', icon: Activity },
  { to: '/officer/monsoon', label: 'Monsoon Mode', icon: CloudRain },
  { to: '/officer/copilot', label: 'AI Copilot', icon: Sparkles },
  { to: '/officer/reports', label: 'Reports', icon: FileBarChart2 },
];

export function OfficerLayout() {
  const loc = useLocation();
  const isCommand = loc.pathname === '/officer/command-center';
  return <SidebarShell roleTitle="Municipal Officer" links={OFFICER_LINKS} fullBleed={isCommand} />;
}

const ADMIN_LINKS: SidebarLink[] = [
  { to: '/admin/dashboard', label: 'City Overview', icon: Shield },
  { to: '/admin/wards', label: 'Wards & Health', icon: MapPin },
  { to: '/admin/departments', label: 'Departments', icon: Building2 },
  { to: '/admin/users', label: 'Users & Staff', icon: Users },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: History },
  { to: '/admin/settings', label: 'Scoring & Settings', icon: Settings },
  { to: '/officer/command-center', label: 'Open Command Map', icon: Map },
];

export function AdminLayout() {
  return <SidebarShell roleTitle="City Administrator" links={ADMIN_LINKS} />;
}

export function CitizenLayout() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useAppStore();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-bg pb-20 md:pb-0">
      <header className="sticky top-0 z-[500] border-b border-border bg-surface/95 backdrop-blur-sm no-print">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link to="/citizen/dashboard">
            <CivicLogo darkText />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/citizen/dashboard" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13px] font-medium', isActive ? 'bg-brand-tint text-brand' : 'text-text-secondary hover:text-text-primary')}>
              {t('nav.home')}
            </NavLink>
            <NavLink to="/citizen/map" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13px] font-medium', isActive ? 'bg-brand-tint text-brand' : 'text-text-secondary hover:text-text-primary')}>
              {t('nav.map')}
            </NavLink>
            <NavLink to="/citizen/complaints" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13px] font-medium', isActive ? 'bg-brand-tint text-brand' : 'text-text-secondary hover:text-text-primary')}>
              {t('nav.myIssues')}
            </NavLink>
            <NavLink to="/transparency" className="rounded-md px-3 py-1.5 text-[13px] font-medium text-text-secondary hover:text-text-primary">
              {t('nav.transparency')}
            </NavLink>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <button onClick={toggleTheme} aria-label="Toggle theme" className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-text-secondary">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <NotificationBell to="/citizen/notifications" />
            <Link to="/citizen/report" className="hidden md:block">
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" />
                {t('nav.report')}
              </Button>
            </Link>
            <Link to="/citizen/profile" className="hidden h-8 w-8 items-center justify-center rounded-md border border-border text-text-secondary md:flex" title={user?.name}>
              <User className="h-4 w-4" />
            </Link>
            <button
              onClick={async () => { await logout(); navigate('/login'); }}
              title="Sign Out"
              className="hidden h-8 w-8 items-center justify-center rounded-md border border-border text-text-secondary hover:text-red-600 md:flex"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-[500] grid grid-cols-5 border-t border-border bg-surface px-1 py-1.5 shadow-sm md:hidden no-print"
      >
        {[
          { to: '/citizen/dashboard', icon: Home, label: t('nav.home') },
          { to: '/citizen/map', icon: Map, label: t('nav.map') },
          { to: '/citizen/report', icon: Plus, label: 'Report', primary: true },
          { to: '/citizen/complaints', icon: FileText, label: t('nav.myIssues') },
          { to: '/citizen/profile', icon: User, label: t('nav.profile') },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-md text-[10.5px] font-medium',
                  item.primary
                    ? 'text-brand'
                    : isActive
                      ? 'text-brand'
                      : 'text-text-secondary'
                )
              }
            >
              {item.primary ? (
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand text-brand-fg shadow-xs">
                  <Icon className="h-4 w-4" />
                </span>
              ) : (
                <Icon className="h-4 w-4" />
              )}
              <span className="leading-tight">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export function WorkerLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useAppStore();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-bg pb-20 md:pb-0">
      <header className="sticky top-0 z-[500] border-b border-nav-border bg-nav text-nav-text no-print">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <CivicLogo />
            <span className="hidden rounded-sm border border-nav-border bg-nav-hover px-2 py-0.5 text-[11px] font-medium text-nav-muted sm:inline">
              Field Operations
            </span>
          </div>
          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/worker/dashboard" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13px] font-medium', isActive ? 'bg-[#0F766E] text-white' : 'text-nav-muted hover:text-nav-text')}>Today</NavLink>
            <NavLink to="/worker/tasks" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13px] font-medium', isActive ? 'bg-[#0F766E] text-white' : 'text-nav-muted hover:text-nav-text')}>Assigned Tasks</NavLink>
            <NavLink to="/worker/history" className={({ isActive }) => cn('rounded-md px-3 py-1.5 text-[13px] font-medium', isActive ? 'bg-[#0F766E] text-white' : 'text-nav-muted hover:text-nav-text')}>History</NavLink>
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden text-[12px] text-nav-muted sm:inline">{user?.name}</span>
            <button onClick={toggleTheme} aria-label="Toggle theme" className="flex h-8 w-8 items-center justify-center rounded-md border border-nav-border text-nav-muted hover:text-nav-text">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={async () => { await logout(); navigate('/login'); }} aria-label="Sign out" className="flex h-8 w-8 items-center justify-center rounded-md border border-nav-border text-nav-muted hover:text-red-300">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5">
        <Outlet />
      </main>
      <nav className="fixed bottom-0 left-0 right-0 z-[500] grid grid-cols-3 border-t border-border bg-surface pt-1 md:hidden no-print">
        {[
          { to: '/worker/dashboard', icon: Home, label: 'Today' },
          { to: '/worker/tasks', icon: Wrench, label: 'Tasks' },
          { to: '/worker/history', icon: History, label: 'History' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => cn('flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium', isActive ? 'text-brand' : 'text-text-secondary')}>
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
