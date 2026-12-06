import { Link } from 'react-router-dom'
import type { ClassRow } from '../lib/types'

const TILES = ['bg-sky-100', 'bg-amber-100', 'bg-orange-100', 'bg-emerald-100', 'bg-rose-100', 'bg-violet-100']

// Same class always gets the same colour.
function tileFor(id: string) {
  let n = 0
  for (const ch of id) n = (n + ch.charCodeAt(0)) % TILES.length
  return TILES[n]
}

export function FlaskTile({ id, size = 'h-full w-28' }: { id: string; size?: string }) {
  return (
    <div className={`flex shrink-0 items-center justify-center ${size} ${tileFor(id)}`}>
      <svg
        viewBox="0 0 32 32"
        className="h-12 w-12 text-slate-700 transition-transform duration-300 ease-out group-hover:-rotate-12 group-active:rotate-6"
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
    </div>
  )
}

export default function ClassCard({ c, showTeacher = false }: { c: ClassRow; showTeacher?: boolean }) {
  return (
    <Link
      to={`/classes/${c.id}`}
      className="group flex h-28 overflow-hidden rounded-2xl bg-white shadow-sm transition-shadow hover:shadow-lg dark:bg-card-dark"
    >
      <FlaskTile id={c.id} />
      <div className="flex min-w-0 flex-col justify-center px-5">
        <p className="truncate font-display font-semibold text-slate-800 dark:text-white">
          {c.subject_code} {c.subject_name}
        </p>
        <p className="truncate text-sm text-slate-500">
          {c.section}
          {c.schedule && ` · ${c.schedule}`}
          {showTeacher && c.profiles && ` · ${c.profiles.full_name || c.profiles.email}`}
        </p>
      </div>
    </Link>
  )
}
