import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Pager, { PAGE_SIZE } from '../components/Pager'
import StatusPill from '../components/requests/StatusPill'
import { searchTerm, useDebounced } from '../lib/useDebounced'
import { formatWhen, personName, type Person, type RequestStatus } from '../lib/types'
import type { InventoryItem } from '../lib/inventory'

type Row = {
  id: string
  quantity: number
  asset_tags: string
  material_requests: {
    id: string
    status: RequestStatus
    created_at: string
    released_at: string | null
    returned_at: string | null
    requested_by: string
    groups: { name: string } | null
    classes: { subject_code: string; section: string } | null
    experiments: { title: string } | null
  } | null
}
type Loss = { id: string; problem: string; quantity: number; created_at: string; dismissed_at: string | null; request_id: string }

// Who borrowed this item, when, and which asset tags they got.
export default function ItemHistory() {
  const { itemId = '' } = useParams()
  const [item, setItem] = useState<(InventoryItem & { departments: { code: string } | null }) | null | undefined>(undefined)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [losses, setLosses] = useState<Loss[]>([])
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(0)
  const [tag, setTag] = useState('')
  const term = searchTerm(useDebounced(tag))

  useEffect(() => {
    supabase
      .from('inventory_items')
      .select('*, departments(code)')
      .eq('id', itemId)
      .maybeSingle()
      .then(({ data }) => setItem(data as typeof item))
    supabase
      .from('request_findings')
      .select('id, problem, quantity, created_at, dismissed_at, request_id')
      .eq('item_id', itemId)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setLosses((data as Loss[]) ?? []))
  }, [itemId])

  const load = useCallback(async () => {
    let q = supabase
      .from('request_items')
      .select(
        'id, quantity, asset_tags, material_requests!inner(id, status, created_at, released_at, returned_at, requested_by, groups(name), classes(subject_code, section), experiments(title))',
        { count: 'exact' },
      )
      .eq('item_id', itemId)
      .not('material_requests.released_at', 'is', null)
      .order('released_at', { referencedTable: 'material_requests', ascending: false })
    if (term) q = q.ilike('asset_tags', `%${term}%`)
    const { data, count: c } = await q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    const list = (data as unknown as Row[]) ?? []
    list.sort((a, b) => (b.material_requests?.released_at ?? '').localeCompare(a.material_requests?.released_at ?? ''))
    setRows(list)
    setCount(c ?? 0)
    const ids = [...new Set(list.map((r) => r.material_requests?.requested_by).filter((x): x is string => !!x))]
    if (ids.length) {
      const { data: p } = await supabase.from('profiles').select('id, full_name, email, id_number').in('id', ids)
      setPeople(new Map(((p as Person[]) ?? []).map((x) => [x.id, x])))
    }
  }, [itemId, term, page])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => setPage(0), [term])

  if (item === null) return <p className="mx-auto max-w-4xl text-slate-500">That item doesn't exist.</p>

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link to={item ? `/inventory/${item.departments?.code.toLowerCase() ?? ''}` : '/inventory'} className="text-sm font-semibold text-link">
        ← Back to inventory
      </Link>
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">{item?.name ?? '…'}</h1>
        <p className="text-slate-500">
          Borrowing history{item?.asset_tags ? ` · tags ${item.asset_tags}` : ''}
          {item ? ` · ${item.total_qty} ${item.unit} in the lab` : ''}
        </p>
      </div>

      {losses.length > 0 && (
        <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark">
          <p className="mb-2 font-display font-semibold text-slate-800 dark:text-white">Missing or damaged</p>
          <ul className="space-y-1 text-sm">
            {losses.map((l) => (
              <li key={l.id}>
                <Link to={`/requests/${l.request_id}`} className="hover:text-link">
                  {l.quantity} {l.problem} · {formatWhen(l.created_at)}
                  {l.dismissed_at && <span className="text-slate-400"> (dismissed)</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <input
        className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-80 dark:bg-card-dark"
        placeholder="Find an asset tag, e.g. DT-03"
        value={tag}
        onChange={(e) => setTag(e.target.value)}
      />

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : rows.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">{term ? 'No one borrowed that tag yet.' : 'Not borrowed yet.'}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const m = r.material_requests
            if (!m) return null
            const p = people.get(m.requested_by)
            return (
              <li key={r.id}>
                <Link to={`/requests/${m.id}`} className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
                  <div className="min-w-0">
                    <p className="font-display font-semibold text-slate-800 dark:text-white">
                      {personName(p)}
                      {p?.id_number && <span className="font-sans text-sm font-normal text-slate-500"> · ID {p.id_number}</span>}
                    </p>
                    <p className="text-sm text-slate-500">
                      {m.classes?.subject_code} {m.classes?.section} · {m.groups?.name} · {m.experiments?.title}
                    </p>
                    <p className="text-sm">
                      × {r.quantity}
                      {r.asset_tags && <b> · {r.asset_tags}</b>} · out {m.released_at ? formatWhen(m.released_at) : '–'}
                      {m.returned_at ? ` · back ${formatWhen(m.returned_at)}` : ''}
                    </p>
                  </div>
                  <StatusPill status={m.status} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <Pager page={page} total={count} onPage={setPage} />
    </div>
  )
}
