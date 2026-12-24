import { useState } from 'react';
import { Download } from 'lucide-react';
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { downloadCsv } from '../api/client';
import useApi from '../lib/useApi';
import { ChartTip, ErrorNote, Key, Loading, PageHeader, Segmented, SessionTabs, axis, useToast } from '../components/ui';
import { cap, shortDate } from '../lib/format';

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const [session, setSession] = useState('');
  const { data, error, loading, reload } = useApi(`/api/manager/analytics?days=${days}${session ? `&session_code=${session}` : ''}`);
  const toast = useToast();
  const exportCsv = () => downloadCsv(`/api/manager/analytics/export-csv?days=${days}`, `messwise_report_${days}d.csv`).then(() => toast('Report downloaded')).catch((e) => toast(e.message, 'bad'));

  // Several meals share a date, so add them up per day before charting.
  const waste = Object.values((data?.waste_series || []).reduce((acc, r) => {
    const d = (acc[r.date] ||= { date: r.date, wasted: 0, shortage: 0 });
    d.wasted += r.wasted; d.shortage += r.shortage;
    return acc;
  }, {})).slice(-30);
  const sum = (k) => waste.reduce((a, r) => a + r[k], 0);
  const eaten = (data?.daily_series || []).reduce((a, r) => a + r.actual_total, 0);
  const meals = (data?.meal_wise || []).map((m) => ({ ...m, name: cap(String(m.session).toLowerCase()) }));

  return (
    <>
      <PageHeader title="Reports" actions={<button onClick={exportCsv} className="btn-primary"><Download className="h-4 w-4" />Download CSV</button>}>How many ate, how many replied, and what went in the bin.</PageHeader>
      <div className="mb-6 flex flex-wrap gap-3">
        <Segmented label="Period" value={days} onChange={setDays} options={[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }, { value: 365, label: '1 year' }]} />
        <SessionTabs all value={session} onChange={setSession} className="w-full overflow-x-auto sm:w-auto" />
      </div>
      {error && <ErrorNote onRetry={reload}>{error}</ErrorNote>}
      {!data && !error && <Loading blocks={['h-24', 'h-96']} />}
      {data && (
        <div className={`space-y-5 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <dl className="grid grid-cols-1 gap-6 px-1 pb-2 sm:grid-cols-3">
            {[['Plates eaten', eaten, ''], [`Thrown away, last ${waste.length} days`, sum('wasted'), 'text-waste'], [`Missed out, last ${waste.length} days`, sum('shortage'), 'text-short']].map(([k, v, t]) => <div key={k} className="flex flex-col-reverse justify-end border-l-4 border-steel-300 pl-4"><dt className="mt-1.5 text-ink-soft">{k}</dt><dd className={`figure text-5xl ${t}`}>{v.toLocaleString('en-IN')}</dd></div>)}
          </dl>
          <section className="panel">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="panel-title">Who ate, and who said they would</h2><Key items={[['#6d3580', 'Ate'], ['#1c8049', 'Said they would']]} /></div>
            <div className="h-80"><ResponsiveContainer>
              <ComposedChart data={data.daily_series} margin={{ left: -18, right: 8 }}>
                <CartesianGrid vertical={false} stroke="#dcdfe6" /><XAxis dataKey="date" tickFormatter={shortDate} minTickGap={34} {...axis} /><YAxis {...axis} />
                <Tooltip content={<ChartTip labelFormat={shortDate} />} cursor={{ stroke: '#2a0f31' }} />
                <Area type="monotone" dataKey="actual_total" name="Ate" stroke="#6d3580" strokeWidth={2.5} fill="#6d3580" fillOpacity={0.14} isAnimationActive={false} />
                <Line type="monotone" dataKey="declared_eating" name="Said they would" stroke="#1c8049" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer></div>
          </section>
          <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
            <section className="panel">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 className="panel-title">Too much or too little</h2><Key items={[['#a8692f', 'Thrown away'], ['#cf2f2a', 'Missed out']]} /></div>
              <div className="h-72"><ResponsiveContainer>
                <BarChart data={waste} margin={{ left: -18, right: 8 }} barGap={1}>
                  <CartesianGrid vertical={false} stroke="#dcdfe6" /><XAxis dataKey="date" tickFormatter={shortDate} minTickGap={34} {...axis} /><YAxis {...axis} allowDecimals={false} />
                  <Tooltip content={<ChartTip labelFormat={shortDate} />} cursor={{ fill: '#ebedf1' }} />
                  <Bar dataKey="wasted" name="Thrown away" fill="#a8692f" radius={[4, 4, 0, 0]} isAnimationActive={false} /><Bar dataKey="shortage" name="Missed out" fill="#cf2f2a" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer></div>
            </section>
            <section className="panel">
              <h2 className="panel-title">Average plates per meal</h2>
              <ul className="mt-6 space-y-5">
                {meals.map((m) => <li key={m.name}><div className="flex justify-between text-lg"><span className="font-semibold">{m.name}</span><b>{Math.round(m.avg_demand)}</b></div><div className="mt-1.5 h-4 rounded-md bg-steel-100"><div className="h-full rounded-md bg-turmeric-400" style={{ width: `${(m.avg_demand / Math.max(...meals.map((x) => x.avg_demand), 1)) * 100}%` }} /></div></li>)}
              </ul>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
