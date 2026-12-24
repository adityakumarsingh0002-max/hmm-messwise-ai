import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../api/client';
import useApi from '../lib/useApi';
import PlateHall, { plateScale } from '../components/PlateHall';
import { ErrorNote, Field, PageHeader, SessionTabs, Tag, TextField, Toggle, useToast } from '../components/ui';
import { SESSIONS, dayName, isoDay, mealNow, stamp } from '../lib/format';

export default function ForecastingPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    meal_date: /^\d{4}-\d\d-\d\d$/.test(params.get('date')) ? params.get('date') : isoDay(),
    session_code: SESSIONS.includes(params.get('meal')) ? params.get('meal') : mealNow(),
    is_holiday: false, is_exam_period: false, is_special_event: false,
  });
  const [fc, setFc] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [approved, setApproved] = useState(null);
  const models = useApi('/api/manager/ml/models');
  const toast = useToast();

  // Changing any input re-runs the forecast, so the number always matches the form.
  useEffect(() => {
    let live = true;
    if (!form.meal_date) return undefined;
    setBusy('forecast');
    setError('');
    setApproved(null);
    const t = setTimeout(() => {
      apiRequest('/api/manager/forecast', { method: 'POST', body: JSON.stringify(form) })
        .then((r) => live && setFc(r))
        .catch((e) => live && setError(e.message))
        .finally(() => live && setBusy(''));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [form]);

  const approve = async () => {
    setBusy('approve');
    try {
      await apiRequest('/api/manager/plans/approve', {
        method: 'POST',
        body: JSON.stringify({
          forecast_id: fc.id, meal_date: fc.meal_date, session_code: fc.session_code,
          approved_quantity: fc.recommended_preparation, buffer_quantity: fc.adaptive_buffer,
          expected_onsite: fc.expected_onsite, expected_takeaway: fc.expected_takeaway,
        }),
      });
      setApproved(fc.id);
      toast(`Sent to the kitchen: ${fc.recommended_preparation} plates for ${fc.session_code}`);
    } catch (e) {
      toast(e.message, 'bad');
    }
    setBusy('');
  };

  const retrain = async () => {
    setBusy('retrain');
    try {
      const r = await apiRequest('/api/manager/ml/retrain', { method: 'POST' });
      toast(`Retrained. ${r.selected_model} did best.`);
      models.reload();
      setForm((f) => ({ ...f }));
    } catch (e) {
      toast(e.message, 'bad');
      setBusy('');
    }
  };

  const active = models.data?.[0];
  const silent = fc ? Math.max(0, fc.coverage_adjusted_estimate - fc.declared_eating) : 0;
  const scale = fc ? plateScale(fc.eligible_population) : 1;
  const set = (k) => (v) => setForm({ ...form, [k]: v });

  return (
    <>
      <PageHeader title="How many to cook?">Pick a meal. The forecast adds up who replied, who usually turns up without replying, and a few spare.</PageHeader>

      <section className="panel mb-5 grid items-end gap-4 lg:grid-cols-[11rem_minmax(22rem,1fr)_auto]">
        <TextField label="Date" type="date" value={form.meal_date} onChange={(e) => set('meal_date')(e.target.value)} />
        <Field label="Meal"><SessionTabs value={form.session_code} onChange={set('session_code')} /></Field>
        <Field label="Anything unusual that day?">
          <div className="flex flex-wrap gap-2">
            <Toggle label="Holiday" checked={form.is_holiday} onChange={set('is_holiday')} />
            <Toggle label="Exams" checked={form.is_exam_period} onChange={set('is_exam_period')} />
            <Toggle label="Event" checked={form.is_special_event} onChange={set('is_special_event')} />
          </div>
        </Field>
      </section>

      {error && <div className="mb-5"><ErrorNote onRetry={() => setForm({ ...form })}>{error}</ErrorNote></div>}
      {!fc && !error && <div className="skeleton h-[460px]" />}

      {fc && (
        <section className={`grid overflow-hidden rounded-[2rem] bg-turmeric-400 transition-opacity lg:grid-cols-[1fr_1.1fr] ${busy === 'forecast' ? 'opacity-60' : ''}`} aria-busy={busy === 'forecast'}>
          <div className="flex flex-col p-6 sm:p-9">
            <h2 className="text-2xl font-bold">{dayName(fc.meal_date)}’s {fc.session_code}</h2>
            <div className="mt-5 flex items-end gap-4"><span className="figure text-[8.5rem] sm:text-[11rem]" aria-live="polite">{fc.recommended_preparation}</span><span className="pb-3 text-2xl font-bold leading-tight">plates<br />to cook</span></div>
            <dl className="mt-7 max-w-sm text-lg">
              {[['bg-replied', 'Said they’re eating', fc.declared_eating], ['bg-silent', 'Expected without a reply', silent], ['bg-spare', 'Spare, in case we’re off', fc.adaptive_buffer]].map(([c, label, n]) => (
                <div key={label} className="flex items-center gap-3 border-b border-ink/20 py-2"><i className={`h-4 w-4 rounded-full ${c}`} /><dt>{label}</dt><dd className="ml-auto font-bold">{n}</dd></div>
              ))}
              <div className="flex py-2 font-bold"><dt>Cook</dt><dd className="ml-auto">{fc.recommended_preparation}</dd></div>
            </dl>
            <p className="mt-2">{fc.expected_onsite} eating here and {fc.expected_takeaway} takeaway.</p>
            {fc.is_provisional && <p className="mt-4 rounded-xl bg-white/50 px-4 py-3">There aren’t enough past records for this meal yet, so this is a plain average. Check it against your own sense of the day.</p>}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {approved === fc.id
                ? <Link to="/kitchen" className="btn-primary min-h-[54px] px-6 text-lg">Sent. See it in the kitchen</Link>
                : <button onClick={approve} disabled={!!busy} className="btn-primary min-h-[54px] px-6 text-lg">{busy === 'approve' ? 'Sending…' : 'Approve and send to kitchen'}</button>}
            </div>
          </div>
          <div className="flex flex-col justify-center p-6 pt-0 sm:p-9 sm:pt-0 lg:pl-0 lg:pt-9">
            <PlateHall total={fc.eligible_population} replied={fc.declared_eating} silent={silent} spare={fc.adaptive_buffer} className="grid-cols-[repeat(12,1fr)] gap-1.5 text-[10px] sm:grid-cols-[repeat(16,1fr)] sm:gap-2" />
            <p className="mt-4">{scale === 1 ? `Each plate is one of the hostel’s ${fc.eligible_population} students.` : `Each plate stands for about ${scale} of the hostel’s ${fc.eligible_population} students.`} Empty ones aren’t expected.</p>
          </div>
        </section>
      )}

      {fc && (
        <details className="panel group mt-5">
          <summary className="panel-title min-h-[32px]">How this number was worked out</summary>
          <dl className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-4">
            {[['Students who replied', `${fc.total_declarations} of ${fc.eligible_population}`], ['Model’s own guess', fc.ml_forecast], ['Plain 14-day average', fc.baseline_forecast], ['Final expected turnout', fc.coverage_adjusted_estimate]].map(([k, v]) => <div key={k}><dt className="text-sm text-ink-soft">{k}</dt><dd className="mt-1 text-2xl font-bold">{v}</dd></div>)}
          </dl>
          <p className="mt-5 max-w-3xl text-ink-soft">{fc.explanation}</p>
        </details>
      )}

      {active && (
        <section className="panel mt-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="panel-title">Which model is guessing</h2>
              <p className="mt-1 max-w-2xl text-ink-soft">{active.algorithm_name} is in use, trained on {active.training_rows.toLocaleString('en-IN')} past meals{active.trained_at ? ` on ${stamp(active.trained_at)}` : ''}. Lower numbers are better in every column.</p>
            </div>
            <button onClick={retrain} disabled={!!busy} className="btn-quiet"><RefreshCw className={`h-4 w-4 ${busy === 'retrain' ? 'animate-spin' : ''}`} />{busy === 'retrain' ? 'Retraining…' : 'Retrain'}</button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Model</th><th>Off by, in tuning</th><th>Off by, in test</th><th>Error (RMSE)</th><th>Error in %</th><th title="One point per leftover plate, three per missing plate">Cost score</th></tr></thead>
              <tbody>
                {active.comparison.map((m) => (
                  <tr key={m.name}><td className="font-semibold">{m.name} {m.name === active.algorithm_name && <Tag tone="ml-2 bg-turmeric-400 text-ink">In use</Tag>}</td><td>{m.val_mae.toFixed(1)} plates</td><td>{m.test_mae.toFixed(1)} plates</td><td>{m.test_rmse.toFixed(1)}</td><td>{m.test_mape.toFixed(1)}%</td><td>{m.test_operational_cost.toLocaleString('en-IN')}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-ink-soft">Cost score counts one point for each leftover plate and three for each missing one, because running short is worse.</p>
        </section>
      )}
    </>
  );
}
