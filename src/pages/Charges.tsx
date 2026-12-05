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
  const [rows, setRows] = useState<Row[] | null>(null)
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [tab, setTab] = useState<'unpaid' | 'settled'>('unpaid')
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

  async function setSettled(id: string, settled: boolean) {
    await supabase.from('request_findings').update({ settled }).eq('id', id)
    load()
  }

  const q = query.trim().toLowerCase()
  const shown = (rows ?? []).filter((r) => {
    if ((tab === 'settled') !== r.settled) return false
    if (!q) return true
    const p = people.get(r.charged_to)
    return [p?.full_name, p?.email, p?.id_number, r.item_name].some((x) => x?.toLowerCase().includes(q))
  })
  const total = shown.reduce((s, r) => s + Number(r.charge), 0)

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-1 font-display text-2xl font-bold text-slate-800 dark:text-white">Charges</h1>
      <p className="mb-5 text-slate-500">Missing or damaged items, charged to the group leader's school account.</p>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex self-start rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {(['unpaid', 'settled'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-full px-5 py-1.5 text-sm font-semibold ${tab === t ? 'bg-brand text-white' : 'text-slate-500'}`}>
              {t === 'unpaid' ? 'Unpaid' : 'Settled'}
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

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">
          {tab === 'unpaid' ? 'No unpaid charges.' : 'No settled charges yet.'}
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">
            {shown.length} item{shown.length > 1 ? 's' : ''} · total <b>{peso(total)}</b>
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
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="font-display text-lg font-bold">{peso(r.charge)}</span>
                    {staff && (
                      <button
                        onClick={() => setSettled(r.id, !r.settled)}
                        className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${r.settled ? 'border-slate-300 text-slate-500' : 'border-brand text-brand'}`}
                      >
                        {r.settled ? 'Mark unpaid' : 'Mark settled'}
                      </button>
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
