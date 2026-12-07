import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import Pager, { PAGE_SIZE } from '../../components/Pager'
import { searchTerm, useDebounced } from '../../lib/useDebounced'
import { formatWhen, personName, type Person } from '../../lib/types'

type Entry = { id: number; actor_id: string | null; category: string; action: string; details: string; link: string; created_at: string }

const CATS = [
  ['', 'Everything'],
  ['people', 'Roles'],
  ['inventory', 'Inventory'],
  ['labs', 'Labs'],
  ['desk', 'Lab desk'],
  ['reports', 'Reports'],
  ['classes', 'Classes'],
] as const

// Who changed roles, stock, charges and classes, and when.
export default function Audit() {
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [cat, setCat] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [count, setCount] = useState(0)
  const term = searchTerm(useDebounced(query))

  useEffect(() => setPage(0), [cat, term])

  useEffect(() => {
    let q = supabase.from('audit_log').select('*', { count: 'exact' }).order('created_at', { ascending: false })
    if (cat) q = q.eq('category', cat)
    if (term) q = q.or(`action.ilike.*${term}*,details.ilike.*${term}*`)
    q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1).then(async ({ data, count: c }) => {
      const list = (data as Entry[]) ?? []
      setRows(list)
      setCount(c ?? 0)
      const ids = [...new Set(list.map((r) => r.actor_id).filter((x): x is string => !!x))]
      if (ids.length) {
        const { data: p } = await supabase.from('profiles').select('id, full_name, email').in('id', ids)
        setPeople(new Map(((p as Person[]) ?? []).map((x) => [x.id, x])))
      }
    })
  }, [cat, term, page])

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">Activity log</h1>
      <p className="mb-5 text-slate-500">Every change to roles, stock, lab desk requests, reports and classes, newest first. Nobody can edit this list.</p>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {CATS.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setCat(k)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${cat === k ? 'bg-brand text-white' : 'bg-white text-slate-500 shadow-sm dark:bg-card-dark'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-72 dark:bg-card-dark"
          placeholder="Search name, item or class"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : rows.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">Nothing here yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl bg-white shadow-sm dark:divide-slate-700 dark:bg-card-dark">
          {rows.map((r) => {
            const body = (
              <>
                <p className="text-sm">
                  <b>{r.action}</b> · {r.details}
                </p>
                <p className="text-xs text-slate-400">
                  {r.actor_id ? personName(people.get(r.actor_id)) : 'System'} · {formatWhen(r.created_at)}
                </p>
              </>
            )
            return (
              <li key={r.id}>
                {r.link ? (
                  <Link to={r.link} className="block px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-700/50">
                    {body}
                  </Link>
                ) : (
                  <div className="px-5 py-3">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Pager page={page} total={count} onPage={setPage} />
    </div>
  )
}
