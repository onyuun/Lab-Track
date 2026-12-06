import { Link } from 'react-router-dom'
import type { ClassRow } from '../lib/types'

// Tile colours a teacher can pick for a class. Kept as full class names so Tailwind includes them.
export const TILE_COLORS: Record<string, string> = {
  sky: 'bg-sky-100',
  amber: 'bg-amber-100',
  orange: 'bg-orange-100',
  emerald: 'bg-emerald-100',
  rose: 'bg-rose-100',
  violet: 'bg-violet-100',
  pink: 'bg-pink-100',
  lime: 'bg-lime-100',
  teal: 'bg-teal-100',
  slate: 'bg-slate-200',
}
const AUTO = ['sky', 'amber', 'orange', 'emerald', 'rose', 'violet']

// Without a chosen colour, the same class always gets the same one.
export function tileColor(id: string, color?: string | null) {
  if (color && TILE_COLORS[color]) return TILE_COLORS[color]
  let n = 0
  for (const ch of id) n = (n + ch.charCodeAt(0)) % AUTO.length
  return TILE_COLORS[AUTO[n]]
}

export function FlaskTile({
  id,
  icon,
  color,
  size = 'h-full w-28',
  big = true,
}: {
  id: string
  icon?: string | null
  color?: string | null
  size?: string
  big?: boolean
}) {
  return (
    <div className={`flex shrink-0 items-center justify-center ${size} ${tileColor(id, color)}`}>
      {icon ? (
        <span
          className={`${big ? 'text-5xl' : 'text-3xl'} leading-none transition-transform duration-300 ease-out select-none group-hover:-rotate-12 group-active:rotate-6`}
          aria-hidden
        >
          {icon}
        </span>
      ) : (
        <svg
          viewBox="0 0 32 32"
          className={`${big ? 'h-12 w-12' : 'h-9 w-9'} text-slate-700 transition-transform duration-300 ease-out group-hover:-rotate-12 group-active:rotate-6`}
          aria-hidden
        >
          <path
            d="M13 6h6M14 6v7l-5.5 9.5A2 2 0 0 0 10.2 25h11.6a2 2 0 0 0 1.7-2.5L18 13V6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M11.5 20h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  )
}

export default function ClassCard({ c, showTeacher = false }: { c: ClassRow; showTeacher?: boolean }) {
  return (
    <Link
      to={`/classes/${c.id}`}
      className="group flex h-28 overflow-hidden rounded-2xl bg-white shadow-sm transition-shadow hover:shadow-lg dark:bg-card-dark"
    >
      <FlaskTile id={c.id} icon={c.icon} color={c.color} />
      <div className="flex min-w-0 flex-col justify-center px-5">
        <p className="truncate font-display font-semibold text-slate-800 dark:text-white">
          {c.subject_code} {c.subject_name}
        </p>
        <p className="truncate text-sm text-slate-500">
          {c.section}
          {c.room && ` · ${c.room}`}
          {c.schedule && ` · ${c.schedule}`}
          {showTeacher && c.profiles && ` · ${c.profiles.full_name || c.profiles.email}`}
        </p>
      </div>
    </Link>
  )
}
