import { useBackTo } from '../lib/back'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../lib/live'
import { useAuth } from '../auth/AuthProvider'
import { labsFor, loadDepartments, type Department } from '../lib/inventory'
import { todayPH } from '../lib/types'

type Material = { item_id: string | null; item_name: string; unit: string; per_group: number }
type Session = {
  experiment_id: string
  title: string
  lab_date: string
  groups_choose_materials: boolean
  class_id: string
  class_label: string
  subject_name: string
  schedule: string
  room: string | null
  department_id: number | null
  teacher: string | null
  groups: number
  requested: number
  materials: Material[]
}
type Stock = { item_id: string; name: string; unit: string; total_qty: number; out_now: number; reserved: number }
type Need = { key: string; item_id: string | null; name: string; unit: string; needed: number; left: number }

const card = 'rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark'
const RANGES = [
  { key: 'today', label: 'Today', days: [0, 0] },
  { key: 'tomorrow', label: 'Tomorrow', days: [1, 1] },
  { key: 'week', label: 'Next 7 days', days: [0, 7] },
] as const

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dayLabel = (iso: string, today: string) => {
  const nice = new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })
  if (iso === today) return `Today · ${nice}`
  if (iso === addDays(today, 1)) return `Tomorrow · ${nice}`
  return nice
}

// What each lab day needs, added up over every group, so the NAS can set it out before students come.
export default function Prep() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('week')
  const [depts, setDepts] = useState<Department[]>([])
  const [lab, setLab] = useState<number>(0) // 0 = all labs
  const [data, setData] = useState<{ sessions: Session[]; stock: Stock[] } | null>(null)
  const [error, setError] = useState('')
  const today = todayPH()

  useEffect(() => {
    loadDepartments({ inUse: true }).then((d) => setDepts(labsFor(d, profile)))
  }, [profile])
  useEffect(() => {
    if (profile && !isAdmin && profile.department_id) setLab(profile.department_id)
  }, [profile, isAdmin])

  const load = useCallback(async () => {
    const r = RANGES.find((x) => x.key === range)!
    const { data, error } = await supabase.rpc('prep_list', {
      p_from: addDays(today, r.days[0]),
      p_to: addDays(today, r.days[1]),
      p_department: lab || null,
    })
    if (error) {
      setError(error.message.includes('prep_list') ? 'The prep list needs a database update. Ask the admin to run the latest SQL file.' : error.message)
      setData({ sessions: [], stock: [] })
      return
    }
    setError('')
    setData(data as { sessions: Session[]; stock: Stock[] })
  }, [range, lab, today])

  useEffect(() => {
    load()
  }, [load])
  useLive(load, 30000)

  const stock = useMemo(() => new Map((data?.stock ?? []).map((s) => [s.item_id, s])), [data])
  const days = useMemo(() => {
    const by = new Map<string, Session[]>()
    for (const s of data?.sessions ?? []) by.set(s.lab_date, [...(by.get(s.lab_date) ?? []), s])
    return [...by.entries()]
  }, [data])

  const chip = (on: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-semibold ${on ? 'bg-brand text-white' : 'bg-white text-slate-500 shadow-sm dark:bg-card-dark'}`
  const labName = depts.find((d) => d.id === lab)?.name

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">Prep list</h1>
          <p className="text-slate-500">What upcoming labs need, for every group, so you can set it out before students arrive.</p>
          <p className="hidden text-sm text-slate-500 print:block">{labName ?? 'All labs'} · printed {new Date().toLocaleString()}</p>
        </div>
        <button onClick={() => window.print()} className="no-print btn-soft">
          Print
        </button>
      </div>

      <div className="no-print mb-5 flex flex-wrap items-center gap-3">
        <div className="inline-flex gap-1 rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${range === r.key ? 'bg-brand text-white' : 'text-slate-500'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {isAdmin && depts.length > 1 && (
          <div className="flex flex-wrap gap-2">
            <button className={chip(lab === 0)} onClick={() => setLab(0)}>
              All labs
            </button>
            {depts.map((d) => (
              <button key={d.id} className={chip(lab === d.id)} onClick={() => setLab(d.id)}>
                {d.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <p className="mb-4 text-sm text-flag">{error}</p>}

      {data === null ? (
        <div className="h-32 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : days.length === 0 ? (
        <div className={`${card} p-8 text-center text-slate-400`}>
          No labs scheduled {range === 'today' ? 'today' : range === 'tomorrow' ? 'tomorrow' : 'in the next 7 days'}
          {labName ? ` in the ${labName}` : ''}. Labs show up here once a teacher sets an experiment's lab date.
        </div>
      ) : (
        <div className="space-y-8">
          {days.map(([date, sessions]) => (
            <Day key={date} title={dayLabel(date, today)} isToday={date === today} sessions={sessions} stock={stock} />
          ))}
        </div>
      )}
    </div>
  )
}

function Day({ title, isToday, sessions, stock }: { title: string; isToday: boolean; sessions: Session[]; stock: Map<string, Stock> }) {
  const backState = useBackTo('prep list')
  // Add up every class's materials for the day. "left" = what groups that haven't asked yet will still need.
  const needs = useMemo(() => {
    const m = new Map<string, Need>()
    for (const s of sessions) {
      const groups = Math.max(s.groups, 0)
      for (const x of s.materials) {
        const key = x.item_id ?? `name:${x.item_name.toLowerCase()}`
        const n = m.get(key) ?? { key, item_id: x.item_id, name: x.item_name, unit: x.unit, needed: 0, left: 0 }
        n.needed += x.per_group * groups
        n.left += x.per_group * Math.max(groups - s.requested, 0)
        m.set(key, n)
      }
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [sessions])

  const status = (n: Need) => {
    const st = n.item_id ? stock.get(n.item_id) : undefined
    if (!st) return { text: 'Not in inventory', style: 'text-slate-500' }
    if (st.total_qty === 0) return { text: 'Stock not set', style: 'text-amber-600' }
    if (n.needed > st.total_qty) return { text: `Short by ${n.needed - st.total_qty}`, style: 'font-semibold text-flag' }
    const free = st.total_qty - st.out_now - st.reserved
    if (isToday && n.left > free) return { text: `Only ${Math.max(free, 0)} free right now`, style: 'font-semibold text-amber-600' }
    return { text: 'Enough', style: 'text-green-700 dark:text-green-300' }
  }
  const short = needs.filter((n) => status(n).style.includes('flag')).length
  const noGroups = sessions.filter((s) => s.groups === 0)

  return (
    <section className="break-inside-avoid-page">
      <h2 className="mb-3 font-display text-lg font-semibold text-slate-700 dark:text-slate-200">{title}</h2>

      <div className={`${card} mb-4`}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display font-semibold text-slate-800 dark:text-white">Set out for this day</h3>
          <p className="text-sm text-slate-500">
            {sessions.length} lab{sessions.length > 1 ? 's' : ''} · {sessions.reduce((a, s) => a + s.groups, 0)} groups
            {short > 0 && <span className="ml-2 font-semibold text-flag">· {short} item{short > 1 ? 's' : ''} short</span>}
          </p>
        </div>
        {needs.length === 0 ? (
          <p className="text-sm text-slate-400">These experiments don't list any materials yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-semibold tracking-wide text-slate-400 uppercase dark:border-slate-700">
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3 text-right">Needed</th>
                  <th className="py-2 pr-3 text-right">In stock</th>
                  {isToday && <th className="py-2 pr-3 text-right">Still to hand out</th>}
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {needs.map((n) => {
                  const st = n.item_id ? stock.get(n.item_id) : undefined
                  const s = status(n)
                  return (
                    <tr key={n.key}>
                      <td className="py-2 pr-3">
                        {n.item_id ? (
                          <Link to={`/inventory/item/${n.item_id}`} state={backState} className="hover:text-link">
                            {n.name}
                          </Link>
                        ) : (
                          n.name
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right font-semibold">
                        {n.needed} <span className="font-normal text-slate-400">{n.unit}</span>
                      </td>
                      <td className="py-2 pr-3 text-right">{st ? st.total_qty : '–'}</td>
                      {isToday && <td className="py-2 pr-3 text-right">{n.left}</td>}
                      <td className={`py-2 text-right ${s.style}`}>{s.text}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {noGroups.length > 0 && (
          <p className="mt-3 text-sm text-amber-700 dark:text-amber-300">
            {noGroups.map((s) => s.class_label).join(', ')} {noGroups.length > 1 ? "don't" : "doesn't"} have groups yet, so {noGroups.length > 1 ? 'they' : 'it'}{' '}
            {noGroups.length > 1 ? "aren't" : "isn't"} counted.
          </p>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {sessions.map((s) => (
          <div key={s.experiment_id} className={`${card} break-inside-avoid`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display font-semibold text-slate-800 dark:text-white">{s.class_label}</p>
                <p className="text-sm text-slate-500">{[s.schedule, s.room, s.teacher].filter(Boolean).join(' · ')}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  s.groups > 0 && s.requested >= s.groups
                    ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {s.requested} of {s.groups} groups asked
              </span>
            </div>
            <p className="mt-2 font-semibold text-slate-700 dark:text-slate-200">{s.title}</p>
            {s.groups_choose_materials && (
              <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">Groups pick their own parts, so this is only the teacher's starting list.</p>
            )}
            {s.materials.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-sm text-slate-600 dark:text-slate-300">
                {s.materials.map((m) => (
                  <li key={`${m.item_id ?? m.item_name}`} className="flex justify-between gap-3">
                    <span className="min-w-0">{m.item_name}</span>
                    <span className="shrink-0 text-slate-500">
                      {m.per_group} per group{s.groups > 0 && <b className="ml-1 text-slate-700 dark:text-slate-200">= {m.per_group * s.groups}</b>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
