import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { downloadExcel } from '../../lib/excel'
import { formatLabDate } from '../../lib/types'

export type Student = { id: string; full_name: string; email: string }
type Status = 'present' | 'late' | 'absent' | 'excused'
type Row = { session_date: string; student_id: string; status: Status }

const STATUSES: { s: Status; label: string; short: string; on: string }[] = [
  { s: 'present', label: 'Present', short: 'P', on: 'bg-brand text-white' },
  { s: 'late', label: 'Late', short: 'L', on: 'bg-amber-500 text-white' },
  { s: 'absent', label: 'Absent', short: 'A', on: 'bg-flag text-white' },
  { s: 'excused', label: 'Excused', short: 'E', on: 'bg-slate-500 text-white' },
]

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const nameOf = (s: { full_name: string; email: string }) => s.full_name || s.email

// Teacher's attendance for the whole class: pick a day, tap a status for each student.
export default function AttendanceTab({ classId, students, canEdit, fileName }: { classId: string; students: Student[]; canEdit: boolean; fileName: string }) {
  const [rows, setRows] = useState<Row[]>([])
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const sorted = useMemo(() => [...students].sort((a, b) => nameOf(a).localeCompare(nameOf(b))), [students])

  const load = useCallback(async () => {
    const { data } = await supabase.from('attendance').select('session_date, student_id, status').eq('class_id', classId)
    setRows((data as Row[]) ?? [])
  }, [classId])

  useEffect(() => {
    load()
  }, [load])

  const dates = useMemo(() => [...new Set([...rows.map((r) => r.session_date), date])].sort().reverse(), [rows, date])
  const forDay = new Map(rows.filter((r) => r.session_date === date).map((r) => [r.student_id, r.status]))

  async function mark(studentIds: string[], status: Status) {
    setError('')
    const next = rows.filter((r) => !(r.session_date === date && studentIds.includes(r.student_id)))
    setRows([
      ...next,
      ...studentIds.map((id) => ({
        session_date: date,
        student_id: id,
        status,
      })),
    ])
    const { error } = await supabase.from('attendance').upsert(
      studentIds.map((id) => ({
        class_id: classId,
        session_date: date,
        student_id: id,
        status,
        updated_at: new Date().toISOString(),
      })),
    )
    if (error) {
      setError(error.message)
      load()
    }
  }

  function totals(id: string) {
    const mine = rows.filter((r) => r.student_id === id)
    return STATUSES.map((x) => mine.filter((r) => r.status === x.s).length)
  }

  function exportFile() {
    const days = [...new Set(rows.map((r) => r.session_date))].sort()
    const map = new Map(rows.map((r) => [`${r.student_id}|${r.session_date}`, r.status]))
    downloadExcel(
      `${fileName} attendance`,
      ['Student', 'Email', ...days, 'Present', 'Late', 'Absent', 'Excused'],
      sorted.map((s) => [nameOf(s), s.email, ...days.map((d) => map.get(`${s.id}|${d}`) ?? ''), ...totals(s.id)]),
    )
  }

  const unmarked = sorted.filter((s) => !forDay.has(s.id)).map((s) => s.id)

  return (
    <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="rounded-full bg-slate-100 px-4 py-2 text-sm dark:bg-slate-700"
            aria-label="Day"
          />
          <select
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-full bg-slate-100 px-4 py-2 text-sm dark:bg-slate-700"
            aria-label="Past days"
          >
            {dates.map((d) => (
              <option key={d} value={d}>
                {formatLabDate(d)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          {canEdit && unmarked.length > 0 && (
            <button onClick={() => mark(unmarked, 'present')} className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
              Mark the rest present
            </button>
          )}
          <button
            onClick={exportFile}
            disabled={!rows.length}
            className="rounded-full border-2 border-slate-200 px-4 py-1.5 text-sm font-semibold text-slate-600 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300"
          >
            Export to Excel
          </button>
        </div>
      </div>
      {error && <p className="mb-3 text-sm text-flag">{error}</p>}
      {sorted.length === 0 ? (
        <p className="text-sm text-slate-400">No students yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-700">
          {sorted.map((s) => {
            const cur = forDay.get(s.id)
            const t = totals(s.id)
            return (
              <li key={s.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-medium">{nameOf(s)}</p>
                  <p className="text-xs text-slate-400">
                    {t[0]} present · {t[1]} late · {t[2]} absent
                    {t[3] ? ` · ${t[3]} excused` : ''}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {STATUSES.map((x) => (
                    <button
                      key={x.s}
                      disabled={!canEdit}
                      onClick={() => mark([s.id], x.s)}
                      title={x.label}
                      className={`h-9 rounded-full px-3 text-sm font-semibold sm:w-24 ${cur === x.s ? x.on : 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'} ${canEdit ? '' : 'cursor-default'}`}
                    >
                      <span className="sm:hidden">{x.short}</span>
                      <span className="hidden sm:inline">{x.label}</span>
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
