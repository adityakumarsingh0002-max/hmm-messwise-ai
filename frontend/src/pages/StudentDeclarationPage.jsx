import { useState } from 'react';
import { Lock } from 'lucide-react';
import { apiRequest } from '../api/client';
import useApi from '../lib/useApi';
import Thali, { Tiffin } from '../components/Thali';
import { Empty, ErrorNote, Loading, PageHeader, Tag, useToast } from '../components/ui';
import { cap, closesIn, dayName, shortDate } from '../lib/format';

const CHOICES = [
  { id: 'onsite', label: 'Eating here', body: { intention: 'eating', dining_mode: 'onsite' }, done: 'You’re down to eat here' },
  { id: 'takeaway', label: 'Takeaway', body: { intention: 'eating', dining_mode: 'takeaway' }, done: 'You’re down for a takeaway' },
  { id: 'skipping', label: 'Skipping', body: { intention: 'skipping', dining_mode: 'onsite' }, done: 'You’re skipping this one' },
];
const choiceOf = (mine) => (!mine ? null : mine.intention === 'skipping' ? 'skipping' : mine.dining_mode);

function Meal({ menu, choice, saving, onChoose }) {
  const dishes = menu.items.map((i) => i.item_name);
  const picked = CHOICES.find((c) => c.id === choice);
  return (
    <article className="flex flex-col rounded-[2rem] bg-white p-5 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">{cap(menu.session_code)}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-ink-soft">{menu.is_locked && <Lock className="h-4 w-4" />}{menu.is_locked ? 'Replies are closed' : closesIn(menu.declaration_deadline)}</p>
        </div>
        {menu.menu_category !== 'regular' && <Tag tone="bg-turmeric-100 text-turmeric-800">{cap(menu.menu_category)}</Tag>}
      </div>

      <div className="my-5 grid flex-1 items-center gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="mx-auto w-full max-w-[250px] sm:max-w-none">{choice === 'takeaway' ? <Tiffin items={dishes} /> : <Thali items={dishes} empty={choice === 'skipping'} />}</div>
        <ul className={`space-y-2 transition-opacity ${choice === 'skipping' ? 'opacity-50' : ''}`}>
          {menu.items.map((i) => (
            <li key={i.id} className="flex items-baseline justify-between gap-3 leading-snug"><span className="font-medium">{i.item_name}</span><span className="shrink-0 text-sm text-ink-soft">{i.calories_approx} kcal</span></li>
          ))}
        </ul>
      </div>

      <div role="radiogroup" aria-label={`${cap(menu.session_code)} reply`} className="grid grid-cols-3 gap-2">
        {CHOICES.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={choice === c.id} disabled={menu.is_locked || saving} onClick={() => onChoose(menu, c)}
            className={`btn min-h-[54px] px-1 ${choice === c.id ? 'bg-ink text-white disabled:opacity-100' : 'bg-steel-100 hover:bg-turmeric-200'}`}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-sm text-ink-soft">{picked ? `${picked.done}.` : menu.is_locked ? 'You didn’t reply. You can still come and eat.' : 'No reply yet. That’s fine, it’s optional.'}</p>
    </article>
  );
}

export default function StudentDeclarationPage() {
  const { data: menus, error, loading, reload } = useApi('/api/student/menus');
  const [day, setDay] = useState('');
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState('');
  const toast = useToast();

  if (error && !menus) return <ErrorNote onRetry={reload}>{error}</ErrorNote>;
  if (loading && !menus) return <Loading blocks={['h-14 max-w-md', 'h-20', 'h-[480px]']} />;

  const dates = [...new Set(menus.map((m) => m.meal_date))];
  const active = dates.includes(day) ? day : dates[0];
  const today = menus.filter((m) => m.meal_date === active);
  const choiceFor = (m) => draft[m.id] ?? choiceOf(m.my_intention);
  const post = (m, c) => apiRequest('/api/student/intentions', { method: 'POST', body: JSON.stringify({ meal_date: m.meal_date, session_code: m.session_code, ...c.body }) });

  // Show the choice at once; put it back if the server refuses.
  const save = async (list, c, message) => {
    setSaving(list.length > 1 ? 'day' : list[0].id);
    setDraft((d) => ({ ...d, ...Object.fromEntries(list.map((m) => [m.id, c.id])) }));
    try {
      for (const m of list) await post(m, c);
      toast(message);
    } catch (e) {
      toast(e.message, 'bad');
    }
    await reload();
    setDraft({});
    setSaving('');
  };
  const open = today.filter((m) => !m.is_locked);

  return (
    <>
      <PageHeader title="Are you eating?">Tell the kitchen and less food gets thrown away. Replying is optional, and other students never see your choice.</PageHeader>

      {dates.length === 0 ? (
        <div className="panel"><Empty title="No menus yet">The mess manager hasn’t published the next few days. Check back this evening.</Empty></div>
      ) : (
        <>
          <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Day">
            {dates.map((d) => {
              const meals = menus.filter((m) => m.meal_date === d);
              const answered = meals.filter((m) => choiceFor(m)).length;
              return (
                <button key={d} role="tab" aria-selected={d === active} onClick={() => setDay(d)} className={`min-w-[8.5rem] shrink-0 rounded-2xl px-4 py-3 text-left transition-colors ${d === active ? 'bg-turmeric-400' : 'bg-white hover:bg-turmeric-100'}`}>
                  <span className="block text-lg font-bold leading-tight">{dayName(d)}</span>
                  <span className="mt-0.5 block text-sm">{shortDate(d)}</span>
                  <span className="mt-2 flex gap-1" aria-label={`${answered} of ${meals.length} answered`}>
                    {meals.map((m) => <i key={m.id} className={`h-2 flex-1 rounded-full ${choiceFor(m) ? 'bg-ink' : d === active ? 'bg-ink/20' : 'bg-steel-200'}`} />)}
                  </span>
                </button>
              );
            })}
          </div>

          {open.length > 1 && (
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-ink-soft">{open.length} meals still open:</span>
              <button disabled={!!saving} onClick={() => save(open, CHOICES[0], `Eating here for ${open.length} meals`)} className="btn-sm btn bg-white hover:bg-turmeric-100">Eating all of them</button>
              <button disabled={!!saving} onClick={() => save(open, CHOICES[2], `Skipping ${open.length} meals`)} className="btn-sm btn bg-white hover:bg-turmeric-100">Away, skip them all</button>
            </div>
          )}

          <div className="grid gap-5 xl:grid-cols-2">
            {today.map((m) => (
              <Meal key={m.id} menu={m} choice={choiceFor(m)} saving={saving === m.id || saving === 'day'} onChoose={(menu, c) => save([menu], c, `${c.done} for ${menu.session_code}`)} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
