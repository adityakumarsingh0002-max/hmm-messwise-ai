import { useEffect, useRef, useState } from 'react';
import Thali from './Thali';

const INTRO_SESSION_KEY = 'hmm_intro_seen';

export function hasSeenIntro() {
  try {
    return sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
  } catch {
    return true;
  }
}

export function markIntroSeen() {
  try {
    sessionStorage.setItem(INTRO_SESSION_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

const MENU = ['Steamed Rice', 'Toor Dal Tadka', 'Paneer Butter Masala', 'Curd & Salad'];

/* A plate lands, gets served, and the name appears. Under three seconds, skippable. */
export default function CinematicIntro({ forcePlay = false, onComplete }) {
  const reduced = !forcePlay && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [scene, setScene] = useState(0);
  const done = useRef(onComplete);
  done.current = onComplete;

  const finish = () => {
    markIntroSeen();
    setScene(3);
    setTimeout(() => done.current?.(), 420);
  };

  useEffect(() => {
    if (reduced) {
      markIntroSeen();
      done.current?.();
      return undefined;
    }
    const timers = [setTimeout(() => setScene(1), 450), setTimeout(() => setScene(2), 1000), setTimeout(finish, 2600)];
    const onKey = (e) => e.key === 'Escape' && finish();
    window.addEventListener('keydown', onKey);
    return () => { timers.forEach(clearTimeout); window.removeEventListener('keydown', onKey); };
  }, []);

  if (reduced) return null;
  return (
    <div role="dialog" aria-label="Opening animation" className={`fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-turmeric-400 transition-[clip-path] duration-[420ms] ease-in ${scene === 3 ? '[clip-path:circle(0%_at_50%_42%)]' : '[clip-path:circle(120%_at_50%_42%)]'}`}>
      <button type="button" onClick={finish} className="btn absolute right-4 top-4 bg-ink/10 hover:bg-ink/20">Skip intro</button>
      <div className="plate-drop w-[min(62vw,340px)]"><Thali items={MENU} empty={scene < 1} /></div>
      <div className={`mt-7 text-center transition-opacity duration-300 ${scene >= 2 ? 'opacity-100' : 'opacity-0'}`}>
        <div className="display text-6xl sm:text-7xl">HM&amp;M</div>
        <div className="mt-2 text-lg font-semibold">Hostel Mess Management</div>
      </div>
    </div>
  );
}
