import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import useApi from '../lib/useApi';
import { Empty, ErrorNote, Field, Loading, PageHeader, Segmented, SelectField, SessionTabs, TextField, useToast } from '../components/ui';
import { cap, dayName, isoDay, plural, shortDate, stamp } from '../lib/format';

const MOVES = { addition: 'Received', consumption: 'Used', adjustment: 'Recounted' };

/* A steel dabba. The line marks the reorder level; full means four times that. */
function Dabba({ i, selected, onClick }) {
  const fill = Math.min(1, i.available_stock / (i.min_threshold * 4 || 1));
  const color = i.is_low_stock ? '#cf2f2a' : '#ffb800';
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className={`flex flex-col rounded-2xl p-3 pb-4 text-left transition-colors ${selected ? 'bg-turmeric-100 ring-2 ring-inset ring-ink' : 'bg-white hover:bg-turmeric-50'}`}>
      <svg viewBox="0 0 120 116" className="w-full" aria-hidden="true">
        <defs><linearGradient id="steel-x"><stop stopColor="#a2aab8" /><stop offset=".18" stopColor="#fcfdfd" /><stop offset=".45" stopColor="#ccd2db" /><stop offset=".75" stopColor="#f3f5f7" /><stop offset="1" stopColor="#99a2b1" /></linearGradient></defs>
        <rect x="16" y="22" width="88" height="88" rx="9" fill="url(#steel-x)" /><rect x="22" y="30" width="76" height="74" rx="5" fill="#eef0f3" />
        <rect x="22" y={104 - 74 * fill} width="76" height={74 * fill} rx="3" fill={color} />
        <line x1="22" x2="98" y1={104 - 18.5} y2={104 - 18.5} stroke="#2a0f31" strokeWidth="2" strokeDasharray="4 4" opacity=".6" />
        <rect x="11" y="11" width="98" height="15" rx="6" fill="url(#steel-x)" stroke="#8c95a5" strokeOpacity=".5" /><rect x="50" y="3" width="20" height="9" rx="4" fill="#8c95a5" />
      </svg>
      <span className="mt-2 font-semibold leading-tight">{i.name}</span>
      <span className="mt-auto pt-1.5"><b className="text-xl">{i.available_stock}</b> {i.unit}</span>
      <span className={`text-sm ${i.is_low_stock ? 'font-semibold text-short' : 'text-ink-soft'}`}>{i.is_low_stock ? `Low, keep ${i.min_threshold}` : `Keep ${i.min_threshold}`}</span>
    </button>
  );
}

function Store() {
  const stock = useApi('/api/inventory/ingredients');
  const moves = useApi('/api/inventory/movements');
  const [form, setForm] = useState({ id: null, type: 'addition', qty: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (stock.error && !stock.data) return <ErrorNote onRetry={stock.reload}>{stock.error}</ErrorNote>;
  if (!stock.data) return <Loading blocks={['h-[480px]']} />;

  const list = [...stock.data].sort((a, b) => b.is_low_stock - a.is_low_stock);
  const low = list.filter((i) => i.is_low_stock);
  const current = list.find((i) => i.id === form.id) || list[0];
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/inventory/stock', { method: 'POST', body: JSON.stringify({ ingredient_id: current.id, movement_type: form.type, quantity: Number(form.qty), notes: form.notes }) });
      toast(`${current.name} updated`);
      setForm({ ...form, id: current.id, qty: '', notes: '' });
      stock.reload();
      moves.reload();
    } catch (err) {
      toast(err.message, 'bad');
    }
    setBusy(false);
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem] xl:grid-cols-[1fr_22rem]">
      <div>
        {low.length > 0 && <p className="mb-4 flex items-start gap-3 rounded-2xl bg-[#fde5e2] px-4 py-3.5 text-[#8f1b17]"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" /><span><b>Order soon:</b> {low.map((i) => `${i.name} (${i.available_stock} ${i.unit} left)`).join(', ')}.</span></p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {list.map((i) => <Dabba key={i.id} i={i} selected={i.id === current?.id} onClick={() => setForm({ ...form, id: i.id })} />)}
        </div>
        <p className="mt-3 text-sm text-ink-soft">The dashed line is the level to reorder at.</p>
      </div>
      <div className="space-y-5 lg:sticky lg:top-6">
        <form onSubmit={submit} className="panel space-y-4">
          <h2 className="panel-title">Update stock</h2>
          <SelectField label="Ingredient" value={current?.id} onChange={(e) => setForm({ ...form, id: Number(e.target.value) })}>{stock.data.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</SelectField>
          <Segmented label="What happened" value={form.type} onChange={(type) => setForm({ ...form, type })} options={Object.entries(MOVES).map(([value, label]) => ({ value, label }))} />
          <TextField label={`${form.type === 'adjustment' ? 'Amount now in the store' : 'Amount'} (${current?.unit})`} type="number" inputMode="decimal" min="0.1" step="0.1" required value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
          <TextField label="Note (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Supplier or meal" />
          <button disabled={busy} className="btn-primary w-full">Update stock</button>
        </form>
        {moves.data?.length > 0 && (
          <section className="panel">
            <h2 className="panel-title">Latest changes</h2>
            <ul className="mt-3 divide-y divide-steel-200">
              {moves.data.slice(0, 6).map((m) => <li key={m.id} className="flex justify-between gap-3 py-2.5"><span><span className="block font-semibold leading-tight">{m.ingredient_name}</span><span className="text-sm text-ink-soft">{MOVES[m.movement_type] || m.movement_type}</span></span><b className={m.quantity_delta >= 0 ? 'text-replied' : 'text-short'}>{m.quantity_delta >= 0 ? '+' : '−'}{Math.abs(m.quantity_delta)}</b></li>)}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

function Shopping() {
  const { user } = useAuth();
  const saved = useApi('/api/inventory/indents');
  const [form, setForm] = useState({ indent_date: isoDay(), session_code: 'lunch', planned_servings: '80' });
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const change = (patch) => { setForm({ ...form, ...patch }); setList(null); };
  const run = async (action) => {
    if (!(Number(form.planned_servings) > 0)) return toast('Enter how many plates you’re planning.', 'bad');
    setBusy(true);
    try {
      setList(await apiRequest(`/api/inventory/indents/${action}`, { method: 'POST', body: JSON.stringify({ ...form, planned_servings: Number(form.planned_servings) }) }));
      if (action === 'generate') { toast('Shopping list saved'); saved.reload(); }
    } catch (e) {
      toast(e.message, 'bad');
    }
    setBusy(false);
  };
  const missing = list?.items.filter((i) => i.additional_required > 0) || [];

  return (
    <div className="space-y-5">
      <section className="panel grid items-end gap-4 lg:grid-cols-[11rem_1fr_9rem_auto]">
        <TextField label="Date" type="date" value={form.indent_date} onChange={(e) => change({ indent_date: e.target.value })} />
        <Field label="Meal"><SessionTabs value={form.session_code} onChange={(session_code) => change({ session_code })} /></Field>
        <TextField label="Plates" type="number" min="1" value={form.planned_servings} onChange={(e) => change({ planned_servings: e.target.value })} />
        <button onClick={() => run('calculate')} disabled={busy} className="btn-primary min-h-[46px]">Work out ingredients</button>
      </section>

      {list && (
        <section className="panel">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h2 className="panel-title">{list.recipe_name}, {list.planned_servings} plates</h2><p className="mt-1 text-ink-soft">{missing.length ? `Buy ${plural(missing.length, 'ingredient')} before cooking.` : 'Everything you need is already in the store.'}</p></div>
            {user.role === 'manager' && <button onClick={() => run('generate')} disabled={busy} className="btn-sun">Save this list</button>}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Ingredient</th><th>Needed</th><th>In the store</th><th>Missing</th><th>Buy</th></tr></thead>
              <tbody>{list.items.map((i) => <tr key={i.ingredient_id}><td className="font-semibold">{i.ingredient_name}</td><td>{i.required_qty} {i.unit}</td><td>{i.available_stock} {i.unit}</td><td className={i.additional_required > 0 ? 'font-bold text-short' : 'text-ink-soft'}>{i.additional_required > 0 ? `${i.additional_required} ${i.unit}` : 'None'}</td><td className="font-bold">{i.estimated_purchase_qty > 0 ? `${i.estimated_purchase_qty} ${i.unit}` : '–'}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      )}

      <section className="panel">
        <h2 className="panel-title">Saved lists</h2>
        {!saved.data?.length ? <Empty title="No saved lists">Work out a meal’s ingredients, then save the list to keep it here.</Empty> : (
          <ul className="mt-2 divide-y divide-steel-200">{saved.data.map((x) => <li key={x.id} className="flex flex-wrap justify-between gap-x-6 py-3"><span><b>{cap(x.session_code)}, {dayName(x.indent_date)}</b> <span className="text-ink-soft">{shortDate(x.indent_date)}</span></span><span className="text-ink-soft">{x.planned_servings} plates, saved {stamp(x.created_at)}</span></li>)}</ul>
        )}
      </section>
    </div>
  );
}

export default function InventoryIndentPage() {
  const [tab, setTab] = useState('store');
  return (
    <>
      <PageHeader title="Stock" actions={<Segmented label="View" value={tab} onChange={setTab} options={[{ value: 'store', label: 'In the store' }, { value: 'shopping', label: 'Shopping list' }]} />}>What’s in the store, and what a meal will need from it.</PageHeader>
      {tab === 'store' ? <Store /> : <Shopping />}
    </>
  );
}
