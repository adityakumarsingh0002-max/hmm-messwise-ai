import { useState } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import useApi from '../lib/useApi';
import Thali from '../components/Thali';
import { Empty, ErrorNote, Field, Loading, PageHeader, SelectField, SessionTabs, Tag, TextField, Toggle, useToast } from '../components/ui';
import { SESSIONS, cap, dayName, isoDay, shortDate } from '../lib/format';

const blank = () => ({ meal_date: isoDay(1), session_code: 'lunch', menu_category: 'regular', declaration_deadline: `${isoDay(1)}T10:00`, is_published: true, items: [] });

export default function MenuManagementPage() {
  const { data: menus, error, reload } = useApi('/api/manager/menus');
  const [form, setForm] = useState(blank);
  const [dish, setDish] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);
  const toast = useToast();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const withDish = () => {
    const names = dish.split(',').map((s) => s.trim()).filter((s) => s.length > 1 && !form.items.some((i) => i.item_name.toLowerCase() === s.toLowerCase()));
    return [...form.items, ...names.map((item_name) => ({ item_name, dietary_type: 'veg', calories_approx: 280 }))];
  };
  const add = () => { set({ items: withDish() }); setDish(''); setProblem(''); };
  const patchItem = (i, patch) => set({ items: form.items.map((x, k) => (k === i ? { ...x, ...patch } : x)) });

  const save = async (e) => {
    e.preventDefault();
    const items = withDish();
    if (!items.length) return setProblem('Add at least one dish first.');
    setBusy(true);
    try {
      await apiRequest('/api/manager/menus', { method: 'POST', body: JSON.stringify({ ...form, items: items.map((i) => ({ ...i, calories_approx: Number(i.calories_approx) || 0 })) }) });
      toast(form.is_published ? `${cap(form.session_code)} menu published` : `${cap(form.session_code)} menu saved as a draft`);
      setForm(blank());
      setDish('');
      reload();
    } catch (err) {
      setProblem(err.message);
    }
    setBusy(false);
  };

  const edit = (m) => {
    setForm({
      meal_date: m.meal_date, session_code: m.session_code, menu_category: m.menu_category, declaration_deadline: m.declaration_deadline.slice(0, 16), is_published: m.is_published,
      items: m.items.map(({ item_name, dietary_type, calories_approx }) => ({ item_name, dietary_type, calories_approx })),
    });
    setProblem('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const remove = async (m) => {
    try {
      await apiRequest(`/api/manager/menus/${m.id}`, { method: 'DELETE' });
      toast(`${cap(m.session_code)} menu deleted`);
      reload();
    } catch (err) {
      toast(err.message, 'bad');
    }
    setRemoving(null);
  };

  const existing = menus?.find((m) => m.meal_date === form.meal_date && m.session_code === form.session_code);
  const byDay = Object.entries((menus || []).reduce((acc, m) => ({ ...acc, [m.meal_date]: [...(acc[m.meal_date] || []), m] }), {})).sort(([a], [b]) => a.localeCompare(b));
  const upcoming = byDay.filter(([d]) => d >= isoDay());
  const past = byDay.filter(([d]) => d < isoDay()).reverse();
  const preview = withDish().map((i) => i.item_name);

  const renderDay = ([d, list]) => (
          <section key={d} className="panel grid gap-x-8 gap-y-3 lg:grid-cols-[9rem_1fr]">
            <div><h3 className="text-xl font-bold leading-tight">{dayName(d)}</h3><div className="text-ink-soft">{shortDate(d)}</div></div>
            <ul className="divide-y divide-steel-200">
              {[...list].sort((a, b) => SESSIONS.indexOf(a.session_code) - SESSIONS.indexOf(b.session_code)).map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
                  <Thali items={m.items.map((i) => i.item_name)} className="w-14 shrink-0" />
                  <div className="min-w-[12rem] flex-1">
                    <div className="flex items-center gap-2 font-bold">{cap(m.session_code)}{m.menu_category !== 'regular' && <Tag tone="bg-turmeric-100 text-turmeric-800">{cap(m.menu_category)}</Tag>}{!m.is_published && <Tag>Draft</Tag>}</div>
                    <div className="text-ink-soft">{m.items.map((i) => i.item_name).join(', ')}</div>
                  </div>
                  {removing === m.id ? (
                    <div className="flex gap-2"><button onClick={() => remove(m)} className="btn btn-sm bg-short text-white">Delete menu</button><button autoFocus onClick={() => setRemoving(null)} className="btn-quiet btn-sm">Keep</button></div>
                  ) : (
                    <div className="flex">
                      <button onClick={() => edit(m)} aria-label={`Edit ${m.session_code} on ${shortDate(d)}`} className="grid h-11 w-11 place-items-center rounded-xl text-ink-soft hover:bg-steel-100 hover:text-ink"><Pencil className="h-[18px] w-[18px]" /></button>
                      <button onClick={() => setRemoving(m.id)} aria-label={`Delete ${m.session_code} on ${shortDate(d)}`} className="grid h-11 w-11 place-items-center rounded-xl text-ink-soft hover:bg-[#fde5e2] hover:text-short"><Trash2 className="h-[18px] w-[18px]" /></button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );

  return (
    <>
      <PageHeader title="Menus">Build a meal, choose when replies close, and publish it to students.</PageHeader>

      <form onSubmit={save} className="mb-8 grid overflow-hidden rounded-[2rem] bg-white lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5 p-5 sm:p-8">
          {problem && <ErrorNote>{problem}</ErrorNote>}
          <Field label="Meal"><SessionTabs value={form.session_code} onChange={(session_code) => set({ session_code })} /></Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label="Date" type="date" required value={form.meal_date} onChange={(e) => set({ meal_date: e.target.value, declaration_deadline: `${e.target.value}T${form.declaration_deadline.slice(11)}` })} />
            <TextField label="Replies close" type="datetime-local" required value={form.declaration_deadline} onChange={(e) => set({ declaration_deadline: e.target.value })} />
            <SelectField label="Type" value={form.menu_category} onChange={(e) => set({ menu_category: e.target.value })}>
              {['regular', 'special', 'light', 'festive'].map((c) => <option key={c} value={c}>{cap(c)}</option>)}
            </SelectField>
          </div>
          <div>
            <Field label="Dishes" hint="Press Enter after each dish.">
              {(id) => (
                <div className="flex gap-2">
                  <input id={id} className="input" value={dish} placeholder="Paneer butter masala" onChange={(e) => setDish(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
                  <button type="button" onClick={add} disabled={dish.trim().length < 2} className="btn-quiet">Add</button>
                </div>
              )}
            </Field>
            {form.items.length > 0 && (
              <ul className="mt-3 divide-y divide-steel-200">
                {form.items.map((it, i) => (
                  <li key={it.item_name} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="mr-auto min-w-[9rem] font-semibold">{it.item_name}</span>
                    <select aria-label={`${it.item_name}: diet`} value={it.dietary_type} onChange={(e) => patchItem(i, { dietary_type: e.target.value })} className="input !min-h-[40px] !w-[8.2rem]"><option value="veg">Veg</option><option value="vegan">Vegan</option><option value="non_veg">Non-veg</option></select>
                    <span className="flex items-center gap-1.5"><input aria-label={`${it.item_name}: calories`} type="number" min="0" max="3000" value={it.calories_approx} onChange={(e) => patchItem(i, { calories_approx: e.target.value })} className="input !min-h-[40px] !w-[5rem] text-right" /><span className="text-sm text-ink-soft">kcal</span></span>
                    <button type="button" onClick={() => set({ items: form.items.filter((_, k) => k !== i) })} aria-label={`Remove ${it.item_name}`} className="grid h-10 w-10 place-items-center rounded-lg text-ink-soft hover:bg-steel-100 hover:text-ink"><X className="h-5 w-5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {existing && <p className="rounded-xl bg-turmeric-100 px-4 py-3">There’s already a {form.session_code} menu for this date. Saving replaces it.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Toggle label="Show to students" checked={form.is_published} onChange={(is_published) => set({ is_published })} />
            <button disabled={busy} className="btn-primary min-h-[50px] px-6">{busy ? 'Saving…' : form.is_published ? 'Publish menu' : 'Save draft'}</button>
          </div>
        </div>
        <div className="flex flex-col items-center justify-center bg-turmeric-400 p-8">
          <Thali items={preview.length ? preview : ['Rice']} empty={!preview.length} className="w-full max-w-[21rem]" />
          <p className="mt-5 text-center font-semibold">{preview.length ? 'What students will see' : 'Add dishes to fill the plate'}</p>
        </div>
      </form>

      <h2 className="mb-4 text-2xl font-bold tracking-tight">Planned menus</h2>
      {error && !menus && <ErrorNote onRetry={reload}>{error}</ErrorNote>}
      {!menus && !error && <Loading blocks={['h-48', 'h-48']} />}
      {menus?.length === 0 && <div className="panel"><Empty title="Nothing planned">Your first menu will show up here.</Empty></div>}
      <div className="space-y-4">{upcoming.map(renderDay)}</div>
      {past.length > 0 && (
        <details className="mt-6">
          <summary className="min-h-[44px] text-lg font-bold">Past menus</summary>
          <div className="mt-2 space-y-4">{past.map(renderDay)}</div>
        </details>
      )}
    </>
  );
}
