import { useBackTo } from '../lib/back'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import Pager, { PAGE_SIZE } from '../components/Pager'
import { searchTerm, useDebounced } from '../lib/useDebounced'
import { downloadExcel } from '../lib/excel'
import { FINDING_COLUMNS, clearanceLabel, formatWhen, isStaff, personName, peso, withCharges, type Finding, type Person } from '../lib/types'

type Row = Finding & {
  material_requests: {
    groups: { name: string } | null
    classes: { subject_code: string; section: string } | null
    experiments: { title: string } | null
  } | null
}

// Reports: what the NAS found on return. The Admin confirms (price, send to accounting) or dismisses.
export default function Charges() {
  const backState = useBackTo('reports')
  const { profile } = useAuth()
  const staff = isStaff(profile?.role)
  const admin = profile?.role === 'admin'
  const nas = profile?.role === 'nas'
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [tab, setTab] = useState<'todo' | 'sent' | 'dismissed'>('todo')
  const [query, setQuery] = useState('')

  const [page, setPage] = useState(0)
  const [count, setCount] = useState(0)
  const term = searchTerm(useDebounced(query))

  const buildQuery = useCallback(async () => {
    let q = supabase
      .from('request_findings')
      .select(`${FINDING_COLUMNS}, material_requests(groups(name), classes(subject_code, section), experiments(title))`, { count: 'exact' })
      .order('created_at', { ascending: false })
    if (tab === 'sent') q = q.not('sent_at', 'is', null)
    else if (tab === 'dismissed') q = q.not('dismissed_at', 'is', null)
    else q = q.is('sent_at', null).is('dismissed_at', null)
    if (term) {
      // Match the item name, or the leader's name / email / ID number.
      const { data: who } = await supabase
        .from('profiles')
        .select('id')
        .or(`full_name.ilike.*${term}*,email.ilike.*${term}*,id_number.ilike.*${term}*`)
        .limit(200)
      const ids = ((who as { id: string }[]) ?? []).map((x) => x.id)
      q = q.or(ids.length ? `item_name.ilike.*${term}*,charged_to.in.(${ids.join(',')})` : `item_name.ilike.*${term}*`)
    }
    return { q } // wrapped: returning the builder itself would run it
  }, [tab, term])

  const load = useCallback(async () => {
    const { q } = await buildQuery()
    const { data, count: c } = await q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    // NAS accounts get no amounts back, only each item's status.
    const list = nas ? ((data as unknown as Row[]) ?? []) : await withCharges((data as unknown as Row[]) ?? [])
    setRows(list)
    setCount(c ?? 0)
    const ids = [...new Set(list.map((r) => r.charged_to))]
    if (ids.length) {
      const { data: p } = await supabase.from('profiles').select('id, full_name, email, id_number').in('id', ids)
      setPeople(new Map(((p as Person[]) ?? []).map((x) => [x.id, x])))
    }
  }, [buildQuery, page, nas])

  useEffect(() => {
    setPage(0)
  }, [tab, term])

  useEffect(() => {
    load()
  }, [load])

  async function dismiss(id: string) {
    const note = window.prompt('Why dismiss it? (optional, the group sees this)') // eslint-disable-line no-alert
    if (note === null) return
    setBusyId(id)
    setError('')
    const { error } = await supabase.rpc('admin_dismiss_finding', { p_finding: id, p_note: note })
    setBusyId('')
    if (error) setError(error.message)
    else load()
  }

  async function send(id: string) {
    setBusyId(id)
    setError('')
    const { error } = await supabase.rpc('admin_send_to_accounting', { p_finding: id, p_amount: Number(prices[id]) })
    setBusyId('')
    if (error) setError(error.message)
    else load()
  }

  const shown = rows ?? []
  const [exporting, setExporting] = useState(false)

  async function exportFile() {
    setExporting(true)
    const { q } = await buildQuery()
    const { data } = await q.limit(5000)
    const list = await withCharges((data as unknown as Row[]) ?? [])
    const ids = [...new Set(list.map((r) => r.charged_to))]
    const who = new Map<string, Person>()
    for (let i = 0; i < ids.length; i += 200) {
      const { data: p } = await supabase.from('profiles').select('id, full_name, email, id_number').in('id', ids.slice(i, i + 200))
      ;((p as Person[]) ?? []).forEach((x) => who.set(x.id, x))
    }
    const day = (t: string | null) => (t ? new Date(t).toLocaleDateString() : '')
    await downloadExcel(
      `LabTrack reports - ${tab === 'todo' ? 'to review' : tab === 'sent' ? 'sent to accounting' : 'dismissed'}`,
      ['Student', 'ID number', 'Email', 'Item', 'Qty', 'Problem', 'Amount (PHP)', 'Class', 'Group', 'Experiment', 'Found on', tab === 'dismissed' ? 'Dismissed on' : 'Sent on', 'Note'],
      list.map((r) => {
        const p = who.get(r.charged_to)
        const m = r.material_requests
        return [
          personName(p),
          p?.id_number ?? '',
          p?.email ?? '',
          r.item_name,
          r.quantity,
          r.problem === 'missing' ? 'Missing' : 'Damaged',
          r.sent_at && r.charge != null ? Number(r.charge) : null,
          `${m?.classes?.subject_code ?? ''} ${m?.classes?.section ?? ''}`.trim(),
          m?.groups?.name ?? '',
          m?.experiments?.title ?? '',
          day(r.created_at),
          day(tab === 'dismissed' ? r.dismissed_at : r.sent_at),
          [r.note, r.admin_note].filter(Boolean).join(' / '),
        ]
      }),
    )
    setExporting(false)
  }
  const total = shown.reduce((s, r) => s + Number(r.charge ?? 0), 0)

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">Reports</h1>
      <p className="mb-5 text-slate-500">
        Missing or damaged items the NAS found on return.{' '}
        {admin
          ? "Check each one. Confirm it with a price and send it to accounting for the leader's school account, or dismiss it."
          : 'The admin reviews these and sends them to accounting.'}
      </p>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex self-start rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {(['todo', 'sent', 'dismissed'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-full px-5 py-1.5 text-sm font-semibold ${tab === t ? 'bg-brand text-white' : 'text-slate-500'}`}>
              {t === 'todo' ? 'To review' : t === 'sent' ? 'Sent to accounting' : 'Dismissed'}
            </button>
          ))}
        </div>
        {admin && (
          <button
            onClick={exportFile}
            disabled={exporting || count === 0}
            className="shrink-0 rounded-full border-2 border-slate-200 px-4 py-1.5 text-sm font-semibold text-slate-600 disabled:opacity-40 sm:order-last dark:border-slate-600 dark:text-slate-300"
          >
            {exporting ? 'Preparing…' : 'Export to Excel'}
          </button>
        )}
        {staff && (
          <input
            className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-72 dark:bg-card-dark"
            placeholder="Search name, ID number or item"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </div>

      {error && <p className="mb-3 text-sm text-flag">{error}</p>}
      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">
          {tab === 'todo' ? 'Nothing to review.' : tab === 'sent' ? 'Nothing sent to accounting yet.' : 'Nothing dismissed.'}
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">
            {count.toLocaleString()} item{count > 1 ? 's' : ''}
            {tab === 'sent' && !nas && (
              <>
                {' '}
                · {count > PAGE_SIZE ? 'this page' : 'total'} <b>{peso(total)}</b>
              </>
            )}
          </p>
          <div className="space-y-3">
            {shown.map((r) => {
              const p = people.get(r.charged_to)
              const m = r.material_requests
              return (
                <div key={r.id} className="flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-sm sm:flex-row sm:items-center dark:bg-card-dark">
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-semibold text-slate-800 dark:text-white">
                      {personName(p)}
                      {p?.id_number && <span className="font-sans text-sm font-normal text-slate-500"> · ID {p.id_number}</span>}
                    </p>
                    <p className="text-sm">
                      {r.item_name} × {r.quantity} · {r.problem === 'missing' ? 'Missing' : 'Damaged'}
                      {r.note && <span className="text-slate-500"> · {r.note}</span>}
                    </p>
                    <Link to={`/requests/${r.request_id}`} state={backState} className="text-xs text-link">
                      {m?.classes?.subject_code} {m?.classes?.section} · {m?.groups?.name} · {m?.experiments?.title} · {formatWhen(r.created_at)}
                    </Link>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {r.sent_at ? (
                      <div className="text-right">
                        {r.charge != null ? (
                          <p className="font-display text-lg font-bold">{peso(r.charge)}</p>
                        ) : (
                          <p className="text-sm font-semibold text-flag">{clearanceLabel(r)}</p>
                        )}
                        <p className="text-xs text-brand">Sent {formatWhen(r.sent_at)}</p>
                      </div>
                    ) : r.dismissed_at ? (
                      <div className="text-right text-xs text-slate-500">
                        <p className="font-semibold">{nas ? `${clearanceLabel(r)} · ` : 'Dismissed '}{formatWhen(r.dismissed_at)}</p>
                        {r.admin_note && <p>{r.admin_note}</p>}
                      </div>
                    ) : admin ? (
                      <>
                        <button onClick={() => dismiss(r.id)} disabled={busyId === r.id} className="text-sm font-semibold text-slate-400 hover:text-flag">
                          Dismiss
                        </button>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          placeholder="₱ price"
                          className="w-28 rounded-lg border-b-2 border-slate-300 bg-slate-100 px-3 py-2 outline-none focus:border-link dark:border-slate-600 dark:bg-slate-700"
                          value={prices[r.id] ?? ''}
                          onChange={(e) => setPrices({ ...prices, [r.id]: e.target.value })}
                          aria-label={`Price for ${r.item_name}`}
                        />
                        <button
                          onClick={() => send(r.id)}
                          disabled={busyId === r.id || !(Number(prices[r.id]) > 0)}
                          className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                        >
                          {busyId === r.id ? 'Sending…' : 'Send to accounting'}
                        </button>
                      </>
                    ) : (
                      <span className="text-sm text-amber-600">Waiting for admin review</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <Pager page={page} total={count} onPage={setPage} />
        </>
      )}
    </div>
  )
}
