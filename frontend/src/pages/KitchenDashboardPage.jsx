import { useEffect, useState } from 'react';
import { CheckCircle2, ChefHat, Clock, Package } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function KitchenDashboardPage() {
  const [data, setData] = useState(null);
  const [actualInputs, setActualInputs] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    apiRequest('/api/kitchen/dashboard')
      .then(setData)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (sessionCode, status) => {
    setMessage('');
    setError('');
    try {
      await apiRequest('/api/kitchen/status', {
        method: 'POST',
        body: JSON.stringify({ meal_date: data.date, session_code: sessionCode, status }),
      });
      setMessage(`${sessionCode.toUpperCase()} marked as ${status.replace('_', ' ')}.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const logActual = async (sessionCode) => {
    const qty = Number(actualInputs[sessionCode]);
    if (!Number.isFinite(qty) || qty < 0) {
      setError('Enter a valid prepared quantity.');
      return;
    }
    setMessage('');
    setError('');
    try {
      await apiRequest('/api/kitchen/actual-prepared', {
        method: 'POST',
        body: JSON.stringify({ meal_date: data.date, session_code: sessionCode, actual_prepared_qty: qty }),
      });
      setMessage(`Logged actual prepared quantity (${qty}) for ${sessionCode}.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!data) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading kitchen display...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kitchen Preparation Dashboard</h1>
          <p className="text-sm text-slate-500">High-visibility serving targets &amp; ingredient checklist for {data.date}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
          <ChefHat className="h-3.5 w-3.5" /> Kitchen Operations View
        </span>
      </div>

      {message && <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm font-medium text-brand-800">{message}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        {data.sessions.map((s) => (
          <div key={s.session_code} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">{s.meal_name}</h2>
                <p className="text-xs text-slate-500">{s.menu_items.join(' • ') || 'Menu not published'}</p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                  s.status === 'completed'
                    ? 'bg-brand-100 text-brand-800'
                    : s.status === 'in_progress'
                    ? 'bg-blue-100 text-blue-800'
                    : s.status === 'approved'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {s.status.replace('_', ' ')}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-brand-50 p-3 text-center">
                <div className="text-[11px] font-semibold uppercase text-brand-700">Prep Target</div>
                <div className="mt-1 text-3xl font-black text-brand-800">{s.recommended_preparation}</div>
                <div className="text-[11px] text-brand-700">+{s.buffer_quantity} buffer</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-center">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Total Expected</div>
                <div className="mt-1 text-3xl font-black text-slate-900">{s.total_expected_demand}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-center">
                <div className="text-[11px] font-semibold uppercase text-slate-500">On-Site</div>
                <div className="mt-1 text-3xl font-black text-slate-900">{s.expected_onsite}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-center">
                <div className="text-[11px] font-semibold uppercase text-slate-500">Takeaway</div>
                <div className="mt-1 text-3xl font-black text-blue-700">{s.expected_takeaway}</div>
              </div>
            </div>

            {s.ingredients_required.length > 0 && (
              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-600">
                  <Package className="h-3.5 w-3.5" /> Required Ingredients (for {s.recommended_preparation} servings)
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-700">
                  {s.ingredients_required.map((ing) => (
                    <div key={ing.name} className="flex justify-between">
                      <span>{ing.name}</span>
                      <span className="font-semibold">{ing.required_qty} {ing.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="flex gap-2">
                <button
                  disabled={s.status === 'awaiting_approval'}
                  onClick={() => updateStatus(s.session_code, 'in_progress')}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  <Clock className="h-3.5 w-3.5" /> Start Cooking
                </button>
                <button
                  disabled={s.status === 'awaiting_approval'}
                  onClick={() => updateStatus(s.session_code, 'completed')}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark Ready
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder={s.actual_prepared_qty !== null ? `Logged: ${s.actual_prepared_qty}` : 'Actual qty'}
                  value={actualInputs[s.session_code] ?? ''}
                  onChange={(e) => setActualInputs({ ...actualInputs, [s.session_code]: e.target.value })}
                  className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  disabled={s.status === 'awaiting_approval'}
                  onClick={() => logActual(s.session_code)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Log Prepared
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
