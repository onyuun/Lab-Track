import { useEffect, useState } from 'react'
import { withStock, type InventoryItem, type StockRow } from '../../lib/inventory'
import { supabase } from '../../lib/supabase'
import Modal, { inputClass, primaryButton } from '../Modal'
import { personName, type IssueReport, type MaterialRequest, type Person, type RequestItem } from '../../lib/types'

const card = 'rounded-2xl border-2 border-orange-300 bg-white p-6 shadow-sm dark:border-orange-500/60 dark:bg-card-dark'
const ghost = 'rounded-full border-2 px-6 py-2.5 font-semibold'

type FindingRow = { item_name: string; problem: 'missing' | 'damaged'; quantity: number; note: string }

// What the NAS can do next with this request.
export default function NasPanel({
  req,
  leader,
  items,
  reports,
  onDone,
}: {
  req: MaterialRequest
  leader: Person | undefined
  items: RequestItem[]
  reports: IssueReport[]
  onDone: () => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [idChecked, setIdChecked] = useState(false)
  const [flagging, setFlagging] = useState(false)
  const [due, setDue] = useState(() => {
    const d = new Date(Date.now() + 3 * 3600e3)
    return `${String(d.getHours()).padStart(2, '0')}:${String(Math.floor(d.getMinutes() / 15) * 15).padStart(2, '0')}`
  })
  const [equipment, setEquipment] = useState<Set<string>>(new Set())
  const [tags, setTags] = useState<Record<string, string>>({})

  useEffect(() => {
    const ids = items.map((i) => i.item_id).filter((x): x is string => !!x)
    if (req.status !== 'approved' || !ids.length) return
    supabase
      .from('inventory_items')
      .select('id')
      .in('id', ids)
      .eq('kind', 'equipment')
      .then(({ data }) => setEquipment(new Set(((data as { id: string }[]) ?? []).map((x) => x.id))))
  }, [items, req.status])

  async function release() {
    setBusy(true)
    setError('')
    const [h, m] = due.split(':').map(Number)
    const d = new Date()
    d.setHours(h, m, 0, 0)
    if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1) // a time earlier than now means tomorrow
    const { error } = await supabase.rpc('nas_release', {
      p_request: req.id,
      p_due_at: d.toISOString(),
      p_tags: Object.entries(tags)
        .map(([id, t]) => ({ id, tags: t.trim() }))
        .filter((x) => x.tags),
    })
    setBusy(false)
    if (error) setError(error.message)
    else onDone()
  }
  const open = reports.filter((r) => !r.resolution)

  async function act(action: string, findings: unknown[] = []) {
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('nas_act', { p_request: req.id, p_action: action, p_note: note, p_findings: findings })
    setBusy(false)
    if (error) setError(error.message)
    else {
      setNote('')
      setFlagging(false)
      onDone()
    }
  }

  const noteBox = (placeholder: string) => (
    <textarea rows={2} className={`${inputClass} mt-4`} placeholder={placeholder} value={note} onChange={(e) => setNote(e.target.value)} />
  )

  let body = null
  if (req.status === 'submitted')
    body = (
      <>
        <p className="text-sm text-slate-600 dark:text-slate-300">Check the stock for every item. Approve if you have them all, or reject and say why.</p>
        <StockCheck items={items} />
        {noteBox('Note to the group (needed if you reject), e.g. “No 7408 ICs left, use 7400s”')}
        <div className="mt-4 flex flex-wrap gap-3">
          <button disabled={busy} onClick={() => act('approve')} className={primaryButton}>
            Approve
          </button>
          <button disabled={busy || !note.trim()} onClick={() => act('reject')} className={`${ghost} border-flag text-flag disabled:opacity-40`}>
            Reject
          </button>
        </div>
      </>
    )
  else if (req.status === 'approved')
    body = (
      <>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Hand the items to the leader and keep their school ID until everything is returned and checked.
        </p>
        <label className="mt-4 flex items-start gap-3 rounded-xl bg-orange-50 p-4 dark:bg-orange-900/20">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-orange-500" checked={idChecked} onChange={(e) => setIdChecked(e.target.checked)} />
          <span className="text-sm">
            I'm holding the school ID of <b>{personName(leader)}</b>
            {leader?.id_number ? (
              <>
                {' '}
                (ID no. <b>{leader.id_number}</b>)
              </>
            ) : (
              ' (no ID number on their account, so check the name)'
            )}
            .
            <span className="mt-1 block text-xs text-slate-500">
              If the number on the card is different, ask them to fix it in My profile before you release.
            </span>
          </span>
        </label>
        {items.some((i) => i.item_id && equipment.has(i.item_id)) && (
          <div className="mt-4 space-y-2">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">Asset tags handed out</p>
            {items
              .filter((i) => i.item_id && equipment.has(i.item_id))
              .map((i) => (
                <label key={i.id} className="flex items-center gap-3 text-sm">
                  <span className="w-40 shrink-0 truncate">
                    {i.item_name} × {i.quantity}
                  </span>
                  <input
                    className={inputClass}
                    placeholder="e.g. DT-03, DT-04"
                    value={tags[i.id] ?? ''}
                    onChange={(e) => setTags({ ...tags, [i.id]: e.target.value })}
                  />
                </label>
              ))}
          </div>
        )}
        <label className="mt-4 flex items-center gap-3 text-sm">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Return by</span>
          <input type="time" className="rounded-full bg-slate-100 px-4 py-2 dark:bg-slate-700" value={due} onChange={(e) => setDue(e.target.value)} required />
          <span className="text-slate-400">The group gets a reminder if it's late.</span>
        </label>
        <div className="mt-4">
          <button disabled={busy || !idChecked || !due} onClick={release} className={primaryButton}>
            Hand out items
          </button>
        </div>
      </>
    )
  else if (req.status === 'released')
    body = (
      <>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          When the group brings everything back, mark it returned, then check each item.
          {req.id_held && (
            <>
              {' '}
              You're holding ID <b>{req.id_held}</b>.
            </>
          )}
        </p>
        {open.length > 0 && (
          <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200">
            The group reported {open.length} problem{open.length > 1 ? 's' : ''}. Tap {open.length > 1 ? 'each one' : 'it'} above to settle it.
          </p>
        )}
        <div className="mt-4">
          <button disabled={busy} onClick={() => act('return')} className={primaryButton}>
            Items returned
          </button>
        </div>
      </>
    )
  else if (req.status === 'returned')
    body = (
      <>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Check every item. If all are complete and working, clear it and give back the ID. If something is missing or damaged, record it and the admin will
          handle the charge.
        </p>
        {open.length > 0 && (
          <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200">
            {open.length} reported problem{open.length > 1 ? 's are' : ' is'} still open. Tap {open.length > 1 ? 'each one' : 'it'} above to settle it.
          </p>
        )}
        {noteBox('Note (optional)')}
        <div className="mt-4 flex flex-wrap gap-3">
          <button disabled={busy} onClick={() => act('clear')} className={primaryButton}>
            All good, return ID
          </button>
          <button disabled={busy} onClick={() => setFlagging(true)} className={`${ghost} border-flag text-flag`}>
            Something's wrong
          </button>
        </div>
      </>
    )

  if (!body) return null

  return (
    <section className={card}>
      <h2 className="mb-2 font-display font-semibold text-orange-600 dark:text-orange-300">NAS actions</h2>
      {body}
      {error && <p className="mt-3 text-sm text-flag">{error}</p>}
      {flagging && (
        <FlagModal items={items} reports={open} busy={busy} error={error} onClose={() => setFlagging(false)} onSubmit={(rows) => act('flag', rows)} />
      )}
    </section>
  )
}

function FlagModal({
  items,
  reports,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  items: RequestItem[]
  reports: IssueReport[]
  busy: boolean
  error: string
  onClose: () => void
  onSubmit: (rows: FindingRow[]) => void
}) {
  const start: FindingRow[] = reports.length
    ? reports.map((r) => ({ item_name: r.item_name, problem: r.kind === 'missing' ? 'missing' : 'damaged', quantity: 1, note: r.details }))
    : [{ item_name: items[0]?.item_name ?? '', problem: 'damaged', quantity: 1, note: '' }]
  const [rows, setRows] = useState<FindingRow[]>(start)
  const setRow = (i: number, patch: Partial<FindingRow>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const valid = rows.length > 0 && rows.every((r) => r.item_name.trim())

  return (
    <Modal title="Record missing or damaged items" onClose={onClose}>
      <div className="space-y-4">
        {rows.map((r, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-slate-200 p-4 dark:border-slate-600">
            <div className="flex gap-2">
              <select
                className={`${inputClass.replace('w-full', '')} min-w-0 flex-1`}
                value={r.item_name}
                onChange={(e) => setRow(i, { item_name: e.target.value })}
                aria-label="Item"
              >
                {[...new Set([...items.map((x) => x.item_name), r.item_name])].filter(Boolean).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
                className="w-9 shrink-0 text-slate-400 hover:text-flag"
                aria-label="Remove"
              >
                ✕
              </button>
            </div>
            <div className="flex gap-2">
              {(['damaged', 'missing'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRow(i, { problem: k })}
                  className={`flex-1 rounded-full border-2 py-1.5 text-sm font-semibold ${r.problem === k ? 'border-flag bg-red-50 text-flag dark:bg-red-900/20' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
                >
                  {k === 'damaged' ? 'Damaged' : 'Missing'}
                </button>
              ))}
            </div>
            <label className="block text-xs font-semibold text-slate-500">
              How many
              <input
                type="number"
                min={1}
                className={`${inputClass} mt-1 !w-24 text-center`}
                value={r.quantity}
                onChange={(e) => setRow(i, { quantity: Number(e.target.value) })}
              />
            </label>
            <input className={inputClass} placeholder="What's wrong, e.g. pin 7 broken" value={r.note} onChange={(e) => setRow(i, { note: e.target.value })} />
          </div>
        ))}
        <button
          type="button"
          onClick={() => setRows([...rows, { item_name: items[0]?.item_name ?? '', problem: 'damaged', quantity: 1, note: '' }])}
          className="btn-soft"
        >
          + Add another item
        </button>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          The leader gets their ID back. The admin will set the price and send it to accounting for the leader's school account.
        </p>
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex justify-end">
          <button disabled={busy || !valid} onClick={() => onSubmit(rows)} className={primaryButton}>
            {busy ? 'Saving…' : 'Save and return ID'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

// Live stock next to what the group asked for.
function StockCheck({ items }: { items: RequestItem[] }) {
  const [stock, setStock] = useState<Map<string, StockRow> | null>(null)

  useEffect(() => {
    const ids = items.map((i) => i.item_id).filter((x): x is string => !!x)
    if (!ids.length) return setStock(new Map())
    supabase
      .from('inventory_items')
      .select('*')
      .in('id', ids)
      .then(async ({ data }) => {
        const rows = await withStock((data as InventoryItem[]) ?? [])
        setStock(new Map(rows.map((r) => [r.id, r])))
      })
  }, [items])

  if (!stock) return null
  return (
    <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm dark:divide-slate-700 dark:border-slate-600">
      {items.map((it) => {
        const s = it.item_id ? stock.get(it.item_id) : undefined
        const short = s && s.total_qty > 0 && it.quantity > s.available
        return (
          <li key={it.id} className="flex items-center justify-between gap-3 px-4 py-2">
            <span className="min-w-0">
              {it.item_name} <span className="text-slate-400">× {it.quantity}</span>
            </span>
            <span
              className={`shrink-0 text-xs font-semibold ${!s ? 'text-slate-400' : s.total_qty === 0 ? 'text-amber-600' : short ? 'text-flag' : 'text-brand'}`}
            >
              {!s ? 'Not in inventory' : s.total_qty === 0 ? 'Stock not set' : short ? `Only ${s.available} left` : `${s.available} available`}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
