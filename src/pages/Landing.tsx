import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Backdrop from '../components/Backdrop'
import ParticleField from '../components/ParticleField'
import ThemeToggle from '../components/ThemeToggle'
import { FlaskLogo, Wordmark } from '../components/Icons'
import Owl from '../components/Owl'
import DepthDeck from '../components/DepthDeck'

// Public home page, shown before signing in. It tells the story of one lab day, stop by stop,
// so a student, a teacher or another school can see how LabTrack works before signing up.

/** A word with a dotted underline. Tap it to read what it means, tap again to fold it away. */
function Term({ word, children }: { word: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="cursor-help font-semibold text-slate-700 underline decoration-brand decoration-dotted decoration-2 underline-offset-4 hover:text-brand dark:text-slate-100"
      >
        {word}
      </button>
      {open && (
        <span className="mx-1 animate-rise rounded-lg bg-brand-soft px-2 py-0.5 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">{children}</span>
      )}
    </>
  )
}

const pill = 'rounded-full px-2.5 py-0.5 text-xs font-semibold'
const mock = 'rounded-3xl bg-white p-5 shadow-2xl shadow-blue-200/60 dark:bg-card-dark dark:shadow-none'

type Stop = { who: string; tone: string; title: string; story: ReactNode; scene: ReactNode }

const STOPS: Stop[] = [
  {
    who: 'Teacher',
    tone: 'bg-amber-100 text-amber-700',
    title: 'Posts the experiment',
    story: (
      <>
        The teacher adds the week’s experiment with its materials list, or imports a whole{' '}
        <Term word="lab manual">a PDF; LabTrack reads the experiments and materials out of it for the teacher to check</Term> at once. Students get a
        notification.
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="text-xs font-semibold text-slate-400">CPE 361 · Experiment 3</p>
        <p className="mt-1 font-display font-semibold text-slate-800 dark:text-white">Universal Gates</p>
        <p className="text-sm text-slate-500">Tue, Dec 9 · 4 materials</p>
        <ul className="mt-4 space-y-2 text-sm">
          {[
            ['Digital Trainer', 1],
            ['7400 IC', 2],
            ['Multitester', 1],
            ['Connectors', 20],
          ].map(([n, q]) => (
            <li key={n} className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-700/60">
              <span>{n}</span>
              <span className="font-semibold text-slate-500">× {q}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm font-semibold text-emerald-600">✓ Imported from the lab manual</p>
      </div>
    ),
  },
  {
    who: 'Group leader',
    tone: 'bg-violet-100 text-violet-700',
    title: 'Requests the materials',
    story: (
      <>
        At the start of the lab, the group leader opens the experiment on their phone and sends one request for the group. Only items the lab actually has can
        be picked, so there’s no guessing at the desk.
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="font-display font-semibold text-slate-800 dark:text-white">Request for Group 2</p>
        <ul className="mt-4 space-y-2 text-sm">
          {[
            ['Digital Trainer', 1],
            ['7400 IC', 2],
            ['Multitester', 1],
          ].map(([n, q]) => (
            <li key={n} className="flex items-center justify-between">
              <span>{n}</span>
              <span className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-700">−</span>
                <b className="w-4 text-center">{q}</b>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-brand dark:bg-slate-700">+</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-400">+ Add an extra item from the lab’s inventory</p>
        <div className="mt-4 rounded-full bg-brand py-2.5 text-center font-semibold text-white">Send request</div>
      </div>
    ),
  },
  {
    who: 'Lab desk',
    tone: 'bg-sky-100 text-sky-700',
    title: 'Approves and hands out',
    story: (
      <>
        The <Term word="NAS">the student assistant on duty at the lab desk</Term> sees the request right away, checks the stock and approves it. The leader
        shows a QR code, leaves their ID, and the group gets the items with a time to return them.
      </>
    ),
    scene: (
      <div className={mock}>
        <div className="flex items-center gap-4">
          <div className="grid h-20 w-20 shrink-0 grid-cols-5 gap-0.5 rounded-xl border-4 border-brand bg-white p-1.5">
            {Array.from({ length: 25 }, (_, i) => (
              <span key={i} className={[0, 1, 3, 5, 6, 8, 12, 14, 16, 18, 19, 20, 22, 24].includes(i) ? 'bg-slate-800' : ''} />
            ))}
          </div>
          <div>
            <p className="font-display font-semibold text-slate-800 dark:text-white">Code 7F3A21</p>
            <p className="text-sm text-slate-500">Group 2 · CPE361 H2</p>
            <span className={`${pill} mt-1 inline-block bg-emerald-100 text-emerald-700`}>Approved</span>
          </div>
        </div>
        <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-700/60">
          ID held: <b>24-1234-567</b>
          <br />
          Return by <b className="text-flag">4:00 PM</b>
        </div>
        <div className="mt-4 rounded-full bg-brand py-2.5 text-center font-semibold text-white">Release items</div>
      </div>
    ),
  },
  {
    who: 'Group',
    tone: 'bg-violet-100 text-violet-700',
    title: 'Works, and reports problems',
    story: (
      <>
        If something is broken when they get it, any group member reports it from their phone. The lab desk replaces it, and the report proves the group wasn’t
        the one who broke it.
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="font-display font-semibold text-slate-800 dark:text-white">Report a problem</p>
        <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-700/60">
          <b>7400 IC</b> · “Gate 2 output stays low, even with both inputs off.”
          <p className="mt-1 text-xs text-slate-400">Reported 1:42 PM by a group member</p>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
          <span className="text-lg">✓</span> Replaced by the lab desk at 1:50 PM
        </div>
      </div>
    ),
  },
  {
    who: 'Lab desk',
    tone: 'bg-sky-100 text-sky-700',
    title: 'Checks the returns',
    story: (
      <>
        When the items come back, the NAS checks each one. Everything fine? The request is cleared and the leader gets their ID back. Something missing or
        damaged gets <Term word="flagged">written down with what happened; the NAS never sets prices</Term>.
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="font-display font-semibold text-slate-800 dark:text-white">Return check · Group 2</p>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex justify-between">
            Digital Trainer <span className="text-emerald-600">✓ OK</span>
          </li>
          <li className="flex justify-between">
            7400 IC × 2 <span className="text-emerald-600">✓ OK</span>
          </li>
          <li className="flex justify-between">
            Multitester <span className="font-semibold text-flag">⚠ Cracked screen</span>
          </li>
        </ul>
        <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-700/60">🪪 ID returned to the leader</div>
      </div>
    ),
  },
  {
    who: 'Admin & teacher',
    tone: 'bg-rose-100 text-rose-700',
    title: 'Settles and grades',
    story: (
      <>
        The admin reviews each flag, sets the amount and sends it to accounting, so charges are fair and on record. The teacher records attendance and grades,
        and can export everything to Excel.
      </>
    ),
    scene: (
      <div className="space-y-3">
        <div className={mock}>
          <p className="text-xs font-semibold text-slate-400">To review</p>
          <div className="mt-1 flex items-center justify-between">
            <p className="font-display font-semibold text-slate-800 dark:text-white">Multitester · cracked</p>
            <b>₱350</b>
          </div>
          <span className={`${pill} mt-2 inline-block bg-brand-soft text-brand`}>Sent to accounting</span>
        </div>
        <div className={mock}>
          <p className="text-xs font-semibold text-slate-400">Gradebook · Experiment 3</p>
          <div className="mt-1 flex items-center justify-between">
            <p className="font-display font-semibold text-slate-800 dark:text-white">Group 2</p>
            <b className="text-emerald-600">95 / 100</b>
          </div>
        </div>
      </div>
    ),
  },
]

/** The lab day as a track of stops: arrows, dots or the ← → keys move along it. */
function Journey() {
  const [at, setAt] = useState(0)
  const go = (i: number) => setAt(Math.min(Math.max(i, 0), STOPS.length - 1))
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const box = ref.current?.getBoundingClientRect()
      if (!box || box.bottom < 0 || box.top > window.innerHeight) return // only while the journey is on screen
      if (e.key === 'ArrowRight') setAt((a) => Math.min(a + 1, STOPS.length - 1))
      if (e.key === 'ArrowLeft') setAt((a) => Math.max(a - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const s = STOPS[at]

  return (
    <section ref={ref} id="lab-day" className="mx-auto max-w-6xl scroll-mt-6 px-6 pb-24">
      <p className="text-center text-sm font-semibold tracking-widest text-brand uppercase">A lab day, in six stops</p>
      <h2 className="mt-2 text-center font-display text-3xl font-bold text-slate-800 md:text-4xl dark:text-white">Follow one request from start to finish</h2>

      {/* The track */}
      <div className="relative mx-auto mt-10 max-w-3xl">
        <div className="absolute top-4 right-4 left-4 h-1 rounded-full bg-white/80 dark:bg-slate-700" />
        <div
          className="absolute top-4 left-4 h-1 rounded-full bg-brand transition-all duration-500"
          style={{ width: `calc(${(at / (STOPS.length - 1)) * 100}% - ${(at / (STOPS.length - 1)) * 2}rem)` }}
        />
        <ol className="relative flex justify-between">
          {STOPS.map((x, i) => (
            <li key={x.title}>
              <button
                onClick={() => go(i)}
                aria-label={`Stop ${i + 1}: ${x.title}`}
                aria-current={i === at ? 'step' : undefined}
                className={`flex h-9 w-9 items-center justify-center rounded-full font-display text-sm font-bold transition ${
                  i === at
                    ? 'scale-110 bg-brand text-white shadow-lg shadow-blue-300 dark:shadow-none'
                    : i < at
                      ? 'bg-brand-pastel text-white'
                      : 'bg-white text-slate-400 dark:bg-slate-700'
                }`}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
      </div>

      {/* The stop */}
      <div className="mt-10 grid items-center gap-10 md:grid-cols-2">
        <div key={at} className="animate-rise">
          <span className={`${pill} ${s.tone}`}>{s.who}</span>
          <h3 className="mt-3 font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">
            {at + 1}. {s.title}
          </h3>
          <p className="mt-3 text-lg leading-relaxed text-slate-600 dark:text-slate-300">{s.story}</p>
          <div className="mt-6 flex items-center gap-3">
            <button onClick={() => go(at - 1)} disabled={at === 0} className="btn-soft px-5 py-2 text-base whitespace-nowrap" aria-label="Previous stop">
              ← Back
            </button>
            {at < STOPS.length - 1 ? (
              <button onClick={() => go(at + 1)} className="rounded-full bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark">
                <span className="sm:hidden">Next →</span>
                <span className="hidden sm:inline">Next: {STOPS[at + 1].title.toLowerCase()} →</span>
              </button>
            ) : (
              <button onClick={() => go(0)} className="rounded-full bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark">
                ↺ Start over
              </button>
            )}
          </div>
          <p className="mt-3 hidden text-xs text-slate-400 md:block">Tip: use the ← → keys. Tap the dotted words to learn more.</p>
        </div>
        <div className="mx-auto w-full max-w-sm">
          <DepthDeck
            cards={STOPS.map((x) => x.scene)}
            at={at}
            onNext={() => setAt((a) => (a + 1) % STOPS.length)}
            label={(i) => `Stop ${i + 1}: ${STOPS[i].title}. Tap for the next stop.`}
          />
          <p className="mt-3 text-center text-xs text-slate-400">Tap the card for the next stop</p>
        </div>
      </div>
    </section>
  )
}

const BEFORE = [
  'Paper slips get lost, wet or unreadable',
  'Nobody knows what’s in stock until they check the shelf',
  'Broken items: who had it last? Hard to prove',
  'Charges worked out by hand, weeks later',
]
const AFTER = [
  'Every request is on record, with who, what and when',
  'Live stock per lab: in, out, reserved and lost',
  'Problem reports with times protect honest groups',
  'Admin reviews each charge before it goes to accounting',
]

const WHY = [
  ['📱', 'Works on any phone', 'A website, nothing to install. Students use the phone they already have.'],
  ['🔔', 'Everyone stays in the loop', 'Notifications when a request is approved, items are due or a new experiment is posted.'],
  ['🧪', 'Any lab, any subject', 'Admins add labs and inventories (Computer Engineering, Chemistry, Physics) without a programmer.'],
  ['📊', 'Records you can hand in', 'Attendance, grades and charges export to Excel.'],
]

const SETUP = [
  ['Your school email', 'Sign-up is limited to your school’s email domain, so only your students and staff get in.'],
  ['Your labs and inventory', 'An admin adds each lab and its items with quantities. Equipment can have asset tags.'],
  ['Your people', 'Everyone signs up the same way; the admin marks who are teachers and lab-desk assistants.'],
]

const TIPS = [
  'Hoot! I’m Tracky. I keep track of every lab item.',
  'Tip: report a broken part right away, so it isn’t charged to your group.',
  'Return items before the due time and your ID comes right back.',
  'Group leaders: one request covers the whole group.',
  'Teachers: import a whole lab manual in one go.',
]

/** Tracky in the hero: watches the pointer; tap him for a hop and a tip. */
function HeroOwl() {
  const [tip, setTip] = useState(-1)
  const [hop, setHop] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setTip(0), 1400) // says hello once the page has settled
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="relative mx-auto mb-4 w-fit">
      {tip >= 0 && (
        <div
          key={tip}
          className="absolute bottom-[92%] left-1/2 w-56 -translate-x-1/2 md:bottom-[88%] md:left-[62%] md:translate-x-0 animate-rise rounded-2xl rounded-bl-sm bg-white px-4 py-2.5 text-left text-sm font-medium text-slate-700 shadow-lg dark:bg-card-dark dark:text-slate-200"
        >
          {TIPS[tip]}
        </div>
      )}
      <button
        type="button"
        aria-label="Tracky the owl. Tap for a tip"
        data-no-motion
        onClick={() => {
          setHop((h) => h + 1)
          setTip((t) => (t + 1) % TIPS.length)
        }}
        className="block cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-brand"
      >
        <span key={hop} className={`block ${hop ? 'owl-hop' : ''}`}>
          <Owl className="h-28 w-28 drop-shadow-xl md:h-36 md:w-36" animated watch />
        </span>
      </button>
    </div>
  )
}

export default function Landing() {
  return (
    <div className="relative isolate min-h-full overflow-x-hidden">
      <Backdrop strong />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2">
          <FlaskLogo className="h-10 w-10" />
          <Wordmark className="text-2xl" />
        </Link>
        <nav className="flex items-center gap-2">
          <a
            href="#lab-day"
            className="hidden rounded-full px-4 py-2 font-semibold text-slate-600 hover:bg-white/70 md:inline-block dark:text-slate-200 dark:hover:bg-card-dark"
          >
            How it works
          </a>
          <a
            href="#schools"
            className="hidden rounded-full px-4 py-2 font-semibold text-slate-600 hover:bg-white/70 md:inline-block dark:text-slate-200 dark:hover:bg-card-dark"
          >
            For schools
          </a>
          <ThemeToggle />
          <Link to="/sign-in" className="rounded-full px-5 py-2 font-semibold text-slate-600 hover:bg-white/70 dark:text-slate-200 dark:hover:bg-card-dark">
            Sign in
          </Link>
        </nav>
      </header>

      {/* Hero, over a globe of particles that moves out of the pointer's way */}
      <div className="relative -mt-24 flex min-h-[92vh] items-center pt-24">
        <ParticleField className="absolute inset-0 -z-10 h-full w-full" />
        <section className="mx-auto max-w-4xl animate-rise px-6 py-16 text-center">
          <HeroOwl />
          <p className="mb-5 inline-block rounded-full bg-white/80 px-4 py-1 text-sm font-semibold text-brand shadow-sm dark:bg-card-dark">
            Lab borrowing & inventory for schools
          </p>
          <h1 className="font-display text-4xl leading-tight font-bold text-slate-800 md:text-6xl dark:text-white">
            The lab slip, <span className="text-brand dark:text-brand-pastel">gone digital.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600 md:text-xl dark:text-slate-300">
            Students request materials from their phones, the lab desk hands them out with a QR code, and every return, problem and charge is on record.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <a
              href="#lab-day"
              className="rounded-full bg-brand px-7 py-3 font-semibold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-0.5 hover:bg-brand-dark dark:shadow-none"
            >
              See how a lab day works ↓
            </a>
            <Link
              to="/sign-up"
              className="rounded-full border-2 border-brand bg-white/70 px-7 py-3 font-semibold text-brand transition hover:-translate-y-0.5 dark:border-brand-pastel dark:bg-transparent dark:text-brand-pastel"
            >
              Create account
            </Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">CIT students and staff: sign up with your @cit.edu email.</p>
        </section>
      </div>

      <Journey />

      {/* Before and after */}
      <section className="mx-auto max-w-5xl px-6 pb-24">
        <h2 className="text-center font-display text-3xl font-bold text-slate-800 md:text-4xl dark:text-white">What changes</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl bg-white/60 p-7 backdrop-blur dark:bg-card-dark/70">
            <p className="font-display font-semibold text-slate-500">With paper slips</p>
            <ul className="mt-4 space-y-3">
              {BEFORE.map((t) => (
                <li key={t} className="flex gap-3 text-slate-500">
                  <span className="text-slate-300">✕</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl bg-white p-7 shadow-xl shadow-blue-200/50 dark:bg-card-dark dark:shadow-none">
            <p className="font-display font-semibold text-brand dark:text-brand-pastel">With LabTrack</p>
            <ul className="mt-4 space-y-3">
              {AFTER.map((t) => (
                <li key={t} className="flex gap-3 text-slate-700 dark:text-slate-200">
                  <span className="text-emerald-500">✓</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Why */}
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WHY.map(([icon, title, text]) => (
            <div key={title} className="lift rounded-2xl bg-white/85 p-6 shadow-sm backdrop-blur dark:bg-card-dark/90">
              <span className="text-2xl">{icon}</span>
              <p className="mt-3 font-display font-semibold text-slate-800 dark:text-white">{title}</p>
              <p className="mt-1 text-sm text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* For schools */}
      <section id="schools" className="mx-auto max-w-5xl scroll-mt-6 px-6 pb-24">
        <div className="rounded-3xl bg-white p-8 shadow-xl shadow-blue-200/50 md:p-12 dark:bg-card-dark dark:shadow-none">
          <p className="text-sm font-semibold tracking-widest text-brand uppercase">For schools</p>
          <h2 className="mt-2 font-display text-3xl font-bold text-slate-800 dark:text-white">Bring LabTrack to your labs</h2>
          <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-300">
            LabTrack started in the Computer Engineering lab at CIT. It runs on free-tier cloud services, so a school can try it without buying anything. Three
            things are needed to start:
          </p>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {SETUP.map(([title, text], i) => (
              <li key={title}>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-soft font-display font-bold text-brand dark:bg-slate-700 dark:text-brand-pastel">
                  {i + 1}
                </span>
                <p className="mt-3 font-display font-semibold text-slate-800 dark:text-white">{title}</p>
                <p className="mt-1 text-sm text-slate-500">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Last call */}
      <section className="mx-auto max-w-4xl px-6 pb-20">
        <div className="rounded-3xl bg-gradient-to-br from-brand-pastel to-brand p-10 text-center text-white shadow-xl shadow-blue-200 dark:shadow-none">
          <h2 className="font-display text-2xl font-bold md:text-3xl">Ready for your next lab?</h2>
          <p className="mt-2 text-white/90">Sign up with your school email. Your teacher gives you the class code.</p>
          <Link to="/sign-up" className="mt-6 inline-block rounded-full bg-white px-8 py-3 font-semibold text-brand transition hover:-translate-y-0.5">
            Create account
          </Link>
        </div>
      </section>
    </div>
  )
}
