import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { downloadExcel } from '../../lib/excel'
import { formatLabDate, todayPH } from '../../lib/types'
import MonthCalendar, { monthOf } from './MonthCalendar'

export type Student = { id: string; full_name: string; email: string }
export type Status = 'present' | 'late' | 'absent' | 'excused'
type Row = { session_date: string; student_id: string; status: Status }

export const STATUSES: { s: Status; label: string; on: string; soft: string; dot: string }[] = [
  { s: 'present', label: 'Present', on: 'bg-emerald-500 text-white', soft: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200', dot: 'bg-emerald-500' },
  { s: 'late', label: 'Late', on: 'bg-amber-500 text-white', soft: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200', dot: 'bg-amber-500' },
  { s: 'absent', label: 'Absent', on: 'bg-flag text-white', soft: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200', dot: 'bg-flag' },
  { s: 'excused', label: 'Excused', on: 'bg-slate-500 text-white', soft: 'bg-slate-200 text-slate-700 dark:bg-slate-600 dark:text-slate-100', dot: 'bg-slate-400' },
]
export const nameOf = (s: { full_name: string; email: string }) => s.full_name || s.email
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0)

// Teacher's attendance: a calendar of class days, the roster for the picked day, and a summary per student.
export default function AttendanceTab({
  classId,
  students,
  labDates,
  canEdit,
  fileName,
}: {
  classId: string
  students: Student[]
  labDates: string[]
  canEdit: boolean
  fileName: string
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [date, setDate] = useState(todayPH())
  const [month, setMonth] = useState(monthOf(todayPH()))
  const [view, setView] = useState<'day' | 'summary'>('day')
  const [find, setFind] = useState('')
  const [error, setError] = useState('')
  const sorted = useMemo(() => [...students].sort((a, b) => nameOf(a).localeCompare(nameOf(b))), [students])

  const load = useCallback(async () => {
    const { data } = await supabase.from('attendance').select('session_date, student_id, status').eq('class_id', classId)
    setRows((data as Row[]) ?? [])
  }, [classId])

  useEffect(() => {
    load()
  }, [load])

  const byDay = useMemo(() => {
    const m = new Map<string, Row[]>()
    rows.forEach((r) => m.set(r.session_date, [...(m.get(r.session_date) ?? []), r]))
    return m
  }, [rows])
  const days = [...byDay.keys()].sort()
  const forDay = new Map((byDay.get(date) ?? []).map((r) => [r.student_id, r.status]))
  const labs = new Set(labDates)

  async function mark(ids: string[], status: Status | null) {
    if (!canEdit || !ids.length) return
    setError('')
    const rest = rows.filter((r) => !(r.session_date === date && ids.includes(r.student_id)))
    setRows(status ? [...rest, ...ids.map((id) => ({ session_date: date, student_id: id, status }))] : rest)
    const { error } = status
      ? await supabase.from('attendance').upsert(ids.map((id) => ({ class_id: classId, session_date: date, student_id: id, status, updated_at: new Date().toISOString() })))
      : await supabase.from('attendance').delete().eq('class_id', classId).eq('session_date', date).in('student_id', ids)
    if (error) {
      setError(error.message)
      load()
    }
  }

  function totals(id: string) {
    const mine = rows.filter((r) => r.student_id === id)
    const c = Object.fromEntries(STATUSES.map((x) => [x.s, mine.filter((r) => r.status === x.s).length])) as Record<Status, number>
    return { ...c, rate: pct(c.present + c.late, days.length) }
  }

  function exportFile() {
    const map = new Map(rows.map((r) => [`${r.student_id}|${r.session_date}`, r.status]))
    downloadExcel(
      `${fileName} attendance`,
      ['Student', 'Email', ...days, 'Present', 'Late', 'Absent', 'Excused', 'Attendance %'],
      sorted.map((s) => {
        const t = totals(s.id)
        return [nameOf(s), s.email, ...days.map((d) => map.get(`${s.id}|${d}`) ?? ''), t.present, t.late, t.absent, t.excused, t.rate]
      }),
    )
  }

  const dayCount = (st: Status) => [...forDay.values()].filter((x) => x === st).length
  const unmarked = sorted.filter((s) => !forDay.has(s.id)).map((s) => s.id)
  const toggle = 'rounded-full px-4 py-1.5 text-sm font-semibold'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          <button className={`${toggle} ${view === 'day' ? 'bg-brand text-white' : 'text-slate-500'}`} onClick={() => setView('day')}>
            Take attendance
          </button>
          <button className={`${toggle} ${view === 'summary' ? 'bg-brand text-white' : 'text-slate-500'}`} onClick={() => setView('summary')}>
            Summary
          </button>
        </div>
        <button
          onClick={exportFile}
          disabled={!rows.length}
          className="rounded-full border-2 border-slate-200 bg-white px-4 py-1.5 text-sm font-semibold text-slate-600 disabled:opacity-40 dark:border-slate-600 dark:bg-card-dark dark:text-slate-300"
        >
          Export to Excel
        </button>
      </div>
      {error && <p className="text-sm text-flag">{error}</p>}

      {view === 'day' ? (
        <div className="grid gap-5 lg:grid-cols-[20rem_1fr]">
          <section className="self-start rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark">
            <MonthCalendar
              month={month}
              onMonth={setMonth}
              selected={date}
              onSelect={setDate}
              today={todayPH()}
              look={(d) => {
                const r = byDay.get(d)
                const bad = r?.filter((x) => x.status === 'absent').length ?? 0
                return {
                  tone: r ? (bad ? 'bg-amber-50 text-slate-800 dark:bg-amber-900/30 dark:text-white' : 'bg-emerald-50 text-slate-800 dark:bg-emerald-900/30 dark:text-white') : undefined,
                  mark: (
                    <>
                      {r && <span className={`h-1.5 w-1.5 rounded-full ${bad ? 'bg-amber-500' : 'bg-emerald-500'}`} />}
                      {labs.has(d) && <span className="h-1.5 w-1.5 rounded-full bg-link" />}
                    </>
                  ),
                  title: [r ? `${r.length} marked` : '', labs.has(d) ? 'Lab day' : ''].filter(Boolean).join(' · '),
                }
              }}
            />
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Taken
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-500" /> Has absences
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-link" /> Lab day
              </span>
            </div>
          </section>

          <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-display text-lg font-semibold text-slate-800 dark:text-white">{formatLabDate(date)}</p>
                <p className="text-sm text-slate-500">
                  {STATUSES.map((x) => `${dayCount(x.s)} ${x.label.toLowerCase()}`).join(' · ')}
                  {unmarked.length > 0 && ` · ${unmarked.length} not marked`}
                </p>
              </div>
              {canEdit && unmarked.length > 0 && (
                <button onClick={() => mark(unmarked, 'present')} className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
                  Mark the rest present
                </button>
              )}
            </div>
            {sorted.length === 0 ? (
              <p className="text-sm text-slate-400">No students yet.</p>
            ) : (
              <>
              {sorted.length > 8 && (
                <input
                  className="mb-2 w-full rounded-full bg-slate-100 px-4 py-2 text-sm outline-none dark:bg-slate-700"
                  placeholder="Search students"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                />
              )}
              <ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-slate-700">
                {sorted.filter((s) => !find.trim() || nameOf(s).toLowerCase().includes(find.trim().toLowerCase())).map((s) => {
                  const cur = forDay.get(s.id)
                  return (
                    <li key={s.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${cur ? STATUSES.find((x) => x.s === cur)!.dot : 'bg-slate-200 dark:bg-slate-600'}`} />
                        <span className="truncate font-medium">{nameOf(s)}</span>
                      </span>
                      <div className="grid grid-cols-4 gap-1 rounded-full bg-slate-100 p-1 sm:w-80 dark:bg-slate-700">
                        {STATUSES.map((x) => (
                          <button
                            key={x.s}
                            disabled={!canEdit}
                            onClick={() => mark([s.id], cur === x.s ? null : x.s)}
                            className={`rounded-full py-1.5 text-xs font-semibold transition ${cur === x.s ? x.on : 'text-slate-500 dark:text-slate-300'} ${canEdit ? 'hover:bg-white/70 dark:hover:bg-slate-600' : 'cursor-default'}`}
                          >
                            {x.label}
                          </button>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ul>
              </>
            )}
          </section>
        </div>
      ) : (
        <section className="max-h-[70vh] overflow-auto rounded-2xl bg-white shadow-sm dark:bg-card-dark">
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-card-dark">
              <tr>
                <th className="px-5 py-3">Student</th>
                {STATUSES.map((x) => (
                  <th key={x.s} className="px-3 py-3 text-center">
                    {x.label}
                  </th>
                ))}
                <th className="px-5 py-3">Attendance ({days.length} days)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {sorted.map((s) => {
                const t = totals(s.id)
                return (
                  <tr key={s.id}>
                    <td className="px-5 py-2.5 font-medium">{nameOf(s)}</td>
                    {STATUSES.map((x) => (
                      <td key={x.s} className="px-3 py-2.5 text-center">
                        {t[x.s] ? <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${x.soft}`}>{t[x.s]}</span> : <span className="text-slate-300">0</span>}
                      </td>
                    ))}
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-24 rounded-full bg-slate-100 dark:bg-slate-700">
                          <span className={`block h-2 rounded-full ${t.rate >= 80 ? 'bg-brand' : t.rate >= 60 ? 'bg-amber-500' : 'bg-flag'}`} style={{ width: `${t.rate}%` }} />
                        </span>
                        <span className="w-10 text-right font-semibold">{days.length ? `${t.rate}%` : '–'}</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="px-5 py-3 text-xs text-slate-400">Attendance counts present and late. Excused days still count as class days.</p>
        </section>
      )}
    </div>
  )
}
