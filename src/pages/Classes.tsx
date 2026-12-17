import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Pager, { PAGE_SIZE } from '../components/Pager'
import { searchTerm, useDebounced } from '../lib/useDebounced'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import type { ClassRow } from '../lib/types'
import ClassCard from '../components/ClassCard'
import TodayCard from '../components/student/TodayCard'
import Modal, { inputClass, primaryButton } from '../components/Modal'
import { labsFor, loadDepartments, type Department } from '../lib/inventory'

const dashedCard =
  'flex h-28 items-center justify-center rounded-2xl border-4 border-dashed border-slate-300 font-display text-xl font-semibold text-slate-400 hover:border-slate-400 hover:text-slate-500 dark:border-slate-600'

export default function Classes() {
  const { profile, session } = useAuth()
  const navigate = useNavigate()
  const isFaculty = profile?.role === 'faculty'
  const overseer = profile?.role === 'nas' || profile?.role === 'admin' // sees every class, teaches none
  const [params, setParams] = useSearchParams()
  const teacherId = params.get('teacher') ?? ''
  const [query, setQuery] = useState('')
  const [lab, setLab] = useState<number | 0>(0)
  const [depts, setDepts] = useState<Department[]>([])
  const [page, setPage] = useState(0)
  const [past, setPast] = useState(false)
  const [count, setCount] = useState(0)
  const [classes, setClasses] = useState<ClassRow[] | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'join' | 'create' | null>(null)
  const term = searchTerm(useDebounced(overseer ? query : ''))
  const isStudent = profile?.role === 'student'
  const [pending, setPending] = useState<PendingJoin[]>([])
  const [sentNote, setSentNote] = useState(params.get('requested') === '1')

  const loadPending = useCallback(async () => {
    if (!isStudent) return
    const { data } = await supabase.rpc('my_join_requests')
    setPending((data as PendingJoin[]) ?? [])
  }, [isStudent])

  useEffect(() => {
    loadPending()
  }, [loadPending])

  async function cancelRequest(classId: string) {
    if (!confirm('Cancel your request to join this class?')) return
    await supabase.from('class_join_requests').delete().eq('class_id', classId).eq('student_id', session?.user.id ?? '')
    loadPending()
  }

  const load = useCallback(async () => {
    // Security rules only return the classes this person teaches or has joined.
    let q = supabase
      .from('classes')
      .select('*, profiles!classes_faculty_id_fkey(full_name, email)', overseer ? { count: 'exact' } : undefined)
      .eq('archived', past)
      .order('created_at', { ascending: false })
    if (overseer) {
      if (teacherId) q = q.eq('faculty_id', teacherId)
      if (lab) q = q.eq('department_id', lab)
      if (term) {
        // Match the subject, section, or the teacher's name / email.
        const { data: who } = await supabase
          .from('profiles')
          .select('id')
          .eq('role', 'faculty')
          .or(`full_name.ilike.*${term}*,email.ilike.*${term}*`)
          .limit(100)
        const ids = ((who as { id: string }[]) ?? []).map((x) => x.id)
        const base = `subject_code.ilike.*${term}*,subject_name.ilike.*${term}*,section.ilike.*${term}*`
        q = q.or(ids.length ? `${base},faculty_id.in.(${ids.join(',')})` : base)
      }
      q = q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    }
    const { data, error, count: c } = await q
    if (error) setError(error.message)
    setClasses((data as ClassRow[]) ?? [])
    setCount(c ?? 0)
  }, [overseer, teacherId, lab, term, page, past])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setPage(0)
  }, [teacherId, lab, term, past])

  useEffect(() => {
    if (overseer) loadDepartments().then((d) => setDepts(labsFor(d, profile)))
  }, [overseer, profile])

  const chip = (on: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-semibold ${on ? 'bg-brand text-white' : 'bg-white text-slate-500 shadow-sm dark:bg-card-dark'}`
  // Teachers and students have a handful of classes, so their search runs on the page.
  const mine = !overseer ? query.trim().toLowerCase() : ''
  const shown =
    classes && mine
      ? classes.filter((c) =>
          [c.subject_code, c.subject_name, c.section, c.schedule, c.room, c.profiles?.full_name].some((x) => x?.toLowerCase().includes(mine)),
        )
      : classes
  const teacherName = teacherId && classes?.[0]?.faculty_id === teacherId ? classes[0].profiles?.full_name || classes[0].profiles?.email : ''

  return (
    <div className="mx-auto max-w-6xl">
      {profile?.role === 'student' && !past && session && <TodayCard userId={session.user.id} />}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-slate-500">
          {past ? 'Past classes' : profile?.role === 'nas' ? 'Classes in your lab' : overseer ? 'All classes' : isFaculty ? 'Classes you teach' : 'Active Classes'}
        </h2>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          {!overseer && (
            <input
              type="search"
              className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-64 dark:bg-card-dark"
              placeholder="Search classes"
              aria-label="Search classes"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
        <div className="inline-flex rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {[false, true].map((p) => (
            <button
              key={String(p)}
              onClick={() => setPast(p)}
              className={`rounded-full px-5 py-1.5 text-sm font-semibold ${past === p ? 'bg-brand text-white' : 'text-slate-500'}`}
            >
              {p ? 'Past' : 'Active'}
            </button>
          ))}
        </div>
        </div>
      </div>
      {error && <p className="mb-4 text-flag">{error}</p>}
      {sentNote && (
        <p className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-green-50 p-4 text-sm text-green-800 dark:bg-green-900/30 dark:text-green-200">
          Request sent. Your teacher needs to accept it before the class shows up here. You'll get a notification.
          <button className="shrink-0 font-semibold" onClick={() => setSentNote(false)} aria-label="Dismiss">
            ×
          </button>
        </p>
      )}
      {isStudent && !past && pending.length > 0 && (
        <section className="mb-6">
          <h3 className="mb-3 text-sm font-semibold text-slate-500">Waiting for your teacher to accept</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {pending.map((p) => (
              <div key={p.class_id} className="flex items-center gap-4 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-4 dark:border-amber-700 dark:bg-amber-900/20">
                <span className="text-2xl" aria-hidden>
                  ⏳
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display font-semibold text-slate-800 dark:text-white">
                    {p.subject_code} – {p.section}
                  </p>
                  <p className="truncate text-sm text-slate-500">
                    {p.subject_name}
                    {p.teacher && ` · ${p.teacher}`}
                  </p>
                  <p className="text-xs text-amber-700 dark:text-amber-300">Requested {new Date(p.requested_at).toLocaleDateString()}</p>
                </div>
                <button className="shrink-0 text-sm text-slate-400 hover:text-flag" onClick={() => cancelRequest(p.class_id)}>
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
      {overseer && (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {depts.length > 1 && (
              <button className={chip(lab === 0)} onClick={() => setLab(0)}>
                All labs
              </button>
            )}
            {depts.length > 1 && depts.map((d) => (
              <button key={d.id} className={chip(lab === d.id)} onClick={() => setLab(d.id)}>
                {d.name}
              </button>
            ))}
          </div>
          <input
            className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-72 dark:bg-card-dark"
            placeholder="Search subject, section or teacher"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      )}
      {overseer && teacherId && (
        <p className="mb-4 text-sm text-slate-500">
          Showing classes of <b>{teacherName || 'one teacher'}</b>.{' '}
          <button className="btn-soft ml-1 !py-1" onClick={() => setParams({})}>
            Show all teachers
          </button>
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {classes === null
          ? [0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />)
          : shown!.map((c) => <ClassCard key={c.id} c={c} showTeacher={overseer} />)}
        {!overseer && !past && !mine && (
          <button onClick={() => setDialog(isFaculty ? 'create' : 'join')} className={dashedCard}>
            {isFaculty ? '+ Create class' : '+ Join class'}
          </button>
        )}
      </div>

      {overseer && <Pager page={page} total={count} onPage={setPage} />}
      {overseer && classes?.length === 0 && <p className="mt-6 text-sm text-slate-400">No classes match.</p>}

      {!overseer && mine && shown?.length === 0 && <p className="mt-6 text-sm text-slate-400">No classes match “{query.trim()}”.</p>}
      {classes?.length === 0 && !overseer && past && <p className="text-sm text-slate-400">No ended classes.</p>}
      {classes?.length === 0 && !overseer && !past && (
        <p className="mt-6 text-sm text-slate-400">
          {isFaculty
            ? 'Create your first class. LabTrack gives you a code to share with your students.'
            : 'You have no classes yet. Ask your teacher for the class code and join.'}
        </p>
      )}

      {dialog === 'join' && (
        <JoinDialog
          onClose={() => setDialog(null)}
          onJoined={(id) => navigate(`/classes/${id}`)}
          onRequested={() => {
            setDialog(null)
            setSentNote(true)
            loadPending()
          }}
        />
      )}
      {dialog === 'create' && <CreateDialog onClose={() => setDialog(null)} onCreated={(id) => navigate(`/classes/${id}`)} />}
    </div>
  )
}

type PendingJoin = {
  class_id: string
  subject_code: string
  subject_name: string
  section: string
  teacher: string | null
  requested_at: string
}

function JoinDialog({ onClose, onJoined, onRequested }: { onClose: () => void; onJoined: (id: string) => void; onRequested: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('join_class', { p_code: code })
    setBusy(false)
    if (error) setError(error.message)
    // No class id back means the class asks the teacher first: a request was sent.
    else if (data) onJoined(data as string)
    else onRequested()
  }

  return (
    <Modal title="Join Class" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">Enter the class code given to you by your teacher.</p>
        <input
          className={`${inputClass} mt-6 text-lg tracking-[0.3em] uppercase`}
          placeholder="CLASS CODE"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
          required
        />
        {error && <p className="mt-3 text-sm text-flag">{error}</p>}
        <div className="mt-8 flex justify-end">
          <button type="submit" disabled={busy || code.trim().length < 6} className={primaryButton}>
            {busy ? 'Joining…' : 'Join class'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { profile } = useAuth()
  const [form, setForm] = useState({
    subject_code: '',
    subject_name: '',
    section: '',
    schedule: '',
    room: '',
  })
  const [depts, setDepts] = useState<Department[]>([])
  const [dept, setDept] = useState<number | null>(profile?.department_id ?? null)
  useEffect(() => {
    loadDepartments({ inUse: true }).then((d) => {
      setDepts(d)
      setDept((cur) => cur ?? d[0]?.id ?? null)
    })
  }, [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data, error } = await supabase
      .from('classes')
      .insert({
        subject_code: form.subject_code.trim(),
        subject_name: form.subject_name.trim(),
        section: form.section.trim(),
        schedule: form.schedule.trim(),
        ...(form.room.trim() ? { room: form.room.trim() } : {}),
        department_id: dept,
      })
      .select('id')
      .single()
    setBusy(false)
    if (error) setError(error.message)
    else onCreated(data.id)
  }

  return (
    <Modal title="Create Class" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">Which class is this?</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <input className={inputClass} placeholder="Subject code, e.g. CPE 2101L" value={form.subject_code} onChange={set('subject_code')} required />
          <input
            className={`${inputClass} sm:col-span-2`}
            placeholder="Subject, e.g. Logic and Circuits (Lab)"
            value={form.subject_name}
            onChange={set('subject_name')}
            required
          />
          <input className={inputClass} placeholder="Section, e.g. G1" value={form.section} onChange={set('section')} required />
          <input className={inputClass} placeholder="Room, e.g. NGE 205 (optional)" value={form.room} onChange={set('room')} maxLength={40} />
          <input className={inputClass} placeholder="Schedule, e.g. Tue 1:30–4:30 PM (optional)" value={form.schedule} onChange={set('schedule')} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Which lab? Materials come from this lab's inventory.</p>
          <div className="flex flex-wrap gap-2">
            {depts.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDept(d.id)}
                className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${dept === d.id ? 'border-brand bg-brand-soft text-brand dark:bg-blue-900/20' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex justify-end pt-4">
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? 'Creating…' : 'Create class'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
