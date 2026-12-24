import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import useApi from '../lib/useApi';
import { ErrorNote, Loading, PageHeader, useToast } from '../components/ui';
import { cap, stamp } from '../lib/format';

const ROLES = { student: 'Student', kitchen: 'Kitchen staff', manager: 'Mess manager' };
const readable = (a) => cap(a.toLowerCase().replace(/_/g, ' ')).replace(/\bml\b/, 'ML');

export default function UsersAuditPage() {
  const { user: me } = useAuth();
  const users = useApi('/api/auth/users');
  const logs = useApi('/api/manager/audit-logs');
  const pop = useApi('/api/manager/population');
  const [count, setCount] = useState('');
  const [q, setQ] = useState('');
  const toast = useToast();
  useEffect(() => { if (pop.data?.[0]) setCount(String(pop.data[0].total_students)); }, [pop.data]);

  const saveCount = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/manager/population', { method: 'POST', body: JSON.stringify({ total_students: Number(count), notes: 'Updated from Accounts page' }) });
      toast(`Forecasts will now use ${count} students`);
      pop.reload(); logs.reload();
    } catch (err) { toast(err.message, 'bad'); }
  };
  const setRole = async (u, role) => {
    try {
      await apiRequest(`/api/auth/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ role }) });
      toast(`${u.full_name} is now ${ROLES[role].toLowerCase()}`);
    } catch (err) { toast(err.message, 'bad'); }
    users.reload(); logs.reload();
  };

  if (users.error && !users.data) return <ErrorNote onRetry={users.reload}>{users.error}</ErrorNote>;
  if (!users.data) return <Loading />;
  const shown = users.data.filter((u) => `${u.full_name} ${u.email} ${u.hostel_block}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title="Accounts">Who can sign in, what they can do, and a record of every change.</PageHeader>
      <form onSubmit={saveCount} className="mb-5 flex flex-wrap items-center justify-between gap-5 rounded-panel bg-turmeric-400 p-5 sm:p-6">
        <div><label htmlFor="count" className="text-xl font-bold">Students in the hostel</label><p>Every forecast is worked out from this number.</p></div>
        <div className="flex gap-2"><input id="count" type="number" min="10" max="10000" required value={count} onChange={(e) => setCount(e.target.value)} className="input !w-32 !bg-white text-xl font-bold" /><button disabled={String(pop.data?.[0]?.total_students) === count} className="btn-primary">Save</button></div>
      </form>

      <section className="panel mb-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="panel-title">{users.data.length} people</h2>
          <div className="relative w-full sm:w-72"><Search className="pointer-events-none absolute left-3.5 top-3.5 h-[18px] w-[18px] text-steel-500" /><input type="search" aria-label="Find someone" placeholder="Find by name, email or block" value={q} onChange={(e) => setQ(e.target.value)} className="input !pl-10" /></div>
        </div>
        <ul className="divide-y divide-steel-200">
          {shown.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-steel-100 text-lg font-bold">{u.full_name.charAt(0)}</span>
              <div className="min-w-[11rem] flex-1"><div className="font-semibold">{u.full_name}{u.id === me.id && <span className="font-normal text-ink-soft"> (you)</span>}</div><div className="truncate text-sm text-ink-soft">{u.email}{u.hostel_block ? `, ${u.hostel_block}` : ''}</div></div>
              <select aria-label={`Role for ${u.full_name}`} value={u.role} disabled={u.id === me.id} title={u.id === me.id ? 'You can’t change your own role' : undefined} onChange={(e) => setRole(u, e.target.value)} className="input !w-full sm:!w-[10.5rem] disabled:opacity-60">{Object.entries(ROLES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </li>
          ))}
          {!shown.length && <li className="py-8 text-center text-ink-soft">Nobody matches “{q}”.</li>}
        </ul>
      </section>

      <section className="panel">
        <h2 className="panel-title">Recent activity</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="tbl"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
            <tbody>{logs.data?.slice(0, 20).map((l) => <tr key={l.id}><td className="whitespace-nowrap text-ink-soft">{stamp(l.created_at)}</td><td>{ROLES[l.actor_role] || cap(l.actor_role)}</td><td className="whitespace-nowrap font-semibold">{readable(l.action)}</td><td className="min-w-[14rem] text-ink-soft">{l.details}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}
