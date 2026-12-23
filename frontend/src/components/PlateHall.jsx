import { memo, useMemo } from 'react';

/* One plate per student. For big hostels each plate stands for several. */

const Plate = memo(({ s, d }) => <span className="plate" data-s={s} style={{ '--d': `${d}ms` }} />);

// Fixed shuffle, so a plate keeps its seat as the numbers change.
function seatOrder(n) {
  const a = Array.from({ length: n }, (_, i) => i);
  let h = 12;
  for (let i = n - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) & 0x7fffffff;
    const j = h % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function plateScale(total) {
  return Math.max(1, Math.ceil(total / 160));
}

export default function PlateHall({ total, replied, silent, spare = 0, className = '', style }) {
  const scale = plateScale(total);
  const n = Math.ceil(total / scale);
  const order = useMemo(() => seatOrder(n), [n]);
  const yes = Math.round(replied / scale);
  const guess = Math.round(silent / scale);
  const extra = Math.round(spare / scale);
  const seats = new Array(n).fill('empty');
  // Replied fill from one end of the shuffle, predicted from the other.
  for (let i = 0; i < yes && i < n; i++) seats[order[i]] = 'replied';
  for (let i = 0, left = guess; left > 0 && i < n; i++) {
    const k = order[n - 1 - i];
    if (seats[k] === 'empty') { seats[k] = 'silent'; left--; }
  }
  for (let i = 0, left = extra; left > 0 && i < n; i++) {
    if (seats[order[i]] === 'empty') { seats[order[i]] = 'spare'; left--; }
  }
  return (
    <div role="img" aria-label={`${replied} replied and eating, ${silent} more expected, ${spare} spare, out of ${total} students`} className={`grid ${className}`} style={style}>
      {seats.map((s, i) => <Plate key={i} s={s} d={(i * 37) % 160} />)}
    </div>
  );
}
