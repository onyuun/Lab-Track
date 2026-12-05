import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatLabDate, type Experiment } from '../../lib/types'

type Grade = { experiment_id: string; score: number; remarks: string }
type Att = { session_date: string; status: string }

const STATUS_STYLE: Record<string, string> = {
  present: 'bg-green-100 text-green-700',
  late: 'bg-amber-100 text-amber-700',
  absent: 'bg-red-100 text-flag',
  excused: 'bg-slate-100 text-slate-600',
}

// A student's own grades and attendance in one class.
export default function MyRecord({ classId, userId, scale, experiments }: { classId: string; userId: string; scale: number; experiments: Experiment[] }) {
  const [grades, setGrades] = useState<Grade[] | null>(null)
  const [att, setAtt] = useState<Att[]>([])

  useEffect(() => {
    Promise.all([
      supabase.from('experiment_grades').select('experiment_id, score, remarks').eq('class_id', classId).eq('student_id', userId),
      supabase.from('attendance').select('session_date, status').eq('class_id', classId).eq('student_id', userId).order('session_date', { ascending: false }),
    ]).then(([g, a]) => {
      setGrades((g.data as Grade[]) ?? [])
      setAtt((a.data as Att[]) ?? [])
    })
  }, [classId, userId])

  if (!grades) return <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
  const count = (s: string) => att.filter((a) => a.status === s).length

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
        <h2 className="mb-3 font-display text-lg font-semibold text-slate-800 dark:text-white">My grades</h2>
        {experiments.length === 0 ? (
          <p className="text-sm text-slate-400">No experiments yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {experiments.map((e, i) => {
              const g = grades.find((x) => x.experiment_id === e.id)
              return (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate">
                    {i + 1}. {e.title}
                  </span>
                  <span className={g ? 'font-semibold' : 'text-sm text-slate-400'}>{g ? `${Number(g.score)} / ${scale}` : 'Not graded yet'}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
        <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">My attendance</h2>
        <p className="mb-3 text-sm text-slate-500">
          {count('present')} present · {count('late')} late · {count('absent')} absent{count('excused') ? ` · ${count('excused')} excused` : ''}
        </p>
        {att.length === 0 ? (
          <p className="text-sm text-slate-400">No attendance taken yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {att.map((a) => (
              <li key={a.session_date} className="flex items-center justify-between py-2.5">
                <span>{formatLabDate(a.session_date)}</span>
                <span className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[a.status]}`}>{a.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
