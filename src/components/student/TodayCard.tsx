import { useBackTo } from '../../lib/back'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useLive } from '../../lib/live'
import { STATUS_HINT, isOverdue, timeOf, todayPH, type MaterialRequest } from '../../lib/types'
import StatusPill from '../requests/StatusPill'

type ClassLite = { id: string; subject_code: string; section: string; room: string | null; archived: boolean }
type Req = MaterialRequest & {
  experiments: { title: string } | null
  classes: { subject_code: string; section: string; room: string | null } | null
  groups: { name: string } | null
  request_items: { count: number }[]
}
type Lab = { id: string; class_id: string; title: string; cls: ClassLite; leader: boolean; group: string }

const ACTIVE = ['submitted', 'approved', 'released', 'returned']
const shortTitle = (t?: string) => (t ?? 'Experiment').replace(/:.*/, '')

// "1:05:09", "12:40" — time left until items are due back.
function left(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

// Student's lab-day card at the top of Classes: what's happening today, the group's request, and a countdown.
export default function TodayCard({ userId }: { userId: string }) {
  const backState = useBackTo('classes')
  const [reqs, setReqs] = useState<Req[]>([])
  const [labs, setLabs] = useState<Lab[]>([])
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    const { data: gm } = await supabase.from('group_members').select('group_id, class_id, is_leader').eq('student_id', userId)
    const mine = (gm as { group_id: string; class_id: string; is_leader: boolean }[]) ?? []
    if (!mine.length) {
      setReqs([])
      setLabs([])
      return
    }
    const groupIds = mine.map((x) => x.group_id)
    const classIds = mine.map((x) => x.class_id)
    const [{ data: r }, { data: e }, { data: c }, { data: dn }] = await Promise.all([
      supabase
        .from('material_requests')
        .select('*, experiments(title), classes(subject_code, section, room), groups(name), request_items(count)')
        .in('group_id', groupIds)
        .in('status', ACTIVE)
        .order('created_at'),
      supabase.from('experiments').select('id, class_id, title').in('class_id', classIds).eq('lab_date', todayPH()).eq('archived', false),
      supabase.from('classes').select('id, subject_code, section, room, archived').in('id', classIds),
      supabase.from('experiment_done').select('experiment_id, group_id').in('group_id', groupIds),
    ])
    const active = (r as Req[]) ?? []
    const classes = new Map(((c as ClassLite[]) ?? []).map((x) => [x.id, x]))
    const done = (dn as { experiment_id: string; group_id: string }[]) ?? []
    setReqs(active)
    setLabs(
      ((e as { id: string; class_id: string; title: string }[]) ?? [])
        .map((x) => {
          const g = mine.find((m) => m.class_id === x.class_id)!
          return { ...x, cls: classes.get(x.class_id)!, leader: g.is_leader, group: g.group_id }
        })
        .filter((x) => x.cls && !x.cls.archived)
        // Already has a request going, or the group marked it done: nothing to prompt.
        .filter((x) => !active.some((a) => a.experiment_id === x.id) && !done.some((d) => d.experiment_id === x.id && d.group_id === x.group)),
    )
  }, [userId])

  useEffect(() => {
    load()
  }, [load])
  useLive(load)

  const ticking = reqs.some((r) => r.status === 'released' && r.due_at)
  useEffect(() => {
    if (!ticking) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [ticking])

  if (!reqs.length && !labs.length) return null

  return (
    <section className="mb-6 overflow-hidden rounded-3xl bg-white shadow-sm dark:bg-card-dark">
      <div className="flex items-center gap-2 bg-gradient-to-r from-brand to-[#6f9bf0] px-5 py-3 text-white">
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70 motion-reduce:hidden" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
        </span>
        <h2 className="font-display font-semibold">Today in the lab</h2>
        <span className="ml-auto text-sm text-white/80">
          {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })}
        </span>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-700">
        {reqs.map((r) => {
          const over = isOverdue(r)
          const due = r.status === 'released' && r.due_at ? new Date(r.due_at).getTime() : null
          const soon = due !== null && !over && due - now <= 15 * 60000
          return (
            <Link key={r.id} to={`/requests/${r.id}`} state={backState} className="flex flex-col gap-3 p-5 hover:bg-slate-50 sm:flex-row sm:items-center dark:hover:bg-slate-800/60">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display font-semibold text-slate-800 dark:text-white">{shortTitle(r.experiments?.title)}</p>
                  <StatusPill status={r.status} />
                </div>
                <p className="truncate text-sm text-slate-500">
                  {r.classes?.subject_code} {r.classes?.section}
                  {r.classes?.room && ` · ${r.classes.room}`} · {r.groups?.name} · {r.request_items[0]?.count ?? 0} items
                </p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {r.status === 'approved' && r.code ? (
                    <>
                      Show code <span className="font-mono font-bold tracking-widest text-link">{r.code}</span> or the QR at the counter.
                    </>
                  ) : (
                    STATUS_HINT[r.status]
                  )}
                </p>
              </div>
              {due !== null && (
                <div
                  className={`shrink-0 rounded-2xl px-4 py-2 text-center sm:min-w-36 ${
                    over
                      ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                      : soon
                        ? 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200'
                        : 'bg-brand-soft text-link dark:bg-slate-700 dark:text-brand-pastel'
                  }`}
                >
                  <p className="text-xs font-semibold">{over ? 'Overdue since' : `Due back at ${timeOf(r.due_at!)}`}</p>
                  <p className="font-display text-2xl font-bold tabular-nums">{over ? timeOf(r.due_at!) : left(due - now)}</p>
                </div>
              )}
            </Link>
          )
        })}
        {labs.map((x) => (
          <div key={x.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="font-display font-semibold text-slate-800 dark:text-white">{x.title}</p>
              <p className="truncate text-sm text-slate-500">
                {x.cls.subject_code} {x.cls.section}
                {x.cls.room && ` · ${x.cls.room}`} · No request yet
              </p>
            </div>
            {x.leader ? (
              <Link to={`/classes/${x.class_id}/experiments/${x.id}/request`} state={backState} className="shrink-0 rounded-full bg-brand px-5 py-2 text-center text-sm font-semibold text-white">
                Request materials
              </Link>
            ) : (
              <Link to={`/classes/${x.class_id}/experiments/${x.id}`} state={backState} className="btn-soft shrink-0 text-center">
                Your leader sends the request · View
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
