import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Brain,
  ChefHat,
  ClipboardCheck,
  PackageCheck,
  Play,
  ShieldCheck,
  TrendingDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import CinematicIntro, { hasSeenIntro } from '../components/CinematicIntro';

export default function LandingPage() {
  const { user } = useAuth();
  const [showIntro, setShowIntro] = useState(() => !hasSeenIntro());
  const [forceReplay, setForceReplay] = useState(false);

  const homeRoute = user
    ? user.role === 'student'
      ? '/student'
      : user.role === 'kitchen'
      ? '/kitchen'
      : '/dashboard'
    : '/auth';

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {showIntro && (
        <CinematicIntro
          forcePlay={forceReplay}
          onComplete={() => {
            setShowIntro(false);
            setForceReplay(false);
          }}
        />
      )}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">MessWise AI</span>
              <span className="ml-2 hidden rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700 sm:inline-block">
                Smart Hostel Mess Management
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to={homeRoute}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Open Workspace <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/auth"
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Sign In
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Student Register <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="border-b border-slate-100 bg-gradient-to-b from-brand-50/60 to-white py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-semibold text-brand-700">
              Innovation &amp; Design Thinking (IDT) Academic Platform
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Eliminate Hostel Food Waste &amp; Prevent Meal Shortages with AI
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              MessWise AI combines optional student meal declarations, historical consumption patterns,
              coverage-aware nonresponse estimation, and adaptive preparation buffers to guide daily kitchen operations.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                to={homeRoute}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-brand-700"
              >
                {user ? 'Go to Dashboard' : 'Launch Demo Platform'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#how-it-works"
                className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-700 hover:bg-slate-50"
              >
                How It Works
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Built for Real Institutional Mess Operations
            </h2>
            <p className="mt-2 text-slate-600">
              Practical recommendations for mess managers, kitchen staff, and hostel residents.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Brain,
                title: 'Coverage-Aware ML Forecasting',
                desc: 'Never assumes only declaring students will eat. Estimates nonrespondent demand using historical attendance rates and scikit-learn models.',
              },
              {
                icon: TrendingDown,
                title: 'Adaptive Preparation Buffer',
                desc: 'Calculates a dynamic safety buffer based on validation RMSE, participation coverage, and meal variability.',
              },
              {
                icon: ClipboardCheck,
                title: 'Optional Student Declarations',
                desc: 'Students can declare Eating or Skipping and On-site or Takeaway before session cutoffs in seconds.',
              },
              {
                icon: ChefHat,
                title: 'Kitchen Preparation & 3D Twin',
                desc: 'High-contrast kitchen dashboard plus interactive 3D Hostel Mess Digital Twin and IoT telemetry simulator.',
              },
              {
                icon: PackageCheck,
                title: 'Inventory & Daily Indents',
                desc: 'Automatically translates planned meal servings into ingredient requirements, low-stock alerts, and purchase indents.',
              },
              {
                icon: ShieldCheck,
                title: 'Role-Based Security & Privacy',
                desc: 'Strict server-side RBAC, student data isolation, aggregate-only reporting, and audit logging.',
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="border-t border-slate-100 bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
            How MessWise AI Works
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-4">
            {[
              { step: '01', title: 'Optional Declarations', desc: 'Students view published menus and optionally declare Eating/Skipping and On-site/Takeaway.' },
              { step: '02', title: 'AI Demand Forecast', desc: 'ML models blend declarations with historical attendance to estimate total demand even at 48% coverage.' },
              { step: '03', title: 'Kitchen & Indents', desc: 'Managers approve preparation plans; kitchen staff and daily indents receive exact serving & ingredient counts.' },
              { step: '04', title: 'Outcome Feedback Loop', desc: 'Actual served, surplus, and shortage records feed back into future model retraining.' },
            ].map((s) => (
              <div key={s.step} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="text-xs font-bold uppercase tracking-wider text-brand-600">Step {s.step}</div>
                <h3 className="mt-2 text-base font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-sm text-slate-500">
        <span>MessWise AI — Innovation &amp; Design Thinking (IDT) Academic Project Prototype</span>
        <button
          type="button"
          onClick={() => {
            setForceReplay(true);
            setShowIntro(true);
          }}
          className="ml-4 inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <Play className="h-3 w-3" /> Replay Intro
        </button>
      </footer>
    </div>
  );
}
