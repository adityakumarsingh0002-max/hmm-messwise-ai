import { useEffect, useState } from 'react';
import { Megaphone, Star } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function FeedbackAnnouncementsPage() {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [title, setTitle] = useState('');
  const [msgText, setMsgText] = useState('');
  const [priority, setPriority] = useState('normal');

  const [mealDate, setMealDate] = useState(new Date().toISOString().slice(0, 10));
  const [sessionCode, setSessionCode] = useState('lunch');
  const [quality, setQuality] = useState(4);
  const [quantity, setQuantity] = useState(4);
  const [menuRating, setMenuRating] = useState(4);

  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const loadAnnouncements = () => {
    apiRequest('/api/student/announcements')
      .then(setAnnouncements)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    loadAnnouncements();
  }, []);

  const submitFeedback = async (e) => {
    e.preventDefault();
    setToast('');
    setError('');
    try {
      const res = await apiRequest('/api/student/feedback', {
        method: 'POST',
        body: JSON.stringify({
          meal_date: mealDate,
          session_code: sessionCode,
          quality_rating: Number(quality),
          quantity_rating: Number(quantity),
          menu_rating: Number(menuRating),
        }),
      });
      setToast(res.message);
    } catch (err) {
      setError(err.message);
    }
  };

  const publishAnnouncement = async (e) => {
    e.preventDefault();
    setToast('');
    setError('');
    try {
      await apiRequest('/api/manager/announcements', {
        method: 'POST',
        body: JSON.stringify({ title, message: msgText, priority }),
      });
      setTitle('');
      setMsgText('');
      setToast('Announcement published.');
      loadAnnouncements();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Feedback &amp; Announcements</h1>
        <p className="text-sm text-slate-500">Institutional mess notices and aggregate-only meal quality feedback.</p>
      </div>

      {toast && <div className="rounded-lg border border-brand-200 bg-brand-50 p-3 text-sm text-brand-800">{toast}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Megaphone className="h-4 w-4 text-brand-600" /> Mess Announcements
            </h2>
            <div className="space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-100 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-900">{a.title}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        a.priority === 'urgent'
                          ? 'bg-red-100 text-red-700'
                          : a.priority === 'important'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {a.priority}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-600">{a.message}</p>
                  <div className="mt-2 text-xs text-slate-400">{new Date(a.published_at).toLocaleString()}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {(user?.role === 'student' || user?.role === 'manager') && (
            <form onSubmit={submitFeedback} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
                <Star className="h-4 w-4 text-amber-500" /> Submit Meal Feedback (Anonymous Aggregate)
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Meal Date</label>
                  <input type="date" value={mealDate} onChange={(e) => setMealDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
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
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Quality (1–5)</label>
                  <input type="number" min="1" max="5" value={quality} onChange={(e) => setQuality(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Quantity (1–5)</label>
                  <input type="number" min="1" max="5" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Menu (1–5)</label>
                  <input type="number" min="1" max="5" value={menuRating} onChange={(e) => setMenuRating(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <button type="submit" className="mt-4 w-full rounded-lg bg-brand-600 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                Submit Anonymous Rating
              </button>
            </form>
          )}

          {user?.role === 'manager' && (
            <form onSubmit={publishAnnouncement} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-slate-900">Publish New Announcement</h2>
              <div className="space-y-3">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Announcement title"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Message to students and staff..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="normal">Normal Priority</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
                <button type="submit" className="w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                  Publish Announcement
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
