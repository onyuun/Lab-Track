import { useBackTo } from '../../lib/back'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { downloadExcelSheets } from '../../lib/excel'
import { peso, timeOf } from '../../lib/types'
import type { Department } from '../../lib/inventory'

type Insights = {
  total: number
  borrowed: number
  trend: { week: string; dept: number; n: number }[]
  busy: { dow: number; hour: number; n: number }[]
  top_items: { name: string; dept: number; qty: number; times: number }[]
  problem_items: { name: string; dept: number; problems: number; times: number; rate: number }[]
  charges: { to_review: number; sent_count: number; sent_total: number; by_lab: { dept: number; total: number; n: number }[] }
  overdue: { id: string; code: string | null; group_name: string; class_label: string; dept: number; due_at: string }[]
  overdue_count: number
  late_by_class: { class_label: string; late: number; total: number }[]
}

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'
const RANGES = [
  { key: '7', label: 'Last 7 days', days: 7 },
  { key: '30', label: 'Last 30 days', days: 30 },
  { key: '120', label: 'This semester', days: 120 },
  { key: 'custom', label: 'Custom', days: 0 },
] as const
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const HOURS = Array.from({ length: 12 }, (_, i) => i + 7) // 7 AM – 6 PM
const iso = (d: Date) => d.toLocaleDateString('en-CA')
const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`
const shortDate = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function Tile({ label, value, sub, tone = 'text-slate-800 dark:text-white' }: { label: string; value: string | number; sub?: string; tone?: string }) {
  return (
    <div className={card}>
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 font-display text-3xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  )
}

function BarList({ rows, empty }: { rows: { label: string; sub?: string; value: number; text: string }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-slate-400">{empty}</p>
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label + r.sub} className="group text-sm" title={`${r.label}: ${r.text}`}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate">
              {r.label}
              {r.sub && <span className="text-slate-400"> · {r.sub}</span>}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{r.text}</span>
          </div>
          <span className="mt-1 block h-2 rounded-full bg-slate-100 dark:bg-slate-700">
            <span
              className="block h-2 rounded-full bg-brand transition-all group-hover:bg-brand-dark"
              style={{ width: `${(r.value / max) * 100}%`, minWidth: '0.5rem' }}
            />
          </span>
        </li>
      ))}
    </ul>
  )
}

// Analytics for the Admin: borrowing trend, busy hours, items, charges and late returns.
export default function Insights({ depts }: { depts: Department[] }) {
  const backState = useBackTo('dashboard')
  const [range, setRange] = useState<(typeof RANGES)[number]['key']>('30')
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 864e5)))
  const [to, setTo] = useState(iso(new Date()))
  const [lab, setLab] = useState<number | null>(null)
  const [data, setData] = useState<Insights | null>(null)
  const [error, setError] = useState('')

  const span = useMemo(() => {
    const r = RANGES.find((x) => x.key === range)!
    if (range === 'custom') return { from: new Date(`${from}T00:00:00`), to: new Date(new Date(`${to}T00:00:00`).getTime() + 864e5) }
    return { from: new Date(Date.now() - r.days * 864e5), to: new Date(Date.now() + 60000) }
  }, [range, from, to])

  useEffect(() => {
    setData(null)
    setError('')
    supabase
      .rpc('admin_insights', { p_from: span.from.toISOString(), p_to: span.to.toISOString(), p_department: lab })
      .then(({ data, error }) => (error ? setError(error.message) : setData(data as Insights)))
  }, [span, lab])

  const labName = (id: number) => depts.find((d) => d.id === id)?.name ?? ''
  const chip = (on: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-semibold transition ${on ? 'bg-brand text-white' : 'bg-white text-slate-600 shadow-sm hover:bg-brand-soft dark:bg-card-dark dark:text-slate-300'}`

  // Weekly totals (one series; the lab filter narrows it).
  const weeks = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of data?.trend ?? []) m.set(t.week, (m.get(t.week) ?? 0) + t.n)
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, n]) => ({ week, n }))
  }, [data])
  const weekMax = Math.max(1, ...weeks.map((w) => w.n))
  const busyMax = Math.max(1, ...(data?.busy ?? []).map((b) => b.n))
  const busyAt = (dow: number, hour: number) => data?.busy.find((b) => b.dow === dow && b.hour === hour)?.n ?? 0
  const peak = data?.busy.length ? data.busy.reduce((a, b) => (b.n > a.n ? b : a)) : null

  async function exportExcel() {
    if (!data) return
    const tag = `${iso(span.from)}_to_${iso(new Date(span.to.getTime() - 1))}${lab ? '_' + (depts.find((d) => d.id === lab)?.code ?? '') : ''}`
    await downloadExcelSheets(`labtrack-insights_${tag}`, [
      { name: 'Requests per week', header: ['Week of', 'Lab', 'Requests'], rows: data.trend.map((t) => [t.week, labName(t.dept), t.n]) },
      {
        name: 'Most borrowed',
        header: ['Item', 'Lab', 'Quantity', 'Times borrowed'],
        rows: data.top_items.map((t) => [t.name, labName(t.dept), t.qty, t.times]),
      },
      {
        name: 'Problem items',
        header: ['Item', 'Lab', 'Problems', 'Times borrowed', 'Problem rate %'],
        rows: data.problem_items.map((t) => [t.name, labName(t.dept), t.problems, t.times, t.rate]),
      },
      { name: 'Charges by lab', header: ['Lab', 'Charges sent', 'Total (PHP)'], rows: data.charges.by_lab.map((c) => [labName(c.dept), c.n, Number(c.total)]) },
      {
        name: 'Overdue now',
        header: ['Code', 'Group', 'Class', 'Lab', 'Due'],
        rows: data.overdue.map((o) => [o.code, o.group_name, o.class_label, labName(o.dept), new Date(o.due_at).toLocaleString()]),
      },
      { name: 'Late returns', header: ['Class', 'Late', 'Returns'], rows: data.late_by_class.map((c) => [c.class_label, c.late, c.total]) },
    ])
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-800 dark:text-white">Insights</h2>
          <p className="text-sm text-slate-500">How the labs are being used.</p>
        </div>
        <button onClick={exportExcel} disabled={!data} className="btn-soft">
          ⬇ Export to Excel
        </button>
      </div>

      {/* Filters: one row above the charts */}
      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <button key={r.key} onClick={() => setRange(r.key)} className={chip(range === r.key)}>
            {r.label}
          </button>
        ))}
        {range === 'custom' && (
          <span className="flex items-center gap-2 text-sm">
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-full bg-white px-3 py-1.5 shadow-sm dark:bg-card-dark"
            />
            to
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-full bg-white px-3 py-1.5 shadow-sm dark:bg-card-dark"
            />
          </span>
        )}
        <span className="mx-1 hidden h-6 w-px bg-slate-300 sm:block dark:bg-slate-600" />
        <button onClick={() => setLab(null)} className={chip(lab === null)}>
          All labs
        </button>
        {depts.map((d) => (
          <button key={d.id} onClick={() => setLab(d.id)} className={chip(lab === d.id)}>
            {d.name}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-flag">{error}</p>}
      {!data && !error && <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Tile label="Requests" value={data.total.toLocaleString()} sub={`${data.borrowed.toLocaleString()} handed out`} />
            <Tile label="Overdue right now" value={data.overdue_count} tone={data.overdue_count ? 'text-flag' : undefined} />
            <Tile label="Charges to review" value={data.charges.to_review} tone={data.charges.to_review ? 'text-amber-600' : undefined} />
            <Tile
              label="Sent to accounting"
              value={peso(data.charges.sent_total)}
              sub={`${data.charges.sent_count} charge${data.charges.sent_count === 1 ? '' : 's'}`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className={card}>
              <h3 className="font-display font-semibold text-slate-800 dark:text-white">Requests per week</h3>
              <p className="mb-4 text-sm text-slate-500">{lab ? labName(lab) : 'All labs'}</p>
              {weeks.length === 0 ? (
                <p className="text-sm text-slate-400">No requests in this period.</p>
              ) : (
                <div className="flex h-44 items-end gap-1.5 border-b border-slate-200 dark:border-slate-600">
                  {weeks.map((w) => (
                    <div key={w.week} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                      <span className="pointer-events-none absolute -top-1 z-10 -translate-y-full rounded-lg bg-slate-800 px-2 py-1 text-xs whitespace-nowrap text-white opacity-0 transition group-hover:opacity-100">
                        Week of {shortDate(w.week)}: {w.n}
                      </span>
                      <span
                        className="w-full max-w-10 rounded-t bg-brand group-hover:bg-brand-dark"
                        style={{ height: `${(w.n / weekMax) * 100}%`, minHeight: 3 }}
                      />
                    </div>
                  ))}
                </div>
              )}
              {weeks.length > 0 && (
                <div className="mt-1 flex justify-between text-xs text-slate-400">
                  <span>{shortDate(weeks[0].week)}</span>
                  {weeks.length > 1 && <span>{shortDate(weeks[weeks.length - 1].week)}</span>}
                </div>
              )}
            </div>

            <div className={card}>
              <h3 className="font-display font-semibold text-slate-800 dark:text-white">Busiest times</h3>
              <p className="mb-4 text-sm text-slate-500">
                {peak ? `Peak: ${['', ...DAYS, 'Sun'][peak.dow]} around ${hourLabel(peak.hour)}m` : 'When requests are sent'}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-0.5 text-xs">
                  <thead>
                    <tr>
                      <th />
                      {HOURS.map((h) => (
                        <th key={h} className="font-normal text-slate-400">
                          {h % 2 ? '' : hourLabel(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map((d, i) => (
                      <tr key={d}>
                        <th className="pr-2 text-left font-normal text-slate-500">{d}</th>
                        {HOURS.map((h) => {
                          const n = busyAt(i + 1, h)
                          return (
                            <td
                              key={h}
                              title={`${d} ${hourLabel(h)}m: ${n} request${n === 1 ? '' : 's'}`}
                              className="h-6 min-w-5 rounded bg-slate-100 dark:bg-slate-700"
                              style={n ? { backgroundColor: `rgba(74,124,232,${0.18 + 0.82 * (n / busyMax)})` } : undefined}
                            />
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-slate-400">Darker = more requests. Hover a square for the count.</p>
            </div>

            <div className={card}>
              <h3 className="mb-4 font-display font-semibold text-slate-800 dark:text-white">Most borrowed items</h3>
              <BarList
                empty="Nothing handed out in this period."
                rows={data.top_items.map((t) => ({ label: t.name, sub: lab ? undefined : labName(t.dept), value: t.qty, text: `${t.qty} pcs · ${t.times}×` }))}
              />
            </div>

            <div className={card}>
              <h3 className="font-display font-semibold text-slate-800 dark:text-white">Items with the most problems</h3>
              <p className="mb-4 text-sm text-slate-500">Broken or missing, out of times borrowed</p>
              <BarList
                empty="No problems reported in this period. 🎉"
                rows={data.problem_items.map((t) => ({
                  label: t.name,
                  sub: lab ? undefined : labName(t.dept),
                  value: t.problems,
                  text: `${t.problems} of ${t.times} (${t.rate}%)`,
                }))}
              />
            </div>

            <div className={card}>
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h3 className="font-display font-semibold text-slate-800 dark:text-white">Overdue right now</h3>
                <Link to="/desk" className="text-sm font-semibold text-link">
                  Lab desk →
                </Link>
              </div>
              {data.overdue.length === 0 ? (
                <p className="text-sm text-slate-400">Nothing overdue. ✅</p>
              ) : (
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-700">
                  {data.overdue.map((o) => (
                    <li key={o.id}>
                      <Link to={`/requests/${o.id}`} state={backState} className="flex items-center justify-between gap-3 py-2 text-sm hover:text-link">
                        <span className="min-w-0 truncate">
                          <span className="font-medium">{o.group_name}</span> · {o.class_label}
                          {!lab && <span className="text-slate-400"> · {labName(o.dept)}</span>}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-flag">
                          due {new Date(o.due_at).toDateString() === new Date().toDateString() ? timeOf(o.due_at) : new Date(o.due_at).toLocaleDateString()}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {data.overdue_count > data.overdue.length && <p className="mt-2 text-xs text-slate-400">Showing the {data.overdue.length} most overdue.</p>}
            </div>

            <div className={card}>
              <h3 className="font-display font-semibold text-slate-800 dark:text-white">Late returns by class</h3>
              <p className="mb-4 text-sm text-slate-500">Returned after the due time</p>
              <BarList
                empty="Every class returned on time. ✅"
                rows={data.late_by_class.map((c) => ({ label: c.class_label, value: c.late, text: `${c.late} of ${c.total} late` }))}
              />
              {data.charges.by_lab.length > 0 && !lab && (
                <>
                  <h3 className="mt-6 mb-3 font-display font-semibold text-slate-800 dark:text-white">Charges sent, by lab</h3>
                  <BarList
                    rows={data.charges.by_lab.map((c) => ({ label: labName(c.dept), value: Number(c.total), text: `${peso(c.total)} · ${c.n}` }))}
                    empty=""
                  />
                </>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
