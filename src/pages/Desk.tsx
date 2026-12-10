import { useBackTo } from '../lib/back'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useLive } from '../lib/live'
import StatusPill from '../components/requests/StatusPill'
import ScanDialog from '../components/requests/ScanDialog'
import { useAuth } from '../auth/AuthProvider'
import { dutyText, useOnDuty } from '../lib/duty'
import { formatWhen, isOverdue, personName, timeOf, type MaterialRequest, type Person, type RequestStatus } from '../lib/types'

type Row = MaterialRequest & {
  experiments: { title: string } | null
  groups: { name: string } | null
  classes: { subject_code: string; section: string } | null
  request_items: { count: number }[]
  issue_reports: { count: number }[]
}

const TABS: { key: string; label: string; statuses: RequestStatus[]; empty: string }[] = [
  { key: 'new', label: 'New', statuses: ['submitted'], empty: 'No new requests. They show up here as soon as a leader sends one.' },
  { key: 'ready', label: 'To hand out', statuses: ['approved'], empty: 'Nothing waiting at the counter.' },
  { key: 'out', label: 'Out now', statuses: ['released'], empty: 'No items are out with groups.' },
  { key: 'check', label: 'To check', statuses: ['returned'], empty: 'No returns waiting to be checked.' },
  { key: 'done', label: 'Done', statuses: ['cleared', 'flagged', 'rejected', 'cancelled'], empty: 'Nothing finished yet.' },
]

// The NAS on duty works through requests stage by stage.
export default function Desk() {
  const backState = useBackTo('lab desk')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [tab, setTab] = useState('new')
  const [find, setFind] = useState('')
  const { profile } = useAuth()
  const isNas = profile?.role === 'nas' || profile?.role === 'admin'
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')

  async function openCode(e: FormEvent) {
    e.preventDefault()
    setCodeError('')
    const { data } = await supabase
      .from('material_requests')
      .select('id')
      .eq('code', code.trim().toUpperCase())
      .order('created_at', { ascending: false })
      .limit(1)
    const id = (data as { id: string }[] | null)?.[0]?.id
    if (id) navigate(`/requests/${id}`, { state: backState })
    else setCodeError('No request has that code.')
  }
  const [scanning, setScanning] = useState(false)
  const closeScan = useCallback(() => setScanning(false), [])

  const load = useCallback(async () => {
    // Everything still open (oldest first), plus the 50 most recently finished.
    const sel = '*, experiments(title), groups(name), classes(subject_code, section), request_items(count), issue_reports(count)'
    const [{ data: open }, { data: done }] = await Promise.all([
      supabase
        .from('material_requests')
        .select(sel)
        .in('status', ['submitted', 'approved', 'released', 'returned'])
        .order('created_at', { ascending: true })
        .limit(1000),
      supabase
        .from('material_requests')
        .select(sel)
        .in('status', ['cleared', 'flagged', 'rejected', 'cancelled'])
        .order('updated_at', { ascending: false })
        .limit(50),
    ])
    const list = [...((open as Row[]) ?? []), ...((done as Row[]) ?? []).reverse()]
    setRows(list)
    const ids = [...new Set(list.map((r) => r.requested_by))]
    if (ids.length) {
      const { data: p } = await supabase.from('profiles').select('id, full_name, email, id_number').in('id', ids)
      setPeople(new Map(((p as Person[]) ?? []).map((x) => [x.id, x])))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useLive(load, 10000) // keep the queue fresh while the NAS is on duty

  const current = TABS.find((t) => t.key === tab)!
  const count = (t: (typeof TABS)[number]) => (rows ?? []).filter((r) => t.statuses.includes(r.status)).length
  const q = find.trim().toLowerCase()
  const shown = (rows ?? []).filter(
    (r) =>
      current.statuses.includes(r.status) &&
      (!q ||
        [
          r.groups?.name,
          r.classes?.subject_code,
          r.classes?.section,
          r.experiments?.title,
          r.code,
          personName(people.get(r.requested_by)),
          people.get(r.requested_by)?.id_number,
        ].some((x) => x?.toLowerCase().includes(q))),
  )
  if (tab === 'done') shown.reverse()

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">Lab desk</h1>
          <p className="text-slate-500">
            {profile?.role === 'nas' ? 'Requests from your lab’s classes.' : 'Requests from every class.'} This page refreshes by itself.
          </p>
          <DutyLine department={profile?.department_id} />
        </div>
        {isNas && (
          <div className="flex shrink-0 flex-col gap-1 sm:items-end">
            <div className="flex gap-2">
              <form onSubmit={openCode} className="flex overflow-hidden rounded-full bg-white shadow-sm dark:bg-card-dark">
                <input
                  className="w-28 bg-transparent px-4 py-2 text-sm uppercase tracking-widest outline-none"
                  placeholder="Code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  aria-label="Request code"
                />
                <button disabled={code.trim().length < 6} className="btn-soft mr-1 !py-1">
                  Open
                </button>
              </form>
              <button onClick={() => setScanning(true)} className="rounded-full bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark">
                Scan QR
              </button>
            </div>
            {codeError && <p className="text-xs text-flag">{codeError}</p>}
          </div>
        )}
      </div>
      {scanning && <ScanDialog onClose={closeScan} />}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar fade-right -mx-4 flex overflow-x-auto px-4 sm:mx-0 sm:px-0 sm:[mask-image:none]">
          <div className="flex w-max shrink-0 gap-1 rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {TABS.map((t) => {
            const n = count(t)
            return (
              <button
                key={t.key}
                onClick={(e) => {
                  setTab(t.key)
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
                }}
                className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'bg-brand text-white' : 'text-slate-500'}`}
              >
                {t.label}
                {t.key !== 'done' && n > 0 && (
                  <span
                    className={`rounded-full px-2 text-xs ${tab === t.key ? 'bg-white/25' : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'}`}
                  >
                    {n}
                  </span>
                )}
              </button>
            )
          })}
          </div>
          {/* Room after the last tab so it isn't hidden under the fade on phones. */}
          <span aria-hidden className="w-6 shrink-0 sm:hidden" />
        </div>
        <input
          type="search"
          className="w-full rounded-full bg-white px-5 py-2.5 text-sm shadow-sm outline-none focus:ring-2 focus:ring-brand-pastel lg:w-80 dark:bg-card-dark"
          placeholder="Search group, class, leader or code"
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
      </div>

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">{current.empty}</div>
      ) : (
        <div className="space-y-3">
          {shown.map((r) => {
            const leader = people.get(r.requested_by)
            const reports = r.issue_reports[0]?.count ?? 0
            return (
              <Link key={r.id} to={`/requests/${r.id}`} state={backState} className="block rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md dark:bg-card-dark">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display font-semibold text-slate-800 dark:text-white">
                      {r.classes?.subject_code} {r.classes?.section} · {r.groups?.name}
                    </p>
                    <p className="truncate text-sm text-slate-500">{r.experiments?.title}</p>
                  </div>
                  <StatusPill status={r.status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                  <span>
                    Leader: <b>{personName(leader)}</b>
                    {leader?.id_number && <span className="text-slate-500"> ({leader.id_number})</span>}
                  </span>
                  <span>{r.request_items[0]?.count ?? 0} items</span>
                  <span>Sent {formatWhen(r.created_at)}</span>
                  {r.code && <span className="font-mono font-semibold tracking-wider text-slate-500">#{r.code}</span>}
                  {r.status === 'released' && r.due_at && (
                    <span className={isOverdue(r) ? 'font-semibold text-flag' : ''}>
                      {isOverdue(r) ? 'Overdue since' : 'Due back'} {timeOf(r.due_at)}
                    </span>
                  )}
                  {r.status === 'released' && r.id_held && <span className="font-semibold text-violet-700 dark:text-violet-300">Holding ID {r.id_held}</span>}
                  {reports > 0 && (
                    <span className="font-semibold text-flag">
                      {reports} problem{reports > 1 ? 's' : ''} reported
                    </span>
                  )}
                  {r.note && <span className="text-amber-700 dark:text-amber-300">Has a note</span>}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

function DutyLine({ department }: { department?: number | null }) {
  const list = useOnDuty(department)
  if (department == null || list === null) return null
  const names = dutyText(list)
  return (
    <Link to="/schedule" className="mt-1 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-link dark:text-slate-300">
      <span className={`h-2 w-2 rounded-full ${names ? 'bg-green-500' : 'bg-slate-400'}`} />
      {names ? `On duty now: ${names}` : 'Nobody on duty now'}
    </Link>
  )
}
