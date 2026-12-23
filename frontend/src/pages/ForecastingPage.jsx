import { useEffect, useState } from 'react';
import { Brain, CheckCircle2, RefreshCw, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function ForecastingPage() {
  const [mealDate, setMealDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessionCode, setSessionCode] = useState('lunch');
  const [isHoliday, setIsHoliday] = useState(false);
  const [isExam, setIsExam] = useState(false);
  const [isSpecial, setIsSpecial] = useState(false);
  const [forecast, setForecast] = useState(null);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadModels = () => {
    apiRequest('/api/manager/ml/models').then(setModels).catch(() => {});
  };

  useEffect(() => {
    loadModels();
    runForecast();
  }, []);

  const runForecast = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const res = await apiRequest('/api/manager/forecast', {
        method: 'POST',
        body: JSON.stringify({
          meal_date: mealDate,
          session_code: sessionCode,
          is_holiday: isHoliday,
          is_exam_period: isExam,
          is_special_event: isSpecial,
        }),
      });
      setForecast(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const approvePlan = async () => {
    if (!forecast) return;
    try {
      await apiRequest('/api/manager/plans/approve', {
        method: 'POST',
        body: JSON.stringify({
          forecast_id: forecast.id,
          meal_date: forecast.meal_date,
          session_code: forecast.session_code,
          approved_quantity: forecast.recommended_preparation,
          buffer_quantity: forecast.adaptive_buffer,
          expected_onsite: forecast.expected_onsite,
          expected_takeaway: forecast.expected_takeaway,
        }),
      });
      setMessage('Preparation plan approved and dispatched to Kitchen Dashboard.');
    } catch (err) {
      setError(err.message);
    }
  };

  const retrain = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/manager/ml/retrain', { method: 'POST' });
      setMessage(`Models retrained! Selected: ${res.selected_model} (${res.version_tag})`);
      loadModels();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const activeModel = models[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Demand Forecasting &amp; Adaptive Buffer</h1>
          <p className="text-sm text-slate-500">
            Coverage-aware estimation that accounts for non-declaring students and forecast uncertainty.
          </p>
        </div>
        <button
          onClick={retrain}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" /> Retrain ML Models
        </button>
      </div>

      {message && <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm font-medium text-brand-800">{message}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={runForecast} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-medium text-slate-600">Target Date</label>
            <input type="date" value={mealDate} onChange={(e) => setMealDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Meal Session</label>
            <select value={sessionCode} onChange={(e) => setSessionCode(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="snacks">Snacks</option>
              <option value="dinner">Dinner</option>
            </select>
          </div>
          <div className="flex flex-col justify-end gap-1.5 text-sm text-slate-700">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={isHoliday} onChange={(e) => setIsHoliday(e.target.checked)} /> Holiday</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={isExam} onChange={(e) => setIsExam(e.target.checked)} /> Exam Period</label>
          </div>
          <div className="flex flex-col justify-end text-sm text-slate-700">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={isSpecial} onChange={(e) => setIsSpecial(e.target.checked)} /> Special Event</label>
          </div>
          <div className="flex items-end">
            <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
              <Brain className="h-4 w-4" /> Generate Forecast
            </button>
          </div>
        </div>
      </form>

      {forecast && (
        <div className="space-y-4">
          {forecast.is_provisional && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-800">
              Provisional Forecast: Insufficient historical records for this session; using historical baseline fallback.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Declarations / Eligible</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {forecast.total_declarations} / {forecast.eligible_population}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Coverage: {forecast.participation_coverage}% ({forecast.declared_eating} eating)
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Baseline vs ML Forecast</div>
              <div className="mt-1 text-2xl font-bold text-blue-700">{forecast.ml_forecast}</div>
              <div className="mt-1 text-xs text-slate-500">Historical Baseline: {forecast.baseline_forecast}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Coverage-Adjusted Demand</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{forecast.coverage_adjusted_estimate}</div>
              <div className="mt-1 text-xs text-slate-500">
                On-Site: {forecast.expected_onsite} | Takeaway: {forecast.expected_takeaway}
              </div>
            </div>
            <div className="rounded-xl border-2 border-brand-500 bg-brand-50/40 p-4">
              <div className="text-xs font-semibold uppercase text-brand-700">Recommended Prep</div>
              <div className="mt-1 text-3xl font-extrabold text-brand-700">{forecast.recommended_preparation}</div>
              <div className="mt-1 text-xs font-medium text-brand-800">
                Demand ({forecast.coverage_adjusted_estimate}) + Adaptive Buffer (+{forecast.adaptive_buffer})
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
            <div className="max-w-3xl">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <Sparkles className="h-4 w-4 text-brand-600" /> Calculation Explanation
              </div>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{forecast.explanation}</p>
            </div>
            <button
              onClick={approvePlan}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <CheckCircle2 className="h-4 w-4" /> Approve &amp; Send to Kitchen
            </button>
          </div>
        </div>
      )}

      {activeModel && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Model Validation Comparison (Chronological Split)</h2>
              <p className="text-xs text-slate-500">
                Active Model: <strong>{activeModel.algorithm_name}</strong> ({activeModel.version_tag}) trained on {activeModel.training_rows} rows
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2">Model</th>
                  <th className="py-2">Val MAE</th>
                  <th className="py-2">Test MAE</th>
                  <th className="py-2">Test RMSE</th>
                  <th className="py-2">Test MAPE</th>
                  <th className="py-2">Test Cost (1×Surplus + 3×Shortage)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeModel.comparison.map((m) => (
                  <tr key={m.name} className={m.name === activeModel.algorithm_name ? 'bg-brand-50/50 font-semibold' : ''}>
                    <td className="py-2.5">{m.name}</td>
                    <td className="py-2.5">{m.val_mae}</td>
                    <td className="py-2.5">{m.test_mae}</td>
                    <td className="py-2.5">{m.test_rmse}</td>
                    <td className="py-2.5">{m.test_mape}%</td>
                    <td className="py-2.5">{m.test_operational_cost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
