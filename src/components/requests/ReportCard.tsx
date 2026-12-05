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
        <p className="mt-2 border-t border-black/5 pt-2 text-xs text-slate-600 dark:border-white/10 dark:text-slate-300">
          NAS: {r.resolution === 'replaced' ? 'gave the group a working replacement' : r.resolution === 'charged' ? "charged to the leader's school account" : 'not the group’s fault, no charge'}
          {r.resolution_note && ` · ${r.resolution_note}`}
          {r.resolved_at && ` · ${formatWhen(r.resolved_at)}`}
        </p>
      )}
      {onOpen && <p className="mt-2 text-xs font-semibold text-link">Tap to settle →</p>}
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

const CHOICES = [
  { key: 'replaced', title: 'Replace it', text: 'Give the group a working one. No charge.' },
  { key: 'charged', title: 'Charge the leader', text: "The group caused it. The amount goes to the leader's school account." },
  { key: 'no_fault', title: 'No fault', text: 'It was already broken or not their doing. No charge, nothing replaced.' },
] as const

export function ResolveModal({
  report,
  leader,
  onClose,
  onDone,
}: {
  report: IssueReport
  leader: string
  onClose: () => void
  onDone: () => void
}) {
  const [choice, setChoice] = useState<(typeof CHOICES)[number]['key']>('replaced')
  const [charge, setCharge] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('nas_resolve_report', {
      p_report: report.id,
      p_resolution: choice,
      p_note: note,
      p_charge: choice === 'charged' ? Number(charge) || 0 : 0,
    })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  return (
    <Modal title="Settle this problem" onClose={onClose}>
      <p className="font-display text-lg font-semibold">
        {report.item_name} · {report.kind === 'missing' ? 'Missing' : 'Broken'}
      </p>
      {report.details && <p className="mt-1 break-words text-sm text-slate-500">{report.details}</p>}

      <div className="mt-5 space-y-2">
        {CHOICES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setChoice(c.key)}
            className={`block w-full rounded-xl border-2 p-4 text-left ${choice === c.key ? 'border-brand bg-green-50 dark:bg-green-900/20' : 'border-slate-200 dark:border-slate-600'}`}
          >
            <p className="font-semibold">{c.title}</p>
            <p className="text-sm text-slate-500">{c.key === 'charged' ? c.text.replace('the leader', leader) : c.text}</p>
          </button>
        ))}
      </div>

      {choice === 'charged' && (
        <label className="mt-4 block text-sm font-semibold text-slate-600 dark:text-slate-300">
          Amount (₱)
          <input type="number" min={0} step="0.01" inputMode="decimal" className={`${inputClass} mt-1`} placeholder="0.00" value={charge} onChange={(e) => setCharge(e.target.value)} />
        </label>
      )}
      <textarea rows={2} className={`${inputClass} mt-4`} placeholder="Note for the group (optional), e.g. “Swapped for a new 7420”" value={note} onChange={(e) => setNote(e.target.value)} />

      {error && <p className="mt-3 text-sm text-flag">{error}</p>}
      <div className="mt-6 flex justify-end">
        <button onClick={save} disabled={busy || (choice === 'charged' && !(Number(charge) > 0))} className={primaryButton}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </Modal>
  )
}
