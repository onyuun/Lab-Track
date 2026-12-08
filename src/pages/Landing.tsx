import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import ThemeToggle from "../components/ThemeToggle";
import { FlaskLogo } from "../components/Icons";
import Owl from "../components/Owl";
import DepthDeck from "../components/DepthDeck";
import {
  Birds,
  Cloud,
  Constellation,
  Moon,
  ShootingStar,
  Stars,
  Sun,
} from "../components/NightSky";

// Public home page, shown before signing in. It opens on a storybook sky (daytime in light mode,
// night in dark mode) with Tracky the owl peeking up through the clouds, then tells the story of one lab day, stop by stop, on lab-notebook
// paper, so a student, a teacher or another school can see how LabTrack works before signing up.

/** A small hand-written note above a section title. */
function Eyebrow({
  children,
  className = "text-center",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`font-hand text-2xl font-bold text-brand md:text-[1.7rem] dark:text-brand-pastel ${className}`}
    >
      {children}
    </p>
  );
}

/** Words with a hand-drawn wavy underline. */
function Squiggle({
  children,
  color = "text-amber-400",
}: {
  children: ReactNode;
  color?: string;
}) {
  return (
    <span className="relative inline-block whitespace-nowrap">
      {children}
      <svg
        aria-hidden
        viewBox="0 0 200 12"
        preserveAspectRatio="none"
        className={`absolute -bottom-2 left-0 h-3 w-full ${color}`}
      >
        <path
          d="M2 8q12-7 24 0t24 0 24 0 24 0 24 0 24 0 24 0 24 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

/** A word with a dotted underline. Tap it to read what it means, tap again to fold it away. */
function Term({ word, children }: { word: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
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
        <span className="mx-1 animate-rise rounded-lg bg-brand-soft px-2 py-0.5 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">
          {children}
        </span>
      )}
    </>
  );
}

const pill = "rounded-full px-2.5 py-0.5 text-xs font-semibold";
const mock =
  "rounded-3xl bg-white p-5 shadow-2xl shadow-blue-200/60 dark:bg-card-dark dark:shadow-none";

type Stop = {
  who: string;
  tone: string;
  title: string;
  story: ReactNode;
  scene: ReactNode;
};

const STOPS: Stop[] = [
  {
    who: "Teacher",
    tone: "bg-amber-100 text-amber-700",
    title: "Posts the experiment",
    story: (
      <>
        The teacher adds the week’s experiment with its materials list, or
        imports a whole{" "}
        <Term word="lab manual">
          a PDF; LabTrack reads the experiments and materials out of it for the
          teacher to check
        </Term>{" "}
        at once. Students get a notification.
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="text-xs font-semibold text-slate-400">
          CPE 361 · Experiment 3
        </p>
        <p className="mt-1 font-display font-semibold text-slate-800 dark:text-white">
          Universal Gates
        </p>
        <p className="text-sm text-slate-500">Tue, Dec 9 · 4 materials</p>
        <ul className="mt-4 space-y-2 text-sm">
          {[
            ["Digital Trainer", 1],
            ["7400 IC", 2],
            ["Multitester", 1],
            ["Connectors", 20],
          ].map(([n, q]) => (
            <li
              key={n}
              className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-700/60"
            >
              <span>{n}</span>
              <span className="font-semibold text-slate-500">× {q}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm font-semibold text-emerald-600">
          ✓ Imported from the lab manual
        </p>
      </div>
    ),
  },
  {
    who: "Group leader",
    tone: "bg-violet-100 text-violet-700",
    title: "Requests the materials",
    story: (
      <>
        At the start of the lab, the group leader opens the experiment on their
        phone and sends one request for the group. Only items the lab actually
        has can be picked, so there’s no guessing at the desk.
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="font-display font-semibold text-slate-800 dark:text-white">
          Request for Group 2
        </p>
        <ul className="mt-4 space-y-2 text-sm">
          {[
            ["Digital Trainer", 1],
            ["7400 IC", 2],
            ["Multitester", 1],
          ].map(([n, q]) => (
            <li key={n} className="flex items-center justify-between">
              <span>{n}</span>
              <span className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-700">
                  −
                </span>
                <b className="w-4 text-center">{q}</b>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-brand dark:bg-slate-700">
                  +
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-400">
          + Add an extra item from the lab’s inventory
        </p>
        <div className="mt-4 rounded-full bg-brand py-2.5 text-center font-semibold text-white">
          Send request
        </div>
      </div>
    ),
  },
  {
    who: "Lab desk",
    tone: "bg-sky-100 text-sky-700",
    title: "Approves and hands out",
    story: (
      <>
        The{" "}
        <Term word="NAS">the student assistant on duty at the lab desk</Term>{" "}
        sees the request right away, checks the stock and approves it. The
        leader shows a QR code, leaves their ID, and the group gets the items
        with a time to return them.
      </>
    ),
    scene: (
      <div className={mock}>
        <div className="flex items-center gap-4">
          <div className="grid h-20 w-20 shrink-0 grid-cols-5 gap-0.5 rounded-xl border-4 border-brand bg-white p-1.5">
            {Array.from({ length: 25 }, (_, i) => (
              <span
                key={i}
                className={
                  [0, 1, 3, 5, 6, 8, 12, 14, 16, 18, 19, 20, 22, 24].includes(i)
                    ? "bg-slate-800"
                    : ""
                }
              />
            ))}
          </div>
          <div>
            <p className="font-display font-semibold text-slate-800 dark:text-white">
              Code 7F3A21
            </p>
            <p className="text-sm text-slate-500">Group 2 · CPE361 H2</p>
            <span
              className={`${pill} mt-1 inline-block bg-emerald-100 text-emerald-700`}
            >
              Approved
            </span>
          </div>
        </div>
        <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-700/60">
          ID held: <b>24-1234-567</b>
          <br />
          Return by <b className="text-flag">4:00 PM</b>
        </div>
        <div className="mt-4 rounded-full bg-brand py-2.5 text-center font-semibold text-white">
          Release items
        </div>
      </div>
    ),
  },
  {
    who: "Group",
    tone: "bg-violet-100 text-violet-700",
    title: "Works, and reports problems",
    story: (
      <>
        If something is broken when they get it, any group member reports it
        from their phone. The lab desk replaces it, and the report proves the
        group wasn’t the one who broke it.
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="font-display font-semibold text-slate-800 dark:text-white">
          Report a problem
        </p>
        <div className="mt-3 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-700/60">
          <b>7400 IC</b> · “Gate 2 output stays low, even with both inputs off.”
          <p className="mt-1 text-xs text-slate-400">
            Reported 1:42 PM by a group member
          </p>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
          <span className="text-lg">✓</span> Replaced by the lab desk at 1:50 PM
        </div>
      </div>
    ),
  },
  {
    who: "Lab desk",
    tone: "bg-sky-100 text-sky-700",
    title: "Checks the returns",
    story: (
      <>
        When the items come back, the NAS checks each one. Everything fine? The
        request is cleared and the leader gets their ID back. Something missing
        or damaged gets{" "}
        <Term word="flagged">
          written down with what happened; the NAS never sets prices
        </Term>
        .
      </>
    ),
    scene: (
      <div className={mock}>
        <p className="font-display font-semibold text-slate-800 dark:text-white">
          Return check · Group 2
        </p>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex justify-between">
            Digital Trainer <span className="text-emerald-600">✓ OK</span>
          </li>
          <li className="flex justify-between">
            7400 IC × 2 <span className="text-emerald-600">✓ OK</span>
          </li>
          <li className="flex justify-between">
            Multitester{" "}
            <span className="font-semibold text-flag">⚠ Cracked screen</span>
          </li>
        </ul>
        <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm dark:bg-slate-700/60">
          🪪 ID returned to the leader
        </div>
      </div>
    ),
  },
  {
    who: "Admin & teacher",
    tone: "bg-rose-100 text-rose-700",
    title: "Settles and grades",
    story: (
      <>
        The admin reviews each flag, sets the amount and sends it to accounting,
        so charges are fair and on record. The teacher records attendance and
        grades, and can export everything to Excel.
      </>
    ),
    scene: (
      <div className="space-y-3">
        <div className={mock}>
          <p className="text-xs font-semibold text-slate-400">To review</p>
          <div className="mt-1 flex items-center justify-between">
            <p className="font-display font-semibold text-slate-800 dark:text-white">
              Multitester · cracked
            </p>
            <b>₱350</b>
          </div>
          <span
            className={`${pill} mt-2 inline-block bg-brand-soft text-brand`}
          >
            Sent to accounting
          </span>
        </div>
        <div className={mock}>
          <p className="text-xs font-semibold text-slate-400">
            Gradebook · Experiment 3
          </p>
          <div className="mt-1 flex items-center justify-between">
            <p className="font-display font-semibold text-slate-800 dark:text-white">
              Group 2
            </p>
            <b className="text-emerald-600">95 / 100</b>
          </div>
        </div>
      </div>
    ),
  },
];

/** The lab day as a track of stops: arrows, dots or the ← → keys move along it. */
function Journey() {
  const [at, setAt] = useState(0);
  const go = (i: number) => setAt(Math.min(Math.max(i, 0), STOPS.length - 1));
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const box = ref.current?.getBoundingClientRect();
      if (!box || box.bottom < 0 || box.top > window.innerHeight) return; // only while the journey is on screen
      if (e.key === "ArrowRight")
        setAt((a) => Math.min(a + 1, STOPS.length - 1));
      if (e.key === "ArrowLeft") setAt((a) => Math.max(a - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const s = STOPS[at];

  return (
    <section
      ref={ref}
      id="lab-day"
      className="mx-auto max-w-6xl scroll-mt-6 px-6 pb-24"
    >
      <Eyebrow>a lab day, in six little stops</Eyebrow>
      <h2 className="mt-1 text-center font-display text-3xl font-extrabold tracking-tight text-slate-800 md:text-4xl dark:text-white">
        Follow one request from <Squiggle>start to finish</Squiggle>
      </h2>

      {/* The track */}
      <div className="relative mx-auto mt-10 max-w-3xl">
        <div className="absolute top-4 right-4 left-4 border-t-[3px] border-dashed border-brand-pastel dark:border-slate-600" />
        <div
          className="absolute top-4 left-4 h-1 rounded-full bg-brand transition-all duration-500"
          style={{
            width: `calc(${(at / (STOPS.length - 1)) * 100}% - ${(at / (STOPS.length - 1)) * 2}rem)`,
          }}
        />
        <ol className="relative flex justify-between">
          {STOPS.map((x, i) => (
            <li key={x.title}>
              <button
                onClick={() => go(i)}
                aria-label={`Stop ${i + 1}: ${x.title}`}
                aria-current={i === at ? "step" : undefined}
                className={`flex h-9 w-9 items-center justify-center rounded-full font-display text-sm font-bold transition ${
                  i === at
                    ? "scale-110 bg-brand text-white shadow-lg shadow-blue-300 dark:shadow-none"
                    : i < at
                      ? "bg-brand-pastel text-white"
                      : "bg-white text-slate-400 dark:bg-slate-700"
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
          <p className="mt-3 text-lg leading-relaxed text-slate-600 dark:text-slate-300">
            {s.story}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              onClick={() => go(at - 1)}
              disabled={at === 0}
              className="btn-soft px-5 py-2 text-base whitespace-nowrap"
              aria-label="Previous stop"
            >
              ← Back
            </button>
            {at < STOPS.length - 1 ? (
              <button
                onClick={() => go(at + 1)}
                className="rounded-full bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark"
              >
                <span className="sm:hidden">Next →</span>
                <span className="hidden sm:inline">
                  Next: {STOPS[at + 1].title.toLowerCase()} →
                </span>
              </button>
            ) : (
              <button
                onClick={() => go(0)}
                className="rounded-full bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark"
              >
                ↺ Start over
              </button>
            )}
          </div>
          <p className="mt-3 hidden text-xs text-slate-400 md:block">
            Tip: use the ← → keys. Tap the dotted words to learn more.
          </p>
        </div>
        <div className="mx-auto w-full max-w-sm">
          <DepthDeck
            cards={STOPS.map((x) => x.scene)}
            at={at}
            onNext={() => setAt((a) => (a + 1) % STOPS.length)}
            label={(i) =>
              `Stop ${i + 1}: ${STOPS[i].title}. Tap for the next stop.`
            }
          />
          <p className="mt-3 text-center text-xs text-slate-400">
            Tap the card for the next stop
          </p>
        </div>
      </div>
    </section>
  );
}

const BEFORE = [
  "Paper slips get lost, wet or unreadable",
  "Nobody knows what’s in stock until they check the shelf",
  "Broken items: who had it last? Hard to prove",
  "Charges worked out by hand, weeks later",
];
const AFTER = [
  "Every request is on record, with who, what and when",
  "Live stock per lab: in, out, reserved and lost",
  "Problem reports with times protect honest groups",
  "Admin reviews each charge before it goes to accounting",
];

// Little hand-drawn icons for the "why" stickers.
const doodle = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const ICONS: Record<string, ReactNode> = {
  phone: (
    <svg viewBox="0 0 32 32" className="h-8 w-8" {...doodle}>
      <rect x="9" y="3" width="14" height="26" rx="3.5" />
      <path d="M14 7h4M15 25h2" />
    </svg>
  ),
  bell: (
    <svg viewBox="0 0 32 32" className="h-8 w-8" {...doodle}>
      <path d="M9 22V15a7 7 0 0 1 14 0v7l2 2H7zM14 27a2.2 2.2 0 0 0 4 0M16 5v3" />
      <path d="M26 9q2 3 0 6M6 9q-2 3 0 6" />
    </svg>
  ),
  flask: (
    <svg viewBox="0 0 32 32" className="h-8 w-8" {...doodle}>
      <path d="M12 4h8M13 4v8L6 26a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3L19 12V4" />
      <path d="M9 21h14" />
      <circle cx="14" cy="24" r="1" fill="currentColor" />
      <circle cx="19" cy="25" r="1.4" fill="currentColor" />
    </svg>
  ),
  sheet: (
    <svg viewBox="0 0 32 32" className="h-8 w-8" {...doodle}>
      <path d="M8 4h12l5 5v19H8z" />
      <path d="M20 4v5h5M12 15h9M12 19h9M12 23h6" />
    </svg>
  ),
};

const WHY: {
  icon: string;
  title: string;
  text: string;
  tone: string;
  tilt: string;
  tape: string;
}[] = [
  {
    icon: "phone",
    title: "Works on any phone",
    text: "A website, nothing to install. Students use the phone they already have.",
    tone: "bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300",
    tilt: "-rotate-2",
    tape: "bg-amber-200/80",
  },
  {
    icon: "bell",
    title: "Everyone stays in the loop",
    text: "Notifications when a request is approved, items are due or a new experiment is posted.",
    tone: "bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-300",
    tilt: "rotate-1",
    tape: "bg-pink-200/80",
  },
  {
    icon: "flask",
    title: "Any lab, any subject",
    text: "Admins add labs and inventories (Computer Engineering, Chemistry, Physics) without a programmer.",
    tone: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-300",
    tilt: "-rotate-1",
    tape: "bg-sky-200/80",
  },
  {
    icon: "sheet",
    title: "Records you can hand in",
    text: "Attendance, grades and charges export to Excel.",
    tone: "bg-violet-50 text-violet-600 dark:bg-violet-950/30 dark:text-violet-300",
    tilt: "rotate-2",
    tape: "bg-lime-200/80",
  },
];

const SETUP = [
  [
    "Your school email",
    "Sign-up is limited to your school’s email domain, so only your students and staff get in.",
  ],
  [
    "Your labs and inventory",
    "An admin adds each lab and its items with quantities. Equipment can have asset tags.",
  ],
  [
    "Your people",
    "Everyone signs up the same way; the admin marks who are teachers and lab-desk assistants.",
  ],
];

const TIPS = [
  "Hoot! I’m Tracky. I keep track of every lab item.",
  "Tip: report a broken part right away, so it isn’t charged to your group.",
  "Return items before the due time and your ID comes right back.",
  "Group leaders: one request covers the whole group.",
  "Teachers: import a whole lab manual in one go.",
];

/** Tracky peeking up through the clouds: watches the pointer; tap him for a hop and a tip. */
function PeekingOwl() {
  const [tip, setTip] = useState(-1);
  const [hop, setHop] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setTip(0), 1600); // says hello once he has risen up
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="absolute bottom-0 left-1/2 z-10 w-[320px] -translate-x-1/2 sm:w-[400px] md:w-[500px]">
      {tip >= 0 && (
        <div
          key={tip}
          className="absolute top-[6%] -right-[2%] z-20 w-36 md:top-[30%] md:right-auto md:left-[86%] animate-rise rounded-3xl rounded-bl-md bg-white px-3.5 py-2.5 text-left text-[13px] leading-snug font-medium text-slate-700 shadow-xl md:w-56 md:px-4 md:py-3 md:text-sm"
        >
          {TIPS[tip]}
        </div>
      )}
      {/* "tap me" note, hand-written with a loopy arrow */}
      <div
        aria-hidden
        className="absolute top-[20%] -left-[30%] hidden -rotate-6 text-slate-700 md:block dark:text-indigo-100"
      >
        <p className="font-hand text-2xl">psst… tap me!</p>
        <svg
          viewBox="0 0 120 60"
          className="ml-10 h-12 w-24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="M6 6q10 40 50 34 22-4 12-18-10-8-14 6-2 16 54 24" />
          <path d="M100 44l8 8-11 3" />
        </svg>
      </div>
      <button
        type="button"
        aria-label="Tracky the owl. Tap for a tip"
        data-no-motion
        onClick={() => {
          setHop((h) => h + 1);
          setTip((t) => (t + 1) % TIPS.length);
        }}
        className="owl-peek block w-full translate-y-[24%] cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-white"
      >
        <span key={hop} className={`block ${hop ? "owl-hop" : ""}`}>
          <Owl
            className="h-auto w-full drop-shadow-[0_20px_40px_rgba(30,60,140,.25)] dark:drop-shadow-[0_20px_40px_rgba(10,12,40,.45)]"
            animated
            watch
          />
        </span>
      </button>
    </div>
  );
}

const navLink =
  "hidden rounded-full px-4 py-2 font-semibold text-slate-700 hover:bg-white/40 hover:text-slate-900 md:inline-block dark:text-indigo-100/90 dark:hover:bg-white/10 dark:hover:text-white";

/** The storybook night sky at the top of the page. */
function Hero() {
  return (
    <div className="px-3 pt-3 md:px-5 md:pt-5">
      <div className="relative isolate mx-auto flex min-h-[800px] max-w-[1400px] flex-col overflow-hidden rounded-[2rem] bg-[linear-gradient(180deg,#78b4ff_0%,#a9d0ff_42%,#dcecff_72%,#ffeedd_100%)] md:h-[max(840px,calc(100svh-40px))] md:max-h-[920px] md:min-h-0 md:rounded-[2.75rem]">
        {/* Night sky: fades in over the day sky in dark mode */}
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_20%,#2d3480_0%,#1b1f5c_40%,#11143d_100%)] opacity-0 transition-opacity duration-700 dark:opacity-100" />
        <div className="hidden dark:block">
          <Stars />
          <ShootingStar className="top-[18%] right-[22%]" />
          <Moon className="top-[66%] right-[7%] h-14 w-14 md:top-[30%] md:right-[11%] md:h-24 md:w-24" />
          <Constellation
            shape="flask"
            className="top-[15%] left-[9%] hidden xl:block"
          />
          <Constellation
            shape="tube"
            className="top-[12%] right-[9%] hidden xl:block"
          />
        </div>
        <div className="dark:hidden">
          <Sun className="top-[64%] right-[6%] h-14 w-14 md:top-[24%] md:right-[10%] md:h-24 md:w-24" />
          <Birds className="top-[16%] left-[8%] hidden md:block" />
          <Birds className="top-[30%] right-[24%] hidden scale-75 lg:block" />
        </div>

        {/* Clouds far back, drifting: white by day, dusky by night */}
        {(
          [
            [
              "sky-drift-slow top-[40%] -left-12 hidden w-40 md:block md:w-56",
              "opacity-60",
            ],
            [
              "sky-drift top-[44%] -right-12 hidden w-44 md:block md:w-64",
              "opacity-70",
            ],
            [
              "sky-drift top-[62%] left-[10%] hidden w-36 sm:block md:w-52",
              "opacity-60",
            ],
          ] as const
        ).map(([where, night]) => (
          <div key={where}>
            <Cloud tint="day" className={`${where} opacity-95 dark:!hidden`} />
            <Cloud
              tint="dusk"
              className={`${where} ${night} !hidden dark:!block`}
            />
          </div>
        ))}
        <Cloud
          tint="lilac"
          className="sky-drift-slow top-[64%] right-[6%] w-40 opacity-90 md:w-60"
        />

        <header className="relative z-30 flex items-center justify-between px-5 py-5 md:px-8">
          <Link to="/" className="flex items-center gap-2">
            <FlaskLogo className="h-10 w-10" />
            <span className="font-display text-2xl font-bold tracking-tight text-slate-800 dark:text-white">
              Lab
              <span className="text-brand dark:text-brand-pastel">Track</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1 md:gap-2">
            <a href="#lab-day" className={navLink}>
              How it works
            </a>
            <a href="#schools" className={navLink}>
              For schools
            </a>
            <ThemeToggle className="text-slate-600 hover:bg-white/40 hover:text-slate-900 dark:text-indigo-200 dark:hover:bg-white/10 dark:hover:text-white" />
            <Link
              to="/sign-in"
              className="rounded-full bg-slate-900 px-5 py-2 font-semibold text-white shadow-lg shadow-blue-900/20 dark:bg-white dark:text-indigo-950 dark:shadow-indigo-950/30"
            >
              Sign in
            </Link>
          </nav>
        </header>

        <section className="relative z-20 mx-auto max-w-4xl animate-rise px-6 pt-6 text-center md:pt-10">
          <h1 className="font-display text-[2.6rem] leading-[1.05] font-extrabold tracking-tight text-slate-900 md:text-7xl dark:text-white">
            Every lab item,{" "}
            <span className="text-brand-dark dark:text-amber-200">
              safely tracked
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-slate-700 md:text-xl dark:text-indigo-100/85">
            Request materials from your phone, show a QR at the lab desk, and
            bring it all back. Tracky keeps the records, so paper slips can
            finally rest.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
            <Link
              to="/sign-up"
              className="rounded-full bg-slate-900 px-7 py-3 font-semibold text-white shadow-xl shadow-blue-900/25 transition hover:-translate-y-0.5 dark:bg-white dark:text-indigo-950 dark:shadow-indigo-950/40"
            >
              Create account →
            </Link>
            <a
              href="#lab-day"
              className="font-semibold text-slate-900 underline decoration-amber-400 decoration-2 underline-offset-[6px] hover:text-brand-dark dark:text-white dark:decoration-amber-200 dark:hover:text-amber-100"
            >
              See how a lab day works ›
            </a>
          </div>
          <p className="mt-4 text-sm text-slate-600 dark:text-indigo-200/70">
            CIT students and staff: sign up with your @cit.edu email.
          </p>
        </section>

        <PeekingOwl />

        {/* The cloud bank in front of Tracky */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-40 md:h-48"
        >
          <Cloud
            tint="lilac"
            className="-bottom-10 -left-16 w-[46%] md:-bottom-16 md:w-[34%]"
          />
          <Cloud
            tint="blue"
            className="-bottom-12 left-[18%] w-[44%] md:-bottom-20 md:left-[22%] md:w-[30%]"
          />
          <Cloud
            tint="lilac"
            className="-right-16 -bottom-10 w-[46%] md:-bottom-16 md:w-[34%]"
          />
          <Cloud
            tint="blue"
            className="right-[16%] -bottom-14 w-[46%] md:right-[22%] md:-bottom-24 md:w-[32%]"
          />
          <Cloud
            tint="blue"
            className="-bottom-20 left-[30%] w-[40%] md:-bottom-28 md:left-[36%] md:w-[28%]"
          />
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="notebook relative isolate min-h-full overflow-x-hidden">
      <Hero />

      <div className="h-20 md:h-28" />
      <Journey />

      {/* Before and after: a crumpled paper slip next to LabTrack */}
      <section className="mx-auto max-w-5xl px-6 pb-28">
        <Eyebrow>out with the old…</Eyebrow>
        <h2 className="mt-1 text-center font-display text-3xl font-extrabold tracking-tight text-slate-800 md:text-4xl dark:text-white">
          Goodbye, <Squiggle color="text-rose-300">paper slips</Squiggle>
        </h2>
        <div className="mt-12 grid items-start gap-10 md:grid-cols-2 md:gap-8">
          <div className="ruled relative -rotate-2 rounded-sm px-7 pt-10 pb-8 shadow-[0_18px_30px_-12px_rgba(15,23,42,.25)] dark:opacity-90">
            {/* tape */}
            <span className="absolute -top-3 left-1/2 h-7 w-24 -translate-x-1/2 rotate-3 bg-amber-100/80 shadow-sm" />
            {/* coffee ring */}
            <span className="absolute right-6 bottom-6 h-20 w-20 rounded-full border-[6px] border-amber-800/10" />
            <p className="font-hand text-3xl font-bold text-slate-700">
              Borrower’s slip №__
            </p>
            <ul className="mt-3 space-y-[2px]">
              {BEFORE.map((t) => (
                <li
                  key={t}
                  className="font-hand text-2xl leading-[32px] text-slate-500 line-through decoration-rose-400/70 decoration-2"
                >
                  {t}
                </li>
              ))}
            </ul>
            <span className="absolute -top-4 -right-3 rotate-12 rounded-md border-[3px] border-rose-400 px-2 py-0.5 font-display text-sm font-extrabold tracking-widest text-rose-400 uppercase">
              Lost again
            </span>
          </div>
          <div className="relative rotate-1 rounded-3xl bg-white p-7 shadow-xl shadow-blue-200/60 md:mt-6 dark:bg-card-dark dark:shadow-none">
            <div className="absolute -top-9 -right-4 w-20 rotate-12">
              <Owl className="h-20 w-20" blink />
            </div>
            <p className="font-display text-lg font-bold text-brand dark:text-brand-pastel">
              With LabTrack
            </p>
            <ul className="mt-4 space-y-3">
              {AFTER.map((t) => (
                <li
                  key={t}
                  className="flex gap-3 text-slate-700 dark:text-slate-200"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-600 dark:bg-emerald-900/40">
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Why: stickers taped to the notebook */}
      <section className="mx-auto max-w-6xl px-6 pb-28">
        <Eyebrow>a few more nice things</Eyebrow>
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {WHY.map((w) => (
            <div
              key={w.title}
              className={`relative ${w.tilt} rounded-2xl bg-white p-6 pt-8 shadow-lg shadow-slate-300/50 transition hover:rotate-0 dark:bg-card-dark dark:shadow-none`}
            >
              <span
                className={`absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 -rotate-2 ${w.tape}`}
              />
              <span
                className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl ${w.tone}`}
              >
                {ICONS[w.icon]}
              </span>
              <p className="mt-4 font-display font-bold text-slate-800 dark:text-white">
                {w.title}
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {w.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* For schools, with Tracky perched on top */}
      <section
        id="schools"
        className="mx-auto max-w-5xl scroll-mt-6 px-6 pb-28"
      >
        <div className="relative rounded-[2rem] bg-white p-8 pt-12 shadow-xl shadow-blue-200/50 md:p-12 dark:bg-card-dark dark:shadow-none">
          <div className="absolute -top-16 right-10 md:right-16">
            <Owl className="h-24 w-24" blink watch />
          </div>
          <Eyebrow className="text-left">for schools</Eyebrow>
          <h2 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-slate-800 dark:text-white">
            Bring LabTrack to your labs
          </h2>
          <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-300">
            LabTrack started in the Computer Engineering lab at CIT. It runs on
            free-tier cloud services, so a school can try it without buying
            anything. Three things are needed to start:
          </p>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {SETUP.map(([title, text], i) => (
              <li key={title}>
                <span className="flex h-11 w-11 -rotate-6 items-center justify-center rounded-full border-2 border-dashed border-brand font-hand text-2xl font-bold text-brand dark:border-brand-pastel dark:text-brand-pastel">
                  {i + 1}
                </span>
                <p className="mt-3 font-display font-semibold text-slate-800 dark:text-white">
                  {title}
                </p>
                <p className="mt-1 text-sm text-slate-500">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Last call: back to the sky (day or night, like the top) */}
      <section className="mx-auto max-w-5xl px-6 pb-16">
        <div className="relative isolate overflow-hidden rounded-[2rem] bg-[linear-gradient(180deg,#78b4ff,#b9d9ff_60%,#e4f0ff)] px-8 pt-14 pb-28 text-center text-slate-900 md:pb-32 dark:bg-[radial-gradient(ellipse_at_30%_0%,#2d3480,#11143d_75%)] dark:text-white">
          <div className="hidden dark:block">
            <Stars count={40} seed={3} />
            <Moon className="top-4 right-5 h-9 w-9 md:top-8 md:right-10 md:h-12 md:w-12" />
          </div>
          <div className="dark:hidden">
            <Sun className="top-4 right-5 h-9 w-9 md:top-8 md:right-10 md:h-12 md:w-12" />
          </div>
          <h2 className="relative font-display text-3xl font-extrabold tracking-tight md:text-4xl">
            Ready for your next lab?
          </h2>
          <p className="relative mt-2 text-slate-700 dark:text-indigo-100/85">
            Sign up with your school email. Your teacher gives you the class
            code.
          </p>
          <Link
            to="/sign-up"
            className="relative mt-7 inline-block rounded-full bg-slate-900 px-8 py-3 font-semibold text-white shadow-xl shadow-blue-900/25 transition hover:-translate-y-0.5 dark:bg-white dark:text-indigo-950 dark:shadow-indigo-950/40"
          >
            Create account →
          </Link>
          <div className="absolute bottom-0 left-[8%] z-10 w-32 translate-y-[22%] md:left-[12%] md:w-40">
            <Owl className="h-auto w-full -rotate-6" blink />
          </div>
          <Cloud tint="lilac" className="-bottom-14 -left-16 z-20 w-64" />
          <Cloud tint="blue" className="-right-8 -bottom-12 z-20 w-72" />
          <Cloud tint="blue" className="-bottom-16 left-[22%] z-20 w-64" />
        </div>
        <p className="mt-8 text-center font-hand text-xl text-slate-400">
          made with care (and a lot of coffee) at CIT · hoot hoot
        </p>
      </section>
    </div>
  );
}
