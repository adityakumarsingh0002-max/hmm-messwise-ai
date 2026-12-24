import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { apiRequest } from '../api/client';
import useApi from '../lib/useApi';
import Thali from '../components/Thali';
import { ErrorNote, Loading, PageHeader, Status, useToast } from '../components/ui';
import { SESSIONS, longDate, mealNow } from '../lib/format';

const NEXT = { approved: ['in_progress', 'Start cooking'], in_progress: ['completed', 'Mark ready to serve'] };

function Meal({ s, date, reload }) {
  const toast = useToast();
  const [ticked, setTicked] = useState({});
  const [qty, setQty] = useState('');
  const [busy, setBusy] = useState(false);
  const next = NEXT[s.status];

  const send = async (path, body, message) => {
    setBusy(true);
    try {
      await apiRequest(path, { method: 'POST', body: JSON.stringify({ meal_date: date, session_code: s.session_code, ...body }) });
      toast(message);
      await reload();
      return true;
    } catch (e) {
      toast(e.message, 'bad');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const log = async (e) => {
    e.preventDefault();
    if (await send('/api/kitchen/actual-prepared', { actual_prepared_qty: Number(qty) }, `Logged ${qty} plates for ${s.session_code}`)) setQty('');
  };

  if (s.status === 'awaiting_approval')
    return (
      <div className="rounded-[2rem] bg-white p-6 sm:p-10">
        <div className="grid items-center gap-8 md:grid-cols-[1fr_18rem]">
          <div>
            <Status value={s.status} />
            <h2 className="display mt-4 text-4xl sm:text-5xl">No number for {s.session_code} yet</h2>
            <p className="mt-3 max-w-md text-lg text-ink-soft">It appears here as soon as the mess manager approves the forecast. This page checks every 30 seconds.</p>
            {s.menu_items.length > 0 && <p className="mt-5 text-lg"><b>On the menu:</b> {s.menu_items.join(', ')}</p>}
          </div>
          <Thali items={s.menu_items.length ? s.menu_items : ['Rice']} empty={!s.menu_items.length} className="mx-auto w-64" />
        </div>
      </div>
    );

  return (
    <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
      <section className="flex flex-col rounded-[2rem] bg-ink p-6 text-white sm:p-9">
        <div className="flex flex-wrap items-center gap-3"><h2 className="text-3xl font-bold">{s.meal_name}</h2><Status value={s.status} /></div>
        <div className="flex flex-1 items-center justify-between gap-6 py-6">
          <div>
            <div className="figure text-[9rem] text-turmeric-400 sm:text-[13rem]">{s.recommended_preparation}</div>
            <div className="mt-3 text-2xl font-bold">plates to cook</div>
            <p className="mt-1 text-lg text-white/75">{s.expected_onsite} eating here, {s.expected_takeaway} takeaway, {s.buffer_quantity} spare</p>
          </div>
          {s.menu_items.length > 0 && <Thali items={s.menu_items} className="hidden w-56 shrink-0 sm:block 2xl:w-72" />}
        </div>
        {next ? (
          <button disabled={busy} onClick={() => send('/api/kitchen/status', { status: next[0] }, `${s.meal_name}: ${next[0] === 'completed' ? 'ready to serve' : 'cooking'}`)} className="btn-sun min-h-[68px] w-full text-2xl">{next[1]}</button>
        ) : (
          <div className="flex min-h-[68px] items-center justify-center gap-3 rounded-xl bg-white/10 text-xl font-semibold"><Check className="h-6 w-6" />Ready to serve
            <button disabled={busy} onClick={() => send('/api/kitchen/status', { status: 'in_progress' }, `${s.meal_name}: back to cooking`)} className="ml-2 text-base font-medium underline underline-offset-4">Undo</button>
          </div>
        )}
      </section>

      <div className="space-y-5">
        <section className="panel">
          <h2 className="panel-title">Pull from the store</h2>
          {s.ingredients_required.length === 0 ? <p className="mt-3 text-ink-soft">No recipe is linked to this meal.</p> : (
            <ul className="mt-3">
              {s.ingredients_required.map((i) => (
                <li key={i.name}>
                  <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-2 text-lg hover:bg-steel-100 focus-within:bg-steel-100">
                    <input type="checkbox" className="peer sr-only" checked={!!ticked[i.name]} onChange={(e) => setTicked({ ...ticked, [i.name]: e.target.checked })} />
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-transparent ring-2 ring-inset ring-steel-300 peer-checked:bg-replied peer-checked:text-white peer-checked:ring-replied peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-spare"><Check className="h-5 w-5" strokeWidth={3.5} /></span>
                    <span className="peer-checked:text-steel-500 peer-checked:line-through">{i.name}</span>
                    <b className="ml-auto whitespace-nowrap">{i.required_qty} {i.unit}</b>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </section>
        <form onSubmit={log} className="panel">
          <label htmlFor={`qty-${s.session_code}`} className="panel-title block">How many did you make?</label>
          <p className="mt-1 text-ink-soft">{s.actual_prepared_qty === null ? 'Nothing logged yet.' : `Last logged: ${s.actual_prepared_qty} plates.`}</p>
          <div className="mt-3 flex gap-2">
            <input id={`qty-${s.session_code}`} type="number" inputMode="numeric" min="0" required value={qty} onChange={(e) => setQty(e.target.value)} placeholder={String(s.recommended_preparation)} className="input text-xl font-bold" />
            <button disabled={busy} className="btn-primary px-6">Log plates</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function KitchenDashboardPage() {
  const { data, error, reload } = useApi('/api/kitchen/dashboard');
  const [meal, setMeal] = useState(mealNow);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && reload(), 30000);
    return () => clearInterval(t);
  }, [reload]);

  if (error && !data) return <ErrorNote onRetry={reload}>{error}</ErrorNote>;
  if (!data) return <Loading blocks={['h-14 max-w-md', 'h-16', 'h-[520px]']} />;
  const s = data.sessions.find((x) => x.session_code === meal);

  return (
    <>
      <PageHeader title="Kitchen">{longDate(data.date)}</PageHeader>
      <div role="tablist" aria-label="Meal" className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SESSIONS.map((code) => {
          const x = data.sessions.find((q) => q.session_code === code);
          const on = code === meal;
          return (
            <button key={code} role="tab" aria-selected={on} onClick={() => setMeal(code)} className={`flex min-h-[64px] items-center justify-between gap-2 rounded-2xl px-4 text-left transition-colors ${on ? 'bg-turmeric-400' : 'bg-white hover:bg-turmeric-100'}`}>
              <span className="text-lg font-bold">{x.meal_name}</span>
              <span className={x.status === 'awaiting_approval' ? 'text-sm' : 'figure text-3xl'}>{x.status === 'awaiting_approval' ? 'Waiting' : x.status === 'completed' ? <Check className="h-6 w-6" strokeWidth={3} aria-label="Ready" /> : x.recommended_preparation}</span>
            </button>
          );
        })}
      </div>
      <Meal key={meal} s={s} date={data.date} reload={reload} />
    </>
  );
}
