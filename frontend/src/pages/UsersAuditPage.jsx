import { useEffect, useState } from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function UsersAuditPage() {
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [pop, setPop] = useState('128');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    apiRequest('/api/auth/users').then(setUsers).catch((e) => setError(e.message));
    apiRequest('/api/manager/audit-logs').then(setLogs).catch(() => {});
    apiRequest('/api/manager/population')
      .then((res) => {
        if (res.length > 0) setPop(String(res[0].total_students));
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const updatePopulation = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await apiRequest('/api/manager/population', {
        method: 'POST',
        body: JSON.stringify({ total_students: Number(pop), notes: 'Updated from Admin console' }),
      });
      setMessage(`Eligible hostel population updated to ${pop}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const changeRole = async (id, role) => {
    try {
      await apiRequest(`/api/auth/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setMessage('User role updated.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Administration &amp; Security Audit</h1>
        <p className="text-sm text-slate-500">Manage eligible hostel population, user roles, and security audit logs.</p>
      </div>

      {message && <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800">{message}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={updatePopulation} className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <label className="block text-xs font-medium text-slate-600">Eligible Hostel Population</label>
          <input type="number" min="10" value={pop} onChange={(e) => setPop(e.target.value)} className="mt-1 w-48 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
          Update Population
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
          <Users className="h-4 w-4 text-brand-600" /> Registered Accounts
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2">Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">Block</th>
                <th className="py-2">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 font-medium">{u.full_name}</td>
                  <td className="py-2.5 text-slate-600">{u.email}</td>
                  <td className="py-2.5 text-slate-500">{u.hostel_block}</td>
                  <td className="py-2.5">
                    <select
                      value={u.role}
                      onChange={(e) => changeRole(u.id, e.target.value)}
                      className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold"
                    >
                      <option value="student">student</option>
                      <option value="kitchen">kitchen</option>
                      <option value="manager">manager</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-brand-600" /> Recent Security Audit Logs
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 uppercase text-slate-500">
                <th className="py-2">Timestamp</th>
                <th className="py-2">Role</th>
                <th className="py-2">Action</th>
                <th className="py-2">Resource</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.slice(0, 20).map((l) => (
                <tr key={l.id}>
                  <td className="py-2 text-slate-500">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="py-2 font-semibold uppercase">{l.actor_role}</td>
                  <td className="py-2 font-mono">{l.action}</td>
                  <td className="py-2">{l.resource}</td>
                  <td className="py-2 text-slate-600">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
