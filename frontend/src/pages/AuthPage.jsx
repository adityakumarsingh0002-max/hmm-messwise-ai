import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/Logo';
import Thali from '../components/Thali';
import { ErrorNote, Field, Segmented, SelectField, TextField } from '../components/ui';
import { homeFor } from '../lib/format';

const DEMO = {
  student: ['student@messwise.edu', 'Student@123'],
  manager: ['manager@messwise.edu', 'Manager@123'],
  kitchen: ['kitchen@messwise.edu', 'Kitchen@123'],
};
const DINNER = ['Chapati & Plain Rice', 'Rajma Masala', 'Aloo Gobi', 'Gulab Jamun'];

export default function AuthPage() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(params.get('mode') === 'register' ? 'register' : 'login');
  const [form, setForm] = useState({ email: '', password: '', full_name: '', hostel_block: 'Block A' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [slow, setSlow] = useState(false);
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (!busy) return setSlow(false);
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, [busy]);

  const run = async (label, action) => {
    setError('');
    setBusy(label);
    try {
      const u = await action();
      navigate(homeFor(u.role), { replace: true });
    } catch (e) {
      setError(e.message === 'Failed to fetch' ? 'Can’t reach the server. Check your connection and try again.' : e.message);
      setBusy('');
    }
  };
  const enter = (role) => run(role, () => login(...DEMO[role]));

  useEffect(() => {
    const role = params.get('demo');
    if (DEMO[role] && !started.current && !user) {
      started.current = true;
      enter(role);
    }
  }, []);

  if (user && !busy) return <Navigate to={homeFor(user.role)} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    run('form', () => (mode === 'login' ? login(form.email, form.password) : register(form)));
  };

  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] bg-white lg:grid-rows-1 lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-turmeric-400 px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
        <Link to="/" className="z-10 flex min-h-[44px] items-center gap-2.5 self-start text-xl font-bold"><Logo />MessWise</Link>
        <div className="absolute -right-24 top-[53%] hidden w-[118%] -translate-y-1/2 lg:block"><Thali items={DINNER} empty={busy !== ''} className="w-full" /></div>
      </aside>

      <main className="flex px-4 py-5 lg:items-center lg:py-8 sm:px-6 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="btn -ml-4 text-ink-soft hover:text-ink"><ArrowLeft className="h-4 w-4" />Home</Link>
          <h1 className="display mt-3 text-5xl">{mode === 'login' ? 'Sign in' : 'Join your mess'}</h1>
          <Segmented label="Sign in or create an account" className="mt-7" value={mode} onChange={(m) => { setMode(m); setError(''); }} options={[{ value: 'login', label: 'Sign in' }, { value: 'register', label: 'New student' }]} />

          <form onSubmit={submit} className="mt-6 space-y-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            {slow && <p role="status" className="rounded-2xl bg-turmeric-100 px-4 py-3">The server is waking up. This can take up to a minute the first time.</p>}
            {mode === 'register' && (
              <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr]">
                <TextField label="Full name" required autoComplete="name" value={form.full_name} onChange={set('full_name')} />
                <SelectField label="Hostel block" value={form.hostel_block} onChange={set('hostel_block')}>
                  {['Block A', 'Block B', 'Block C', 'Block D'].map((b) => <option key={b}>{b}</option>)}
                </SelectField>
              </div>
            )}
            <TextField label="Email" type="email" required autoComplete="email" value={form.email} onChange={set('email')} placeholder="you@messwise.edu" />
            <Field label="Password" hint={mode === 'register' ? 'At least 6 characters.' : undefined}>
              {(id) => (
                <div className="relative">
                  <input id={id} className="input pr-12" type={show ? 'text' : 'password'} required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={set('password')} />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-0 top-0 grid h-[46px] w-12 place-items-center rounded-xl text-ink-soft hover:text-ink">{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
                </div>
              )}
            </Field>
            <button type="submit" disabled={!!busy} className="btn-primary min-h-[52px] w-full text-lg">{busy === 'form' ? 'Just a moment…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
          </form>

          <div className="mt-9 border-t border-steel-200 pt-6">
            <h2 className="font-semibold">Just looking? Open a demo account</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {Object.keys(DEMO).map((role) => (
                <button key={role} type="button" disabled={!!busy} onClick={() => enter(role)} className="btn-sun px-2 capitalize">{busy === role ? 'Opening…' : role}</button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
