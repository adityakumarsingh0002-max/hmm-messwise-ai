import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { SESSIONS, cap } from '../lib/format';

/* ---------- Toasts ---------- */
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const show = useCallback((text, tone = 'good') => {
    clearTimeout(timer.current);
    setToast({ text, tone, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), tone === 'bad' ? 7000 : 3800);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-4 z-[70] flex justify-center lg:bottom-8 lg:top-auto">
        {toast && (
          <div key={toast.id} className="toast pointer-events-auto flex max-w-lg items-center gap-3 rounded-2xl bg-ink py-3 pl-3 pr-2 text-white shadow-2xl">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${toast.tone === 'bad' ? 'bg-short' : 'bg-turmeric-400 text-ink'}`}>
              {toast.tone === 'bad' ? <AlertTriangle className="h-4 w-4" /> : <Check className="h-5 w-5" strokeWidth={3} />}
            </span>
            <span className="font-medium">{toast.text}</span>
            <button onClick={() => setToast(null)} aria-label="Dismiss" className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

/* ---------- Page furniture ---------- */
export function PageHeader({ title, children, actions }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 lg:mb-8">
      <div className="max-w-2xl">
        <h1 className="display text-4xl sm:text-5xl">{title}</h1>
        {children && <p className="mt-3 text-ink-soft">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

// The free API host sleeps when idle, so a slow first load needs an explanation.
export function Loading({ blocks = ['h-56', 'h-72'] }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Loading</span>
      {slow && (
        <p className="rounded-2xl bg-turmeric-100 px-4 py-3">
          The server is waking up. The first load after a quiet spell can take up to a minute.
        </p>
      )}
      {blocks.map((b, i) => <div key={i} className={`skeleton ${b}`} />)}
    </div>
  );
}

export function ErrorNote({ children, onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#fde5e2] px-4 py-3 text-[#8f1b17]">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <span className="flex-1 font-medium">{children}</span>
      {onRetry && <button onClick={onRetry} className="btn btn-sm bg-white text-ink">Try again</button>}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <div className="plate w-20 text-[20px]" aria-hidden="true" />
      <p className="mt-5 text-xl font-bold">{title}</p>
      {children && <p className="mt-1.5 max-w-sm text-ink-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ---------- Form controls ---------- */
export function Field({ label, hint, children, className = '' }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">{label}</label>
      {typeof children === 'function' ? children(id) : children}
      {hint && <p className="mt-1.5 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

export function TextField({ label, hint, className, ...props }) {
  return <Field label={label} hint={hint} className={className}>{(id) => <input id={id} className="input" {...props} />}</Field>;
}

export function SelectField({ label, hint, className, children, ...props }) {
  return <Field label={label} hint={hint} className={className}>{(id) => <select id={id} className="input" {...props}>{children}</select>}</Field>;
}

export function Segmented({ label, options, value, onChange, className = '' }) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex rounded-xl bg-steel-200/70 p-1 ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={`min-h-[38px] flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors sm:px-4 ${on ? 'bg-white text-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const SessionTabs = ({ value, onChange, className, all }) => (
  <Segmented
    label="Meal" value={value} onChange={onChange} className={className}
    options={[...(all ? [{ value: '', label: 'All' }] : []), ...SESSIONS.map((s) => ({ value: s, label: cap(s) }))]}
  />
);

export function Toggle({ label, checked, onChange }) {
  return (
    <label className={`flex min-h-[46px] cursor-pointer select-none items-center gap-3 rounded-xl px-3.5 ring-1 ring-inset transition-colors focus-within:ring-2 focus-within:ring-spare ${checked ? 'bg-turmeric-100 ring-turmeric-600' : 'bg-steel-100 ring-steel-300'}`}>
      <input type="checkbox" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={`grid h-5 w-5 place-items-center rounded-md ${checked ? 'bg-ink text-white' : 'bg-white ring-1 ring-inset ring-steel-400'}`}>
        {checked && <Check className="h-3.5 w-3.5" strokeWidth={3.5} />}
      </span>
      <span className="font-medium">{label}</span>
    </label>
  );
}

const STATUS = {
  not_approved: ['Needs your approval', 'bg-turmeric-100 text-turmeric-800'],
  awaiting_approval: ['Waiting for manager', 'bg-steel-200 text-ink-soft'],
  approved: ['Ready to cook', 'bg-steel-200 text-ink'],
  in_progress: ['Cooking', 'bg-[#dfe8fd] text-[#1d47a8]'],
  completed: ['Ready to serve', 'bg-coriander-100 text-coriander-800'],
};
export function Status({ value }) {
  const [text, tone] = STATUS[value] || [cap(value.replace('_', ' ')), 'bg-steel-200 text-ink'];
  return <span className={`inline-block whitespace-nowrap rounded-lg px-2.5 py-1 text-sm font-semibold ${tone}`}>{text}</span>;
}

export const Tag = ({ tone = 'bg-steel-200 text-ink-soft', children }) => (
  <span className={`inline-block whitespace-nowrap rounded-lg px-2.5 py-1 text-sm font-semibold ${tone}`}>{children}</span>
);

/* ---------- Charts ---------- */
export const axis = { tick: { fontSize: 13, fill: '#5d4b64' }, axisLine: false, tickLine: false };

export function ChartTip({ active, payload, label, labelFormat = (x) => x }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-ink px-3.5 py-2.5 text-sm text-white shadow-xl">
      <div className="mb-1 font-semibold">{labelFormat(label)}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/50" style={{ background: p.color }} />
          <span className="text-white/75">{p.name}</span>
          <span className="ml-auto pl-4 font-bold">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Key({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-ink-soft">
      {items.map(([color, text]) => (
        <li key={text} className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full" style={{ background: color }} />{text}
        </li>
      ))}
    </ul>
  );
}
