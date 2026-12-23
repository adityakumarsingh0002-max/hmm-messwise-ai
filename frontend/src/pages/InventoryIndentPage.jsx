import { useEffect, useState } from 'react';
import { AlertTriangle, Calculator, FileSpreadsheet, PackagePlus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function InventoryIndentPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('inventory');
  const [ingredients, setIngredients] = useState([]);
  const [movements, setMovements] = useState([]);
  const [indents, setIndents] = useState([]);

  const [selectedIng, setSelectedIng] = useState('');
  const [moveType, setMoveType] = useState('addition');
  const [moveQty, setMoveQty] = useState('10');
  const [moveNotes, setMoveNotes] = useState('');

  const [indentDate, setIndentDate] = useState(new Date().toISOString().slice(0, 10));
  const [indentSession, setIndentSession] = useState('lunch');
  const [plannedServings, setPlannedServings] = useState('67');
  const [indentPreview, setIndentPreview] = useState(null);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = () => {
    apiRequest('/api/inventory/ingredients')
      .then((res) => {
        setIngredients(res);
        if (res.length > 0 && !selectedIng) setSelectedIng(String(res[0].id));
      })
      .catch((e) => setError(e.message));
    apiRequest('/api/inventory/movements').then(setMovements).catch(() => {});
    apiRequest('/api/inventory/indents').then(setIndents).catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, []);

  const lowStockItems = ingredients.filter((i) => i.is_low_stock);

  const handleStockUpdate = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await apiRequest('/api/inventory/stock', {
        method: 'POST',
        body: JSON.stringify({
          ingredient_id: Number(selectedIng),
          movement_type: moveType,
          quantity: Number(moveQty),
          notes: moveNotes,
        }),
      });
      setMessage('Inventory stock updated successfully.');
      setMoveNotes('');
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const calculateIndent = async () => {
    setError('');
    setMessage('');
    try {
      const res = await apiRequest('/api/inventory/indents/calculate', {
        method: 'POST',
        body: JSON.stringify({
          indent_date: indentDate,
          session_code: indentSession,
          planned_servings: Number(plannedServings),
        }),
      });
      setIndentPreview(res);
    } catch (err) {
      setError(err.message);
    }
  };

  const saveIndent = async () => {
    setError('');
    setMessage('');
    try {
      const res = await apiRequest('/api/inventory/indents/generate', {
        method: 'POST',
        body: JSON.stringify({
          indent_date: indentDate,
          session_code: indentSession,
          planned_servings: Number(plannedServings),
        }),
      });
      setIndentPreview(res);
      setMessage('Daily indent generated and saved.');
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory &amp; Daily Indent Module</h1>
          <p className="text-sm text-slate-500">Track kitchen stock levels, low-stock alerts, and recipe-based purchase indents.</p>
        </div>
        <div className="flex rounded-lg bg-slate-200 p-1">
          <button
            onClick={() => setTab('inventory')}
            className={`rounded-md px-4 py-1.5 text-sm font-semibold ${tab === 'inventory' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Inventory Stock
          </button>
          <button
            onClick={() => setTab('indent')}
            className={`rounded-md px-4 py-1.5 text-sm font-semibold ${tab === 'indent' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Daily Indent Calculator
          </button>
        </div>
      </div>

      {lowStockItems.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <strong>Low Stock Alert ({lowStockItems.length} items):</strong>{' '}
            {lowStockItems.map((i) => `${i.name} (${i.available_stock} ${i.unit} left)`).join(', ')}
          </div>
        </div>
      )}

      {message && <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800">{message}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {tab === 'inventory' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-4 text-base font-semibold text-slate-900">Current Ingredient Stock</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2">Ingredient</th>
                    <th className="py-2">Category</th>
                    <th className="py-2">Available</th>
                    <th className="py-2">Min Threshold</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ingredients.map((i) => (
                    <tr key={i.id}>
                      <td className="py-2.5 font-medium text-slate-900">{i.name}</td>
                      <td className="py-2.5 text-slate-600">{i.category}</td>
                      <td className="py-2.5 font-semibold">{i.available_stock} {i.unit}</td>
                      <td className="py-2.5 text-slate-500">{i.min_threshold} {i.unit}</td>
                      <td className="py-2.5">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${i.is_low_stock ? 'bg-red-100 text-red-700' : 'bg-brand-100 text-brand-800'}`}>
                          {i.is_low_stock ? 'Low Stock' : 'Healthy'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-6">
            <form onSubmit={handleStockUpdate} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
                <PackagePlus className="h-4 w-4 text-brand-600" /> Update Stock
              </h2>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Ingredient</label>
                  <select value={selectedIng} onChange={(e) => setSelectedIng(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Movement Type</label>
                  <select value={moveType} onChange={(e) => setMoveType(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    <option value="addition">Stock Addition (+)</option>
                    <option value="consumption">Stock Consumption (-)</option>
                    <option value="adjustment">Set Exact Stock Level</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Quantity</label>
                  <input type="number" step="0.1" min="0.1" value={moveQty} onChange={(e) => setMoveQty(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Notes</label>
                  <input type="text" value={moveNotes} onChange={(e) => setMoveNotes(e.target.value)} placeholder="Supplier / Meal batch" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <button type="submit" className="w-full rounded-lg bg-brand-600 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                  Apply Stock Update
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Recent Stock Movements</h3>
              <div className="space-y-2 text-xs">
                {movements.slice(0, 6).map((m) => (
                  <div key={m.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                    <div>
                      <div className="font-medium text-slate-800">{m.ingredient_name}</div>
                      <div className="text-slate-400">{m.movement_type}</div>
                    </div>
                    <span className={`font-semibold ${m.quantity_delta >= 0 ? 'text-brand-700' : 'text-red-600'}`}>
                      {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-600">Date</label>
                <input type="date" value={indentDate} onChange={(e) => setIndentDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Meal Session</label>
                <select value={indentSession} onChange={(e) => setIndentSession(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="snacks">Snacks</option>
                  <option value="dinner">Dinner</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Planned Servings</label>
                <input type="number" min="1" value={plannedServings} onChange={(e) => setPlannedServings(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="flex items-end gap-2">
                <button onClick={calculateIndent} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  <Calculator className="h-4 w-4" /> Calculate
                </button>
                {user?.role === 'manager' && (
                  <button onClick={saveIndent} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                    <FileSpreadsheet className="h-4 w-4" /> Save Indent
                  </button>
                )}
              </div>
            </div>
          </div>

          {indentPreview && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-slate-900">
                Ingredient Requirements — {indentPreview.recipe_name} ({indentPreview.planned_servings} servings)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2">Ingredient</th>
                      <th className="py-2">Required</th>
                      <th className="py-2">Available Stock</th>
                      <th className="py-2">Additional Needed</th>
                      <th className="py-2">Est. Purchase Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {indentPreview.items.map((it) => (
                      <tr key={it.ingredient_id}>
                        <td className="py-2.5 font-medium">{it.ingredient_name}</td>
                        <td className="py-2.5">{it.required_qty} {it.unit}</td>
                        <td className="py-2.5">{it.available_stock} {it.unit}</td>
                        <td className={`py-2.5 font-semibold ${it.additional_required > 0 ? 'text-red-600' : 'text-brand-700'}`}>
                          {it.additional_required} {it.unit}
                        </td>
                        <td className="py-2.5 font-semibold text-blue-700">{it.estimated_purchase_qty} {it.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {indents.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Saved Daily Indents</h2>
              <div className="space-y-2 text-sm">
                {indents.map((ind) => (
                  <div key={ind.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5">
                    <div>
                      <span className="font-semibold capitalize">{ind.indent_date} — {ind.session_code}</span>
                      <span className="ml-3 text-xs text-slate-500">{ind.planned_servings} servings ({ind.items.length} ingredients)</span>
                    </div>
                    <span className="text-xs text-slate-400">{new Date(ind.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
