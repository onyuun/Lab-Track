import { useBack } from '../lib/back'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../lib/live'
import { useAuth } from '../auth/AuthProvider'
import Modal, { inputClass, primaryButton } from '../components/Modal'
import StatusPill from '../components/requests/StatusPill'
import NasPanel from '../components/requests/NasPanel'
import RequestQr from '../components/requests/RequestQr'
import ReportCard, { ResolveModal } from '../components/requests/ReportCard'
import { uploadReportPhoto } from '../lib/reportPhoto'
import { dutyText, useOnDuty } from '../lib/duty'
import {
  isStaff,
  peso,
  FINDING_COLUMNS,
  clearanceLabel,
  withCharges,
  type Finding,
  formatWhen,
  personName,
  STATUS_HINT,
  type IssueReport,
  type MaterialRequest,
  type Person,
  type RequestItem,
  type RequestStatus,
  isOverdue,
  pickupDeadline,
  timeOf,
} from '../lib/types'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'

type Full = MaterialRequest & {
  experiments: { title: string } | null
  groups: { name: string } | null
  classes: { subject_code: string; section: string; department_id?: number | null } | null
}

const STEPS: { key: RequestStatus[]; label: string }[] = [
  { key: ['submitted'], label: 'Sent' },
  { key: ['approved'], label: 'Approved' },
  { key: ['released'], label: 'Items with group' },
  { key: ['returned'], label: 'Returned' },
  { key: ['cleared', 'flagged'], label: 'Checked' },
]

function Timeline({ status }: { status: RequestStatus }) {
  if (status === 'rejected' || status === 'cancelled') return null
  const at = STEPS.findIndex((s) => s.key.includes(status))
  return (
    <ol className="mt-5 grid grid-cols-5 gap-1 text-center text-xs">
      {STEPS.map((s, i) => (
        <li key={s.label}>
          <div
            className={`mb-1.5 h-1.5 rounded-full ${i <= at ? (status === 'flagged' && i === 4 ? 'bg-flag' : 'bg-brand') : 'bg-slate-200 dark:bg-slate-600'}`}
          />
          <span className={i <= at ? 'font-semibold text-slate-700 dark:text-slate-200' : 'text-slate-400'}>{s.label}</span>
        </li>
      ))}
    </ol>
  )
}

export default function RequestDetail() {
  const { requestId = '' } = useParams()
  const { session, profile } = useAuth()
  const me = session?.user.id
  const staff = isStaff(profile?.role)
  // Pages that link here (like a class's Lab day tab) can say where "Back" should go.
  const back = useBack()
  const location = useLocation()
  const [findings, setFindings] = useState<Finding[]>([])
  const [req, setReq] = useState<Full | null | undefined>(undefined)
  const [items, setItems] = useState<RequestItem[]>([])
  const [reports, setReports] = useState<IssueReport[]>([])
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [myRole, setMyRole] = useState<{ member: boolean; leader: boolean }>({ member: false, leader: false })
  const [roleLoaded, setRoleLoaded] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [resolving, setResolving] = useState<IssueReport | null>(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20000)
    return () => clearInterval(t)
  }, [])

  const load = useCallback(async () => {
    const { data: r } = await supabase
      .from('material_requests')
      .select('*, experiments(title), groups(name), classes(subject_code, section, department_id)')
      .eq('id', requestId)
      .maybeSingle()
    if (r && (!r.experiments || !r.groups || !r.classes)) {
      // A student who has left the class can still open their old request; the names come from request_labels.
      const { data: l } = await supabase.rpc('request_labels', { p_ids: [r.id] })
      const lab = (l as { experiment_title: string; class_label: string; group_name: string }[] | null)?.[0]
      if (lab) {
        r.experiments ??= { title: lab.experiment_title }
        r.groups ??= { name: lab.group_name }
        r.classes ??= { subject_code: lab.class_label, section: '', department_id: null }
      }
    }
    setReq(r as Full | null)
    if (!r) return
    const [{ data: it }, { data: rep }, { data: mem }, { data: fnd }] = await Promise.all([
      supabase.from('request_items').select('*').eq('request_id', requestId).order('position'),
      supabase.from('issue_reports').select('*').eq('request_id', requestId).order('created_at'),
      supabase
        .from('group_members')
        .select('is_leader')
        .eq('group_id', r.group_id)
        .eq('student_id', me ?? '')
        .maybeSingle(),
      supabase.from('request_findings').select(FINDING_COLUMNS).eq('request_id', requestId).order('created_at'),
    ])
    // NAS accounts get no amounts back, only each item's status.
    setFindings(profile?.role === 'nas' ? ((fnd as unknown as Finding[]) ?? []) : await withCharges((fnd as unknown as Finding[]) ?? []))
    setItems((it as RequestItem[]) ?? [])
    const reps = (rep as IssueReport[]) ?? []
    setReports(reps)
    setMyRole({ member: !!mem, leader: !!mem?.is_leader })
    setRoleLoaded(true)
    const ids = [...new Set([r.requested_by, ...reps.map((x) => x.reported_by), ...(r.pickup_checked_by ? [r.pickup_checked_by] : [])])]
    const { data: p } = await supabase.from('profiles').select('id, full_name, email, id_number').in('id', ids)
    setPeople(new Map(((p as Person[]) ?? []).map((x) => [x.id, x])))
  }, [requestId, me, profile?.role])

  useEffect(() => {
    load()
  }, [load])
  useLive(load, 10000)

  async function cancel() {
    if (!confirm('Cancel this request?')) return
    const { error } = await supabase.rpc('cancel_request', { p_request: requestId })
    if (error) setError(error.message)
    load()
  }

  if (req === undefined) return <div className="mx-auto h-40 max-w-3xl animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
  if (req === null)
    return (
      <div className="mx-auto max-w-3xl">
        <p className="text-slate-500">This request doesn't exist or isn't yours to see.</p>
        <Link to="/requests" className="mt-4 inline-block font-semibold text-link">
          Back to requests
        </Link>
      </div>
    )

  const canReport = myRole.member && ['approved', 'released', 'returned'].includes(req.status)
  const deadline = pickupDeadline(req)
  const pickupOpen = req.status === 'approved' || (req.status === 'released' && !req.pickup_checked_at && !!deadline && deadline.getTime() > now)

  async function confirmPickup() {
    setError('')
    const { error } = await supabase.rpc('confirm_pickup', { p_request: requestId })
    if (error) setError(error.message)
    load()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        {back ? (
          <Link to={back.to} className="text-sm font-semibold text-link">
            ← Back to {back.label}
          </Link>
        ) : staff ? (
          <Link to="/desk" className="text-sm font-semibold text-link">
            ← Back to lab desk
          </Link>
        ) : (
          <Link to={`/classes/${req.class_id}/experiments/${req.experiment_id}`} className="text-sm font-semibold text-link">
            ← Back to experiment
          </Link>
        )}
        {!['submitted', 'rejected', 'cancelled'].includes(req.status) && (
          <Link to={`/requests/${req.id}/receipt`} state={location.state} className="btn-soft">
            🧾 Receipt
          </Link>
        )}
      </div>

      <section className={card}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold text-slate-800 md:text-2xl dark:text-white">{req.experiments?.title}</h1>
            <p className="text-sm text-slate-500">
              {req.code && <span className="font-mono font-semibold tracking-wider">#{req.code} · </span>}
              {req.groups?.name} · {req.classes?.subject_code} {req.classes?.section} · sent by {personName(people.get(req.requested_by))},{' '}
              {formatWhen(req.created_at)}
            </p>
          </div>
          <StatusPill status={req.status} />
        </div>
        {req.status === 'released' && req.due_at && (
          <p
            className={`mt-3 rounded-xl p-3 text-sm font-semibold ${isOverdue(req) ? 'bg-red-50 text-flag dark:bg-red-900/20' : 'bg-sky-50 text-sky-800 dark:bg-sky-900/30 dark:text-sky-200'}`}
          >
            {isOverdue(req) ? `Overdue: everything was due back at ${timeOf(req.due_at)}.` : `Return everything to the lab desk by ${timeOf(req.due_at)}.`}
          </p>
        )}
        <Timeline status={req.status} />
        {roleLoaded && profile?.role === 'student' && !myRole.member && (
          <p className="mt-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">
            You're no longer in this group, so this request is view-only. It stays in your lab history.
          </p>
        )}
        {!staff && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">{STATUS_HINT[req.status]}</p>}
        {!staff && ['submitted', 'approved', 'released', 'returned'].includes(req.status) && <DeskDuty department={req.classes?.department_id} />}
        {req.staff_note && (
          <div className="mt-4 flex gap-3 rounded-xl border-l-4 border-amber-400 bg-amber-50 p-4 dark:bg-amber-900/20">
            <span className="text-xl" aria-hidden>
              💬
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wide text-amber-700 uppercase dark:text-amber-300">Message from the NAS</p>
              <p className="mt-0.5 break-words text-slate-800 dark:text-slate-100">{req.staff_note}</p>
            </div>
          </div>
        )}
        {req.status === 'released' && (
          <p className="mt-3 text-sm text-violet-700 dark:text-violet-300">
            The NAS is holding {personName(people.get(req.requested_by))}'s school ID{req.id_held ? ` (${req.id_held})` : ''}.
          </p>
        )}
        {req.id_returned && <p className="mt-3 text-sm text-slate-500">School ID given back.</p>}
      </section>

      {req.status === 'released' && myRole.member && pickupOpen && deadline && (
        <section className="rounded-2xl border-2 border-brand bg-brand-soft p-5 dark:bg-brand/15">
          <h2 className="font-display text-lg font-semibold text-slate-800 dark:text-white">Check every item now</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Anything missing or broken? Report it before {timeOf(deadline.toISOString())}. After that, problems count as happening during use.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {myRole.leader && (
              <button onClick={confirmPickup} className={primaryButton}>
                ✓ Everything's OK
              </button>
            )}
            <button
              onClick={() => setReporting(true)}
              className="rounded-full border-2 border-flag px-4 py-1.5 text-sm font-semibold text-flag hover:bg-red-50 dark:hover:bg-slate-700"
            >
              Report a problem
            </button>
          </div>
        </section>
      )}

      {myRole.member && ['submitted', 'approved', 'released', 'returned'].includes(req.status) && <RequestQr id={req.id} />}

      {findings.length > 0 && (
        <section className={card}>
          <h2 className="mb-1 font-display font-semibold text-slate-800 dark:text-white">Missing or damaged on return</h2>
          <p className="mb-3 text-sm text-slate-500">
            The admin sets the price and sends it to accounting for {personName(people.get(req.requested_by))}'s school account.
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {findings.map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p>
                    <span className="font-semibold">{f.item_name}</span> × {f.quantity} · {f.problem === 'missing' ? 'Missing' : 'Damaged'}
                  </p>
                  {f.note && <p className="text-slate-500">{f.note}</p>}
                </div>
                <div className="shrink-0 text-right">
                  {f.sent_at ? (
                    <>
                      {f.charge != null ? (
                        <>
                          <p className="font-semibold">{peso(f.charge)}</p>
                          <p className="text-xs text-brand">Sent to accounting</p>
                        </>
                      ) : (
                        <p className="text-xs font-semibold text-flag">{clearanceLabel(f)}</p>
                      )}
                    </>
                  ) : f.dismissed_at ? (
                    <>
                      <p className="text-xs font-semibold text-slate-500">{profile?.role === 'nas' ? clearanceLabel(f) : 'Dismissed by admin'}</p>
                      {f.admin_note && <p className="text-xs text-slate-500">{f.admin_note}</p>}
                    </>
                  ) : (
                    <p className="text-xs text-amber-600">Waiting for admin review</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card}>
        <h2 className="mb-3 font-display font-semibold text-slate-800 dark:text-white">Items ({items.length})</h2>
        {req.pickup_checked_at ? (
          <p className="-mt-1 mb-3 text-sm text-green-700 dark:text-green-300">
            ✓ Checked at pickup by {personName(people.get(req.pickup_checked_by ?? ''))}, {formatWhen(req.pickup_checked_at)}
          </p>
        ) : (
          req.released_at &&
          !pickupOpen && <p className="-mt-1 mb-3 text-sm text-slate-500">Pickup check time ended {deadline && timeOf(deadline.toISOString())}.</p>
        )}
        <ul className="divide-y divide-slate-100 dark:divide-slate-700">
          {items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                {it.item_name}
                {it.asset_tags && <span className="ml-2 text-sm text-slate-500">({it.asset_tags})</span>}
                {it.is_extra && (
                  <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                    Extra
                  </span>
                )}
              </span>
              <span className="font-semibold text-slate-500">× {it.quantity}</span>
            </li>
          ))}
        </ul>
        {req.note && (
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
            <span className="font-semibold">Note:</span> {req.note}
          </p>
        )}
      </section>

      {(reports.length > 0 || canReport) && (
        <section className={card}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-display font-semibold text-slate-800 dark:text-white">Problems reported</h2>
            {canReport && (
              <button
                onClick={() => setReporting(true)}
                className="rounded-full border-2 border-flag px-4 py-1.5 text-sm font-semibold text-flag hover:bg-red-50 dark:hover:bg-slate-700"
              >
                Report a problem
              </button>
            )}
          </div>
          {reports.length === 0 ? (
            <p className="text-sm text-slate-400">Nothing reported. If an item is missing or broken, report it right away so your group isn't blamed later.</p>
          ) : (
            <ul className="space-y-2">
              {reports.map((r) => (
                <li key={r.id}>
                  <ReportCard
                    report={r}
                    reporter={personName(people.get(r.reported_by))}
                    charge={findings.find((f) => f.report_id === r.id)?.charge ?? undefined}
                    onOpen={
                      profile?.role === 'nas' && !r.resolution && ['approved', 'released', 'returned'].includes(req.status) ? () => setResolving(r) : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {profile?.role === 'nas' && <NasPanel req={req} leader={people.get(req.requested_by)} items={items} reports={reports} onDone={load} />}

      {error && <p className="text-sm text-flag">{error}</p>}
      {myRole.leader && req.status === 'submitted' && (
        <div className="flex justify-end">
          <button
            onClick={cancel}
            className="rounded-full border border-slate-300 px-4 py-1.5 text-sm font-semibold text-slate-600 hover:border-flag hover:text-flag dark:border-slate-600 dark:text-slate-300"
          >
            Cancel request
          </button>
        </div>
      )}

      {resolving && (
        <ResolveModal
          report={resolving}
          leader={personName(people.get(req.requested_by))}
          onClose={() => setResolving(null)}
          onDone={() => {
            setResolving(null)
            load()
          }}
        />
      )}

      {reporting && (
        <ReportModal
          requestId={requestId}
          items={items}
          atPickup={pickupOpen}
          onClose={() => setReporting(false)}
          onDone={() => {
            setReporting(false)
            load()
          }}
        />
      )}
    </div>
  )
}

function ReportModal({
  requestId,
  items,
  atPickup,
  onClose,
  onDone,
}: {
  requestId: string
  items: RequestItem[]
  atPickup: boolean
  onClose: () => void
  onDone: () => void
}) {
  const [photo, setPhoto] = useState<File | null>(null)
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])
  const [item, setItem] = useState(items[0]?.item_name ?? '')
  const [other, setOther] = useState('')
  const [kind, setKind] = useState<'broken' | 'missing'>('broken')
  const [details, setDetails] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const name = item === '__other' ? other.trim() : item

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const photo_path = photo ? await uploadReportPhoto(requestId, photo) : null
      const { error } = await supabase.from('issue_reports').insert({ request_id: requestId, item_name: name, kind, details: details.trim(), photo_path })
      if (error) throw new Error(error.message)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title="Report a problem" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300" htmlFor="ritem">
            Which item?
          </label>
          <select id="ritem" className={inputClass} value={item} onChange={(e) => setItem(e.target.value)}>
            {items.map((it) => (
              <option key={it.id} value={it.item_name}>
                {it.item_name}
              </option>
            ))}
            <option value="__other">Something else…</option>
          </select>
          {item === '__other' && (
            <input className={`${inputClass} mt-2`} placeholder="Item name" value={other} onChange={(e) => setOther(e.target.value)} required />
          )}
        </div>
        <div className="flex gap-2">
          {(['broken', 'missing'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`flex-1 rounded-full border-2 py-2 font-semibold ${kind === k ? 'border-flag bg-red-50 text-flag dark:bg-red-900/20' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
            >
              {k === 'broken' ? 'Broken' : 'Missing'}
            </button>
          ))}
        </div>
        <div>
          <span className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300">Photo (optional)</span>
          <div className="flex items-center gap-3 rounded-xl border-2 border-dashed border-slate-300 p-3 text-sm text-slate-500 dark:border-slate-600">
            {preview ? (
              <img src={preview} alt="" className="h-16 w-16 rounded-lg object-cover" />
            ) : (
              <span className="text-2xl" aria-hidden>
                📷
              </span>
            )}
            <label className="cursor-pointer font-semibold text-link hover:underline">
              {photo ? 'Change photo' : 'Take or choose a photo'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => {
                  setPhoto(e.target.files?.[0] ?? null)
                  e.target.value = ''
                }}
              />
            </label>
            {photo && (
              <button type="button" onClick={() => setPhoto(null)} className="ml-auto font-semibold text-flag hover:underline">
                ✕ Remove
              </button>
            )}
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300" htmlFor="rdetails">
            What happened? (optional)
          </label>
          <textarea
            id="rdetails"
            rows={3}
            className={inputClass}
            placeholder="e.g. Pin 7 was already bent when we got it"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </div>
        <p
          className={`rounded-xl p-3 text-sm ${atPickup ? 'bg-sky-50 text-sky-800 dark:bg-sky-900/30 dark:text-sky-200' : 'bg-amber-50 text-amber-800 dark:bg-amber-900/20 dark:text-amber-200'}`}
        >
          {atPickup ? 'Reported at pickup: your group won’t be charged.' : 'Reported during use: the NAS checks whether your group is at fault.'}
        </p>
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={busy || !name} className={primaryButton}>
            {busy ? 'Sending…' : 'Send report'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function DeskDuty({ department }: { department?: number | null }) {
  const names = dutyText(useOnDuty(department))
  if (!names) return null
  return (
    <p className="mt-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
      <span className="h-2 w-2 rounded-full bg-green-500" />
      At the lab desk now: <b>{names}</b>
    </p>
  )
}
