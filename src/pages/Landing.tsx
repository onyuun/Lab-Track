import { Link } from 'react-router-dom'
import Backdrop from '../components/Backdrop'
import { FlaskLogo, Wordmark } from '../components/Icons'

const STEPS = [
  { n: 1, title: 'Request', text: 'The group leader picks the materials for the experiment on their phone.' },
  { n: 2, title: 'Approve', text: 'The NAS on duty checks the stock and approves it in one tap.' },
  { n: 3, title: 'Hand out', text: 'The NAS scans the group’s QR code, keeps the leader’s ID and hands out the items.' },
  { n: 4, title: 'Return & check', text: 'Items come back, the NAS checks them, and the ID goes back to the leader.' },
]

const ROLES = [
  { who: 'Students', tone: 'bg-sky-100 text-sky-700', points: ['Join a class with a code', 'Request materials as a group', 'Report broken items right away', 'See grades and attendance'] },
  { who: 'Teachers', tone: 'bg-indigo-100 text-indigo-700', points: ['Post experiments and manuals', 'Make groups and pick leaders', 'Take attendance on a calendar', 'Grade in one table, export to Excel'] },
  { who: 'NAS', tone: 'bg-cyan-100 text-cyan-700', points: ['One desk for every request', 'Scan a QR code to open a request', 'Live stock while approving', 'Return reminders when items are late'] },
  { who: 'Admin', tone: 'bg-violet-100 text-violet-700', points: ['Stock for each lab', 'Low-stock alerts', 'Review damage reports', 'Send charges to accounting'] },
]

// Public home page, shown before signing in.
export default function Landing() {
  return (
    <div className="relative isolate min-h-full overflow-x-hidden">
      <Backdrop strong />

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link to="/" className="flex items-center gap-2">
          <FlaskLogo className="h-10 w-10" />
          <Wordmark className="text-2xl" />
        </Link>
        <div className="flex items-center gap-2">
          <Link to="/sign-in" className="rounded-full px-5 py-2 font-semibold text-slate-600 hover:bg-white/70 dark:text-slate-200 dark:hover:bg-card-dark">
            Sign in
          </Link>
          <Link to="/sign-up" className="hidden rounded-full bg-brand px-5 py-2 font-semibold text-white shadow-lg shadow-blue-200 hover:bg-brand-dark sm:inline-block dark:shadow-none">
            Create account
          </Link>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-8 pb-20 md:grid-cols-2 md:pt-16">
        <div className="animate-rise">
          <p className="mb-4 inline-block rounded-full bg-white/80 px-4 py-1 text-sm font-semibold text-brand shadow-sm dark:bg-card-dark">For CIT engineering labs</p>
          <h1 className="font-display text-4xl leading-tight font-bold text-slate-800 md:text-5xl dark:text-white">
            Borrow lab materials <span className="text-brand">without the paper slips.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-slate-600 dark:text-slate-300">
            LabTrack connects students, teachers and the lab desk: requests, stock, returns, attendance and grades in one place.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/sign-up" className="rounded-full bg-brand px-7 py-3 font-semibold text-white shadow-lg shadow-blue-200 transition hover:-translate-y-0.5 hover:bg-brand-dark dark:shadow-none">
              Get started
            </Link>
            <Link to="/sign-in" className="rounded-full border-2 border-brand bg-white/70 px-7 py-3 font-semibold text-brand transition hover:-translate-y-0.5 dark:bg-transparent">
              I have an account
            </Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">Sign in with your @cit.edu email.</p>
        </div>

        {/* A sample request card, floating */}
        <div className="relative mx-auto w-full max-w-sm animate-rise [animation-delay:120ms]">
          <div className="animate-bob rounded-3xl bg-white p-6 shadow-2xl shadow-blue-200/60 dark:bg-card-dark dark:shadow-none">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-display font-semibold text-slate-800 dark:text-white">Exp 3: Logic Gates</p>
                <p className="text-sm text-slate-500">Group 2 · CPE361 H2</p>
              </div>
              <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700">With group</span>
            </div>
            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {[1, 1, 1, 0].map((on, i) => (
                <span key={i} className={`h-1.5 rounded-full ${on ? 'bg-brand' : 'bg-slate-200 dark:bg-slate-600'}`} />
              ))}
            </div>
            <ul className="mt-5 space-y-2 text-sm">
              {[
                ['Digital Trainer', 'DT-03', 1],
                ['7408 IC', '', 4],
                ['Jumper wires', '', 20],
              ].map(([n, t, q]) => (
                <li key={n as string} className="flex justify-between">
                  <span>
                    {n} {t && <span className="text-slate-400">({t})</span>}
                  </span>
                  <span className="font-semibold text-slate-500">× {q}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex items-center gap-3 rounded-2xl bg-brand-soft p-3 dark:bg-slate-700">
              <div className="grid h-12 w-12 shrink-0 grid-cols-4 gap-0.5 rounded-md bg-white p-1">
                {Array.from({ length: 16 }, (_, i) => (
                  <span key={i} className={[0, 2, 3, 5, 6, 9, 10, 12, 15].includes(i) ? 'bg-slate-800' : ''} />
                ))}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-200">
                Show this at the lab desk · <b className="tracking-widest">7F3A21</b>
              </p>
            </div>
          </div>
          <div className="absolute -top-4 -right-4 animate-bob rounded-2xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-lg [animation-delay:1.5s] dark:bg-card-dark dark:text-slate-200">
            ✓ Approved by NAS
          </div>
          <div className="absolute -bottom-5 -left-6 animate-bob rounded-2xl bg-white px-4 py-2 text-sm font-semibold text-flag shadow-lg [animation-delay:3s] dark:bg-card-dark">
            Return by 4:00 PM
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <h2 className="mb-8 text-center font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">How a lab day works</h2>
        <ol className="grid gap-4 md:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="lift rounded-2xl bg-white/85 p-6 shadow-sm backdrop-blur dark:bg-card-dark/90">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-soft font-display font-bold text-brand dark:bg-slate-700">{s.n}</span>
              <p className="mt-4 font-display font-semibold text-slate-800 dark:text-white">{s.title}</p>
              <p className="mt-1 text-sm text-slate-500">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <h2 className="mb-8 text-center font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">Made for everyone in the lab</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => (
            <div key={r.who} className="lift rounded-2xl bg-white/85 p-6 shadow-sm backdrop-blur dark:bg-card-dark/90">
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${r.tone}`}>{r.who}</span>
              <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                {r.points.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="text-brand">✓</span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 pb-16">
        <div className="rounded-3xl bg-gradient-to-br from-brand-pastel to-brand p-10 text-center text-white shadow-xl shadow-blue-200 dark:shadow-none">
          <h2 className="font-display text-2xl font-bold md:text-3xl">Ready for your next lab?</h2>
          <p className="mt-2 text-white/90">Sign up with your school email. Your teacher gives you the class code.</p>
          <Link to="/sign-up" className="mt-6 inline-block rounded-full bg-white px-8 py-3 font-semibold text-brand transition hover:-translate-y-0.5">
            Create account
          </Link>
        </div>
      </section>

      <footer className="pb-10 text-center text-sm text-slate-400">LabTrack · Cebu Institute of Technology – University · School project</footer>
    </div>
  )
}
