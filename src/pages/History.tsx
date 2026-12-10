import { Navigate } from 'react-router-dom'
import { useBackTo } from '../lib/back'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { matchesRequest } from '../lib/requestSearch'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { useLive } from '../lib/live'
import Pager, { PAGE_SIZE } from '../components/Pager'
import StatusPill from '../components/requests/StatusPill'
import { FINDING_COLUMNS, clearanceLabel, formatWhen, peso, withCharges, type Finding, type MaterialRequest, type RequestStatus } from '../lib/types'

type Row = MaterialRequest & {
  experiments: { title: string } | null
  groups: { name: string } | null
  classes: { subject_code: string; section: string } | null
  request_items: { count: number }[]
}
type Totals = { borrowed: number; cleared: number; problems: number; waiting: number; owed: number }

// What each finished or running request means for the group's clearance, when nothing was found wrong.
const PLAIN: Partial<Record<RequestStatus, string>> = {
  submitted: 'Not borrowed yet',
  approved: 'Not picked up yet',
  released: 'Items are with the group',
  returned: 'Being checked by the NAS',
  cleared: 'Cleared, nothing owed',
  flagged: 'Problem found, see the request',
  rejected: 'Not borrowed',
  cancelled: 'Not borrowed',
}

// Student's record of everything their groups borrowed, across every class, and whether each is cleared.
// "My lab history" is a student's own record: everyone else goes back to Classes.
export default function History() {
  const { profile } = useAuth()
  if (profile && profile.role !== 'student') return <Navigate to="/classes" replace />
  return <StudentHistory />
}

function StudentHistory() {
  const { session } = useAuth()
  const me = session?.user.id ?? ''
  const [groupIds, setGroupIds] = useState<string[] | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [page, setPage] = useState(0)
  const [findings, setFindings] = useState<(Finding & { charge: number | null })[]>([])
  const [totals, setTotals] = useState<Totals | null>(null)
  // Filter and search live in the address, so coming back from a request keeps them.
  const [params, setParams] = useSearchParams()
  const problemsOnly = params.get('show') === 'problems'
  const query = params.get('q') ?? ''
  const setFilter = (next: { show?: string; q?: string }) => {
    const show = next.show ?? (problemsOnly ? 'problems' : '')
    const q = next.q ?? query
    setParams({ ...(show ? { show } : {}), ...(q ? { q } : {}) }, { replace: true })
  }
  const backState = useBackTo('lab history')

  useEffect(() => {
    supabase
      .from('group_members')
      .select('group_id')
      .eq('student_id', me)
      .then(({ data }) => setGroupIds(((data as { group_id: string }[]) ?? []).map((x) => x.group_id)))
  }, [me])

  const load = useCallback(async () => {
    if (!groupIds) return
    // Requests from the student's groups, now and before (a group they were moved out of, a class they were removed from).
    const { data: ids, error: idsError } = await supabase.rpc('my_history_request_ids')
    let reqIds = ((ids as string[] | null) ?? []).map(String)
    if (idsError) {
      // Before the history SQL is run: current groups only.
      const { data: cur } = groupIds.length ? await supabase.from('material_requests').select('id').in('group_id', groupIds) : { data: [] }
      reqIds = ((cur as { id: string }[]) ?? []).map((x) => x.id)
    }
    if (!reqIds.length) {
      setRows([])
      setFindings([])
      setTotals({ borrowed: 0, cleared: 0, problems: 0, waiting: 0, owed: 0 })
      return
    }
    // A student's groups borrow a few times a term, so the whole record is loaded once and searched here.
    const chunks: string[][] = []
    for (let i = 0; i < reqIds.length; i += 150) chunks.push(reqIds.slice(i, i + 150))
    const parts = await Promise.all(
      chunks.map((c) =>
        supabase.from('material_requests').select('*, experiments(title), groups(name), classes(subject_code, section), request_items(count)').in('id', c),
      ),
    )
    const list = parts.flatMap((x) => (x.data as Row[]) ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at))
    // Names the student can no longer read directly (a class they left) come from request_labels.
    if (list.some((r) => !r.experiments || !r.classes || !r.groups)) {
      const { data: labels } = await supabase.rpc('request_labels', { p_ids: list.map((r) => r.id) })
      const byId = new Map(((labels as { id: string; experiment_title: string; class_label: string; group_name: string }[]) ?? []).map((l) => [l.id, l]))
      for (const r of list) {
        const l = byId.get(r.id)
        if (!l) continue
        r.experiments ??= { title: l.experiment_title }
        r.groups ??= { name: l.group_name }
        r.classes ??= { subject_code: l.class_label, section: '' }
      }
    }
    const fParts = await Promise.all(chunks.map((c) => supabase.from('request_findings').select(FINDING_COLUMNS).in('request_id', c).order('created_at')))
    const f = await withCharges(fParts.flatMap((x) => (x.data as unknown as Finding[]) ?? []))
    const allReqs = list

    setFindings(f)
    setRows(list)
    setTotals({
      borrowed: allReqs.filter((r) => r.released_at).length,
      cleared: allReqs.filter((r) => r.status === 'cleared').length,
      problems: f.length,
      waiting: f.filter((x) => !x.sent_at && !x.dismissed_at).length,
      // Only what was charged to this student (as leader) and sent to accounting.
      owed: f.filter((x) => x.charged_to === me && x.sent_at).reduce((s, x) => s + Number(x.charge ?? 0), 0),
    })
  }, [groupIds, me])

  useEffect(() => {
    load()
  }, [load])
  useLive(load, 30000)

  // Search and filter on the loaded record, then show 25 at a time.
  const filtered = useMemo(() => {
    const problemIds = new Set(findings.map((f) => f.request_id))
    return (rows ?? []).filter((r) => {
      if (problemsOnly && !problemIds.has(r.id)) return false
      return matchesRequest(query, {
        title: r.experiments?.title,
        classLabel: `${r.classes?.subject_code ?? ''} ${r.classes?.section ?? ''}`,
        group: r.groups?.name,
        code: r.code,
        items: findings.filter((f) => f.request_id === r.id).map((f) => f.item_name),
      })
    })
  }, [rows, findings, problemsOnly, query])
  const shown = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  useEffect(() => setPage(0), [query, problemsOnly])

  const tiles = totals && [
    { label: 'Times borrowed', value: String(totals.borrowed) },
    { label: 'Cleared', value: String(totals.cleared), tone: 'text-green-600 dark:text-green-400' },
    { label: 'Items with problems', value: String(totals.problems), tone: totals.problems ? 'text-red-600 dark:text-red-400' : '' },
    { label: 'Charged to you', value: totals.owed ? peso(totals.owed) : '₱0', tone: totals.owed ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400' },
  ]

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">My lab history</h1>
      <p className="mb-5 text-slate-500">Everything your groups borrowed, in every class, and whether it's cleared.</p>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(tiles ?? Array.from({ length: 4 }, () => null)).map((t, i) => (
          <div key={i} className="rounded-2xl bg-white p-4 shadow-sm dark:bg-card-dark">
            <p className={`font-display text-2xl font-bold ${t?.tone || 'text-slate-800 dark:text-white'}`}>{t ? t.value : '–'}</p>
            <p className="text-xs font-semibold text-slate-500">{t?.label ?? ' '}</p>
          </div>
        ))}
      </div>
      {totals && totals.waiting > 0 && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          {totals.waiting} item{totals.waiting > 1 ? 's are' : ' is'} waiting for the admin to review. You'll get a notification when it's decided.
        </p>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="inline-flex self-start rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
        {[false, true].map((p) => (
          <button
            key={String(p)}
            onClick={() => setFilter({ show: p ? 'problems' : '' })}
            className={`rounded-full px-5 py-1.5 text-sm font-semibold ${problemsOnly === p ? 'bg-brand text-white' : 'text-slate-500'}`}
          >
            {p ? 'With problems' : 'All'}
          </button>
        ))}
      </div>
        <input
          type="search"
          className="w-full rounded-full bg-white px-5 py-2.5 text-sm shadow-sm outline-none focus:ring-2 focus:ring-brand-pastel sm:w-72 dark:bg-card-dark"
          placeholder="Experiment no., name, item or code"
          aria-label="Search history"
          value={query}
          onChange={(e) => setFilter({ q: e.target.value })}
        />
      </div>

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">
          {query.trim() ? `Nothing matches “${query.trim()}”.` : problemsOnly ? 'No problems on record. Nice work!' : groupIds?.length ? 'Nothing borrowed yet.' : "You're not in a group yet. Your teacher puts you in one."}
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((r) => {
            const mine = findings.filter((f) => f.request_id === r.id)
            return (
              <Link key={r.id} to={`/requests/${r.id}`} state={backState} className="block rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md dark:bg-card-dark">
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display font-semibold text-slate-800 dark:text-white">{r.experiments?.title}</p>
                    <p className="truncate text-sm text-slate-500">
                      {r.classes?.subject_code} {r.classes?.section} · {r.groups?.name} · {r.request_items[0]?.count ?? 0} items ·{' '}
                      {formatWhen(r.released_at ?? r.created_at)}
                      {r.code && <span className="ml-2 font-mono text-xs tracking-wider text-slate-400">#{r.code}</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusPill status={r.status} />
                    {groupIds && !groupIds.includes(r.group_id) && (
                      <span className="text-xs text-slate-400" title="You were moved out of this group or removed from the class. You can still see what it borrowed while you were in it.">
                        You left this group
                      </span>
                    )}
                  </div>
                </div>
                {mine.length ? (
                  <ul className="mt-3 space-y-1.5">
                    {mine.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800">
                        <span className="min-w-0">
                          {f.quantity} × {f.item_name} <span className="text-slate-400">({f.problem})</span>
                        </span>
                        <span
                          className={`text-xs font-semibold ${f.dismissed_at ? 'text-green-600 dark:text-green-400' : f.sent_at ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-300'}`}
                        >
                          {clearanceLabel(f)}
                          {f.sent_at && f.charged_to === me && f.charge != null && ` · ${peso(f.charge)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={`mt-2 text-xs font-semibold ${r.status === 'cleared' ? 'text-green-600 dark:text-green-400' : 'text-slate-400'}`}>
                    {r.status === 'cleared' ? '✓ ' : ''}
                    {PLAIN[r.status] ?? ''}
                  </p>
                )}
              </Link>
            )
          })}
        </div>
      )}
      <Pager page={page} total={filtered.length} onPage={setPage} />
    </div>
  )
}
