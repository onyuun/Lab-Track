import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'
import Modal, { inputClass, primaryButton } from '../../components/Modal'
import { labsFor, loadDepartments, type Department } from '../../lib/inventory'
import { clock, WEEKDAYS, type Shift, type OnDuty } from '../../lib/duty'
import { personName, type Person } from '../../lib/types'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'
const ORDER = [1, 2, 3, 4, 5, 6, 0] // Mon..Sun

type Nas = Person & { department_id: number | null }

// NAS duty hours: Admin sets them; NAS see them. New-request alerts go to whoever is on duty.
export default function Duty() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [depts, setDepts] = useState<Department[]>([])
  const [lab, setLab] = useState<number | null>(null)
  const [shifts, setShifts] = useState<Shift[] | null>(null)
  const [nas, setNas] = useState<Nas[]>([])
  const [duty, setDuty] = useState<Record<number, OnDuty[]>>({})
  const [adding, setAdding] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [d, s, n] = await Promise.all([
      loadDepartments({ inUse: true }),
      supabase.from('nas_shifts').select('id, nas_id, department_id, weekday, starts, ends').order('starts'),
      supabase.from('profiles').select('id, full_name, email, id_number, department_id').eq('role', 'nas').order('full_name'),
    ])
    if (s.error) setError(s.error.message)
    const labs = labsFor(d, profile)
    setDepts(labs)
    setShifts((s.data as Shift[]) ?? [])
    setNas((n.data as Nas[]) ?? [])
    const now = await Promise.all(labs.map((x) => supabase.rpc('on_duty', { p_department: x.id }).then(({ data }) => [x.id, (data as OnDuty[]) ?? []] as const)))
    setDuty(Object.fromEntries(now))
  }, [profile])

  useEffect(() => {
    load()
  }, [load])

  // A NAS starts on their own lab, once; "All labs" stays clickable after that.
  const picked = useRef(false)
  useEffect(() => {
    if (picked.current || !profile) return
    picked.current = true
    if (profile.role === 'nas' && profile.department_id) setLab(profile.department_id)
  }, [profile])

  const shown = useMemo(() => (shifts ?? []).filter((s) => lab === null || s.department_id === lab), [shifts, lab])
  const who = (id: string) => personName(nas.find((n) => n.id === id))
  const labName = (id: number) => depts.find((d) => d.id === id)?.name ?? ''
  const noHours = (nas ?? []).filter((n) => !(shifts ?? []).some((s) => s.nas_id === n.id))
  const chip = (on: boolean) =>
    `rounded-full px-4 py-1.5 text-sm font-semibold transition ${on ? 'bg-brand text-white' : 'bg-white text-slate-600 shadow-sm hover:bg-brand-soft dark:bg-card-dark dark:text-slate-300'}`
  const today = new Date().toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Asia/Manila' })
  const nowPH = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Manila', hour12: false })
  // Sunday only shows when someone works it.
  const days = shown.some((s) => s.weekday === 0) ? ORDER : ORDER.slice(0, 6)
  const isNow = (s: Shift) => WEEKDAYS[s.weekday] === today && s.starts <= nowPH && nowPH < s.ends

  async function remove(id: string) {
    const { error } = await supabase.from('nas_shifts').delete().eq('id', id)
    if (error) setError(error.message)
    setConfirming(null)
    load()
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">NAS schedule</h1>
          <p className="text-slate-500">Weekly duty hours. Alerts about new requests go to whoever is on duty in that lab.</p>
        </div>
        {isAdmin && (
          <button onClick={() => setAdding(true)} className={primaryButton}>
            + Add duty hours
          </button>
        )}
      </div>

      {/* On duty now, per lab */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {depts.map((d) => {
          const on = duty[d.id] ?? []
          return (
            <div key={d.id} className={`${card} flex items-center gap-4`}>
              <span
                className={`h-3 w-3 shrink-0 rounded-full ${on.length ? 'bg-green-500 ring-4 ring-green-100 dark:ring-green-900/40' : 'bg-slate-300 dark:bg-slate-600'}`}
              />
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 dark:text-white">{d.name}</p>
                <p className="truncate text-sm text-slate-500">
                  {on.length ? `On duty: ${on.map((x) => `${x.name} (until ${clock(x.ends)})`).join(', ')}` : 'Nobody on duty now'}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      <div className={`flex flex-wrap gap-2 ${depts.length > 1 ? '' : 'hidden'}`}>
        <button onClick={() => setLab(null)} className={chip(lab === null)}>
          All labs
        </button>
        {depts.map((d) => (
          <button key={d.id} onClick={() => setLab(d.id)} className={chip(lab === d.id)}>
            {d.name}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-flag">{error}</p>}

      {shifts === null ? (
        <div className="h-64 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className={`${card} py-12 text-center`}>
          <p className="text-4xl" aria-hidden>
            🗓️
          </p>
          <p className="mt-3 font-display text-lg font-semibold text-slate-800 dark:text-white">
            No duty hours {lab === null ? 'yet' : `for ${labName(lab)} yet`}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {isAdmin
              ? 'Add each NAS’s weekly hours. Until then, every NAS of a lab gets that lab’s alerts.'
              : 'The admin hasn’t set the duty hours yet. Until then, every NAS of a lab gets that lab’s alerts.'}
          </p>
          {isAdmin && (
            <button onClick={() => setAdding(true)} className={`${primaryButton} mt-5`}>
              + Add duty hours
            </button>
          )}
        </div>
      ) : (
        <div className={`grid gap-3 sm:grid-cols-2 ${days.length === 7 ? 'lg:grid-cols-7' : 'lg:grid-cols-6'}`}>
          {days.map((day) => {
            const list = shown.filter((s) => s.weekday === day).sort((a, b) => a.starts.localeCompare(b.starts))
            const isToday = WEEKDAYS[day] === today
            return (
              <div key={day} className={`${card} p-4 ${isToday ? 'ring-2 ring-brand' : ''}`}>
                <p className="mb-3 flex items-center justify-between font-display font-semibold text-slate-800 dark:text-white">
                  {WEEKDAYS[day]}
                  {isToday && <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-white">TODAY</span>}
                </p>
                {list.length === 0 ? (
                  <p className="text-sm text-slate-400">—</p>
                ) : (
                  <ul className="space-y-2">
                    {list.map((s) => (
                      <li
                        key={s.id}
                        className={`rounded-xl p-2.5 text-sm ${s.nas_id === profile?.id ? 'bg-brand text-white' : 'bg-brand-soft/70 dark:bg-slate-700'}`}
                      >
                        <p className={`flex items-center gap-1.5 font-semibold ${s.nas_id === profile?.id ? '' : 'text-slate-800 dark:text-white'}`}>
                          {isNow(s) && <span className="h-2 w-2 shrink-0 rounded-full bg-green-400" title="On duty now" />}
                          {s.nas_id === profile?.id ? 'You' : who(s.nas_id)}
                        </p>
                        <p className={s.nas_id === profile?.id ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'}>
                          {clock(s.starts)}–{clock(s.ends)}
                        </p>
                        {lab === null && (
                          <p className={`text-xs ${s.nas_id === profile?.id ? 'text-white/80' : 'text-slate-500'}`}>{labName(s.department_id)}</p>
                        )}
                        {isAdmin &&
                          (confirming === s.id ? (
                            <span className="mt-1 flex gap-3 text-xs">
                              <button onClick={() => remove(s.id)} className="font-semibold text-flag hover:underline">
                                Remove
                              </button>
                              <button onClick={() => setConfirming(null)} className="text-slate-500 hover:underline">
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button onClick={() => setConfirming(s.id)} className="mt-1 text-xs text-slate-400 hover:text-flag">
                              Remove
                            </button>
                          ))}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </div>
      )}

      {isAdmin && noHours.length > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          No duty hours yet: {noHours.map((n) => personName(n)).join(', ')}. Until a lab has someone on duty, every NAS of that lab gets its alerts.
        </p>
      )}

      {adding && (
        <AddShift
          nas={nas}
          depts={depts}
          defaultLab={lab}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false)
            load()
          }}
        />
      )}
    </div>
  )
}

function AddShift({
  nas,
  depts,
  defaultLab,
  onClose,
  onDone,
}: {
  nas: Nas[]
  depts: Department[]
  defaultLab: number | null
  onClose: () => void
  onDone: () => void
}) {
  const [who, setWho] = useState(nas[0]?.id ?? '')
  const person = nas.find((n) => n.id === who)
  const [lab, setLab] = useState<number | null>(defaultLab ?? person?.department_id ?? depts[0]?.id ?? null)
  const [days, setDays] = useState<number[]>([])
  const [starts, setStarts] = useState('07:30')
  const [ends, setEnds] = useState('12:00')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    if (ends <= starts) return setError('The end time must be after the start time.')
    setBusy(true)
    setError('')
    const { error } = await supabase.from('nas_shifts').insert(days.map((weekday) => ({ nas_id: who, department_id: lab, weekday, starts, ends })))
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  if (nas.length === 0)
    return (
      <Modal title="Add duty hours" onClose={onClose}>
        <p className="text-slate-600 dark:text-slate-300">There are no NAS accounts yet. Make someone a NAS under People first.</p>
      </Modal>
    )

  return (
    <Modal title="Add duty hours" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300" htmlFor="dnas">
            NAS
          </label>
          <select
            id="dnas"
            className={inputClass}
            value={who}
            onChange={(e) => {
              setWho(e.target.value)
              const d = nas.find((n) => n.id === e.target.value)?.department_id
              if (d) setLab(d)
            }}
          >
            {nas.map((n) => (
              <option key={n.id} value={n.id}>
                {personName(n)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Lab</p>
          <div className="flex flex-wrap gap-2">
            {depts.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setLab(d.id)}
                className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${lab === d.id ? 'border-brand bg-brand-soft text-brand-dark' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Days</p>
          <div className="flex flex-wrap gap-2">
            {ORDER.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}
                className={`h-11 w-12 rounded-xl border-2 text-sm font-semibold ${days.includes(d) ? 'border-brand bg-brand text-white' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
              >
                {WEEKDAYS[d]}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            From
            <input type="time" className={`${inputClass} mt-1`} value={starts} onChange={(e) => setStarts(e.target.value)} required />
          </label>
          <label className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            To
            <input type="time" className={`${inputClass} mt-1`} value={ends} onChange={(e) => setEnds(e.target.value)} required />
          </label>
        </div>
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={busy || !who || lab === null || days.length === 0} className={primaryButton}>
            {busy ? 'Saving…' : `Add ${days.length || ''} shift${days.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
