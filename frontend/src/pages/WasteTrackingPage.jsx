import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function WasteTrackingPage() {
  const [outcomes, setOutcomes] = useState([]);
  const [mealDate, setMealDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessionCode, setSessionCode] = useState('lunch');
  const [prepared, setPrepared] = useState('67');
  const [served, setServed] = useState('62');
  const [wasted, setWasted] = useState('3');
  const [shortage, setShortage] = useState('0');
  const [reason, setReason] = useState('Balanced preparation');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    apiRequest('/api/manager/outcomes?days=30')
      .then(setOutcomes)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await apiRequest('/api/manager/outcomes', {
        method: 'POST',
        body: JSON.stringify({
          meal_date: mealDate,
          session_code: sessionCode,
          food_prepared: Number(prepared),
          food_served: Number(served),
          food_wasted: Number(wasted),
          food_shortage: Number(shortage),
          reason,
        }),
      });
      setMessage('Food outcome recorded successfully.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Food Waste &amp; Shortage Tracking</h1>
        <p className="text-sm text-slate-500">Record actual prepared, served, wasted, and shortage quantities to improve future forecasts.</p>
      </div>

      {message && <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800">{message}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Record Meal Outcome</h2>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="block text-xs font-medium text-slate-600">Date</label>
            <input type="date" value={mealDate} onChange={(e) => setMealDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Session</label>
            <select value={sessionCode} onChange={(e) => setSessionCode(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="snacks">Snacks</option>
              <option value="dinner">Dinner</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Prepared</label>
            <input type="number" min="0" value={prepared} onChange={(e) => setPrepared(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Served</label>
            <input type="number" min="0" value={served} onChange={(e) => setServed(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Wasted</label>
            <input type="number" min="0" value={wasted} onChange={(e) => setWasted(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Shortage</label>
            <input type="number" min="0" value={shortage} onChange={(e) => setShortage(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for surplus/waste or shortage"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            <Save className="h-4 w-4" /> Save Outcome
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Recent 30-Day Meal Outcomes</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2">Date</th>
                <th className="py-2">Session</th>
                <th className="py-2">Prepared</th>
                <th className="py-2">Served</th>
                <th className="py-2">Remaining</th>
                <th className="py-2">Wasted</th>
                <th className="py-2">Shortage</th>
                <th className="py-2">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {outcomes.slice(0, 25).map((o) => (
                <tr key={o.id}>
                  <td className="py-2.5 font-medium">{o.meal_date}</td>
                  <td className="py-2.5 capitalize">{o.session_code}</td>
                  <td className="py-2.5">{o.food_prepared}</td>
                  <td className="py-2.5">{o.food_served}</td>
                  <td className="py-2.5">{o.remaining_food}</td>
                  <td className="py-2.5 font-semibold text-amber-700">{o.food_wasted}</td>
                  <td className="py-2.5 font-semibold text-red-600">{o.food_shortage}</td>
                  <td className="py-2.5 text-slate-500">{o.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
