import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import Modal, { inputClass, primaryButton } from '../Modal'
import { formatWhen, peso, type IssueReport } from '../../lib/types'

const RESOLUTION: Record<NonNullable<IssueReport['resolution']>, { label: string; style: string }> = {
  replaced: { label: 'Replaced', style: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200' },
  charged: { label: 'Charged', style: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200' },
  no_fault: { label: 'No fault', style: 'bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-200' },
}

// One reported problem. Lab staff tap an open one to settle it.
export default function ReportCard({
  report: r,
  reporter,
  charge,
  onOpen,
}: {
  report: IssueReport
  reporter: string
  charge?: number
  onOpen?: () => void
}) {
  const res = r.resolution ? RESOLUTION[r.resolution] : null
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p>
          <span className="font-semibold">{r.item_name}</span> · {r.kind === 'missing' ? 'Missing' : 'Broken'}
        </p>
        {res ? (
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${res.style}`}>
            {res.label}
            {r.resolution === 'charged' && charge != null && ` ${peso(charge)}`}
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">Open</span>
        )}
      </div>
      {r.details && <p className="mt-1 break-words text-slate-600 dark:text-slate-300">{r.details}</p>}
      <p className="mt-1 text-xs text-slate-500">
        {reporter}, {formatWhen(r.created_at)}
      </p>
      {r.resolution && (
        <div className="mt-2 border-t border-black/5 pt-2 text-sm dark:border-white/10">
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            NAS: {r.resolution === 'replaced' ? 'gave the group a working replacement' : r.resolution === 'charged' ? "charged to the leader's school account" : 'not the group’s fault, no charge'}
            {r.resolved_at && <span className="font-normal text-slate-500"> · {formatWhen(r.resolved_at)}</span>}
          </p>
          {r.resolution_note && <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-slate-800 dark:bg-amber-900/20 dark:text-slate-100">💬 {r.resolution_note}</p>}
        </div>
      )}
      {onOpen && <p className="mt-2 text-xs font-semibold text-link">Tap to replace →</p>}
    </>
  )
  const base = `block w-full rounded-xl p-3 text-left text-sm ${r.resolution ? 'bg-slate-50 dark:bg-slate-700/50' : 'bg-red-50 dark:bg-red-900/20'}`
  return onOpen ? (
    <button onClick={onOpen} className={`${base} transition hover:ring-2 hover:ring-link/40`}>
      {body}
    </button>
  ) : (
    <div className={base}>{body}</div>
  )
}

// The NAS takes back the broken or missing item and gives the group another one from stock.
export function ResolveModal({
  report,
  onClose,
  onDone,
}: {
  report: IssueReport
  leader?: string
  onClose: () => void
  onDone: () => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('nas_resolve_report', { p_report: report.id, p_resolution: 'replaced', p_note: note, p_charge: 0 })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  return (
    <Modal title="Replace item" onClose={onClose}>
      <p className="font-display text-lg font-semibold">
        {report.item_name} · {report.kind === 'missing' ? 'Missing' : 'Broken'}
      </p>
      {report.details && <p className="mt-1 break-words text-sm text-slate-500">{report.details}</p>}
      <p className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-slate-700 dark:bg-green-900/20 dark:text-slate-200">
        {report.kind === 'missing'
          ? 'Give the group another one from the lab inventory.'
          : 'Take back the broken one and give the group a working one from the lab inventory.'}
      </p>
      <textarea rows={2} className={`${inputClass} mt-4`} placeholder="Note (optional), e.g. “Swapped for a new 7420”" value={note} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="mt-3 text-sm text-flag">{error}</p>}
      <div className="mt-6 flex justify-end">
        <button onClick={save} disabled={busy} className={primaryButton}>
          {busy ? 'Saving…' : 'Mark as replaced'}
        </button>
      </div>
    </Modal>
  )
}
