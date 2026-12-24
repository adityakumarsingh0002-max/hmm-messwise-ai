import { useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import useApi from '../lib/useApi';
import { Empty, ErrorNote, Field, Loading, PageHeader, Segmented, SessionTabs, Tag, TextField, useToast } from '../components/ui';
import { isoDay, mealNow, stamp } from '../lib/format';

const WORDS = ['Bad', 'Poor', 'Okay', 'Good', 'Great'];

function Rating({ label, value, onChange }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <div className="mb-1.5 flex justify-between"><span className="font-semibold">{label}</span><span className="text-ink-soft">{value ? WORDS[value - 1] : 'Not rated'}</span></div>
      <div className="grid grid-cols-5 gap-1.5">
        {WORDS.map((w, i) => <button key={w} type="button" role="radio" aria-checked={value === i + 1} aria-label={`${i + 1}, ${w}`} onClick={() => onChange(i + 1)} className={`min-h-[46px] rounded-lg text-lg font-bold transition-colors ${i < value ? 'bg-turmeric-400' : 'bg-steel-100 hover:bg-turmeric-100'}`}>{i + 1}</button>)}
      </div>
    </div>
  );
}

function RateMeal() {
  const blank = { quality_rating: 0, quantity_rating: 0, menu_rating: 0 };
  const [meal, setMeal] = useState({ meal_date: isoDay(), session_code: mealNow() });
  const [r, setR] = useState(blank);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const ready = r.quality_rating && r.quantity_rating && r.menu_rating;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/student/feedback', { method: 'POST', body: JSON.stringify({ ...meal, ...r }) });
      toast('Rating sent. Thank you.');
      setR(blank);
    } catch (err) {
      toast(err.message, 'bad');
    }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="panel space-y-5">
      <div><h2 className="panel-title">Rate a meal</h2><p className="mt-1 text-ink-soft">Only the average is kept. Nobody sees who rated what.</p></div>
      <TextField label="Date" type="date" max={isoDay()} required value={meal.meal_date} onChange={(e) => setMeal({ ...meal, meal_date: e.target.value })} />
      <SessionTabs value={meal.session_code} onChange={(session_code) => setMeal({ ...meal, session_code })} />
      <Rating label="Taste and quality" value={r.quality_rating} onChange={(v) => setR({ ...r, quality_rating: v })} />
      <Rating label="Was there enough?" value={r.quantity_rating} onChange={(v) => setR({ ...r, quantity_rating: v })} />
      <Rating label="Choice of dishes" value={r.menu_rating} onChange={(v) => setR({ ...r, menu_rating: v })} />
      <button disabled={!ready || busy} className="btn-primary min-h-[50px] w-full">{ready ? 'Send rating' : 'Rate all three to send'}</button>
    </form>
  );
}

function PostNotice({ onPosted }) {
  const blank = { title: '', message: '', priority: 'normal' };
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/manager/announcements', { method: 'POST', body: JSON.stringify(form) });
      toast('Notice posted');
      setForm(blank);
      onPosted();
    } catch (err) {
      toast(err.message, 'bad');
    }
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="panel space-y-4">
      <h2 className="panel-title">Post a notice</h2>
      <TextField label="Title" required minLength={3} maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <Field label="Message">{(id) => <textarea id={id} className="input" rows={4} required minLength={5} maxLength={1000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />}</Field>
      <Segmented label="Priority" value={form.priority} onChange={(priority) => setForm({ ...form, priority })} options={[{ value: 'normal', label: 'Normal' }, { value: 'important', label: 'Important' }, { value: 'urgent', label: 'Urgent' }]} />
      <button disabled={busy} className="btn-primary w-full">Post notice</button>
    </form>
  );
}

export default function FeedbackAnnouncementsPage() {
  const { user } = useAuth();
  const { data, error, reload } = useApi('/api/student/announcements');
  return (
    <>
      <PageHeader title="Notices">News from the mess{user.role === 'kitchen' ? '.' : ', and a place to say how the food was.'}</PageHeader>
      <div className={`grid items-start gap-6 ${user.role === 'kitchen' ? '' : 'lg:grid-cols-[1fr_24rem]'}`}>
        <div className="space-y-3">
          {error && !data && <ErrorNote onRetry={reload}>{error}</ErrorNote>}
          {!data && !error && <Loading blocks={['h-32', 'h-32']} />}
          {data?.length === 0 && <div className="panel"><Empty title="No notices">Anything the mess posts will show up here.</Empty></div>}
          {data?.map((a) => (
            <article key={a.id} className={`rounded-panel p-5 sm:p-6 ${a.priority === 'urgent' ? 'bg-short text-white' : a.priority === 'important' ? 'bg-turmeric-400' : 'bg-white'}`}>
              <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="max-w-xl text-2xl font-bold leading-tight tracking-tight">{a.title}</h2>{a.priority !== 'normal' && <Tag tone={a.priority === 'urgent' ? 'bg-white text-short' : 'bg-ink text-white'}>{a.priority === 'urgent' ? 'Urgent' : 'Important'}</Tag>}</div>
              <p className="mt-2 max-w-2xl text-lg">{a.message}</p>
              <time className="mt-3 block text-sm opacity-80">{stamp(a.published_at)}</time>
            </article>
          ))}
        </div>
        {user.role !== 'kitchen' && <div className="space-y-5">{user.role === 'manager' && <PostNotice onPosted={reload} />}<RateMeal /></div>}
      </div>
    </>
  );
}
