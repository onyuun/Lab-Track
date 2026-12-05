import type { ReactNode } from 'react'

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const monthOf = (date: string) => date.slice(0, 7) // YYYY-MM

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export type DayLook = { tone?: string; mark?: ReactNode; title?: string }

// A month grid. Each day can be coloured and marked; tapping a day selects it.
export default function MonthCalendar({
  month,
  onMonth,
  selected,
  onSelect,
  look,
  today,
}: {
  month: string // YYYY-MM
  onMonth: (m: string) => void
  selected?: string
  onSelect?: (d: string) => void
  look: (date: string) => DayLook
  today: string
}) {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const days = new Date(y, m, 0).getDate()
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => ymd(new Date(y, m - 1, i + 1)))]
  while (cells.length % 7) cells.push(null)
  const shift = (n: number) => onMonth(ymd(new Date(y, m - 1 + n, 1)).slice(0, 7))
  const nav = 'flex h-9 w-9 items-center justify-center rounded-full text-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700'

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className={nav} onClick={() => shift(-1)} aria-label="Previous month">
          ‹
        </button>
        <p className="font-display font-semibold text-slate-800 dark:text-white">{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
        <button type="button" className={nav} onClick={() => shift(1)} aria-label="Next month">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400">
        {WEEK.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />
          const l = look(d)
          const isSel = d === selected
          return (
            <button
              key={d}
              type="button"
              title={l.title}
              disabled={!onSelect}
              onClick={() => onSelect?.(d)}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm transition ${l.tone ?? 'text-slate-600 dark:text-slate-300'} ${
                isSel ? 'ring-2 ring-link ring-offset-2 dark:ring-offset-card-dark' : ''
              } ${onSelect ? 'hover:brightness-95' : 'cursor-default'} ${d === today ? 'font-bold underline underline-offset-4' : ''}`}
            >
              {Number(d.slice(8))}
              {l.mark && <span className="absolute bottom-1 flex gap-0.5">{l.mark}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
