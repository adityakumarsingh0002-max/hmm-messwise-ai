import { useState } from 'react';
import { apiRequest } from '../api/client';
import useApi from '../lib/useApi';
import { Empty, ErrorNote, Field, Key, Loading, PageHeader, SessionTabs, TextField, useToast } from '../components/ui';
import { cap, dayName, isoDay, mealNow, shortDate } from '../lib/format';

const REASONS = ['Fewer came than expected', 'More came than expected', 'Dish wasn’t popular', 'Rain or an outing', 'About right'];

export default function WasteTrackingPage() {
  const { data, error, reload } = useApi('/api/manager/outcomes?days=30');
  const [form, setForm] = useState({ meal_date: isoDay(), session_code: mealNow(), food_prepared: '', food_served: '', food_wasted: '', food_shortage: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState(12);
  const toast = useToast();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const n = (k) => Number(form[k]) || 0;
  const left = n('food_prepared') - n('food_served');

  const submit = async (e) => {
    e.preventDefault();
    if (left < 0) return toast('You can’t serve more than you cooked. Check the numbers.', 'bad');
    setBusy(true);
    try {
      await apiRequest('/api/manager/outcomes', { method: 'POST', body: JSON.stringify({ ...form, food_prepared: n('food_prepared'), food_served: n('food_served'), food_wasted: n('food_wasted'), food_shortage: n('food_shortage') }) });
      toast(`${cap(form.session_code)} logged`);
      setForm({ ...form, food_prepared: '', food_served: '', food_wasted: '', food_shortage: '', reason: '' });
      reload();
    } catch (err) {
      toast(err.message, 'bad');
    }
    setBusy(false);
  };
  const number = { type: 'number', inputMode: 'numeric', min: 0 };
  const peak = Math.max(1, ...(data || []).slice(0, rows).map((o) => o.food_prepared + o.food_shortage));

  return (
    <>
      <PageHeader title="Leftovers">Log each meal once it’s over. These numbers teach the next forecast.</PageHeader>

      <form onSubmit={submit} className="panel mb-6 space-y-5">
        <div className="grid gap-4 lg:grid-cols-[11rem_1fr]">
          <TextField label="Date" type="date" required value={form.meal_date} onChange={set('meal_date')} />
          <Field label="Meal"><SessionTabs value={form.session_code} onChange={(session_code) => setForm({ ...form, session_code })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <TextField label="Plates cooked" required {...number} value={form.food_prepared} onChange={set('food_prepared')} />
          <TextField label="Plates served" required {...number} value={form.food_served} onChange={set('food_served')} hint={form.food_prepared && form.food_served ? (left < 0 ? 'More than were cooked' : `${left} left over`) : undefined} />
          <TextField label="Thrown away" {...number} value={form.food_wasted} onChange={set('food_wasted')} placeholder="0" />
          <TextField label="Students who missed out" {...number} value={form.food_shortage} onChange={set('food_shortage')} placeholder="0" />
        </div>
        <Field label="What happened? (optional)">
          {(id) => (<>
            <input id={id} className="input" maxLength={300} value={form.reason} onChange={set('reason')} />
            <div className="mt-2 flex flex-wrap gap-2">{REASONS.map((r) => <button key={r} type="button" onClick={() => setForm({ ...form, reason: r })} className={`btn btn-sm ${form.reason === r ? 'bg-ink text-white' : 'bg-steel-100 hover:bg-steel-200'}`}>{r}</button>)}</div>
          </>)}
        </Field>
        <button disabled={busy} className="btn-primary min-h-[50px] px-6">{busy ? 'Saving…' : 'Log this meal'}</button>
      </form>

      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="panel-title">Recent meals</h2><Key items={[['#1c8049', 'Served'], ['#dcdfe6', 'Kept'], ['#a8692f', 'Thrown away'], ['#cf2f2a', 'Missed out']]} /></div>
        {error && !data && <div className="mt-4"><ErrorNote onRetry={reload}>{error}</ErrorNote></div>}
        {!data && !error && <div className="mt-4"><Loading blocks={['h-64']} /></div>}
        {data?.length === 0 && <Empty title="Nothing logged yet">Log the last meal above to start the record.</Empty>}
        <ul className="mt-3 divide-y divide-steel-200">
          {data?.slice(0, rows).map((o) => {
            const w = (v) => `${(v / peak) * 100}%`;
            const wasted = Math.min(o.food_wasted, o.remaining_food);
            return (
              <li key={o.id} className="grid items-center gap-x-6 gap-y-2 py-3 md:grid-cols-[11rem_1fr_15rem]">
                <div><b>{cap(o.session_code)}</b> <span className="text-ink-soft">{['Today', 'Yesterday'].includes(dayName(o.meal_date)) ? dayName(o.meal_date).toLowerCase() : shortDate(o.meal_date)}</span></div>
                <div className="flex h-5 gap-px" role="img" aria-label={`${o.food_served} served of ${o.food_prepared}, ${o.food_wasted} thrown away, ${o.food_shortage} missed out`}>
                  <span className="rounded-l-md bg-replied" style={{ width: w(o.food_served) }} /><span className="bg-steel-200" style={{ width: w(o.remaining_food - wasted) }} /><span className="bg-waste" style={{ width: w(wasted) }} /><span className="rounded-r-md bg-short" style={{ width: w(o.food_shortage) }} />
                </div>
                <div className="text-sm text-ink-soft"><span className="font-semibold text-ink">{o.food_served} of {o.food_prepared} served</span>{o.food_shortage > 0 ? <span className="font-semibold text-short">, {o.food_shortage} missed out</span> : o.food_wasted > 0 ? `, ${o.food_wasted} thrown away` : ''}{o.reason && <span className="block">{o.reason}</span>}</div>
              </li>
            );
          })}
        </ul>
        {data?.length > rows && <button onClick={() => setRows(rows + 24)} className="btn-quiet mt-4 w-full">Show earlier meals</button>}
      </section>
    </>
  );
}
