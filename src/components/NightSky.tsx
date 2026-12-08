import { useId } from "react";

// The home page's storybook sky. By day (light mode): a warm sun, birds and white clouds. By night
// (dark mode): twinkling stars, a crescent moon and constellations shaped like lab gear.
// Purely decorative, so everything is aria-hidden.

/** A small seeded random, so the stars sit in the same places on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function Stars({
  count = 90,
  seed = 7,
}: {
  count?: number;
  seed?: number;
}) {
  const r = seeded(seed);
  const stars = Array.from({ length: count }, () => ({
    x: r() * 100,
    y: r() * 100,
    s: r(),
    d: r() * 6,
  }));
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {stars.map((st, i) => (
        <span
          key={i}
          className="sky-twinkle absolute rounded-full bg-white"
          style={{
            left: `${st.x}%`,
            top: `${st.y}%`,
            width: st.s > 0.92 ? 3 : st.s > 0.6 ? 2 : 1.5,
            height: st.s > 0.92 ? 3 : st.s > 0.6 ? 2 : 1.5,
            opacity: 0.35 + st.s * 0.6,
            animationDelay: `${st.d}s`,
            animationDuration: `${3 + st.s * 4}s`,
          }}
        />
      ))}
      {/* A few four-pointed sparkles */}
      {[
        [14, 22],
        [33, 61],
        [71, 14],
        [88, 48],
        [58, 38],
      ].map(([x, y], i) => (
        <svg
          key={i}
          viewBox="0 0 20 20"
          className="sky-twinkle absolute h-3 w-3 text-white"
          style={{
            left: `${x}%`,
            top: `${y}%`,
            animationDelay: `${i * 1.3}s`,
            animationDuration: "4.5s",
          }}
        >
          <path
            d="M10 0q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10z"
            fill="currentColor"
          />
        </svg>
      ))}
    </div>
  );
}

export function Moon({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <div aria-hidden className={`pointer-events-none absolute ${className}`}>
      <div className="absolute -inset-16 rounded-full bg-[radial-gradient(circle,rgba(170,180,255,.28),transparent_65%)]" />
      <svg
        viewBox="0 0 100 100"
        className="relative h-full w-full drop-shadow-[0_0_18px_rgba(255,240,200,.55)]"
      >
        <defs>
          <radialGradient id={`moon-${id}`} cx=".35" cy=".35" r=".8">
            <stop offset="0" stopColor="#fffbea" />
            <stop offset="1" stopColor="#f3dfa5" />
          </radialGradient>
          <mask id={`bite-${id}`}>
            <rect width="100" height="100" fill="#fff" />
            <circle cx="66" cy="38" r="36" fill="#000" />
          </mask>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="40"
          fill={`url(#moon-${id})`}
          mask={`url(#bite-${id})`}
        />
      </svg>
    </div>
  );
}

const TINTS = {
  blue: ["#ffffff", "#e8ecfd", "#aab5e8"],
  lilac: ["#ffffff", "#efe9fc", "#b8abe2"],
  dusk: ["#f4f2ff", "#c9cdf0", "#6c74b8"],
  day: ["#ffffff", "#f3f7ff", "#bccdee"],
} as const;

// Lobes of one cumulus cloud, back to front: each is shaded like a soft ball, so together they look puffy.
const LOBES: [number, number, number][] = [
  [86, 46, 34],
  [124, 52, 30],
  [56, 62, 26],
  [152, 68, 22],
  [104, 66, 30],
  [34, 78, 18],
  [72, 78, 22],
  [134, 80, 20],
  [172, 84, 14],
];

/** One soft, puffy cloud. Size it with className (it keeps a 2:1 shape). */
export function Cloud({
  className = "",
  tint = "blue",
  style,
}: {
  className?: string;
  tint?: keyof typeof TINTS;
  style?: React.CSSProperties;
}) {
  const id = useId().replace(/:/g, "");
  const [hi, mid, lo] = TINTS[tint];
  return (
    <svg
      aria-hidden
      viewBox="0 0 200 100"
      className={`pointer-events-none absolute overflow-visible ${className}`}
      style={style}
    >
      <defs>
        <radialGradient id={`lobe-${id}`} cx=".4" cy=".32" r=".85">
          <stop offset="0" stopColor={hi} />
          <stop offset=".55" stopColor={mid} />
          <stop offset="1" stopColor={lo} />
        </radialGradient>
        <filter id={`soft-${id}`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      <g filter={`url(#soft-${id})`}>
        {LOBES.map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill={`url(#lobe-${id})`} />
        ))}
      </g>
    </svg>
  );
}

// Constellations drawn as lab gear: dots joined by faint lines, with a hand-written name.
const SHAPES = {
  flask: {
    pts: [
      [10, 0],
      [10, 28],
      [0, 56],
      [36, 56],
      [26, 28],
      [26, 0],
    ],
    closed: false,
    name: "the Flask",
  },
  tube: {
    pts: [
      [0, 0],
      [0, 46],
      [8, 56],
      [16, 46],
      [16, 0],
    ],
    closed: false,
    name: "the Test Tube",
  },
} as const;

export function Constellation({
  shape,
  className = "",
}: {
  shape: keyof typeof SHAPES;
  className?: string;
}) {
  const { pts, closed, name } = SHAPES[shape];
  const d =
    pts.map(([x, y], i) => `${i ? "L" : "M"}${x + 6} ${y + 6}`).join(" ") +
    (closed ? "Z" : "");
  return (
    <div aria-hidden className={`pointer-events-none absolute ${className}`}>
      <svg viewBox="0 0 60 70" className="h-20 w-16 overflow-visible">
        <path
          d={d}
          fill="none"
          stroke="#c7d2fe"
          strokeOpacity=".35"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
        {pts.map(([x, y], i) => (
          <circle
            key={i}
            cx={x + 6}
            cy={y + 6}
            r={i % 2 ? 1.6 : 2.2}
            fill="#fff"
            className="sky-twinkle"
            style={{ animationDelay: `${i * 0.7}s` }}
          />
        ))}
      </svg>
      <p className="-mt-1 -rotate-6 font-hand text-lg whitespace-nowrap text-indigo-200/60">
        {name}
      </p>
    </div>
  );
}

export function ShootingStar({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`sky-shoot pointer-events-none absolute h-px w-28 bg-gradient-to-r from-transparent to-white ${className}`}
    />
  );
}

export function Sun({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <div aria-hidden className={`pointer-events-none absolute ${className}`}>
      <div className="absolute -inset-20 rounded-full bg-[radial-gradient(circle,rgba(255,214,120,.55),transparent_62%)]" />
      <svg
        viewBox="0 0 100 100"
        className="sun-spin relative h-full w-full overflow-visible"
      >
        <defs>
          <radialGradient id={`sun-${id}`} cx=".38" cy=".35" r=".75">
            <stop offset="0" stopColor="#fffbe0" />
            <stop offset=".55" stopColor="#ffd96b" />
            <stop offset="1" stopColor="#ffb547" />
          </radialGradient>
        </defs>
        {Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x="48"
            y="-6"
            width="4"
            height="12"
            rx="2"
            fill="#ffd36b"
            opacity=".8"
            transform={`rotate(${i * 30} 50 50)`}
          />
        ))}
        <circle cx="50" cy="50" r="36" fill={`url(#sun-${id})`} />
      </svg>
    </div>
  );
}

/** A few little birds gliding across the day sky. */
export function Birds({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 120 50"
      className={`sky-drift pointer-events-none absolute h-12 w-28 text-slate-500/70 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <path d="M10 22q6-7 12 0 6-7 12 0" />
      <path d="M50 10q5-6 10 0 5-6 10 0" />
      <path d="M82 30q4-5 8 0 4-5 8 0" />
    </svg>
  );
}
