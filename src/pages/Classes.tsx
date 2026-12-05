import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import type { ClassRow } from '../lib/types'
import ClassCard from '../components/ClassCard'
import Modal, { inputClass, primaryButton } from '../components/Modal'
import { LAB_NAME, loadDepartments, type Department } from '../lib/inventory'

const dashedCard =
  'flex h-28 items-center justify-center rounded-2xl border-4 border-dashed border-slate-300 font-display text-xl font-semibold text-slate-400 hover:border-slate-400 hover:text-slate-500 dark:border-slate-600'

export default function Classes() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const isFaculty = profile?.role === 'faculty'
  const overseer = profile?.role === 'nas' || profile?.role === 'admin' // sees every class, teaches none
  const [teacherFilter, setTeacherFilter] = useState('')
  const [classes, setClasses] = useState<ClassRow[] | null>(null)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'join' | 'create' | null>(null)

  const load = useCallback(async () => {
    // Security rules only return the classes this person teaches or has joined.
    const { data, error } = await supabase
      .from('classes')
      .select('*, profiles!classes_faculty_id_fkey(full_name, email)')
      .eq('archived', false)
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    setClasses((data as ClassRow[]) ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="mx-auto max-w-6xl">
      <h2 className="mb-6 font-display text-lg font-semibold text-slate-500">
        {overseer ? 'All classes' : isFaculty ? 'Classes you teach' : 'Active Classes'}
      </h2>
      {error && <p className="mb-4 text-flag">{error}</p>}
      {overseer && classes && classes.length > 0 && (
        <select
          className="mb-5 rounded-full bg-white px-4 py-2 text-sm shadow-sm dark:bg-card-dark"
          value={teacherFilter}
          onChange={(e) => setTeacherFilter(e.target.value)}
          aria-label="Filter by teacher"
        >
          <option value="">All teachers</option>
          {[...new Map(classes.map((c) => [c.faculty_id, c.profiles])).entries()].map(([id, p]) => (
            <option key={id} value={id}>
              {p?.full_name || p?.email || 'Unknown'}
            </option>
          ))}
        </select>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {classes === null
          ? [0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />)
          : classes
              .filter((c) => !teacherFilter || c.faculty_id === teacherFilter)
              .map((c) => <ClassCard key={c.id} c={c} showTeacher={overseer} />)}
        {!overseer && (
          <button onClick={() => setDialog(isFaculty ? 'create' : 'join')} className={dashedCard}>
            {isFaculty ? '+ Create class' : '+ Join class'}
          </button>
        )}
      </div>

      {classes?.length === 0 && !overseer && (
        <p className="mt-6 text-sm text-slate-400">
          {isFaculty
            ? 'Create your first class. LabTrack gives you a code to share with your students.'
            : 'You have no classes yet. Ask your teacher for the class code and join.'}
        </p>
      )}

      {dialog === 'join' && <JoinDialog onClose={() => setDialog(null)} onJoined={(id) => navigate(`/classes/${id}`)} />}
      {dialog === 'create' && (
        <CreateDialog onClose={() => setDialog(null)} onCreated={(id) => navigate(`/classes/${id}`)} />
      )}
    </div>
  )
}

function JoinDialog({ onClose, onJoined }: { onClose: () => void; onJoined: (id: string) => void }) {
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
    else onJoined(data as string)
  }

  return (
    <Modal title="Join Class" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">
          Enter the class code given to you by your teacher.
        </p>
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
  const [form, setForm] = useState({ subject_code: '', subject_name: '', section: '', schedule: '' })
  const [depts, setDepts] = useState<Department[]>([])
  const [dept, setDept] = useState<number | null>(profile?.department_id ?? null)
  useEffect(() => {
    loadDepartments().then((d) => {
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
          <input className={`${inputClass} sm:col-span-2`} placeholder="Subject, e.g. Logic and Circuits (Lab)" value={form.subject_name} onChange={set('subject_name')} required />
          <input className={inputClass} placeholder="Section, e.g. G1" value={form.section} onChange={set('section')} required />
          <input className={`${inputClass} sm:col-span-2`} placeholder="Schedule, e.g. Tue 1:30–4:30 PM (optional)" value={form.schedule} onChange={set('schedule')} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Which lab? Materials come from this lab's inventory.</p>
          <div className="flex flex-wrap gap-2">
            {depts.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDept(d.id)}
                className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${dept === d.id ? 'border-brand bg-green-50 text-brand dark:bg-green-900/20' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
              >
                {LAB_NAME[d.code] ?? d.name}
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
