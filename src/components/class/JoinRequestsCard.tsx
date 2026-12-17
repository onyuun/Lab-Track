import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { ClassRow } from '../../lib/types'

type JoinRequest = {
  student_id: string
  full_name: string
  email: string
  id_number: string
  requested_at: string
}

// Teacher's view: turn "accept join requests" on or off, and answer the students
// who entered the class code.
export default function JoinRequestsCard({ cls, onChange }: { cls: ClassRow; onChange: () => void }) {
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const approval = cls.join_approval !== false

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('class_join_requests_list', { p_class: cls.id })
    if (error) setError(error.message)
    setRequests((data as JoinRequest[]) ?? [])
  }, [cls.id])

  useEffect(() => {
    load()
    // New requests show up without a refresh.
    const ch = supabase
      .channel(`join-requests-${cls.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'class_join_requests', filter: `class_id=eq.${cls.id}` }, load)
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [cls.id, load])

  async function answer(students: string[] | null, accept: boolean) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('answer_join_requests', { p_class: cls.id, p_students: students, p_accept: accept })
    setBusy(false)
    if (error) setError(error.message)
    await load()
    if (accept) onChange() // refresh the roster
  }

  async function toggle() {
    setBusy(true)
    setError('')
    const { error } = await supabase.from('classes').update({ join_approval: !approval }).eq('id', cls.id)
    setBusy(false)
    if (error) setError(error.message)
    else onChange()
  }

  return (
    <section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">
            Join requests {requests.length > 0 && <span className="text-slate-400">({requests.length})</span>}
          </h2>
          <p className="text-sm text-slate-500">
            {approval
              ? 'Students who enter the class code wait here until you accept them.'
              : 'Anyone with the class code joins right away.'}
          </p>
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-3 text-sm font-semibold text-slate-600 dark:text-slate-300">
          Ask me before students join
          <button
            type="button"
            role="switch"
            aria-checked={approval}
            disabled={busy}
            onClick={toggle}
            className={`relative h-7 w-12 rounded-full transition ${approval ? 'bg-brand' : 'bg-slate-300 dark:bg-slate-600'}`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${approval ? 'left-6' : 'left-1'}`} />
          </button>
        </label>
      </div>

      {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">{error}</p>}

      {requests.length > 0 && (
        <>
          <ul className="mt-4 max-h-[24rem] divide-y divide-slate-100 overflow-y-auto pr-1 dark:divide-slate-700">
            {requests.map((r) => (
              <li key={r.student_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.full_name || '(no name yet)'}</p>
                  <p className="truncate text-sm text-slate-500">
                    {r.email}
                    {r.id_number && ` · ${r.id_number}`} · {new Date(r.requested_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button disabled={busy} onClick={() => answer([r.student_id], false)} className="btn-soft !py-1.5">
                    Decline
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => answer([r.student_id], true)}
                    className="rounded-full bg-brand px-5 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    Accept
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {requests.length > 1 && (
            <div className="mt-3 flex justify-end">
              <button
                disabled={busy}
                onClick={() => confirm(`Accept all ${requests.length} students?`) && answer(requests.map((r) => r.student_id), true)}
                className="rounded-full border-2 border-brand px-5 py-1.5 text-sm font-semibold text-brand hover:bg-brand-soft disabled:opacity-50 dark:hover:bg-slate-700"
              >
                Accept all ({requests.length})
              </button>
            </div>
          )}
        </>
      )}
      {requests.length === 0 && approval && <p className="mt-3 text-sm text-slate-400">No one is waiting.</p>}
    </section>
  )
}
