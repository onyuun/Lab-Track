import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { LAB_NAME, loadDepartments, loadLowStock, type Department, type LowStock } from '../../lib/inventory'
import { personName, STATUS_LABEL, type ClassRow, type Person, type RequestStatus, type Role } from '../../lib/types'

type Teacher = Person & { classes: (ClassRow & { class_members: { count: number }[] })[] }
type Data = {
  counts: { classes: number; faculty: number; student: number; nas: number }
  teachers: Teacher[]
  requests: { status: RequestStatus }[]
  outNow: number
  toReview: number
  stockNotSet: number
  low: LowStock[]
  depts: Department[]
}

const TEACHERS_SHOWN = 6
const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'
const STAGES: RequestStatus[] = ['submitted', 'approved', 'released', 'returned', 'cleared', 'flagged', 'rejected', 'cancelled']

function Stat({ label, value, to, tone = 'text-slate-800 dark:text-white' }: { label: string; value: number | string; to?: string; tone?: string }) {
  const body = (
    <>
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 font-display text-3xl font-bold ${tone}`}>{value}</p>
    </>
  )
  return to ? (
    <Link to={to} className={`${card} transition hover:shadow-md`}>
      {body}
    </Link>
  ) : (
    <div className={card}>{body}</div>
  )
}

// The Admin's overview of the whole system.
export default function Dashboard() {
  const [d, setD] = useState<Data | null>(null)

  useEffect(() => {
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString()
    const head = { count: 'exact' as const, head: true }
    const people = (role: Role) => supabase.from('profiles').select('id', head).eq('email_verified', true).eq('role', role)
    Promise.all([
      supabase.from('classes').select('id', head).eq('archived', false),
      people('faculty'),
      people('student'),
      people('nas'),
      // Only a handful of teachers here; the full list lives in People.
      supabase
        .from('profiles')
        .select('id, full_name, email, classes!classes_faculty_id_fkey(id, subject_code, section, archived, class_members(count))')
        .eq('email_verified', true)
        .eq('role', 'faculty')
        .order('full_name')
        .limit(TEACHERS_SHOWN),
      supabase.from('material_requests').select('status').gte('created_at', weekAgo).limit(5000),
      supabase.from('material_requests').select('id', head).eq('status', 'released'),
      supabase.from('request_findings').select('id', head).is('sent_at', null).is('dismissed_at', null),
      supabase.from('inventory_items').select('id', head).eq('total_qty', 0),
      loadLowStock(),
      loadDepartments(),
    ]).then(([c, f, st, n, t, r, o, fi, i, low, depts]) =>
      setD({
        counts: { classes: c.count ?? 0, faculty: f.count ?? 0, student: st.count ?? 0, nas: n.count ?? 0 },
        teachers: ((t.data as Teacher[]) ?? []).map((x) => ({ ...x, classes: (x.classes ?? []).filter((k) => !k.archived) })),
        requests: (r.data as Data['requests']) ?? [],
        outNow: o.count ?? 0,
        toReview: fi.count ?? 0,
        stockNotSet: i.count ?? 0,
        low,
        depts,
      }),
    )
  }, [])

  if (!d) return <div className="mx-auto h-40 max-w-6xl animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />

  const { teachers } = d
  const byStage = STAGES.map((s) => ({ s, n: d.requests.filter((r) => r.status === s).length })).filter((x) => x.n > 0)
  const max = Math.max(1, ...byStage.map((x) => x.n))
  const fmt = (n: number) => n.toLocaleString()

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">Dashboard</h1>
        <p className="text-slate-500">Everything happening in LabTrack.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Classes" value={fmt(d.counts.classes)} to="/classes" />
        <Stat label="Teachers" value={fmt(d.counts.faculty)} to="/admin/people?role=faculty" />
        <Stat label="Students" value={fmt(d.counts.student)} to="/admin/people?role=student" />
        <Stat label="NAS" value={fmt(d.counts.nas)} to="/admin/people?role=nas" />
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Reports to review" value={d.toReview} to="/admin/reports" tone={d.toReview ? 'text-flag' : undefined} />
        <Stat label="Requests with items out" value={fmt(d.outNow)} to="/desk" />
        <Stat label="Inventory items without stock" value={d.stockNotSet} to="/inventory" tone={d.stockNotSet ? 'text-amber-600' : undefined} />
      </div>

      {d.low.length > 0 && (
        <section className={`${card} border-2 border-red-100 dark:border-red-900/40`}>
          <h2 className="font-display font-semibold text-flag">Running low ({d.low.length})</h2>
          <p className="mb-3 text-sm text-slate-500">These items are at or below the level you set. Restock them before the next lab.</p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {d.low.slice(0, 5).map((x) => {
              const dept = d.depts.find((k) => k.id === x.department_id)
              return (
                <li key={x.item_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <Link to={`/inventory/${dept?.code.toLowerCase() ?? ''}`} className="min-w-0 truncate font-medium hover:text-link">
                    {x.name} <span className="font-normal text-slate-400">· {dept ? (LAB_NAME[dept.code] ?? dept.name) : ''}</span>
                  </Link>
                  <span className="shrink-0 font-semibold text-flag">
                    {x.available} of {x.total_qty} {x.unit} left
                  </span>
                </li>
              )
            })}
          </ul>
          {d.low.length > 5 && <p className="mt-2 text-sm text-slate-500">Open a lab's inventory and filter by "Running low" to see the rest.</p>}
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="font-display font-semibold text-slate-800 dark:text-white">Requests this week</h2>
          <p className="mb-4 text-sm text-slate-500">{d.requests.length} in the last 7 days</p>
          {byStage.length === 0 ? (
            <p className="text-sm text-slate-400">No requests this week.</p>
          ) : (
            <ul className="space-y-2">
              {byStage.map(({ s, n }) => (
                <li key={s} className="flex items-center gap-3 text-sm">
                  <span className="w-32 shrink-0 text-slate-600 sm:w-40 dark:text-slate-300">{STATUS_LABEL[s]}</span>
                  <span className="h-3 min-w-0 flex-1 rounded-full bg-slate-100 dark:bg-slate-700">
                    <span className="block h-3 rounded-full bg-link/80" style={{ width: `${(n / max) * 100}%`, minWidth: '0.75rem' }} />
                  </span>
                  <span className="w-6 shrink-0 text-right font-semibold">{n}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={card}>
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="font-display font-semibold text-slate-800 dark:text-white">Teachers and their classes</h2>
            {d.counts.faculty > TEACHERS_SHOWN && (
              <Link to="/admin/people?role=faculty" className="text-sm font-semibold text-link">
                See all {fmt(d.counts.faculty)}
              </Link>
            )}
          </div>
          {teachers.length === 0 ? (
            <p className="text-sm text-slate-400">No teachers yet. Make someone a teacher under People.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {teachers.map((t) => {
                const mine = t.classes
                return (
                  <li key={t.id} className="py-3">
                    <Link to={`/classes?teacher=${t.id}`} className="font-medium hover:text-link">
                      {personName(t)}
                    </Link>
                    {mine.length === 0 ? (
                      <p className="text-sm text-slate-400">No classes yet</p>
                    ) : (
                      <div className="mt-1 flex flex-wrap gap-2">
                        {mine.map((c) => (
                          <Link key={c.id} to={`/classes/${c.id}`} className="rounded-full bg-slate-100 px-3 py-1 text-xs hover:bg-slate-200 dark:bg-slate-700">
                            {c.subject_code} {c.section} · {c.class_members[0]?.count ?? 0} students
                          </Link>
                        ))}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
