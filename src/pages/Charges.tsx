import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import { formatWhen, isStaff, personName, peso, type Finding, type Person } from '../lib/types'

type Row = Finding & {
  material_requests: {
    groups: { name: string } | null
    classes: { subject_code: string; section: string } | null
    experiments: { title: string } | null
  } | null
}

// Accountability log: every missing or damaged item and who it's charged to.
export default function Charges() {
  const { profile } = useAuth()
  const staff = isStaff(profile?.role)
  const admin = profile?.role === 'admin'
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [tab, setTab] = useState<'todo' | 'sent'>('todo')
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('request_findings')
      .select('*, material_requests(groups(name), classes(subject_code, section), experiments(title))')
      .order('created_at', { ascending: false })
      .limit(500)
    const list = (data as Row[]) ?? []
    setRows(list)
    const ids = [...new Set(list.map((r) => r.charged_to))]
    if (ids.length) {
      const { data: p } = await supabase.from('profiles').select('id, full_name, email, id_number').in('id', ids)
      setPeople(new Map(((p as Person[]) ?? []).map((x) => [x.id, x])))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function send(id: string) {
    setBusyId(id)
    setError('')
    const { error } = await supabase.rpc('admin_send_to_accounting', { p_finding: id, p_amount: Number(prices[id]) })
    setBusyId('')
    if (error) setError(error.message)
    else load()
  }

  const q = query.trim().toLowerCase()
  const shown = (rows ?? []).filter((r) => {
    if ((tab === 'sent') !== !!r.sent_at) return false
    if (!q) return true
    const p = people.get(r.charged_to)
    return [p?.full_name, p?.email, p?.id_number, r.item_name].some((x) => x?.toLowerCase().includes(q))
  })
  const total = shown.reduce((s, r) => s + Number(r.charge), 0)

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">Charges</h1>
      <p className="mb-5 text-slate-500">
        Missing or damaged items found by the NAS.{' '}
        {admin ? "Set each price and send it to accounting for the leader's school account." : 'The admin sets the price and sends it to accounting.'}
      </p>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex self-start rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {(['todo', 'sent'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-full px-5 py-1.5 text-sm font-semibold ${tab === t ? 'bg-brand text-white' : 'text-slate-500'}`}>
              {t === 'todo' ? 'To send' : 'Sent to accounting'}
            </button>
          ))}
        </div>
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
          {tab === 'todo' ? 'Nothing waiting to be sent.' : 'Nothing sent to accounting yet.'}
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">
            {shown.length} item{shown.length > 1 ? 's' : ''}
            {tab === 'sent' && (
              <>
                {' '}
                · total <b>{peso(total)}</b>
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
                    <Link to={`/requests/${r.request_id}`} className="text-xs text-link">
                      {m?.classes?.subject_code} {m?.classes?.section} · {m?.groups?.name} · {m?.experiments?.title} · {formatWhen(r.created_at)}
                    </Link>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {r.sent_at ? (
                      <div className="text-right">
                        <p className="font-display text-lg font-bold">{peso(r.charge)}</p>
                        <p className="text-xs text-brand">Sent {formatWhen(r.sent_at)}</p>
                      </div>
                    ) : admin ? (
                      <>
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
                      <span className="text-sm text-amber-600">Waiting for admin</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
