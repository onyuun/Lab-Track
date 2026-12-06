import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useReportPhoto } from '../../lib/reportPhoto'
import Modal, { inputClass, primaryButton } from '../Modal'
import { formatWhen, peso, type IssueReport } from '../../lib/types'

const RESOLUTION: Record<NonNullable<IssueReport['resolution']>, { label: string; style: string }> = {
  replaced: { label: 'Replaced', style: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200' },
  charged: { label: 'Group at fault', style: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200' },
  no_fault: { label: 'No fault', style: 'bg-slate-200 text-slate-600 dark:bg-slate-600 dark:text-slate-200' },
}

export function TimingTag({ timing }: { timing?: IssueReport['timing'] }) {
  if (!timing) return null
  return timing === 'at_pickup' ? (
    <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">At pickup</span>
  ) : (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">During use</span>
  )
}

function Photo({ path, size = 'h-16 w-16' }: { path?: string | null; size?: string }) {
  const url = useReportPhoto(path)
  if (!path) return null
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="shrink-0">
      <img src={url} alt="Photo of the problem" className={`${size} rounded-lg object-cover ring-1 ring-black/10`} />
    </a>
  ) : (
    <div className={`${size} shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-600`} />
  )
}

// One reported problem. Lab staff tap an open one to settle it.
export default function ReportCard({ report: r, reporter, charge, onOpen }: { report: IssueReport; reporter: string; charge?: number; onOpen?: () => void }) {
  const res = r.resolution ? RESOLUTION[r.resolution] : null
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            <span className="font-semibold">{r.item_name}</span> · {r.kind === 'missing' ? 'Missing' : 'Broken'}
          </span>
          <TimingTag timing={r.timing} />
        </p>
        {res ? (
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${res.style}`}>
            {res.label}
            {r.resolution === 'charged' && !!charge && ` ${peso(charge)}`}
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            Open
          </span>
        )}
      </div>
      <div className="mt-1 flex gap-3">
        <Photo path={r.photo_path} />
        <div className="min-w-0">
          {r.details && <p className="break-words text-slate-600 dark:text-slate-300">{r.details}</p>}
          <p className="mt-1 text-xs text-slate-500">
            {reporter}, {formatWhen(r.created_at)}
          </p>
        </div>
      </div>
      {r.resolution && (
        <div className="mt-2 border-t border-black/5 pt-2 text-sm dark:border-white/10">
          <p className="font-semibold text-slate-700 dark:text-slate-200">
            NAS:{' '}
            {r.resolution === 'replaced'
              ? 'gave the group a working replacement'
              : r.resolution === 'charged'
                ? 'the group is at fault. Admin sets the charge.'
                : 'not the group’s fault, no charge'}
            {r.resolved_at && <span className="font-normal text-slate-500"> · {formatWhen(r.resolved_at)}</span>}
          </p>
          {r.resolution_note && (
            <p className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-slate-800 dark:bg-amber-900/20 dark:text-slate-100">💬 {r.resolution_note}</p>
          )}
        </div>
      )}
      {onOpen && <p className="mt-2 text-xs font-semibold text-link">Tap to settle →</p>}
    </>
  )
  const base = `block w-full rounded-xl p-3 text-left text-sm ${r.resolution ? 'bg-slate-50 dark:bg-slate-700/50' : 'bg-red-50 dark:bg-red-900/20'}`
  return onOpen ? (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className={`${base} cursor-pointer transition hover:ring-2 hover:ring-link/40`}
    >
      {body}
    </div>
  ) : (
    <div className={base}>{body}</div>
  )
}

type History = {
  request_id: string
  checked_at: string
  checked_by_name: string | null
  group_name: string
  class_label: string
  asset_tags: string
  had_problem: boolean
}

// The item's last return checks, so the NAS can tell whether "it came broken" holds up.
function ItemHistory({ reportId }: { reportId: string }) {
  const [rows, setRows] = useState<History[] | null>(null)
  useEffect(() => {
    supabase.rpc('report_item_history', { p_report: reportId }).then(({ data }) => setRows((data as History[]) ?? []))
  }, [reportId])
  return (
    <div className="mt-4">
      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Last return checks of this item</p>
      {rows === null ? (
        <div className="mt-2 h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-700" />
      ) : rows.length === 0 ? (
        <p className="mt-1 text-sm text-slate-400">No earlier checks on record.</p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-sm">
          {rows.map((h) => (
            <li key={h.request_id} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-700/50">
              <span aria-hidden>{h.had_problem ? '⚠️' : '✅'}</span>
              <span className="min-w-0">
                <span className="font-semibold">{h.had_problem ? 'Had a problem' : 'Checked OK'}</span>
                {h.checked_by_name && <> by {h.checked_by_name}</>}, {formatWhen(h.checked_at)}
                <span className="block text-xs text-slate-500">
                  {h.group_name} · {h.class_label}
                  {h.asset_tags && ` · ${h.asset_tags}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// The NAS settles a report: replace the item, or (after pickup) mark the group at fault.
export function ResolveModal({ report, onClose, onDone }: { report: IssueReport; leader?: string; onClose: () => void; onDone: () => void }) {
  const canBlame = report.timing !== 'at_pickup'
  const [choice, setChoice] = useState<'replaced' | 'charged'>('replaced')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('nas_resolve_report', { p_report: report.id, p_resolution: choice, p_note: note, p_charge: 0 })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  const option = (key: 'replaced' | 'charged', title: string, hint: string) => (
    <button
      type="button"
      onClick={() => setChoice(key)}
      className={`w-full rounded-xl border-2 p-3 text-left text-sm ${choice === key ? (key === 'charged' ? 'border-flag bg-red-50 dark:bg-red-900/20' : 'border-brand bg-brand-soft dark:bg-brand/20') : 'border-slate-200 dark:border-slate-600'}`}
    >
      <span className="font-semibold">{title}</span>
      <span className="block text-slate-500">{hint}</span>
    </button>
  )

  return (
    <Modal title="Settle problem" onClose={onClose}>
      <div className="flex gap-3">
        <Photo path={report.photo_path} size="h-24 w-24" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-display text-lg font-semibold">
            {report.item_name} · {report.kind === 'missing' ? 'Missing' : 'Broken'}
            <TimingTag timing={report.timing} />
          </p>
          {report.details && <p className="mt-1 break-words text-sm text-slate-500">{report.details}</p>}
          <p className="mt-1 text-xs text-slate-500">Reported {formatWhen(report.created_at)}</p>
        </div>
      </div>

      <ItemHistory reportId={report.id} />

      <div className="mt-5 space-y-2">
        {option('replaced', 'Replace it', report.kind === 'missing' ? 'Give the group another one.' : 'Take the broken one, give a working one.')}
        {canBlame ? (
          option('charged', 'Group at fault', 'Replace it and send to Admin to set the charge.')
        ) : (
          <p className="text-xs text-slate-500">Reported at pickup, so the group isn't charged.</p>
        )}
      </div>
      <textarea
        rows={2}
        className={`${inputClass} mt-4`}
        placeholder={choice === 'charged' ? 'What happened? e.g. “Dropped it, the casing cracked”' : 'Note (optional)'}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && <p className="mt-3 text-sm text-flag">{error}</p>}
      <div className="mt-6 flex justify-end">
        <button onClick={save} disabled={busy || (choice === 'charged' && !note.trim())} className={primaryButton}>
          {busy ? 'Saving…' : choice === 'charged' ? 'Mark group at fault' : 'Mark as replaced'}
        </button>
      </div>
    </Modal>
  )
}
