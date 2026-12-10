import { useBackTo } from '../lib/back'
import { useCallback, useEffect, useState } from 'react'
import Pager, { PAGE_SIZE } from '../components/Pager'
import { matchesRequest } from '../lib/requestSearch'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../lib/live'
import { useAuth } from '../auth/AuthProvider'
import StatusPill from '../components/requests/StatusPill'
import { formatWhen, type MaterialRequest } from '../lib/types'

type Row = MaterialRequest & {
  experiments: { title: string } | null
  groups: { name: string } | null
  classes: { subject_code: string; section: string } | null
  request_items: { count: number }[]
}

const OPEN = ['submitted', 'approved', 'released', 'returned']

// Every request the person can see: their group's (students), their classes' (teachers), all (NAS/admin).
export default function Requests() {
  const { profile } = useAuth()
  const [rows, setRows] = useState<Row[] | null>(null)
  // Tab and search live in the address, so coming back from a request keeps them.
  const [params, setParams] = useSearchParams()
  const tab: 'open' | 'done' = params.get('tab') === 'done' ? 'done' : 'open'
  const query = params.get('q') ?? ''
  const setFilter = (next: { tab?: string; q?: string }) => {
    const t = next.tab ?? tab
    const q = next.q ?? query
    setParams({ ...(t === 'done' ? { tab: t } : {}), ...(q ? { q } : {}) }, { replace: true })
  }
  const [page, setPage] = useState(0)
  const backState = useBackTo('requests')

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('material_requests')
      .select('*, experiments(title), groups(name), classes(subject_code, section), request_items(count)')
      .order('created_at', { ascending: false })
      .limit(200)
    setRows((data as Row[]) ?? [])
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useLive(load)

  const matches = (rows ?? []).filter((r) => {
    if ((tab === 'open') !== OPEN.includes(r.status)) return false
    return matchesRequest(query, {
      title: r.experiments?.title,
      classLabel: `${r.classes?.subject_code ?? ''} ${r.classes?.section ?? ''}`,
      group: r.groups?.name,
      code: r.code,
    })
  })
  const shown = matches.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  useEffect(() => setPage(0), [query, tab])
  const student = profile?.role === 'student'

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">Material requests</h1>
      <p className="mb-5 text-slate-500">
        {student ? "Your group's requests. Your leader sends them from an experiment page." : 'Requests from groups in your classes.'}
      </p>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="inline-flex self-start rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
        {(['open', 'done'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFilter({ tab: t })}
            className={`rounded-full px-5 py-1.5 text-sm font-semibold ${tab === t ? 'bg-brand text-white' : 'text-slate-500'}`}
          >
            {t === 'open' ? 'In progress' : 'Finished'}
          </button>
        ))}
      </div>
        <input
          type="search"
          className="w-full rounded-full bg-white px-5 py-2.5 text-sm shadow-sm outline-none focus:ring-2 focus:ring-brand-pastel sm:w-72 dark:bg-card-dark"
          placeholder="Experiment no., name, group or code"
          aria-label="Search requests"
          value={query}
          onChange={(e) => setFilter({ q: e.target.value })}
        />
      </div>

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">
          {query.trim() ? `Nothing matches “${query.trim()}”.` : tab === 'open' ? 'No requests in progress.' : 'No finished requests yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((r) => (
            <Link
              key={r.id}
              to={`/requests/${r.id}`}
              state={backState}
              className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md dark:bg-card-dark"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-display font-semibold text-slate-800 dark:text-white">{r.experiments?.title}</p>
                <p className="truncate text-sm text-slate-500">
                  {r.groups?.name} · {r.classes?.subject_code} {r.classes?.section} · {r.request_items[0]?.count ?? 0} items · {formatWhen(r.created_at)}
                  {r.code && <span className="ml-2 font-mono text-xs tracking-wider text-slate-400">#{r.code}</span>}
                </p>
              </div>
              <StatusPill status={r.status} />
            </Link>
          ))}
        </div>
      )}
      <Pager page={page} total={matches.length} onPage={setPage} />
    </div>
  )
}
