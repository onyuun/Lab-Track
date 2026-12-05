import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { fieldClass } from './AuthLayout'

export type Program = { id: number; name: string; college: string; aliases: string }

// Every word typed must start a word of the program, its college or an alias,
// so "comp eng", "cpe" and "engineering arch" all find what you'd expect.
function matches(p: Program, query: string) {
  const words = `${p.name} ${p.college} ${p.aliases}`.toLowerCase().split(/[^a-z0-9]+/)
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((q) => words.some((w) => w.startsWith(q)))
}

export default function ProgramPicker({ value, onChange }: { value: Program | null; onChange: (p: Program | null) => void }) {
  const [programs, setPrograms] = useState<Program[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    supabase
      .from('programs')
      .select('id, name, college, aliases')
      .order('college')
      .order('name')
      .then(({ data, error }) => {
        setLoadError(!!error)
        setPrograms((data as Program[]) ?? [])
      })
  }, [])

  const results = useMemo(() => (programs ?? []).filter((p) => matches(p, query)), [programs, query])

  function choose(p: Program) {
    onChange(p)
    setQuery('')
    setOpen(false)
  }

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  if (value && !open)
    return (
      <div className={`${fieldClass} flex items-center justify-between gap-3`}>
        <div className="min-w-0">
          <p className="truncate text-slate-800 dark:text-white">{value.name}</p>
          <p className="truncate text-xs text-slate-400">{value.college}</p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="shrink-0 text-sm font-semibold text-link">
          Change
        </button>
      </div>
    )

  return (
    <div className="relative">
      <input
        className={fieldClass}
        placeholder="Search your program, e.g. Computer Engineering"
        value={query}
        role="combobox"
        aria-expanded={open}
        aria-controls="program-list"
        aria-label="Program"
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive(Math.min(active + 1, results.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive(Math.max(active - 1, 0))
          } else if (e.key === 'Enter' && open && results[active]) {
            e.preventDefault()
            choose(results[active])
          } else if (e.key === 'Escape') setOpen(false)
        }}
      />
      {open && (
        <ul
          id="program-list"
          ref={listRef}
          role="listbox"
          className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-card-dark"
        >
          {programs === null ? (
            <li className="px-4 py-3 text-sm text-slate-400">Loading programs…</li>
          ) : loadError ? (
            <li className="px-4 py-3 text-sm text-flag">Couldn't load the program list. Check your connection and reload.</li>
          ) : results.length === 0 ? (
            <li className="px-4 py-3 text-sm text-slate-400">No program matches “{query}”.</li>
          ) : (
            results.map((p, i) => (
              <li
                key={p.id}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(p)
                }}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer px-4 py-2 ${i === active ? 'bg-brand-soft dark:bg-slate-700' : ''}`}
              >
                <p className="text-sm text-slate-800 dark:text-white">{p.name}</p>
                <p className="text-xs text-slate-400">{p.college}</p>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
