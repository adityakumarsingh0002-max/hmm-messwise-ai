import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardList,
  TrendingDown,
  Users,
  Utensils,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../api/client';

export default function MainDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/manager/dashboard')
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading dashboard metrics...</div>;
  }
  if (error) {
    return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  }

  const kpis = [
    { label: 'Eligible Population', value: data.eligible_population, sub: 'Registered hostelers', icon: Users, color: 'text-slate-900' },
    { label: "Today's Declarations", value: data.today_declarations, sub: `${data.avg_participation_pct}% avg coverage`, icon: ClipboardList, color: 'text-brand-700' },
    { label: 'Predicted Demand (Today)', value: data.today_predicted_demand, sub: 'Coverage-adjusted total', icon: Brain, color: 'text-blue-700' },
    { label: 'Recommended Prep (Today)', value: data.today_recommended_prep, sub: 'Includes adaptive buffer', icon: Utensils, color: 'text-brand-700' },
    { label: 'Recent Surplus (7d)', value: data.recent_7d_surplus, sub: 'Servings remaining', icon: TrendingDown, color: 'text-amber-700' },
    { label: 'Recent Shortage (7d)', value: data.recent_7d_shortage, sub: 'Unmet servings', icon: AlertTriangle, color: 'text-red-600' },
  ];

  const chartData = data.sessions.map((s) => ({
    session: s.session_code.toUpperCase(),
    DeclaredEating: s.declared_eating,
    PredictedDemand: s.predicted_demand,
    RecommendedPrep: s.recommended_preparation,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mess Manager Dashboard</h1>
          <p className="text-sm text-slate-500">Operational summary for {data.date}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> AI Forecasting Active
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-500">{k.label}</span>
                <Icon className="h-4 w-4 text-slate-400" />
              </div>
              <div className={`mt-2 text-3xl font-bold ${k.color}`}>{k.value}</div>
              <div className="mt-1 text-xs text-slate-500">{k.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Today&apos;s Declared vs Predicted vs Recommended Prep
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Shows how coverage-aware AI adjusts for non-declaring students plus adaptive buffer.
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="session" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="DeclaredEating" name="Declared Eating" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="PredictedDemand" name="Predicted Demand" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="RecommendedPrep" name="Recommended Prep" fill="#16a34a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-900">Upcoming Meal Sessions</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2">Meal</th>
                  <th className="py-2">Coverage</th>
                  <th className="py-2">Predicted</th>
                  <th className="py-2">Prep (+Buf)</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.sessions.map((s) => (
                  <tr key={s.session_code}>
                    <td className="py-3 font-medium capitalize text-slate-900">{s.session_code}</td>
                    <td className="py-3 text-slate-600">{s.participation_pct}%</td>
                    <td className="py-3 font-semibold text-blue-700">{s.predicted_demand}</td>
                    <td className="py-3 font-semibold text-brand-700">
                      {s.recommended_preparation} <span className="text-xs font-normal text-slate-500">(+{s.adaptive_buffer})</span>
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          s.plan_status === 'approved' || s.plan_status === 'completed'
                            ? 'bg-brand-100 text-brand-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.plan_status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
