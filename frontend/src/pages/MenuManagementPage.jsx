import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function MenuManagementPage() {
  const [menus, setMenus] = useState([]);
  const [mealDate, setMealDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessionCode, setSessionCode] = useState('lunch');
  const [category, setCategory] = useState('regular');
  const [deadline, setDeadline] = useState(`${new Date().toISOString().slice(0, 10)}T10:00`);
  const [isPublished, setIsPublished] = useState(true);
  const [itemsText, setItemsText] = useState('Steamed Rice, Phulka, Dal Tadka, Paneer Masala');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadMenus = () => {
    apiRequest('/api/manager/menus')
      .then(setMenus)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    loadMenus();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    const items = itemsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => ({ item_name: name, dietary_type: 'veg', calories_approx: 280 }));

    if (items.length === 0) {
      setError('Please enter at least one menu item.');
      return;
    }

    try {
      await apiRequest('/api/manager/menus', {
        method: 'POST',
        body: JSON.stringify({
          meal_date: mealDate,
          session_code: sessionCode,
          menu_category: category,
          declaration_deadline: deadline,
          is_published: isPublished,
          items,
        }),
      });
      setMessage('Menu saved and updated.');
      loadMenus();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this menu?')) return;
    try {
      await apiRequest(`/api/manager/menus/${id}`, { method: 'DELETE' });
      loadMenus();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Menu Management</h1>
        <p className="text-sm text-slate-500">Create, edit, publish, and set declaration deadlines for hostel meals.</p>
      </div>

      {message && <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800">{message}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Add / Update Meal Menu</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            <label className="block text-xs font-medium text-slate-600">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="regular">Regular</option>
              <option value="special">Special</option>
              <option value="light">Light</option>
              <option value="festive">Festive</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Declaration Deadline</label>
            <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required />
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-medium text-slate-600">Menu Items (comma-separated)</label>
          <input
            type="text"
            value={itemsText}
            onChange={(e) => setItemsText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
        </div>

        <div className="mt-4 flex items-center justify-between">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} className="rounded text-brand-600" />
            Publish immediately to students
          </label>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
            <Plus className="h-4 w-4" /> Save Menu
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Configured Menus</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2">Date</th>
                <th className="py-2">Session</th>
                <th className="py-2">Category</th>
                <th className="py-2">Items</th>
                <th className="py-2">Status</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {menus.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 font-medium">{m.meal_date}</td>
                  <td className="py-2.5 capitalize">{m.session_code}</td>
                  <td className="py-2.5 capitalize">{m.menu_category}</td>
                  <td className="py-2.5 text-slate-600">{m.items.map((i) => i.item_name).join(', ')}</td>
                  <td className="py-2.5">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${m.is_published ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-600'}`}>
                      {m.is_published ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <button onClick={() => handleDelete(m.id)} className="text-red-600 hover:text-red-800" title="Delete menu">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
