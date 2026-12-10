import { useBack, useBackTo } from '../lib/back'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Pager, { PAGE_SIZE } from '../components/Pager'
import StatusPill from '../components/requests/StatusPill'
import { searchTerm, useDebounced } from '../lib/useDebounced'
import { formatWhen, personName, type Person, type RequestStatus } from '../lib/types'
import type { InventoryItem } from '../lib/inventory'
import { useAuth } from '../auth/AuthProvider'
import Modal, { inputClass, primaryButton } from '../components/Modal'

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
type WriteOff = { id: string; quantity: number; reason: string; note: string; created_by: string; created_at: string }
const REASONS: Record<string, string> = { broken: 'Broken', lost: 'Lost', used_up: 'Used up', other: 'Other' }
type Loss = { id: string; problem: string; quantity: number; created_at: string; dismissed_at: string | null; request_id: string }

// Who borrowed this item, when, and which asset tags they got.
export default function ItemHistory() {
  const cameFrom = useBack()
  const backState = useBackTo('item history')
  const { itemId = '' } = useParams()
  const [item, setItem] = useState<(InventoryItem & { departments: { code: string } | null }) | null | undefined>(undefined)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [losses, setLosses] = useState<Loss[]>([])
  const [writeOffs, setWriteOffs] = useState<WriteOff[]>([])
  const [writing, setWriting] = useState(false)
  const [reload, setReload] = useState(0)
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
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
    supabase
      .from('inventory_writeoffs')
      .select('id, quantity, reason, note, created_by, created_at')
      .eq('item_id', itemId)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setWriteOffs((data as WriteOff[]) ?? []))
  }, [itemId, reload])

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
      <Link to={cameFrom?.to ?? (item ? `/inventory/${item.departments?.code.toLowerCase() ?? ''}` : '/inventory')} className="text-sm font-semibold text-link">
        ← Back to {cameFrom?.label ?? 'inventory'}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">{item?.name ?? '…'}</h1>
          <p className="text-slate-500">
            Borrowing history{item?.asset_tags ? ` · tags ${item.asset_tags}` : ''}
            {item ? ` · ${item.total_qty} ${item.unit} in the lab` : ''}
          </p>
        </div>
        {isAdmin && item && (
          <button
            onClick={() => setWriting(true)}
            className="rounded-full border-2 border-flag px-4 py-1.5 text-sm font-semibold text-flag hover:bg-red-50 dark:hover:bg-slate-700"
          >
            Write off…
          </button>
        )}
      </div>

      {writeOffs.length > 0 && (
        <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark">
          <p className="mb-2 font-display font-semibold text-slate-800 dark:text-white">Written off</p>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-700">
            {writeOffs.map((w) => (
              <li key={w.id} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <b>
                    {w.quantity} {item?.unit}
                  </b>{' '}
                  · {REASONS[w.reason] ?? w.reason}
                  {w.note && <span className="text-slate-500"> · {w.note}</span>}
                </span>
                <span className="shrink-0 text-xs text-slate-400">{formatWhen(w.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {losses.length > 0 && (
        <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark">
          <p className="mb-2 font-display font-semibold text-slate-800 dark:text-white">Missing or damaged</p>
          <ul className="space-y-1 text-sm">
            {losses.map((l) => (
              <li key={l.id}>
                <Link to={`/requests/${l.request_id}`} state={backState} className="hover:text-link">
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
        <p className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">
          {term ? 'No one borrowed that tag yet.' : 'Not borrowed yet.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const m = r.material_requests
            if (!m) return null
            const p = people.get(m.requested_by)
            return (
              <li key={r.id}>
                <Link
                  to={`/requests/${m.id}`}
                  state={backState}
                  className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark"
                >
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
      {writing && item && (
        <WriteOffDialog
          item={item}
          onClose={() => setWriting(false)}
          onDone={() => {
            setWriting(false)
            setReload((n) => n + 1)
            supabase
              .from('inventory_items')
              .select('*, departments(code)')
              .eq('id', itemId)
              .maybeSingle()
              .then(({ data }) => setItem(data as typeof item))
          }}
        />
      )}
    </div>
  )
}

// Admin takes broken, lost or used-up stock out of the total, with a reason. Logged in the activity log.
function WriteOffDialog({ item, onClose, onDone }: { item: InventoryItem; onClose: () => void; onDone: () => void }) {
  const [qty, setQty] = useState(1)
  const [reason, setReason] = useState('broken')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('admin_write_off', { p_item: item.id, p_quantity: qty, p_reason: reason, p_note: note })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }

  return (
    <Modal title="Write off" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <p className="text-slate-600 dark:text-slate-300">
          Take <b>{item.name}</b> out of the lab's total for good. It stays on record here and in the activity log.
        </p>
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Why?</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(REASONS).map(([k, v]) => (
              <button
                key={k}
                type="button"
                onClick={() => setReason(k)}
                className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold ${reason === k ? 'border-flag bg-red-50 text-flag dark:bg-red-900/20' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
        <label className="block text-sm font-semibold text-slate-600 dark:text-slate-300">
          How many?{' '}
          <span className="font-normal text-slate-400">
            (now {item.total_qty} {item.unit})
          </span>
          <input
            type="number"
            min={1}
            max={item.total_qty}
            className={`${inputClass} mt-1`}
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
            required
          />
        </label>
        <textarea
          rows={2}
          className={inputClass}
          placeholder={reason === 'other' ? 'Say why (needed)' : 'Note (optional), e.g. “Screen cracked, can’t be fixed”'}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={busy || qty < 1 || (reason === 'other' && !note.trim())} className={primaryButton}>
            {busy ? 'Saving…' : `Write off ${qty || ''}`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
