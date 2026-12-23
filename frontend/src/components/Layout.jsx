import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Brain,
  ChefHat,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  ShieldCheck,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/dashboard', label: 'Main Dashboard', icon: LayoutDashboard, roles: ['manager'] },
    { to: '/student', label: 'Meal Declaration', icon: ClipboardList, roles: ['student', 'manager'] },
    { to: '/forecasting', label: 'AI Forecasting', icon: Brain, roles: ['manager'] },
    { to: '/kitchen', label: 'Kitchen Dashboard', icon: ChefHat, roles: ['kitchen', 'manager'] },
    { to: '/menus', label: 'Menu Management', icon: UtensilsCrossed, roles: ['manager'] },
    { to: '/inventory', label: 'Inventory & Indents', icon: Package, roles: ['manager', 'kitchen'] },
    { to: '/waste', label: 'Waste & Shortage', icon: Trash2, roles: ['manager', 'kitchen'] },
    { to: '/analytics', label: 'Analytics & Reports', icon: BarChart3, roles: ['manager'] },
    { to: '/simulation', label: '3D Simulation Centre', icon: FlaskConical, roles: ['manager', 'kitchen'] },
    { to: '/feedback', label: 'Feedback & Notices', icon: MessageSquare, roles: ['student', 'manager', 'kitchen'] },
    { to: '/admin', label: 'Users & Audit Logs', icon: ShieldCheck, roles: ['manager'] },
  ];

  const visibleItems = navItems.filter((item) => user && item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
          <Activity className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-tight text-white">MessWise AI</div>
          <div className="text-[11px] text-slate-400">Hostel Mess Intelligence</div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-brand-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {user && (
        <div className="border-t border-slate-800 p-4">
          <div className="mb-3 rounded-lg bg-slate-800/70 p-3">
            <div className="truncate text-sm font-semibold text-white">{user.full_name}</div>
            <div className="truncate text-xs text-slate-400">{user.email}</div>
            <span className="mt-1.5 inline-block rounded-full bg-brand-600/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-400">
              {user.role}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 md:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-brand-600" />
            <span className="font-bold text-slate-900">MessWise AI</span>
          </div>
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-slate-200 p-2 text-slate-700"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
