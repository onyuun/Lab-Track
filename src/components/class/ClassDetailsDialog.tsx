import { useEffect, useState } from 'react'
import Modal from '../Modal'
import Avatar from '../Avatar'
import { supabase } from '../../lib/supabase'
import type { ClassRow } from '../../lib/types'

type Teacher = { full_name: string; email: string; avatar_url?: string | null }

// Everything a student needs to know about a class in one place: who teaches it, where and when.
export default function ClassDetailsDialog({ cls, teacher, onClose }: { cls: ClassRow; teacher: Teacher | null; onClose: () => void }) {
  const [lab, setLab] = useState('')
  useEffect(() => {
    if (!cls.department_id) return
    supabase
      .from('departments')
      .select('name')
      .eq('id', cls.department_id)
      .maybeSingle()
      .then(({ data }) => setLab(data?.name ?? ''))
  }, [cls.department_id])

  const rows: [string, string, string][] = [
    ['📍', 'Room', cls.room || 'Not set yet'],
    ['🗓️', 'Schedule', cls.schedule || 'Not set yet'],
    ['🧪', 'Lab', lab || '—'],
  ]

  return (
    <Modal title="Class details" onClose={onClose}>
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-800 dark:text-white">
            {cls.subject_code} – {cls.section}
          </h2>
          <p className="text-slate-500">{cls.subject_name}</p>
        </div>

        {teacher && (
          <div className="flex items-center gap-3 rounded-2xl bg-brand-soft/60 p-4 dark:bg-slate-700/50">
            <Avatar url={teacher.avatar_url} name={teacher.full_name || teacher.email} className="h-12 w-12 text-base" />
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">Teacher</p>
              <p className="truncate font-semibold text-slate-800 dark:text-white">{teacher.full_name || teacher.email}</p>
              <a href={`mailto:${teacher.email}`} className="truncate text-sm text-link">
                {teacher.email}
              </a>
            </div>
          </div>
        )}

        <dl className="grid gap-3 sm:grid-cols-3">
          {rows.map(([icon, label, value]) => (
            <div key={label} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-600">
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                <span aria-hidden className="mr-1">
                  {icon}
                </span>
                {label}
              </dt>
              <dd className={`mt-1 font-semibold ${value === 'Not set yet' ? 'text-slate-400' : 'text-slate-800 dark:text-white'}`}>{value}</dd>
            </div>
          ))}
        </dl>

        {cls.description && (
          <div>
            <p className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">About this class</p>
            <p className="text-sm whitespace-pre-line text-slate-700 dark:text-slate-200">{cls.description}</p>
          </div>
        )}
      </div>
    </Modal>
  )
}
