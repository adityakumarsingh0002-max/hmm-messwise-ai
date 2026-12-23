import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import CinematicIntro, { hasSeenIntro } from '../components/CinematicIntro';
import Logo from '../components/Logo';
import PlateHall from '../components/PlateHall';
import Thali, { Tiffin } from '../components/Thali';
import { homeFor } from '../lib/format';

/* The same blend the backend uses (backend/app/ml/forecaster.py), with example inputs. */
const HOSTEL = 128, TURNOUT = 0.62, MODEL_SAYS = 79, SAY_YES = 0.78, TYPICAL_ERROR = 7.7;
function plan(replies) {
  const coverage = replies / HOSTEL;
  const eating = Math.round(replies * SAY_YES);
  const blend = eating + (HOSTEL - replies) * TURNOUT;
  const w = Math.min(0.85, Math.max(0.2, coverage));
  const demand = Math.round(w * blend + (1 - w) * MODEL_SAYS);
  const spare = Math.max(2, Math.round(0.65 * TYPICAL_ERROR * (1 + (1 - coverage) * 0.6)));
  return { eating, silent: Math.max(0, demand - eating), spare, cook: demand + spare };
}

const LUNCH = ['Steamed Rice & Jeera Rice', 'Phulka', 'Toor Dal Tadka', 'Paneer Butter Masala', 'Curd & Salad'];

const DAY = [
  ['Evening before', 'The menu goes up', 'The manager publishes tomorrow’s lunch and sets a closing time for replies.'],
  ['By 10 am', 'Students reply, or don’t', 'Eating here, takeaway or skipping. Replies are optional and private.'],
  ['10 am', 'The forecast fills the gaps', 'Past turnout stands in for everyone who stayed quiet. The manager approves one number.'],
  ['11 am', 'The kitchen cooks to it', 'That number becomes kilos of rice, atta and dal, checked against the store.'],
  ['After lunch', 'Leftovers get logged', 'What was served, wasted or short trains the next forecast.'],
];

const DOORS = [
  ['student', 'Student', 'See the menu and tell the kitchen if you’re eating.'],
  ['manager', 'Mess manager', 'Forecast each meal, approve it and track what’s left over.'],
  ['kitchen', 'Kitchen staff', 'Get the number to cook and the ingredients to pull.'],
];

function Hero({ user }) {
  const [replies, setReplies] = useState(61);
  const p = plan(replies);
  return (
    <section className="overflow-hidden bg-turmeric-400">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10">
        <header className="flex items-center justify-between py-5">
          <Link to="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight"><Logo />MessWise</Link>
          <nav className="flex items-center gap-1 sm:gap-2">
            {user ? (
              <Link to={homeFor(user.role)} className="btn-primary">Open my page</Link>
            ) : (
              <>
                <Link to="/auth" className="btn hover:bg-ink/10">Sign in</Link>
                <Link to="/auth?mode=register" className="btn-primary hidden sm:inline-flex">Create account</Link>
              </>
            )}
          </nav>
        </header>

        <div className="grid items-end gap-x-12 gap-y-9 pb-9 pt-8 lg:grid-cols-[1.45fr_1fr] lg:pb-11 lg:pt-14">
          <div>
            <h1 className="display text-[clamp(2.9rem,7.1vw,6.5rem)]">Know how many plates before you light the stove</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed sm:text-xl">
              MessWise asks hostel students if they’re eating, works out who forgot to reply, and gives the kitchen one number to cook.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to={user ? homeFor(user.role) : '/auth'} className="btn-primary min-h-[54px] px-6 text-lg">{user ? 'Open my page' : 'Try the demo'}</Link>
              <a href="#day" className="btn min-h-[54px] bg-ink/10 px-6 text-lg hover:bg-ink/20">See a day at the mess</a>
            </div>
          </div>

          <div className="lg:pb-1">
            <div className="flex items-end gap-4">
              <span className="figure text-[8.5rem] sm:text-[10.5rem]" aria-live="polite">{p.cook}</span>
              <span className="pb-3 text-2xl font-bold leading-tight">plates<br />to cook</span>
            </div>
            <label htmlFor="replies" className="mt-5 block font-semibold">{replies} of {HOSTEL} students have replied</label>
            <input id="replies" type="range" min="0" max={HOSTEL} value={replies} onChange={(e) => setReplies(+e.target.value)} className="range mt-1" style={{ '--p': `${(replies / HOSTEL) * 100}%` }} />
            <ul className="mt-2 space-y-1">
              <li className="flex items-center gap-2.5"><i className="h-3.5 w-3.5 rounded-full bg-replied" /><b>{p.eating}</b> said they’re eating</li>
              <li className="flex items-center gap-2.5"><i className="h-3.5 w-3.5 rounded-full bg-silent" /><b>{p.silent}</b> more will probably turn up</li>
              <li className="flex items-center gap-2.5"><i className="h-3.5 w-3.5 rounded-full bg-spare" /><b>{p.spare}</b> spare, in case the guess is off</li>
            </ul>
          </div>
        </div>
      </div>
      <PlateHall total={HOSTEL} replied={p.eating} silent={p.silent} spare={p.spare} className="-mx-3 -mb-5 grid-cols-[repeat(16,1fr)] gap-[0.7vw] text-[4.8vw] sm:-mx-6 sm:-mb-[2.6vw] md:-mb-[1.35vw] md:grid-cols-[repeat(32,1fr)] md:gap-[0.45vw] md:text-[2.4vw]" />
    </section>
  );
}

function Reply() {
  const [choice, setChoice] = useState('onsite');
  const options = [['onsite', 'Eating here'], ['takeaway', 'Takeaway'], ['skip', 'Skipping']];
  const outcome = { onsite: 'One plate counted for you.', takeaway: 'One tiffin counted for you.', skip: 'Nothing cooked for you, nothing thrown away.' };
  return (
    <section className="bg-white">
      <div className="mx-auto grid max-w-[1360px] items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-10 lg:py-28">
        <div className="mx-auto w-full max-w-[440px]">{choice === 'takeaway' ? <Tiffin items={LUNCH} /> : <Thali items={LUNCH} empty={choice === 'skip'} />}</div>
        <div>
          <h2 className="display text-4xl sm:text-6xl">Eating or not? One tap.</h2>
          <p className="mt-5 max-w-lg text-lg text-ink-soft">Students see the real menu, laid out as a thali, and answer before the kitchen starts. Try it.</p>
          <div role="radiogroup" aria-label="Your lunch" className="mt-7 grid max-w-lg grid-cols-3 gap-2">
            {options.map(([v, label]) => (
              <button key={v} type="button" role="radio" aria-checked={choice === v} onClick={() => setChoice(v)} className={`btn min-h-[58px] px-2 ${choice === v ? 'bg-ink text-white' : 'bg-steel-100 hover:bg-steel-200'}`}>{label}</button>
            ))}
          </div>
          <p className="mt-4 text-lg font-semibold" aria-live="polite">{outcome[choice]}</p>
        </div>
      </div>
    </section>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  const [intro, setIntro] = useState(() => (hasSeenIntro() ? null : 'auto'));

  return (
    <div className="bg-white">
      {intro && <CinematicIntro key={intro} forcePlay={intro === 'replay'} onComplete={() => setIntro(null)} />}
      <Hero user={user} />
      <Reply />

      <section id="day" className="bg-steel-100">
        <div className="mx-auto max-w-[1360px] px-4 py-16 sm:px-6 lg:px-10 lg:py-28">
          <h2 className="display max-w-3xl text-4xl sm:text-6xl">How lunch gets its number</h2>
          <ol className="mt-12 grid gap-y-9 lg:grid-cols-5 lg:gap-x-7">
            {DAY.map(([time, title, text], i) => (
              <li key={title} className="relative pl-14 lg:pl-0 lg:pt-20">
                <span aria-hidden="true" className={`absolute bg-steel-300 ${i < DAY.length - 1 ? 'left-5 top-5 h-[calc(100%+2.25rem)] w-0.5 lg:left-0 lg:top-[26px] lg:h-0.5 lg:w-[calc(100%+1.75rem)]' : ''}`} />
                <span aria-hidden="true" className="plate absolute left-0 top-0 w-10 text-[10px] lg:w-[54px] lg:text-[14px]" data-s={['empty', 'replied', 'silent', 'spare', 'empty'][i]} />
                <div className="relative font-semibold text-ink-soft">{time}</div>
                <h3 className="mt-1 text-2xl font-bold leading-tight tracking-tight">{title}</h3>
                <p className="mt-2 text-ink-soft">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-ink text-white">
        <div className="mx-auto grid max-w-[1360px] items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.25fr] lg:px-10 lg:py-28">
          <div>
            <h2 className="display text-4xl sm:text-6xl">Readable from across the kitchen</h2>
            <p className="mt-5 max-w-lg text-lg text-white/75">Cooks get a big number, a shopping list worked out to the gram, and one button for what happens next.</p>
            <p className="mt-4 max-w-lg text-lg text-white/75">The store is checked too, so running out of paneer is a morning problem and not a lunchtime one.</p>
          </div>
          <div className="rounded-panel bg-white p-6 text-ink sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div><div className="text-2xl font-bold">Lunch</div><div className="figure mt-3 text-[7rem] sm:text-[9rem]">84</div><div className="mt-2 text-lg font-semibold">plates to cook, 5 of them spare</div></div>
              <Thali items={LUNCH} className="w-36 sm:w-52" />
            </div>
            <ul className="mt-6 grid gap-x-8 border-t border-steel-200 pt-4 text-lg sm:grid-cols-2">
              {[['Rice', '10.5 kg'], ['Atta', '8.4 kg'], ['Toor dal', '4.62 kg'], ['Paneer', '3.36 kg']].map(([n, q], i) => (
                <li key={n} className="flex items-center gap-3 py-2">
                  <span className={`grid h-6 w-6 place-items-center rounded-md ${i < 2 ? 'bg-replied text-white' : 'ring-2 ring-inset ring-steel-300'}`}>{i < 2 && <Check className="h-4 w-4" strokeWidth={3.5} />}</span>
                  <span className={i < 2 ? 'text-steel-500 line-through' : ''}>{n}</span><b className="ml-auto">{q}</b>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-steel-100">
        <div className="mx-auto max-w-[1360px] px-4 py-16 sm:px-6 lg:px-10 lg:py-28">
          <div className="grid items-end gap-6 lg:grid-cols-2">
            <h2 className="display text-4xl sm:text-6xl">Rehearse a bad day in 3D</h2>
            <p className="max-w-xl text-lg text-ink-soft">The simulation is a walk-around model of the mess with queue, store, stove and sensors. Send in 45 extra students, or break the store sensor, and see what gives.</p>
          </div>
          <img src={`${import.meta.env.BASE_URL}simulation.jpg`} width="1600" height="800" loading="lazy" alt="3D model of a hostel mess with dining tables, serving counters, kitchen and store" className="mt-10 aspect-[4/3] w-full rounded-panel object-cover sm:aspect-[2/1]" />
        </div>
      </section>

      <section className="bg-turmeric-400">
        <div className="mx-auto max-w-[1360px] px-4 py-16 sm:px-6 lg:px-10 lg:py-28">
          <h2 className="display text-4xl sm:text-6xl">{user ? 'Welcome back' : 'Walk in as anyone'}</h2>
          {user ? (
            <Link to={homeFor(user.role)} className="btn-primary mt-7 min-h-[54px] px-6 text-lg">Open my page</Link>
          ) : (
            <div className="mt-9 border-t-2 border-ink">
              {DOORS.map(([role, title, text]) => (
                <Link key={role} to={`/auth?demo=${role}`} className="group grid items-center gap-x-8 gap-y-1 border-b-2 border-ink py-6 transition-colors hover:bg-turmeric-500 sm:grid-cols-[1fr_1.3fr_auto] sm:px-4">
                  <span className="text-3xl font-bold tracking-tight">{title}</span>
                  <span className="text-lg">{text}</span>
                  <span className="mt-2 font-bold underline decoration-2 underline-offset-4 sm:mt-0">Open demo</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <footer className="bg-ink text-white">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-6 px-4 py-9 sm:px-6 lg:px-10">
          <p className="max-w-2xl text-white/75">HM&amp;M MessWise is an Innovation &amp; Design Thinking project. The demo runs on made-up attendance records, not a real hostel’s.</p>
          <button type="button" onClick={() => setIntro('replay')} className="btn bg-white/10 hover:bg-white/20"><Play className="h-4 w-4" />Replay intro</button>
        </div>
      </footer>
    </div>
  );
}
