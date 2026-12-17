import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { formatLabDate, isClosed, type ClassRow, type Experiment } from '../lib/types'
import ManualCard from '../components/ManualCard'
import { FlaskTile } from '../components/ClassCard'
import EditClassDialog from '../components/class/EditClassDialog'
import ClassDetailsDialog from '../components/class/ClassDetailsDialog'
import GroupsCard from '../components/GroupsCard'
import AttendanceTab from '../components/class/AttendanceTab'
import GradesTab from '../components/class/GradesTab'
import LabDayTab from '../components/class/LabDayTab'
import MyRecord from '../components/class/MyRecord'
import EndClassCard from '../components/class/EndClassCard'
import Announcements from '../components/class/Announcements'
import JoinRequestsCard from '../components/class/JoinRequestsCard'
import { experimentNumber, sortExperiments } from '../lib/experiments'

type Tab = 'overview' | 'labday' | 'attendance' | 'grades' | 'record'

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
  const [editing, setEditing] = useState(false)
  const [details, setDetails] = useState(false)
  const [teacher, setTeacher] = useState<{
    full_name: string
    email: string
    avatar_url?: string | null
  } | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [experiments, setExperiments] = useState<(Experiment & { experiment_materials: { count: number }[] })[]>([])
  const [copied, setCopied] = useState(false)
  const [rosterFind, setRosterFind] = useState('')
  const isOwner = !!cls && cls.faculty_id === session?.user.id
  const isAdmin = profile?.role === 'admin'
  const [params, setParams] = useSearchParams()
  const tabs: { t: Tab; label: string }[] =
    isOwner || isAdmin
      ? [
          { t: 'overview', label: 'Overview' },
          { t: 'labday', label: 'Lab day' },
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

  const [done, setDone] = useState<{ experiment_id: string; group_id: string }[]>([])
  const [groupCount, setGroupCount] = useState(0)
  const [myGroup, setMyGroup] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('classes').select('*').eq('id', id).maybeSingle()
    setCls(data as ClassRow | null)
    if (!data) return
    const [{ data: t }, { data: m }, { data: e }] = await Promise.all([
      supabase.from('profiles').select('full_name, email, avatar_url').eq('id', data.faculty_id).maybeSingle(),
      supabase.from('class_members').select('student_id, joined_at, profiles(full_name, email)').eq('class_id', id).order('joined_at'),
      supabase.from('experiments').select('*, experiment_materials(count)').eq('class_id', id).order('created_at'),
    ])
    setExperiments(sortExperiments((e as typeof experiments) ?? []))
    const [{ data: dn }, { count: gc }, { data: mine }] = await Promise.all([
      supabase.from('experiment_done').select('experiment_id, group_id').eq('class_id', id),
      supabase.from('groups').select('id', { count: 'exact', head: true }).eq('class_id', id),
      supabase
        .from('group_members')
        .select('group_id')
        .eq('class_id', id)
        .eq('student_id', session?.user.id ?? '')
        .maybeSingle(),
    ])
    setDone((dn as { experiment_id: string; group_id: string }[]) ?? [])
    setGroupCount(gc ?? 0)
    setMyGroup((mine as { group_id: string } | null)?.group_id ?? null)
    setTeacher(t)
    setMembers((m as unknown as Member[]) ?? [])
  }, [id, session?.user.id])

  useEffect(() => {
    load()
  }, [load])

  async function setExpArchived(expId: string, archived: boolean) {
    await supabase.from('experiments').update({ archived }).eq('id', expId)
    load()
  }

  const [rosterError, setRosterError] = useState('')
  async function removeStudent(studentId: string, name: string) {
    if (!confirm(`Remove ${name} from this class? They keep seeing what their group borrowed, but nothing else.`)) return
    setRosterError('')
    const { error } = await supabase.from('class_members').delete().eq('class_id', id).eq('student_id', studentId)
    if (error) setRosterError(error.message)
    load()
  }

  function copyCode() {
    if (!cls) return
    navigator.clipboard.writeText(cls.join_code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const active = experiments.filter((x) => !x.archived)
  // "Next up": the soonest lab date from today on (every experiment on that date gets the tag).
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const doneByMe = (expId: string) => !!myGroup && done.some((d) => d.experiment_id === expId && d.group_id === myGroup)
  const doneCount = (expId: string) => done.filter((d) => d.experiment_id === expId).length
  const nextDate = active
    .filter((x) => !doneByMe(x.id))
    .map((x) => x.lab_date)
    .filter((d): d is string => !!d && d >= today)
    .sort()[0]
  const nextUp = active.filter((x) => nextDate && x.lab_date === nextDate && !doneByMe(x.id))
  const archivedExps = experiments.filter((x) => x.archived)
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
          <FlaskTile id={cls.id} icon={cls.icon} color={cls.color} size="h-16 w-16" big={false} />
        </div>
        <button type="button" onClick={() => setDetails(true)} data-no-motion className="group min-w-0 flex-1 text-left" title="See room, schedule and teacher">
          <h1 className="truncate font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">
            {cls.subject_code} – {cls.section}
          </h1>
          <p className="truncate text-slate-500">
            {cls.subject_name}
            {cls.room && ` · ${cls.room}`}
            {cls.schedule && ` · ${cls.schedule}`}
            {!isOwner && teacher && ` · ${teacher.full_name || teacher.email}`}
          </p>
          <span className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-link group-hover:underline">ⓘ Class details</span>
        </button>
        {isOwner && !cls.archived && (
          <button onClick={() => setEditing(true)} className="btn-soft shrink-0">
            ✎ Edit class
          </button>
        )}
      </div>
      {details && <ClassDetailsDialog cls={cls} teacher={teacher} onClose={() => setDetails(false)} />}
      {editing && (
        <EditClassDialog
          cls={cls}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            load()
          }}
        />
      )}

      {cls.archived && (
        <p className="rounded-xl bg-slate-100 p-4 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">
          This class has ended
          {cls.archived_at ? ` (${new Date(cls.archived_at).toLocaleDateString()})` : ''}. It is read-only: the join code is off and groups can't send new
          requests.
        </p>
      )}

      {!isOwner && <Announcements classId={cls.id} canPost={false} />}

      {tabs.length > 0 && (
        <div className="no-scrollbar inline-flex max-w-full overflow-x-auto rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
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

      {tab === 'labday' && <LabDayTab classId={cls.id} experiments={active} />}
      {tab === 'attendance' && (
        <AttendanceTab
          classId={cls.id}
          students={students}
          labDates={active.map((x) => x.lab_date).filter((x): x is string => !!x)}
          canEdit={isOwner}
          fileName={`${cls.subject_code} ${cls.section}`}
        />
      )}
      {tab === 'grades' && (
        <GradesTab
          classId={cls.id}
          scale={Number(cls.grade_scale ?? 100)}
          experiments={active}
          students={students}
          canEdit={isOwner}
          fileName={`${cls.subject_code} ${cls.section}`}
          onScale={load}
        />
      )}
      {tab === 'record' && session && <MyRecord classId={cls.id} userId={session.user.id} scale={Number(cls.grade_scale ?? 100)} experiments={active} />}

      {tab === 'overview' && (
        <>
          {isOwner && <Announcements classId={cls.id} canPost={!cls.archived} />}
          {isOwner && !cls.archived && (
            <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
              <div>
                <p className="text-sm text-slate-500">
                  Class code: students enter this under “Join class”.{cls.join_approval !== false && ' You accept each one below.'}
                </p>
                <p className="font-display text-4xl font-bold tracking-[0.25em] text-slate-800 dark:text-white">{cls.join_code}</p>
              </div>
              <button
                onClick={copyCode}
                className="rounded-full border-2 border-brand px-8 py-2 font-semibold text-brand hover:bg-brand-soft dark:hover:bg-slate-700"
              >
                {copied ? 'Copied!' : 'Copy code'}
              </button>
            </section>
          )}
          {isOwner && !cls.archived && <JoinRequestsCard cls={cls} onChange={load} />}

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
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">
                Experiments <span className="text-slate-400">({active.length})</span>
              </h2>
              {nextUp[0] && (
                <Link to={`/classes/${cls.id}/experiments/${nextUp[0].id}`} className="truncate text-sm font-semibold text-link">
                  {nextDate === today ? 'Today' : 'Next up'}: {nextUp[0].title.replace(/:.*/, '')} · {formatLabDate(nextDate!)}
                </Link>
              )}
            </div>
            <div className="space-y-3">
              {active.map((x, i) => {
                const closed = isClosed(x)
                const next = nextUp.includes(x)
                const mineDone = doneByMe(x.id)
                const nDone = doneCount(x.id)
                return (
                  <div
                    key={x.id}
                    className={`flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md dark:bg-card-dark ${next ? 'ring-2 ring-brand' : ''}`}
                  >
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-display font-bold ${mineDone ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' : next ? 'bg-brand text-white' : 'bg-sky-100 text-link'}`}
                    >
                      {experimentNumber(x.title) ?? i + 1}
                    </span>
                    <Link to={`/classes/${cls.id}/experiments/${x.id}`} className="min-w-0 flex-1">
                      <p className="truncate font-display font-semibold text-slate-800 dark:text-white">{x.title}</p>
                      <p className="text-sm text-slate-500">
                        {next && (
                          <span className="mr-2 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white">
                            {x.lab_date === today ? 'Today' : 'Next up'}
                          </span>
                        )}
                        {mineDone && (
                          <span className="mr-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800 dark:bg-green-900/40 dark:text-green-200">
                            Done
                          </span>
                        )}
                        {formatLabDate(x.lab_date)} · {x.experiment_materials[0]?.count ?? 0} materials
                        {(isOwner || overseer) && groupCount > 0 && nDone > 0 && (
                          <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800 dark:bg-green-900/40 dark:text-green-200">
                            ✓ {nDone} of {groupCount} groups done
                          </span>
                        )}
                        {closed && (
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-700">
                            Requests closed
                          </span>
                        )}
                      </p>
                    </Link>
                    {isOwner ? (
                      <div className="flex shrink-0 items-center gap-3 text-sm font-semibold">
                        <Link to={`/classes/${cls.id}/experiments/${x.id}/edit`} className="text-link">
                          Edit
                        </Link>
                        <button onClick={() => setExpArchived(x.id, true)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                          Archive
                        </button>
                      </div>
                    ) : (
                      <Link
                        to={`/classes/${cls.id}/experiments/${x.id}`}
                        className="hidden rounded-full border-2 border-brand px-6 py-1.5 text-sm font-semibold text-brand sm:inline"
                      >
                        View
                      </Link>
                    )}
                  </div>
                )
              })}
              {isOwner && archivedExps.length > 0 && (
                <details className="rounded-2xl bg-white/60 p-4 dark:bg-card-dark/60">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-500">Archived ({archivedExps.length})</summary>
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-700">
                    {archivedExps.map((x) => (
                      <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                        <Link to={`/classes/${cls.id}/experiments/${x.id}`} className="min-w-0 truncate hover:text-link">
                          {x.title}
                        </Link>
                        <button onClick={() => setExpArchived(x.id, false)} className="btn-soft shrink-0">
                          Restore
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {isOwner && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Link
                    to={`/classes/${cls.id}/experiments/new`}
                    className="flex h-20 items-center justify-center rounded-2xl border-4 border-dashed border-slate-300 font-display text-lg font-semibold text-slate-400 hover:border-slate-400 hover:text-slate-500 dark:border-slate-600"
                  >
                    + Add experiment
                  </Link>
                  <Link
                    to={`/classes/${cls.id}/import`}
                    className="flex h-20 flex-col items-center justify-center rounded-2xl border-4 border-dashed border-brand-pastel font-display text-lg font-semibold text-brand hover:border-brand hover:bg-brand-soft/50 dark:border-slate-600 dark:text-brand-pastel"
                  >
                    Import from a lab manual
                    <span className="font-sans text-xs font-normal text-slate-400">PDF or AI answer</span>
                  </Link>
                </div>
              )}
              {!isOwner && active.length === 0 && (
                <p className="rounded-2xl bg-white p-6 text-sm text-slate-400 shadow-sm dark:bg-card-dark">Your teacher has not added experiments yet.</p>
              )}
            </div>
          </section>

          {(isOwner || profile?.role === 'admin') && (
            <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">
                  Students <span className="text-slate-400">({members.length})</span>
                </h2>
                {members.length > 8 && (
                  <input
                    className="w-full rounded-full bg-slate-100 px-4 py-2 text-sm outline-none sm:w-64 dark:bg-slate-700"
                    placeholder="Search students"
                    value={rosterFind}
                    onChange={(e) => setRosterFind(e.target.value)}
                  />
                )}
              </div>
              {rosterError && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">{rosterError}</p>}
              {members.length === 0 ? (
                <p className="mt-2 text-sm text-slate-400">No students yet. Share the class code above.</p>
              ) : (
                <ul className="mt-4 max-h-[28rem] divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-slate-700">
                  {members
                    .filter(
                      (m) => !rosterFind.trim() || `${m.profiles?.full_name} ${m.profiles?.email}`.toLowerCase().includes(rosterFind.trim().toLowerCase()),
                    )
                    .map((m) => (
                      <li key={m.student_id} className="flex items-center justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{m.profiles?.full_name || '(no name yet)'}</p>
                          <p className="truncate text-sm text-slate-500">{m.profiles?.email}</p>
                        </div>
                        {isOwner && (
                          <button onClick={() => removeStudent(m.student_id, m.profiles?.full_name || m.profiles?.email || 'this student')} className="shrink-0 text-sm text-slate-400 hover:text-flag">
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
