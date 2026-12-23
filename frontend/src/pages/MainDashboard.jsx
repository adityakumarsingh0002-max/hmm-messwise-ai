import { Link } from 'react-router-dom';
import useApi from '../lib/useApi';
import Thali from '../components/Thali';
import { ErrorNote, Key, Loading, PageHeader, Status } from '../components/ui';
import { SESSIONS, cap, longDate, mealNow } from '../lib/format';

const forecastLink = (d, s) => `/forecasting?date=${d}&meal=${s}`;

function MealRow({ s, date, population }) {
  const silent = Math.max(0, s.predicted_demand - s.declared_eating);
  const pct = (n) => `${(n / population) * 100}%`;
  const ready = s.recommended_preparation > 0;
  return (
    <li className="grid items-center gap-x-6 gap-y-3 border-b border-steel-200 py-5 last:border-0 last:pb-0 sm:grid-cols-[7rem_1fr_auto]">
      <div className="flex items-baseline justify-between sm:block">
        <h3 className="text-xl font-bold">{cap(s.session_code)}</h3>
        <div className="text-sm text-ink-soft">{s.declarations_total} replied</div>
      </div>
      {ready ? (
        <div className="flex items-center gap-4">
          <span className="figure w-14 text-4xl">{s.approved_quantity ?? s.recommended_preparation}</span>
          <div className="flex h-7 flex-1 overflow-hidden rounded-lg bg-steel-200" role="img" aria-label={`${s.declared_eating} replied and eating, ${silent} more expected, ${s.adaptive_buffer} spare`}>
            <span className="bg-replied" style={{ width: pct(s.declared_eating) }} />
            <span className="bg-silent" style={{ width: pct(silent) }} />
            <span className="bg-spare" style={{ width: pct(s.adaptive_buffer) }} />
          </div>
        </div>
      ) : <p className="text-ink-soft">No forecast yet for this meal.</p>}
      <div className="flex justify-between gap-3 sm:min-w-[11.5rem] sm:justify-end">
        {s.plan_status === 'not_approved'
          ? <Link to={forecastLink(date, s.session_code)} className="btn-sun btn-sm">{ready ? 'Review and approve' : 'Run forecast'}</Link>
          : <Status value={s.plan_status} />}
      </div>
    </li>
  );
}

export default function MainDashboard() {
  const { data, error, loading, reload } = useApi('/api/manager/dashboard');
  const menus = useApi('/api/student/menus');
  if (error) return <ErrorNote onRetry={reload}>{error}</ErrorNote>;
  if (loading || !data) return <Loading blocks={['h-14 max-w-md', 'h-72', 'h-96']} />;

  const from = SESSIONS.indexOf(mealNow());
  const next = data.sessions.slice(from).find((s) => s.plan_status !== 'completed') || data.sessions[from];
  const dishes = menus.data?.find((m) => m.meal_date === data.date && m.session_code === next.session_code)?.items.map((i) => i.item_name);
  const cook = next.approved_quantity ?? next.recommended_preparation;
  const silent = Math.max(0, next.predicted_demand - next.declared_eating);
  const facts = [
    ['Students in the hostel', data.eligible_population, null],
    ['Replies today', data.today_declarations, null],
    ['Left over, last 28 meals', data.recent_7d_surplus, 'text-waste'],
    ['Short, last 28 meals', data.recent_7d_shortage, 'text-short'],
  ];

  return (
    <>
      <PageHeader title={longDate(data.date)} />

      <section className="relative overflow-hidden rounded-[2rem] bg-turmeric-400 p-6 sm:p-9">
        <div className="relative z-10 max-w-xl">
          <h2 className="text-2xl font-bold">{cap(next.session_code)} {next.plan_status === 'not_approved' ? 'needs a decision' : 'is planned'}</h2>
          {cook ? (
            <>
              <div className="mt-4 flex items-end gap-4"><span className="figure text-[7.5rem] sm:text-[9.5rem]">{cook}</span><span className="pb-2 text-2xl font-bold leading-tight sm:pb-3">plates<br />to cook</span></div>
              <p className="mt-4 text-lg">{next.declared_eating} said they’re eating, about {silent} more usually turn up, and {next.adaptive_buffer} are spare.</p>
            </>
          ) : <p className="mt-4 text-lg">There’s no forecast for this meal yet. Run one to get the kitchen its number.</p>}
          <div className="mt-6 flex flex-wrap gap-2">
            {next.plan_status === 'not_approved'
              ? <Link to={forecastLink(data.date, next.session_code)} className="btn-primary">{cook ? 'Review and approve' : 'Run forecast'}</Link>
              : <Link to="/kitchen" className="btn-primary">Open kitchen view</Link>}
          </div>
        </div>
        {dishes && <Thali items={dishes} className="absolute -right-16 top-1/2 hidden w-[25rem] -translate-y-1/2 md:block xl:right-6" />}
      </section>

      <dl className="my-8 grid grid-cols-2 gap-x-6 gap-y-6 px-1 lg:grid-cols-4">
        {facts.map(([label, value, tone]) => (
          <div key={label} className="flex flex-col-reverse justify-end border-l-4 border-steel-300 pl-4">
            <dt className="mt-1.5 text-ink-soft">{label}</dt><dd className={`figure text-5xl ${tone || ''}`}>{value}</dd>
          </div>
        ))}
      </dl>

      <section className="panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="panel-title">All of today’s meals</h2>
          <Key items={[['#1c8049', 'Said yes'], ['#6d3580', 'Expected'], ['#2b62df', 'Spare']]} />
        </div>
        <ul className="mt-2">{data.sessions.map((s) => <MealRow key={s.session_code} s={s} date={data.date} population={data.eligible_population} />)}</ul>
      </section>
    </>
  );
}
