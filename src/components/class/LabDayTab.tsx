import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useLive } from '../../lib/live'
import { loadGroups, type GroupWithPeople } from '../../lib/groups'
import { formatLabDate, isOverdue, timeOf, todayPH, type Experiment, type MaterialRequest } from '../../lib/types'
import StatusPill from '../requests/StatusPill'

type Req = MaterialRequest & { request_items: { count: number }[] }
type Report = { id: string; request_id: string; kind: 'missing' | 'broken'; item_name: string }

const ACTIVE = ['submitted', 'approved', 'released', 'returned']

// Manila day [start, end) as ISO times, for a YYYY-MM-DD date.
const dayBounds = (d: string) => {
  const start = new Date(`${d}T00:00:00+08:00`)
  return [start.toISOString(), new Date(start.getTime() + 86400000).toISOString()]
}
const shiftDay = (d: string, n: number) => new Date(new Date(`${d}T12:00:00+08:00`).getTime() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })

// Teacher's live view of one lab day: where every group's request stands, without asking the NAS.
export default function LabDayTab({ classId, experiments }: { classId: string; experiments: Experiment[] }) {
  const today = todayPH()
  const [params, setParams] = useSearchParams()
  const asked = params.get('day')
  const day = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= today ? asked : today
  // The day lives in the address, so coming back from a request returns to the same day.
  const setDay = (d: string) => setParams(d === today ? { tab: 'labday' } : { tab: 'labday', day: d }, { replace: true })
  const backTo = { back: { to: `/classes/${classId}?tab=labday${day === today ? '' : `&day=${day}`}`, label: 'lab day' } }
  const [groups, setGroups] = useState<GroupWithPeople[] | null>(null)
  const [reqs, setReqs] = useState<Req[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [updated, setUpdated] = useState<Date | null>(null)

  const load = useCallback(async () => {
    const [from, to] = dayBounds(day)
    const sel = '*, request_items(count)'
    const [g, { data: onDay }, { data: open }] = await Promise.all([
      loadGroups(classId),
      supabase.from('material_requests').select(sel).eq('class_id', classId).gte('created_at', from).lt('created_at', to).order('created_at'),
      // On today's view, requests still going from earlier days (e.g. items not yet returned) count too.
      day === today
        ? supabase.from('material_requests').select(sel).eq('class_id', classId).in('status', ACTIVE).lt('created_at', from).order('created_at')
        : Promise.resolve({ data: [] }),
    ])
    const all = [...((open as Req[]) ?? []), ...((onDay as Req[]) ?? [])]
    const ids = all.map((r) => r.id)
    const { data: rep } = ids.length
      ? await supabase.from('issue_reports').select('id, request_id, kind, item_name').in('request_id', ids).is('resolved_at', null)
      : { data: [] }
    setGroups(g)
    setReqs(all)
    setReports((rep as Report[]) ?? [])
    setUpdated(new Date())
  }, [classId, day, today])

  useEffect(() => {
    setGroups(null)
    load()
  }, [load])
  useLive(load, 10000)

  const expById = useMemo(() => new Map(experiments.map((e) => [e.id, e])), [experiments])
  const scheduled = experiments.filter((e) => e.lab_date === day)

  const rows = (groups ?? []).map((g) => {
    const mine = reqs.filter((r) => r.group_id === g.id && r.status !== 'cancelled')
    const live = mine.filter((r) => ACTIVE.includes(r.status))
    const latest = live[live.length - 1] ?? mine[mine.length - 1]
    const problems = reports.filter((p) => mine.some((r) => r.id === p.request_id)).length + mine.filter((r) => r.status === 'flagged').length
    return { g, mine, latest, problems }
  })

  const count = (fn: (x: (typeof rows)[number]) => boolean) => rows.filter(fn).length
  const tiles = [
    { label: 'No request', n: count((x) => !x.latest), tone: 'text-slate-500' },
    { label: 'Waiting for NAS', n: count((x) => x.latest?.status === 'submitted'), tone: 'text-amber-600 dark:text-amber-300' },
    { label: 'Ready to pick up', n: count((x) => x.latest?.status === 'approved'), tone: 'text-sky-600 dark:text-sky-300' },
    { label: 'Items out', n: count((x) => x.latest?.status === 'released' && !isOverdue(x.latest)), tone: 'text-violet-600 dark:text-violet-300' },
    { label: 'Overdue', n: count((x) => !!x.latest && isOverdue(x.latest)), tone: 'text-red-600 dark:text-red-400' },
    { label: 'Returned', n: count((x) => !!x.latest && ['returned', 'cleared'].includes(x.latest.status)), tone: 'text-green-600 dark:text-green-400' },
    { label: 'Problems', n: count((x) => x.problems > 0), tone: 'text-red-600 dark:text-red-400' },
  ]

  // Most urgent first: overdue, problems, waiting, ready, out, then the rest.
  const rank = (x: (typeof rows)[number]) =>
    x.latest && isOverdue(x.latest) ? 0 : x.problems ? 1 : x.latest?.status === 'submitted' ? 2 : x.latest?.status === 'approved' ? 3 : x.latest?.status === 'released' ? 4 : !x.latest ? 5 : 6
  const sorted = [...rows].sort((a, b) => rank(a) - rank(b))

  return (
    <div className="space-y-5">
      <section className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-display text-lg font-semibold text-slate-800 dark:text-white">
            {day === today && (
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75 motion-reduce:hidden" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
              </span>
            )}
            {day === today ? 'Today' : formatLabDate(day)}
          </p>
          <p className="truncate text-sm text-slate-500">
            {scheduled.length ? scheduled.map((e) => e.title).join(' · ') : 'No experiment scheduled on this day.'}
          </p>
          {updated && <p className="text-xs text-slate-400">Updates on its own · last checked {timeOf(updated.toISOString())}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button className="btn-soft" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day">
            ‹
          </button>
          <input
            type="date"
            value={day}
            max={today}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            className="rounded-full bg-slate-100 px-3 py-1.5 text-sm outline-none dark:bg-slate-700"
          />
          <button className="btn-soft" onClick={() => setDay(shiftDay(day, 1))} disabled={day >= today} aria-label="Next day">
            ›
          </button>
          {day !== today && (
            <button className="btn-soft" onClick={() => setDay(today)}>
              Today
            </button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl bg-white p-4 shadow-sm dark:bg-card-dark">
            <p className={`font-display text-2xl font-bold ${t.n ? t.tone : 'text-slate-300 dark:text-slate-600'}`}>{groups ? t.n : '–'}</p>
            <p className="text-xs font-semibold text-slate-500">{t.label}</p>
          </div>
        ))}
      </div>

      {groups === null ? (
        <div className="h-32 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : groups.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-sm text-slate-400 shadow-sm dark:bg-card-dark">No groups yet. Make groups on the Overview tab first.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {sorted.map(({ g, mine, latest, problems }) => {
            const leader = g.members.find((m) => m.is_leader)?.person
            const over = !!latest && isOverdue(latest)
            return (
              <div
                key={g.id}
                className={`rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark ${over || problems ? 'ring-2 ring-red-300 dark:ring-red-800' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display font-semibold text-slate-800 dark:text-white">{g.name}</p>
                    <p className="truncate text-sm text-slate-500">
                      {leader ? `Leader: ${leader.full_name || leader.email}` : 'No leader yet'} · {g.members.length} member{g.members.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  {over ? (
                    <span className="shrink-0 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700 dark:bg-red-900/40 dark:text-red-200">Overdue</span>
                  ) : latest ? (
                    <StatusPill status={latest.status} />
                  ) : (
                    <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                      {scheduled.length ? 'No request yet' : 'Nothing this day'}
                    </span>
                  )}
                </div>
                {mine.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {[...mine].reverse().map((r) => (
                      <li key={r.id}>
                        <Link
                          to={`/requests/${r.id}`}
                          state={backTo}
                          className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm hover:bg-brand-soft dark:bg-slate-800 dark:hover:bg-slate-700"
                        >
                          <span className="min-w-0 truncate">
                            {expById.get(r.experiment_id)?.title.replace(/:.*/, '') ?? 'Experiment'} · {r.request_items[0]?.count ?? 0} items
                          </span>
                          <span className={`shrink-0 text-xs font-semibold ${isOverdue(r) ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                            {isOverdue(r)
                              ? `Overdue since ${timeOf(r.due_at!)}`
                              : r.status === 'released' && r.due_at
                                ? `Due ${timeOf(r.due_at)}`
                                : r.returned_at
                                  ? `Back ${timeOf(r.returned_at)}`
                                  : r.released_at
                                    ? `Out ${timeOf(r.released_at)}`
                                    : `Sent ${timeOf(r.created_at)}`}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {problems > 0 && (
                  <p className="mt-3 text-sm font-semibold text-red-600 dark:text-red-400">
                    ⚠ {problems} problem{problems > 1 ? 's' : ''} reported. Open the request to see what happened.
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
