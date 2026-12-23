export const SESSIONS = ['breakfast', 'lunch', 'snacks', 'dinner'];

export const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

const pad = (n) => String(n).padStart(2, '0');

// toISOString() is UTC, which is still "yesterday" in India until 5:30 am. Use the local calendar.
export function isoDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const asDate = (iso) => new Date(`${iso}T00:00:00`);

export function dayName(iso) {
  if (iso === isoDay()) return 'Today';
  if (iso === isoDay(1)) return 'Tomorrow';
  if (iso === isoDay(-1)) return 'Yesterday';
  return asDate(iso).toLocaleDateString('en-IN', { weekday: 'long' });
}

export const shortDate = (iso) => asDate(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const longDate = (iso) =>
  asDate(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

// The API stores record times in UTC but sends them without a zone.
export function stamp(value) {
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

// Deadlines are entered by the manager as wall-clock time, so they are read as local time.
export function closesIn(deadline) {
  const d = new Date(deadline);
  const mins = Math.round((d - Date.now()) / 60000);
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  if (mins <= 0) return `Closed at ${time}`;
  if (mins < 60) return `Closes in ${mins} min`;
  if (mins < 60 * 12) return `Closes in ${Math.floor(mins / 60)} h ${mins % 60} min`;
  const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const day = dayName(iso);
  return `Closes ${/^To/.test(day) ? day.toLowerCase() : day}, ${time}`;
}

export function mealNow() {
  const h = new Date().getHours();
  if (h < 10) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 18) return 'snacks';
  return 'dinner';
}

export const homeFor = (role) => (role === 'student' ? '/student' : role === 'kitchen' ? '/kitchen' : '/dashboard');
