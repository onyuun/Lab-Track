import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { supabase } from '../lib/supabase'
import { FlaskLogo, Wordmark } from '../components/Icons'
import { STATUS_LABEL, peso, type RequestStatus } from '../lib/types'

type Receipt = {
  id: string
  code: string | null
  status: RequestStatus
  note: string
  staff_note: string
  created_at: string
  approved_at: string | null
  released_at: string | null
  due_at: string | null
  returned_at: string | null
  checked_at: string | null
  pickup_checked_at: string | null
  id_held: string | null
  id_returned: boolean
  experiment: string
  lab_date: string | null
  class: { label: string; name: string; room: string | null; schedule: string; teacher: string | null; lab: string | null }
  group: string
  leader: { name: string; id_number: string; rules_agreed_at: string | null }
  members: { name: string; id_number: string; leader: boolean }[]
  handled_by: string | null
  checked_by: string | null
  items: { name: string; quantity: number; asset_tags: string; is_extra: boolean }[]
  findings: { item_name: string; problem: 'missing' | 'damaged'; quantity: number; charge: number | null; sent: boolean; dismissed: boolean }[]
  reports: { item_name: string; kind: 'missing' | 'broken'; timing: string | null; resolution: string | null }[]
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '–'

// A printable borrow slip for one request. "Save as PDF" in the print window makes the PDF.
export default function Receipt() {
  const location = useLocation()
  const { requestId = '' } = useParams()
  const [r, setR] = useState<Receipt | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [qr, setQr] = useState('')

  useEffect(() => {
    supabase.rpc('request_receipt', { p_request: requestId }).then(({ data, error }) => {
      if (error) {
        setError(error.message.includes('request_receipt') ? 'Receipts need a database update. Ask the admin to run the latest SQL file.' : error.message)
        setR(null)
      } else setR(data as Receipt)
    })
    QRCode.toDataURL(`${window.location.origin}/requests/${requestId}`, { margin: 0, width: 240 }).then(setQr)
  }, [requestId])

  useEffect(() => {
    if (r) document.title = `LabTrack receipt #${r.code ?? ''} · ${r.group}`
    return () => {
      document.title = 'LabTrack'
    }
  }, [r])

  if (r === undefined) return <p className="p-8 text-center text-slate-400">Loading…</p>
  if (r === null)
    return (
      <div className="mx-auto max-w-xl p-8">
        <p className="text-slate-500">{error || "This request doesn't exist or isn't yours to see."}</p>
        <Link to="/requests" className="mt-4 inline-block font-semibold text-link">
          Back to requests
        </Link>
      </div>
    )

  const steps: [string, string | null, string?][] = [
    ['Requested', r.created_at],
    ['Approved', r.approved_at, r.handled_by ?? undefined],
    ['Handed out', r.released_at],
    ['Due back', r.due_at],
    ['Returned', r.returned_at],
    ['Checked', r.checked_at, r.checked_by ?? undefined],
  ]
  // charge is null for NAS accounts: they see only whether each item is cleared.
  const charged = r.findings.filter((f) => f.sent).reduce((a, f) => a + Number(f.charge ?? 0), 0)

  return (
    <div className="min-h-full bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3 px-4">
        <Link to={`/requests/${r.id}`} state={location.state} className="text-sm font-semibold text-link">
          ← Back to request
        </Link>
        <button onClick={() => window.print()} className="rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
          Print or save as PDF
        </button>
      </div>

      <article className="mx-auto max-w-[210mm] bg-white p-8 text-[13px] leading-relaxed text-slate-800 shadow-sm print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b-2 border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <FlaskLogo className="h-9 w-9" />
              <Wordmark className="text-xl" />
            </div>
            <p className="mt-1 text-slate-500">{r.class.lab ?? 'Laboratory'} · Borrow receipt</p>
          </div>
          <div className="flex items-start gap-3 text-right">
            <div>
              <p className="text-xs tracking-wide text-slate-500 uppercase">Request code</p>
              <p className="font-mono text-2xl font-bold tracking-widest">{r.code}</p>
              <p className="mt-1 font-semibold">{STATUS_LABEL[r.status]}</p>
            </div>
            {qr && <img src={qr} alt="" className="h-20 w-20" />}
          </div>
        </header>

        <section className="grid grid-cols-2 gap-x-8 gap-y-1 py-4">
          <Field label="Class" value={`${r.class.label} · ${r.class.name}`} />
          <Field label="Teacher" value={r.class.teacher} />
          <Field label="Experiment" value={r.experiment} />
          <Field
            label="Lab day"
            value={[
              r.lab_date && new Date(`${r.lab_date}T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }),
              r.class.room,
            ]
              .filter(Boolean)
              .join(' · ')}
          />
          <Field label="Group" value={r.group} />
          <Field label="Leader" value={`${r.leader.name}${r.leader.id_number ? ` (${r.leader.id_number})` : ''}`} />
        </section>

        <section className="border-t border-slate-200 py-4">
          <h2 className="mb-1 font-display font-bold">Group members</h2>
          <p>
            {r.members.map((m, i) => (
              <span key={i}>
                {i > 0 && ', '}
                {m.name}
                {m.id_number && <span className="text-slate-500"> ({m.id_number})</span>}
                {m.leader && <span className="text-slate-500"> – leader</span>}
              </span>
            ))}
          </p>
        </section>

        <section className="border-t border-slate-200 py-4">
          <h2 className="mb-2 font-display font-bold">Items borrowed</h2>
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-300 text-left text-xs tracking-wide text-slate-500 uppercase">
                <th className="py-1 pr-3">Item</th>
                <th className="py-1 pr-3">Asset tags</th>
                <th className="py-1 text-right">Qty</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((it, i) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="py-1 pr-3">
                    {it.name}
                    {it.is_extra && <span className="ml-1 text-xs text-slate-500">(extra)</span>}
                  </td>
                  <td className="py-1 pr-3 text-slate-600">{it.asset_tags || ''}</td>
                  <td className="py-1 text-right font-semibold">{it.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {r.note && <p className="mt-2 text-slate-600">Group's note: {r.note}</p>}
        </section>

        <section className="border-t border-slate-200 py-4">
          <h2 className="mb-2 font-display font-bold">Record</h2>
          <dl className="grid grid-cols-3 gap-x-6 gap-y-2">
            {steps.map(([label, at, by]) => (
              <div key={label}>
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="font-semibold">
                  {when(at)}
                  {by && at && <span className="block text-xs font-normal text-slate-500">by {by}</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3">
            School ID held: <b>{r.id_held ?? '–'}</b>
            {r.id_held && <span> · {r.id_returned ? 'Given back' : 'Still held by the NAS'}</span>}
            {r.pickup_checked_at && <span> · Items checked by the group at pickup, {when(r.pickup_checked_at)}</span>}
          </p>
          {r.staff_note && <p className="mt-1 text-slate-600">NAS note: {r.staff_note}</p>}
        </section>

        {(r.reports.length > 0 || r.findings.length > 0) && (
          <section className="border-t border-slate-200 py-4">
            <h2 className="mb-2 font-display font-bold">Problems</h2>
            <ul className="space-y-1">
              {r.reports.map((p, i) => (
                <li key={`r${i}`}>
                  Reported by the group{p.timing === 'at_pickup' ? ' at pickup' : ' during use'}: {p.item_name} ({p.kind})
                  {p.resolution && <span className="text-slate-500"> · {p.resolution === 'replaced' ? 'replaced by the NAS' : p.resolution === 'charged' ? 'group at fault' : 'no fault'}</span>}
                </li>
              ))}
              {r.findings.map((f, i) => (
                <li key={`f${i}`}>
                  Found on return: {f.item_name} × {f.quantity} ({f.problem})
                  <span className="text-slate-500">
                    {' · '}
                    {f.sent ? (f.charge != null ? `charged ${peso(f.charge)}` : "charged to the leader's account") : f.dismissed ? 'cleared, no charge' : 'waiting for admin review'}
                  </span>
                </li>
              ))}
            </ul>
            {charged > 0 && (
              <p className="mt-2 font-semibold">
                Total charged to {r.leader.name}'s school account: {peso(charged)}
              </p>
            )}
          </section>
        )}

        <section className="grid grid-cols-2 gap-10 border-t border-slate-200 pt-10 pb-2">
          <Signature label={`Group leader · ${r.leader.name}`} />
          <Signature label={`NAS on duty${r.handled_by ? ` · ${r.handled_by}` : ''}`} />
        </section>

        <footer className="mt-4 text-xs text-slate-500">
          {r.leader.rules_agreed_at && <p>The group leader agreed to the lab rules on {when(r.leader.rules_agreed_at)}.</p>}
          <p>
            Printed {when(new Date().toISOString())} from LabTrack. Scan the QR code to open this request.
          </p>
        </footer>
      </article>
    </div>
  )
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-semibold">{value || '–'}</p>
    </div>
  )
}

function Signature({ label }: { label: string }) {
  return (
    <div>
      <div className="h-8 border-b border-slate-400" />
      <p className="mt-1 text-xs text-slate-500">{label}</p>
    </div>
  )
}
