import { useId, useMemo } from 'react';

/* Draws a meal from its real menu: each dish name picks how its food is painted. */

function rng(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS = [
  ['riceroti', /(chapati|roti|phulka).*rice|rice.*(chapati|roti|phulka)/],
  ['sweet', /gulab|jamun|sweet|rasgulla|ladoo|halwa|kheer/],
  ['idli', /idli|vada/],
  ['dosa', /dosa|uttapam|chilla/],
  ['poha', /poha|upma|khichdi|sev/],
  ['chai', /\b(tea|chai|coffee|milk|lassi|juice)\b/],
  ['samosa', /samosa|pakoda|pakora|cutlet|sandwich|bread|\btoast/],
  ['fruit', /banana|fruit|apple|orange/],
  ['roti', /chapati|roti|phulka|naan|paratha|puri|poori/],
  ['curd', /curd|raita|salad|yog/],
  ['paneer', /paneer|kofta|\begg|chicken|mutton|fish/],
  ['beans', /rajma|chole|chana|bean/],
  ['dal', /\bdal\b|sambar|rasam|kadhi|soup/],
  ['rice', /rice|pulao|biryani|bath/],
  ['sabzi', /aloo|gobi|sabzi|bhindi|veg|matar|baingan|masala/],
];
const LARGE = new Set(['riceroti', 'rice', 'roti', 'idli', 'dosa', 'samosa', 'poha']);
export const kindOf = (name) => KINDS.find(([, re]) => re.test(name.toLowerCase()))?.[0] || 'sabzi';

const GRAVY = {
  dal: ['#f3b52f', '#d98e12'], beans: ['#9b3a20', '#6d2213'], paneer: ['#ee7a2b', '#c9500f'],
  sabzi: ['#dba637', '#b47a17'], curd: ['#ffffff', '#e8e6df'], chai: ['#c98b52', '#a4673a'], sweet: ['#c77a2a', '#8f4a12'],
};
export const swatch = (name) => (GRAVY[kindOf(name)] || ['#f2e3bd'])[0];

const f = (n) => n.toFixed(1);

function scatter(rand, count, radius) {
  return Array.from({ length: count }, () => {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * radius;
    return [Math.cos(a) * d, Math.sin(a) * d, rand() * 180, rand()];
  });
}

const Herbs = ({ rand, r, n = 7 }) =>
  scatter(rand, n, r * 0.62).map(([x, y, a], i) => (
    <path key={i} transform={`translate(${f(x)} ${f(y)}) rotate(${f(a)})`} d="M-3 0Q0-3 3 0Q0 3-3 0" fill={i % 3 ? '#2f8f46' : '#1f6b32'} />
  ));

function Rice({ rand, r, x = 0, y = 0, tint = '#fffdf5' }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill="#eadfc3" />
      <circle r={r * 0.95} cx={-r * 0.04} cy={-r * 0.05} fill={tint} />
      {scatter(rand, Math.round(r * 2.6), r * 0.9).map(([gx, gy, a, t], i) => (
        <ellipse key={i} cx={f(gx)} cy={f(gy)} rx="3.6" ry="1.25" transform={`rotate(${f(a)} ${f(gx)} ${f(gy)})`} fill={t > 0.93 ? '#e3a62a' : t > 0.5 ? '#ffffff' : '#ece2c9'} />
      ))}
    </g>
  );
}

function Roti({ rand, r, x = 0, y = 0 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} cx="1.5" cy="2.5" fill="#000" opacity="0.16" />
      <circle r={r} fill="#dfb077" />
      <circle r={r * 0.93} fill="#efcb96" />
      {scatter(rand, 13, r * 0.78).map(([sx, sy, a, t], i) => (
        <ellipse key={i} cx={f(sx)} cy={f(sy)} rx={f(1.6 + t * 4)} ry={f(1.2 + t * 2.6)} transform={`rotate(${f(a)} ${f(sx)} ${f(sy)})`} fill="#9a5b28" opacity={f(0.3 + t * 0.4)} />
      ))}
    </g>
  );
}

function Mound({ kind, rand, r }) {
  if (kind === 'rice') return <Rice rand={rand} r={r} />;
  if (kind === 'roti') return <><Roti rand={rand} r={r * 0.8} x={r * 0.18} y={r * 0.14} /><Roti rand={rand} r={r * 0.8} x={-r * 0.16} y={-r * 0.1} /></>;
  if (kind === 'riceroti') return <><Roti rand={rand} r={r * 0.74} x={-r * 0.34} y={r * 0.08} /><Rice rand={rand} r={r * 0.56} x={r * 0.5} y={-r * 0.02} /></>;
  if (kind === 'idli')
    return [[-0.4, -0.28], [0.42, -0.22], [0, 0.42]].map(([x, y], i) => (
      <g key={i} transform={`translate(${f(x * r)} ${f(y * r)})`}>
        <circle r={r * 0.43} cx="1.5" cy="2.5" fill="#000" opacity="0.14" /><circle r={r * 0.43} fill="#eae3d2" /><circle r={r * 0.36} cx="-1" cy="-1.5" fill="#fffdf7" />
      </g>
    ));
  if (kind === 'dosa')
    return (
      <g transform="rotate(-14)">
        <path d={`M${-r} ${r * 0.35}Q${-r * 0.9} ${-r * 0.75} 0 ${-r * 0.7}Q${r * 0.9} ${-r * 0.75} ${r} ${r * 0.35}Q0 ${r * 0.72} ${-r} ${r * 0.35}`} fill="#c97a26" />
        <path d={`M${-r * 0.92} ${r * 0.27}Q${-r * 0.8} ${-r * 0.65} 0 ${-r * 0.61}Q${r * 0.8} ${-r * 0.65} ${r * 0.92} ${r * 0.27}Q0 ${r * 0.6} ${-r * 0.92} ${r * 0.27}`} fill="#eeb04e" />
        {[0.2, 0.42, 0.64].map((k) => <path key={k} d={`M${-r * k} ${r * 0.2}Q0 ${-r * k} ${r * k} ${r * 0.2}`} fill="none" stroke="#bd6c1c" strokeWidth="2" opacity="0.55" />)}
      </g>
    );
  if (kind === 'samosa')
    return [[-0.36, -0.2, -20], [0.4, -0.1, 28], [0, 0.42, 4]].map(([x, y, a], i) => (
      <g key={i} transform={`translate(${f(x * r)} ${f(y * r)}) rotate(${a})`}>
        <path d={`M0 ${-r * 0.5}Q${r * 0.12} ${-r * 0.48} ${r * 0.46} ${r * 0.24}Q0 ${r * 0.5} ${-r * 0.46} ${r * 0.24}Q${-r * 0.12} ${-r * 0.48} 0 ${-r * 0.5}`} fill="#c67a27" />
        <path d={`M0 ${-r * 0.42}L${r * 0.36} ${r * 0.2}Q0 ${r * 0.36} ${-r * 0.36} ${r * 0.2}Z`} fill="#e7a647" />
        <path d={`M0 ${-r * 0.4}L${r * 0.05} ${r * 0.26}`} stroke="#b56a1e" strokeWidth="2" />
      </g>
    ));
  return ( // poha
    <>
      <circle r={r * 0.96} fill="#e0aa25" />
      {scatter(rand, 120, r * 0.9).map(([x, y, a, t], i) => (
        <ellipse key={i} cx={f(x)} cy={f(y)} rx="4.2" ry="2.3" transform={`rotate(${f(a)} ${f(x)} ${f(y)})`} fill={t > 0.93 ? '#3d9147' : t > 0.88 ? '#b8431f' : t > 0.45 ? '#ffd75e' : '#f3c032'} />
      ))}
    </>
  );
}

function Bowl({ kind, rand, r, id }) {
  if (LARGE.has(kind)) return <Mound kind={kind} rand={rand} r={r * 0.86} />;
  if (kind === 'fruit')
    return (
      <g transform="rotate(-24)">
        {[0, 1].map((i) => (
          <path key={i} transform={`translate(0 ${i * r * 0.4 - r * 0.12}) rotate(${i * 9})`} d={`M${-r * 0.85} ${-r * 0.32}Q0 ${r * 0.72} ${r * 0.85} ${-r * 0.32}L${r * 0.74} ${-r * 0.5}Q0 ${r * 0.18} ${-r * 0.74} ${-r * 0.48}Z`} fill={i ? '#f6cb35' : '#fcdc5c'} stroke="#c79512" strokeWidth="1.5" strokeLinejoin="round" />
        ))}
      </g>
    );
  const [a, b] = GRAVY[kind];
  return (
    <>
      <defs><radialGradient id={id} cx="0.38" cy="0.34"><stop stopColor={a} /><stop offset="1" stopColor={b} /></radialGradient></defs>
      <circle r={r * 0.84} fill={`url(#${id})`} />
      {kind === 'dal' && <>{scatter(rand, 16, r * 0.66).map(([x, y, , t], i) => <circle key={i} cx={f(x)} cy={f(y)} r={f(1 + t * 1.6)} fill="#ffda74" opacity="0.8" />)}<path d={`M${-r * 0.3} ${r * 0.1}q${r * 0.2} ${-r * 0.3} ${r * 0.5} ${-r * 0.1}`} stroke="#b62a17" strokeWidth="3" strokeLinecap="round" fill="none" /></>}
      {kind === 'beans' && scatter(rand, 12, r * 0.6).map(([x, y, t], i) => <ellipse key={i} cx={f(x)} cy={f(y)} rx={r * 0.15} ry={r * 0.095} transform={`rotate(${f(t)} ${f(x)} ${f(y)})`} fill={i % 2 ? '#c05a3a' : '#7b2415'} />)}
      {kind === 'paneer' && scatter(rand, 7, r * 0.52).map(([x, y, t], i) => <rect key={i} x={f(x - r * 0.15)} y={f(y - r * 0.13)} width={f(r * 0.3)} height={f(r * 0.25)} rx="2.5" transform={`rotate(${f(t)} ${f(x)} ${f(y)})`} fill="#fff4dc" stroke="#eac58d" strokeWidth="1" />)}
      {kind === 'sabzi' && scatter(rand, 13, r * 0.6).map(([x, y, t, u], i) => <rect key={i} x={f(x - r * 0.13)} y={f(y - r * 0.11)} width={f(r * 0.26)} height={f(r * 0.22)} rx={f(r * 0.08)} transform={`rotate(${f(t)} ${f(x)} ${f(y)})`} fill={u > 0.72 ? '#6fa044' : u > 0.35 ? '#fbd976' : '#f7ecc9'} />)}
      {kind === 'sweet' && [[-0.28, -0.12], [0.3, -0.06], [0.02, 0.36]].map(([x, y], i) => <g key={i}><circle cx={x * r} cy={y * r} r={r * 0.28} fill="#6b2c0d" /><circle cx={x * r - r * 0.07} cy={y * r - r * 0.09} r={r * 0.1} fill="#b8683a" opacity="0.8" /></g>)}
      {kind === 'curd' && [['#e5533d', -0.32, 0.18], ['#7fb651', 0.3, 0.24], ['#e5533d', 0.12, -0.34]].map(([c, x, y], i) => <g key={i}><circle cx={x * r} cy={y * r} r={r * 0.22} fill={c} /><circle cx={x * r} cy={y * r} r={r * 0.15} fill="#fff" opacity="0.42" /></g>)}
      {kind === 'chai' && <circle cx={-r * 0.2} cy={-r * 0.2} r={r * 0.3} fill="#e3b583" opacity="0.55" />}
      {['dal', 'beans', 'paneer', 'sabzi', 'curd'].includes(kind) && <Herbs rand={rand} r={r} />}
      <path d={`M${-r * 0.62} ${-r * 0.16}A${r * 0.64} ${r * 0.64} 0 0 1 ${-r * 0.14} ${-r * 0.62}`} stroke="#fff" strokeWidth={r * 0.07} strokeLinecap="round" fill="none" opacity="0.5" />
    </>
  );
}

const ARCS = { 1: [-90], 2: [-132, -48], 3: [-152, -90, -28], 4: [-166, -115, -65, -14], 5: [-180, -135, -90, -45, 0] };
const SIZES = { 1: 50, 2: 48, 3: 43, 4: 37, 5: 32 };

export default function Thali({ items, empty = false, className = '', label }) {
  const uid = useId().replace(/:/g, '');
  const dishes = useMemo(() => {
    const list = items.slice(0, 6).map((name) => ({ name, kind: kindOf(name) }));
    const at = Math.max(0, list.findIndex((d) => LARGE.has(d.kind)));
    return { main: list[at], sides: list.filter((_, i) => i !== at) };
  }, [items.join('|')]);
  const n = dishes.sides.length;
  const r = SIZES[n] || 0;

  return (
    <svg viewBox="0 0 320 320" className={`thali ${className}`} data-empty={empty} role="img" aria-label={label || (empty ? 'An empty steel plate' : `A thali with ${items.join(', ')}`)}>
      <defs>
        <linearGradient id={`${uid}rim`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff" /><stop offset=".22" stopColor="#c3c9d4" /><stop offset=".42" stopColor="#fafbfc" /><stop offset=".62" stopColor="#aab2c0" /><stop offset=".8" stopColor="#eef0f4" /><stop offset="1" stopColor="#9aa3b2" />
        </linearGradient>
        <linearGradient id={`${uid}well`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#c6ccd6" /><stop offset=".5" stopColor="#e9ecf0" /><stop offset="1" stopColor="#f9fafb" /></linearGradient>
        <linearGradient id={`${uid}cup`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff" /><stop offset=".5" stopColor="#b4bbc8" /><stop offset="1" stopColor="#f2f4f7" /></linearGradient>
      </defs>
      <ellipse cx="164" cy="169" rx="150" ry="149" fill="#2a0f31" opacity="0.16" />
      <circle cx="160" cy="160" r="152" fill={`url(#${uid}rim)`} />
      <circle cx="160" cy="160" r="152" fill="none" stroke="#8c95a5" strokeOpacity=".5" />
      <circle cx="160" cy="160" r="138" fill={`url(#${uid}well)`} />
      <circle cx="160" cy="160" r="138" fill="none" stroke="#8c95a5" strokeOpacity=".35" />
      {dishes.main && (
        <g transform={n ? 'translate(160 210)' : 'translate(160 160)'}>
          <g className="thali-food"><Mound kind={LARGE.has(dishes.main.kind) ? dishes.main.kind : 'rice'} rand={rng(dishes.main.name)} r={n ? (n > 3 ? 68 : 80) : 92} /></g>
        </g>
      )}
      {dishes.sides.map((d, i) => {
        const a = (ARCS[n][i] * Math.PI) / 180;
        return (
          <g key={d.name + i} transform={`translate(${f(160 + Math.cos(a) * (n === 5 ? 100 : 91))} ${f(163 + Math.sin(a) * (n === 5 ? 100 : 91))})`}>
            <circle r={r + 1} cx="2" cy="4" fill="#2a0f31" opacity=".18" />
            <circle r={r} fill={`url(#${uid}cup)`} />
            <circle r={r * 0.9} fill="#a5adbb" />
            <circle r={r * 0.87} cx="1" cy="1.5" fill="#dfe3e9" />
            <g className="thali-food" style={{ transitionDelay: `${i * 45}ms` }}><Bowl kind={d.kind} rand={rng(d.name)} r={r} id={`${uid}g${i}`} /></g>
          </g>
        );
      })}
    </svg>
  );
}

export function Tiffin({ items, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const tiers = items.slice(0, 4);
  const h = 200 / tiers.length;
  return (
    <svg viewBox="0 0 320 320" className={className} role="img" aria-label={`A packed tiffin with ${items.join(', ')}`}>
      <defs><linearGradient id={uid}><stop stopColor="#9ba4b3" /><stop offset=".16" stopColor="#fbfcfd" /><stop offset=".38" stopColor="#c7cdd7" /><stop offset=".7" stopColor="#f0f2f5" /><stop offset="1" stopColor="#8f98a8" /></linearGradient></defs>
      <ellipse cx="160" cy="294" rx="112" ry="12" fill="#2a0f31" opacity=".16" />
      <path d="M74 286V72Q74 22 160 22T246 72V286" fill="none" stroke="#7d8697" strokeWidth="9" />
      <path d="M74 286V72Q74 22 160 22T246 72V286" fill="none" stroke="#d9dde4" strokeWidth="3.5" />
      <rect x="134" y="12" width="52" height="20" rx="10" fill="#2b62df" />
      <path d="M86 84Q86 58 160 58T234 84Z" fill={`url(#${uid})`} stroke="#8b94a4" />
      {tiers.map((name, i) => (
        <g key={name} transform={`translate(0 ${84 + i * h})`}>
          <rect x="84" width="152" height={h - 3} rx="9" fill={`url(#${uid})`} stroke="#8b94a4" strokeOpacity=".7" />
          <rect x="84" y={h * 0.3} width="152" height={h * 0.34} fill={swatch(name)} />
          <rect x="84" y={h * 0.3} width="152" height={h * 0.34} fill={`url(#${uid})`} opacity=".28" />
        </g>
      ))}
      <rect x="66" y="150" width="16" height="46" rx="5" fill="#b3bac7" stroke="#7d8697" /><rect x="238" y="150" width="16" height="46" rx="5" fill="#b3bac7" stroke="#7d8697" />
    </svg>
  );
}
