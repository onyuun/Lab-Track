import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { formatLabDate, type ClassRow, type Experiment } from '../lib/types'
import ManualCard from '../components/ManualCard'
import { FlaskTile } from '../components/ClassCard'
import GroupsCard from '../components/GroupsCard'
import AttendanceTab from '../components/class/AttendanceTab'
import GradesTab from '../components/class/GradesTab'
import MyRecord from '../components/class/MyRecord'
import EndClassCard from '../components/class/EndClassCard'
import Announcements from '../components/class/Announcements'

type Tab = 'overview' | 'attendance' | 'grades' | 'record'

type Member = {
  student_id: string
  joined_at: string
  profiles: { full_name: string; email: string } | null
}

export default function ClassPage() {
  const { id = '' } = useParams()
  const { session, profile } = useAuth()
  const overseer = profile?.role === 'admin' || profile?.role === 'nas'
  const [cls, setCls] = useState<ClassRow | null | undefined>(undefined)
  const [teacher, setTeacher] = useState<{
    full_name: string
    email: string
  } | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [experiments, setExperiments] = useState<(Experiment & { experiment_materials: { count: number }[] })[]>([])
  const [copied, setCopied] = useState(false)
  const isOwner = !!cls && cls.faculty_id === session?.user.id
  const isAdmin = profile?.role === 'admin'
  const [params, setParams] = useSearchParams()
  const tabs: { t: Tab; label: string }[] =
    isOwner || isAdmin
      ? [
          { t: 'overview', label: 'Overview' },
          { t: 'attendance', label: 'Attendance' },
          { t: 'grades', label: 'Grades' },
        ]
      : profile?.role === 'student'
        ? [
            { t: 'overview', label: 'Overview' },
            { t: 'record', label: 'My grades & attendance' },
          ]
        : []
  const tab = (tabs.find((x) => x.t === params.get('tab'))?.t ?? 'overview') as Tab

  const load = useCallback(async () => {
    const { data } = await supabase.from('classes').select('*').eq('id', id).maybeSingle()
    setCls(data as ClassRow | null)
    if (!data) return
    const [{ data: t }, { data: m }, { data: e }] = await Promise.all([
      supabase.from('profiles').select('full_name, email').eq('id', data.faculty_id).maybeSingle(),
      supabase.from('class_members').select('student_id, joined_at, profiles(full_name, email)').eq('class_id', id).order('joined_at'),
      supabase
        .from('experiments')
        .select('*, experiment_materials(count)')
        .eq('class_id', id)
        .order('lab_date', { ascending: true, nullsFirst: false })
        .order('created_at'),
    ])
    setExperiments((e as typeof experiments) ?? [])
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

  const students = members.map((m) => ({
    id: m.student_id,
    full_name: m.profiles?.full_name ?? '',
    email: m.profiles?.email ?? '',
  }))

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

      {cls.archived && (
        <p className="rounded-xl bg-slate-100 p-4 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">
          This class has ended
          {cls.archived_at ? ` (${new Date(cls.archived_at).toLocaleDateString()})` : ''}. It is read-only: the join code is off and groups can't send new
          requests.
        </p>
      )}

      {tabs.length > 0 && (
        <div className="inline-flex max-w-full overflow-x-auto rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {tabs.map((x) => (
            <button
              key={x.t}
              onClick={() =>
                setParams(x.t === 'overview' ? {} : { tab: x.t }, {
                  replace: true,
                })
              }
              className={`shrink-0 rounded-full px-5 py-1.5 text-sm font-semibold ${tab === x.t ? 'bg-brand text-white' : 'text-slate-500'}`}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'attendance' && <AttendanceTab classId={cls.id} students={students} canEdit={isOwner} fileName={`${cls.subject_code} ${cls.section}`} />}
      {tab === 'grades' && (
        <GradesTab
          classId={cls.id}
          scale={Number(cls.grade_scale ?? 100)}
          experiments={experiments}
          students={students}
          canEdit={isOwner}
          fileName={`${cls.subject_code} ${cls.section}`}
          onScale={load}
        />
      )}
      {tab === 'record' && session && <MyRecord classId={cls.id} userId={session.user.id} scale={Number(cls.grade_scale ?? 100)} experiments={experiments} />}

      {tab === 'overview' && (
        <>
          <Announcements classId={cls.id} canPost={isOwner && !cls.archived} />
          {isOwner && !cls.archived && (
            <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
              <div>
                <p className="text-sm text-slate-500">Class code: students enter this under “Join class”.</p>
                <p className="font-display text-4xl font-bold tracking-[0.25em] text-slate-800 dark:text-white">{cls.join_code}</p>
              </div>
              <button
                onClick={copyCode}
                className="rounded-full border-2 border-brand px-8 py-2 font-semibold text-brand hover:bg-green-50 dark:hover:bg-slate-700"
              >
                {copied ? 'Copied!' : 'Copy code'}
              </button>
            </section>
          )}

          <GroupsCard
            classId={cls.id}
            isOwner={isOwner}
            readOnly={overseer && !isOwner}
            userId={session?.user.id ?? ''}
            students={members.map((m) => ({
              id: m.student_id,
              full_name: m.profiles?.full_name ?? '',
              email: m.profiles?.email ?? '',
            }))}
            key={members.length}
          />

          <ManualCard cls={cls} isOwner={isOwner} onChange={load} />

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">
                Experiments <span className="text-slate-400">({experiments.length})</span>
              </h2>
            </div>
            <div className="space-y-3">
              {experiments.map((x, i) => (
                <Link
                  key={x.id}
                  to={`/classes/${cls.id}/experiments/${x.id}`}
                  className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md dark:bg-card-dark"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 font-display font-bold text-link">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display font-semibold text-slate-800 dark:text-white">{x.title}</p>
                    <p className="text-sm text-slate-500">
                      {formatLabDate(x.lab_date)} · {x.experiment_materials[0]?.count ?? 0} materials
                    </p>
                  </div>
                  <span className="hidden rounded-full border-2 border-brand px-6 py-1.5 text-sm font-semibold text-brand sm:inline">View</span>
                </Link>
              ))}
              {isOwner && (
                <Link
                  to={`/classes/${cls.id}/experiments/new`}
                  className="flex h-20 items-center justify-center rounded-2xl border-4 border-dashed border-slate-300 font-display text-lg font-semibold text-slate-400 hover:border-slate-400 hover:text-slate-500 dark:border-slate-600"
                >
                  + Add experiment
                </Link>
              )}
              {!isOwner && experiments.length === 0 && (
                <p className="rounded-2xl bg-white p-6 text-sm text-slate-400 shadow-sm dark:bg-card-dark">Your teacher has not added experiments yet.</p>
              )}
            </div>
          </section>

          {(isOwner || profile?.role === 'admin') && (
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
                      {isOwner && (
                        <button onClick={() => removeStudent(m.student_id)} className="shrink-0 text-sm text-slate-400 hover:text-flag">
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {isOwner && <EndClassCard cls={cls} onChange={load} />}
        </>
      )}
    </div>
  )
}
