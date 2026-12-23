import { useEffect, useState } from 'react';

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

export default function CinematicIntro({ forcePlay = false, onComplete }) {
  const [scene, setScene] = useState(1);
  const [fadingOut, setFadingOut] = useState(false);

  const finishIntro = () => {
    markIntroSeen();
    setFadingOut(true);
    setTimeout(() => {
      if (onComplete) onComplete();
    }, 550);
  };

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced && !forcePlay) {
      markIntroSeen();
      if (onComplete) onComplete();
      return;
    }

    const t1 = setTimeout(() => setScene(2), 1000);
    const t2 = setTimeout(() => setScene(3), 2300);
    const t3 = setTimeout(() => setScene(4), 3600);
    const t4 = setTimeout(() => finishIntro(), 5500);
    const safety = setTimeout(() => {
      markIntroSeen();
      if (onComplete) onComplete();
    }, 6400);

    const onKey = (e) => {
      if (e.key === 'Escape') finishIntro();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(safety);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-label="HM&M Opening Introduction"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#07090C] text-white transition-opacity duration-500 ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle Ambient Spotlight */}
      <div
        className={`pointer-events-none absolute h-[480px] w-[720px] rounded-full bg-emerald-500/10 blur-[120px] transition-all duration-1000 ${
          scene >= 2 ? 'scale-110 opacity-100' : 'scale-75 opacity-20'
        }`}
      />

      {/* Skip Intro Button */}
      <button
        type="button"
        onClick={finishIntro}
        className="absolute right-6 top-6 z-20 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-300 backdrop-blur transition hover:border-emerald-400/50 hover:text-white"
      >
        Skip Intro
      </button>

      {/* Scene 2 & 3: Architectural Hostel Mess + Connected Tech */}
      <div
        className={`relative flex w-full max-w-4xl flex-col items-center px-6 transition-all duration-1000 ${
          scene >= 2 && scene < 4 ? 'scale-100 opacity-100' : scene >= 4 ? 'scale-105 opacity-15' : 'scale-95 opacity-0'
        }`}
      >
        <svg viewBox="0 0 800 320" className="w-full max-w-3xl" aria-hidden="true">
          <defs>
            <linearGradient id="floorGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#161B22" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#0B0E13" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="steelGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="50%" stopColor="#64748B" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
          </defs>

          {/* Architectural Mess Floor Perspective */}
          <polygon points="80,260 720,260 640,120 160,120" fill="url(#floorGrad)" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

          {/* Kitchen & Stainless-Steel Serving Counters */}
          <rect x="200" y="135" width="400" height="24" rx="4" fill="url(#steelGrad)" opacity="0.85" />
          <rect x="220" y="128" width="60" height="8" rx="2" fill="#10B981" opacity="0.55" />
          <rect x="310" y="128" width="60" height="8" rx="2" fill="#06B6D4" opacity="0.45" />
          <rect x="400" y="128" width="60" height="8" rx="2" fill="#F59E0B" opacity="0.45" />
          <rect x="490" y="128" width="60" height="8" rx="2" fill="#10B981" opacity="0.55" />

          {/* Dining Tables */}
          <rect x="170" y="195" width="120" height="28" rx="5" fill="#1E293B" stroke="rgba(255,255,255,0.12)" />
          <rect x="340" y="195" width="120" height="28" rx="5" fill="#1E293B" stroke="rgba(255,255,255,0.12)" />
          <rect x="510" y="195" width="120" height="28" rx="5" fill="#1E293B" stroke="rgba(255,255,255,0.12)" />

          {/* Scene 3: Connected Smart Tech Nodes & Data Lines */}
          <g className={`transition-opacity duration-700 ${scene >= 3 ? 'opacity-100' : 'opacity-0'}`}>
            <path d="M 140 90 L 280 125 L 400 85 L 540 125 L 660 90" fill="none" stroke="#10B981" strokeWidth="1.5" strokeDasharray="4 4" />
            {[
              { x: 140, y: 90, label: 'ATTENDANCE IR' },
              { x: 280, y: 125, label: 'SMART KITCHEN' },
              { x: 400, y: 85, label: 'AI FORECASTING' },
              { x: 540, y: 125, label: 'ESP32 / IoT' },
              { x: 660, y: 90, label: 'WASTE ANALYTICS' },
            ].map((node) => (
              <g key={node.label}>
                <circle cx={node.x} cy={node.y} r="5" fill="#10B981" />
                <circle cx={node.x} cy={node.y} r="10" fill="#10B981" opacity="0.2" />
                <text x={node.x} y={node.y - 14} textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="monospace" letterSpacing="1">
                  {node.label}
                </text>
              </g>
            ))}
          </g>
        </svg>

        <div
          className={`mt-2 text-center font-mono text-[11px] uppercase tracking-[0.28em] text-emerald-400/90 transition-opacity duration-700 ${
            scene === 2 ? 'opacity-100' : scene === 3 ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {scene === 2 ? 'Modern Hostel Dining & Kitchen Architecture' : 'Connected IoT · Attendance · AI Demand Engine'}
        </div>
      </div>

      {/* Scene 4: Branding Reveal */}
      <div
        className={`absolute inset-x-0 flex flex-col items-center justify-center px-6 text-center transition-all duration-1000 ${
          scene >= 4 ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
        }`}
      >
        <div className="text-5xl font-extrabold tracking-tight text-white sm:text-7xl">
          HM&amp;M
        </div>
        <div className="mt-3 text-xs font-semibold uppercase tracking-[0.35em] text-emerald-400 sm:text-sm">
          HOSTEL MESS MANAGEMENT SYSTEM
        </div>
        <div className="mt-5 h-px w-24 bg-white/20" />
        <p className="mt-5 text-xs font-medium tracking-[0.22em] text-slate-300 sm:text-sm">
          SMARTER MEALS. BETTER MANAGEMENT. LESS WASTE.
        </p>
      </div>

      {/* Subtle Progress Bar */}
      <div className="absolute bottom-8 h-0.5 w-40 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full bg-emerald-400 transition-all duration-700 ease-out"
          style={{ width: `${Math.min(100, scene * 25)}%` }}
        />
      </div>
    </div>
  );
}
