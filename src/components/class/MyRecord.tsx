import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatLabDate, todayPH, type Experiment } from '../../lib/types'
import MonthCalendar, { monthOf } from './MonthCalendar'
import { STATUSES, type Status } from './AttendanceTab'

type Grade = { experiment_id: string; score: number }
type Att = { session_date: string; status: Status }

const card = 'rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark'

// A student's own grades and attendance in one class.
export default function MyRecord({ classId, userId, scale, experiments }: { classId: string; userId: string; scale: number; experiments: Experiment[] }) {
  const [grades, setGrades] = useState<Grade[] | null>(null)
  const [att, setAtt] = useState<Att[]>([])
  const [month, setMonth] = useState(monthOf(todayPH()))
  const [picked, setPicked] = useState('')

  useEffect(() => {
    Promise.all([
      supabase.from('experiment_grades').select('experiment_id, score').eq('class_id', classId).eq('student_id', userId),
      supabase.from('attendance').select('session_date, status').eq('class_id', classId).eq('student_id', userId).order('session_date', { ascending: false }),
    ]).then(([g, a]) => {
      setGrades(((g.data as Grade[]) ?? []).map((x) => ({ ...x, score: Number(x.score) })))
      const list = (a.data as Att[]) ?? []
      setAtt(list)
      if (list[0]) setMonth(monthOf(list[0].session_date))
    })
  }, [classId, userId])

  if (!grades) return <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />

  const byDate = new Map(att.map((a) => [a.session_date, a.status]))
  const count = (s: Status) => att.filter((a) => a.status === s).length
  const rate = att.length ? Math.round(((count('present') + count('late')) / att.length) * 100) : null
  const scores = grades.map((g) => g.score)
  const average = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null
  const labs = new Map(experiments.filter((e) => e.lab_date).map((e) => [e.lab_date!, e.title]))
  const pickedStatus = picked ? byDate.get(picked) : undefined

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className={card}>
          <p className="text-sm text-slate-500">Grade average</p>
          <p className="font-display text-2xl font-bold text-slate-800 dark:text-white">
            {average ?? '–'}
            <span className="ml-1 text-sm font-normal text-slate-400">/ {scale}</span>
          </p>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-500">Graded</p>
          <p className="font-display text-2xl font-bold text-slate-800 dark:text-white">
            {grades.length}
            <span className="ml-1 text-sm font-normal text-slate-400">of {experiments.length}</span>
          </p>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-500">Attendance</p>
          <p className={`font-display text-2xl font-bold ${rate === null ? 'text-slate-800 dark:text-white' : rate >= 80 ? 'text-brand' : rate >= 60 ? 'text-amber-600' : 'text-flag'}`}>
            {rate === null ? '–' : `${rate}%`}
          </p>
        </div>
        <div className={card}>
          <p className="text-sm text-slate-500">Absences</p>
          <p className={`font-display text-2xl font-bold ${count('absent') ? 'text-flag' : 'text-slate-800 dark:text-white'}`}>
            {count('absent')}
            {count('late') > 0 && <span className="ml-1 text-sm font-normal text-slate-400">· {count('late')} late</span>}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}>
          <h2 className="mb-4 font-display text-lg font-semibold text-slate-800 dark:text-white">My grades</h2>
          {experiments.length === 0 ? (
            <p className="text-sm text-slate-400">No experiments yet.</p>
          ) : (
            <ul className="space-y-4">
              {experiments.map((e, i) => {
                const g = grades.find((x) => x.experiment_id === e.id)
                const p = g ? Math.min(100, (g.score / scale) * 100) : 0
                return (
                  <li key={e.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate">
                        <span className="font-semibold text-slate-400">Exp {i + 1}</span> {e.title.replace(/^Exp(eriment)?\s*\d+\s*[:.-]?\s*/i, '')}
                      </span>
                      <span className={g ? 'shrink-0 font-display font-bold' : 'shrink-0 text-slate-400'}>{g ? `${g.score} / ${scale}` : 'Not graded'}</span>
                    </div>
                    <span className="block h-2 rounded-full bg-slate-100 dark:bg-slate-700">
                      <span className={`block h-2 rounded-full ${p >= 75 ? 'bg-brand' : p >= 60 ? 'bg-amber-500' : 'bg-flag'}`} style={{ width: `${p}%` }} />
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className={card}>
          <h2 className="mb-3 font-display text-lg font-semibold text-slate-800 dark:text-white">My attendance</h2>
          <MonthCalendar
            month={month}
            onMonth={setMonth}
            selected={picked}
            onSelect={setPicked}
            today={todayPH()}
            look={(d) => {
              const st = byDate.get(d)
              const x = st && STATUSES.find((k) => k.s === st)
              return {
                tone: x ? x.soft : undefined,
                mark: labs.has(d) ? <span className="h-1.5 w-1.5 rounded-full bg-link" /> : undefined,
                title: [x?.label, labs.get(d)].filter(Boolean).join(' · '),
              }
            }}
          />
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            {STATUSES.map((x) => (
              <span key={x.s} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded ${x.dot}`} /> {x.label}
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-link" /> Lab day
            </span>
          </div>
          {picked && (
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-700/50">
              <b>{formatLabDate(picked)}</b>: {pickedStatus ? STATUSES.find((x) => x.s === pickedStatus)!.label : 'No attendance taken'}
              {labs.get(picked) && <span className="text-slate-500"> · {labs.get(picked)}</span>}
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
