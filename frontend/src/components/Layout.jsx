import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, Box, CalendarCheck, ChefHat, ClipboardList, Gauge, Home, LogOut, MessageSquare, MoreHorizontal, Scale, Users, UtensilsCrossed, X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from './Logo';

const M = 'manager', K = 'kitchen', S = 'student';
const GROUPS = [
  ['Plan', [
    { to: '/dashboard', label: 'Today', icon: Home, roles: [M] },
    { to: '/student', label: 'My meals', icon: CalendarCheck, roles: [S, M] },
    { to: '/menus', label: 'Menus', icon: UtensilsCrossed, roles: [M] },
    { to: '/forecasting', label: 'Forecast', icon: Gauge, roles: [M] },
  ]],
  ['Cook', [
    { to: '/kitchen', label: 'Kitchen', icon: ChefHat, roles: [K, M] },
    { to: '/inventory', label: 'Stock', icon: ClipboardList, roles: [K, M] },
    { to: '/waste', label: 'Leftovers', icon: Scale, roles: [K, M] },
  ]],
  ['Improve', [
    { to: '/analytics', label: 'Reports', icon: BarChart3, roles: [M] },
    { to: '/simulation', label: 'Simulation', icon: Box, roles: [K, M] },
  ]],
  ['People', [
    { to: '/feedback', label: 'Notices', icon: MessageSquare, roles: [S, K, M] },
    { to: '/admin', label: 'Accounts', icon: Users, roles: [M] },
  ]],
];
const MOBILE = { manager: ['/dashboard', '/forecasting', '/kitchen', '/inventory'], kitchen: ['/kitchen', '/inventory', '/waste', '/feedback'], student: ['/student', '/feedback'] };
const ROLE = { manager: 'Mess manager', kitchen: 'Kitchen staff', student: 'Student' };

function Nav({ groups }) {
  return groups.map(([title, items]) => (
    <div key={title} className="mb-5">
      <div className="px-3 pb-1.5 text-sm text-white/60">{title}</div>
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className={({ isActive }) => `mb-0.5 flex min-h-[44px] items-center gap-3 rounded-xl px-3 font-semibold transition-colors ${isActive ? 'bg-turmeric-400 text-ink' : 'text-white hover:bg-white/10'}`}>
          <Icon className="h-5 w-5 shrink-0" />{label}
        </NavLink>
      ))}
    </div>
  ));
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [more, setMore] = useState(false);

  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!more) return undefined;
    const close = (e) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [more]);

  const groups = GROUPS.map(([t, items]) => [t, items.filter((i) => i.roles.includes(user.role))]).filter(([, i]) => i.length);
  const all = groups.flatMap(([, i]) => i);
  const tabs = MOBILE[user.role].map((to) => all.find((i) => i.to === to));

  const signOut = () => { logout(); navigate('/auth'); };
  const Account = (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 font-bold">{user.full_name.charAt(0)}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{user.full_name}</div>
        <div className="text-sm text-white/65">{ROLE[user.role]}</div>
      </div>
      <button onClick={signOut} aria-label="Sign out" title="Sign out" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10"><LogOut className="h-5 w-5" /></button>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <a href="#main" className="sr-only z-50 rounded-lg bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-ink text-white lg:flex">
        <Link to="/" className="flex items-center gap-3 px-6 pb-6 pt-7 text-xl font-bold tracking-tight"><Logo />MessWise</Link>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3"><Nav groups={groups} /></nav>
        <div className="border-t border-white/15 p-4">{Account}</div>
      </aside>

      <header className="flex items-center justify-between px-4 pt-4 lg:hidden">
        <Link to="/" className="flex min-h-[44px] items-center gap-2.5 text-lg font-bold"><Logo className="h-8 w-8" />MessWise</Link>
        {user.role === 'student' && <button onClick={signOut} className="btn-sm btn text-ink-soft"><LogOut className="h-4 w-4" />Sign out</button>}
      </header>

      <main id="main" className="mx-auto max-w-[1360px] px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10">{children}</main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex bg-ink px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 text-white lg:hidden">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => `flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold ${isActive ? 'bg-turmeric-400 text-ink' : 'text-white/80'}`}>
            <Icon className="h-5 w-5" />{label}
          </NavLink>
        ))}
        {all.length > tabs.length && (
          <button onClick={() => setMore(true)} aria-expanded={more} className={`flex min-h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold ${tabs.some((t) => t.to === pathname) ? 'text-white/80' : 'bg-turmeric-400 text-ink'}`}>
            <MoreHorizontal className="h-5 w-5" />More
          </button>
        )}
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden" role="dialog" aria-modal="true" aria-label="All pages">
          <button aria-label="Close menu" className="absolute inset-0 bg-ink-950/60" onClick={() => setMore(false)} />
          <div className="sheet relative max-h-[88vh] overflow-y-auto rounded-t-[1.75rem] bg-ink p-4 pb-8 text-white">
            <div className="mb-3 flex justify-end"><button autoFocus onClick={() => setMore(false)} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><X className="h-5 w-5" /></button></div>
            <nav aria-label="All pages" className="grid grid-cols-2 gap-x-3">{groups.map((g) => <div key={g[0]}><Nav groups={[g]} /></div>)}</nav>
            <div className="mt-2 border-t border-white/15 pt-4">{Account}</div>
          </div>
        </div>
      )}
    </div>
  );
}
