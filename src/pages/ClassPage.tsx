import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import type { ClassRow } from '../lib/types'
import { FlaskTile } from '../components/ClassCard'

type Member = { student_id: string; joined_at: string; profiles: { full_name: string; email: string } | null }

export default function ClassPage() {
  const { id = '' } = useParams()
  const { session } = useAuth()
  const [cls, setCls] = useState<ClassRow | null | undefined>(undefined)
  const [teacher, setTeacher] = useState<{ full_name: string; email: string } | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [copied, setCopied] = useState(false)
  const isOwner = !!cls && cls.faculty_id === session?.user.id

  const load = useCallback(async () => {
    const { data } = await supabase.from('classes').select('*').eq('id', id).maybeSingle()
    setCls(data as ClassRow | null)
    if (!data) return
    const [{ data: t }, { data: m }] = await Promise.all([
      supabase.from('profiles').select('full_name, email').eq('id', data.faculty_id).maybeSingle(),
      supabase
        .from('class_members')
        .select('student_id, joined_at, profiles(full_name, email)')
        .eq('class_id', id)
        .order('joined_at'),
    ])
    setTeacher(t)
    setMembers((m as unknown as Member[]) ?? [])
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function removeStudent(studentId: string) {
    await supabase.from('class_members').delete().eq('class_id', id).eq('student_id', studentId)
    load()
  }

  function copyCode() {
    if (!cls) return
    navigator.clipboard.writeText(cls.join_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  if (cls === undefined) return <div className="mx-auto h-24 max-w-6xl animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
  if (cls === null)
    return (
      <div className="mx-auto max-w-6xl">
        <p className="text-slate-500">This class doesn't exist or you're not in it.</p>
        <Link to="/classes" className="mt-4 inline-block font-semibold text-link">
          Back to classes
        </Link>
      </div>
    )

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center gap-4">
        <div className="overflow-hidden rounded-2xl">
          <FlaskTile id={cls.id} size="h-16 w-16" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">
            {cls.subject_code} – {cls.section}
          </h1>
          <p className="truncate text-slate-500">
            {cls.subject_name}
            {cls.schedule && ` · ${cls.schedule}`}
            {!isOwner && teacher && ` · ${teacher.full_name || teacher.email}`}
          </p>
        </div>
      </div>

      {isOwner && (
        <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
          <div>
            <p className="text-sm text-slate-500">Class code: students enter this under “Join class”.</p>
            <p className="font-display text-4xl font-bold tracking-[0.25em] text-slate-800 dark:text-white">{cls.join_code}</p>
          </div>
          <button onClick={copyCode} className="rounded-full border-2 border-brand px-8 py-2 font-semibold text-brand hover:bg-green-50 dark:hover:bg-slate-700">
            {copied ? 'Copied!' : 'Copy code'}
          </button>
        </section>
      )}

      <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
        <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">Experiments</h2>
        <p className="mt-2 text-sm text-slate-400">
          {isOwner
            ? 'Adding experiments, with their materials and lab manual PDF, is the next feature.'
            : 'Your teacher has not added experiments yet.'}
        </p>
      </section>

      {isOwner && (
        <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
          <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">
            Students <span className="text-slate-400">({members.length})</span>
          </h2>
          {members.length === 0 ? (
            <p className="mt-2 text-sm text-slate-400">No students yet. Share the class code above.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">
              {members.map((m) => (
                <li key={m.student_id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{m.profiles?.full_name || '(no name yet)'}</p>
                    <p className="truncate text-sm text-slate-500">{m.profiles?.email}</p>
                  </div>
                  <button onClick={() => removeStudent(m.student_id)} className="shrink-0 text-sm text-slate-400 hover:text-flag">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
