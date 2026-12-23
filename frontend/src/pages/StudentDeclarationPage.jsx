import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Lock, Utensils } from 'lucide-react';
import { apiRequest } from '../api/client';

export default function StudentDeclarationPage() {
  const [menus, setMenus] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState('');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const loadMenus = () => {
    setLoading(true);
    apiRequest('/api/student/menus')
      .then((res) => {
        setMenus(res);
        if (res.length > 0 && !selectedDate) {
          setSelectedDate(res[0].meal_date);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMenus();
  }, []);

  const dates = [...new Set(menus.map((m) => m.meal_date))];
  const dayMenus = menus.filter((m) => m.meal_date === selectedDate);

  const submitIntention = async (mealDate, sessionCode, intention, diningMode = 'onsite') => {
    const key = `${mealDate}-${sessionCode}`;
    setSavingKey(key);
    setToast('');
    setError('');
    try {
      await apiRequest('/api/student/intentions', {
        method: 'POST',
        body: JSON.stringify({
          meal_date: mealDate,
          session_code: sessionCode,
          intention,
          dining_mode: diningMode,
        }),
      });
      setToast(`Saved: ${sessionCode.toUpperCase()} on ${mealDate} (${intention === 'eating' ? `Eating - ${diningMode}` : 'Skipping'})`);
      loadMenus();
    } catch (e) {
      setError(e.message);
    } finally {
      setSavingKey('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Student Meal Declaration</h1>
        <p className="mt-1 text-sm text-slate-600">
          Declarations are <strong>optional</strong>. Letting the kitchen know if you plan to eat or skip helps reduce food waste.
          Your individual choices are private and never shown to other students.
        </p>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 p-3.5 text-sm font-medium text-brand-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">{error}</div>
      )}

      <div className="flex flex-wrap gap-2">
        {dates.map((d) => (
          <button
            key={d}
            onClick={() => setSelectedDate(d)}
            className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition ${
              selectedDate === d
                ? 'border-brand-600 bg-brand-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading published menus...</div>
      ) : dayMenus.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No published menus available for this date yet.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {dayMenus.map((m) => {
            const key = `${m.meal_date}-${m.session_code}`;
            const current = m.my_intention;
            return (
              <div key={m.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Utensils className="h-4 w-4 text-brand-600" />
                      <h2 className="text-lg font-bold capitalize text-slate-900">{m.session_code}</h2>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                      {m.menu_category}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                    {m.is_locked ? (
                      <>
                        <Lock className="h-3.5 w-3.5 text-amber-600" />
                        <span className="font-medium text-amber-700">Declaration deadline passed</span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        <span>Cutoff: {new Date(m.declaration_deadline).toLocaleString()}</span>
                      </>
                    )}
                  </div>

                  <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm text-slate-700">
                    {m.items.map((it) => (
                      <li key={it.id} className="flex items-center justify-between">
                        <span>{it.item_name}</span>
                        <span className="text-xs text-slate-400">{it.calories_approx} kcal</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Your Status:{' '}
                    {current ? (
                      <span className="text-brand-700">
                        {current.intention === 'eating' ? `Eating (${current.dining_mode})` : 'Skipping'}
                      </span>
                    ) : (
                      <span className="text-slate-400">Not declared (Optional)</span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      disabled={m.is_locked || savingKey === key}
                      onClick={() => submitIntention(m.meal_date, m.session_code, 'eating', 'onsite')}
                      className={`rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                        current?.intention === 'eating' && current?.dining_mode === 'onsite'
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-brand-50'
                      }`}
                    >
                      Eat On-Site
                    </button>
                    <button
                      disabled={m.is_locked || savingKey === key}
                      onClick={() => submitIntention(m.meal_date, m.session_code, 'eating', 'takeaway')}
                      className={`rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                        current?.intention === 'eating' && current?.dining_mode === 'takeaway'
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-blue-50'
                      }`}
                    >
                      Takeaway
                    </button>
                    <button
                      disabled={m.is_locked || savingKey === key}
                      onClick={() => submitIntention(m.meal_date, m.session_code, 'skipping', 'onsite')}
                      className={`rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                        current?.intention === 'skipping'
                          ? 'border-slate-700 bg-slate-700 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Skipping
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
