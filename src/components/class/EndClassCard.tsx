import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { ClassRow } from '../../lib/types'
import Modal, { inputClass } from '../Modal'

// Teacher ends (archives) a class, or brings it back.
export default function EndClassCard({ cls, onChange }: { cls: ClassRow; onChange: () => void }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function setArchived(archived: boolean) {
    setBusy(true)
    setError('')
    const { error } = await supabase.from('classes').update({ archived }).eq('id', cls.id)
    setBusy(false)
    if (error) return setError(error.message)
    setOpen(false)
    onChange()
  }

  if (cls.archived)
    return (
      <section className="flex flex-col gap-3 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
        <p className="text-sm text-slate-500">Ended by mistake? Restoring puts it back in everyone's active classes and turns the join code back on.</p>
        <button
          onClick={() => setArchived(false)}
          disabled={busy}
          className="shrink-0 rounded-full border-2 border-brand px-6 py-2 font-semibold text-brand disabled:opacity-50"
        >
          Restore class
        </button>
        {error && <p className="text-sm text-flag">{error}</p>}
      </section>
    )

  return (
    <section className="flex flex-col gap-3 rounded-2xl border-2 border-red-100 bg-white p-6 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/40 dark:bg-card-dark">
      <div>
        <p className="font-display font-semibold text-slate-800 dark:text-white">End class</p>
        <p className="text-sm text-slate-500">
          For the end of the semester. The class moves to Past classes and becomes read-only. Records, grades and reports are kept.
        </p>
      </div>
      <button onClick={() => setOpen(true)} className="shrink-0 rounded-full bg-flag px-6 py-2 font-semibold text-white hover:opacity-90">
        End class
      </button>
      {open && (
        <Modal title="End this class?" onClose={() => setOpen(false)}>
          <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
            <li>The join code stops working and groups can't send new requests.</li>
            <li>Students, grades, attendance and reports stay on record.</li>
            <li>You can restore it later.</li>
          </ul>
          <label className="mb-1 block text-sm text-slate-500">
            Type the section <b>{cls.section}</b> to confirm
          </label>
          <input className={inputClass} value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
          {error && <p className="mt-3 text-sm text-flag">{error}</p>}
          <button
            onClick={() => setArchived(true)}
            disabled={busy || typed.trim().toLowerCase() !== cls.section.trim().toLowerCase()}
            className="mt-5 w-full rounded-full bg-flag py-3 font-semibold text-white disabled:opacity-40"
          >
            {busy ? 'Ending…' : 'End class'}
          </button>
        </Modal>
      )}
    </section>
  )
}
