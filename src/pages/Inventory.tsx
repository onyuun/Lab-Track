import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Pager, { PAGE_SIZE } from '../components/Pager'
import { searchTerm, useDebounced } from '../lib/useDebounced'
import { useAuth } from '../auth/AuthProvider'
import Modal, { inputClass, primaryButton } from '../components/Modal'
import {
  isLow,
  LAB_COLORS,
  loadDepartments,
  labsFor,
  loadLabSummary,
  loadLowStock,
  withStock,
  type Department,
  type LabColor,
  type InventoryItem,
  type LabSummary,
  type StockRow,
} from '../lib/inventory'

// Inventory home: one card per lab.
export default function Inventory() {
  const { profile } = useAuth()
  const admin = profile?.role === 'admin'
  const [depts, setDepts] = useState<Department[]>([])
  const [summary, setSummary] = useState<Map<number, LabSummary> | null>(null)
  const [low, setLow] = useState<Map<number, number>>(new Map())
  const [editing, setEditing] = useState<Department | 'new' | null>(null)
  const reloadLabs = useCallback(() => loadDepartments({ inUse: !admin }).then((d) => setDepts(labsFor(d, profile))), [admin, profile])

  useEffect(() => {
    reloadLabs()
    loadLabSummary().then((rows) => setSummary(new Map(rows.map((r) => [r.department_id, r]))))
    loadLowStock().then((rows) => {
      const m = new Map<number, number>()
      rows.forEach((r) => m.set(r.department_id, (m.get(r.department_id) ?? 0) + 1))
      setLow(m)
    })
  }, [reloadLabs])

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">Inventory</h1>
          <p className="text-slate-500">{admin ? 'Pick a lab to update its stock, or add a new lab.' : profile?.role === 'nas' ? 'Your lab’s stock.' : 'Pick a lab to see what it has.'}</p>
        </div>
        {admin && (
          <button onClick={() => setEditing('new')} className="rounded-full bg-brand px-5 py-2 font-semibold text-white hover:bg-brand-dark">
            + Add lab
          </button>
        )}
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {depts.map((d) => {
          const s = summary?.get(d.id)
          return (
            <Link
              key={d.id}
              to={`/inventory/${d.code.toLowerCase()}`}
              className={`overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-md dark:bg-card-dark ${d.hidden ? 'opacity-60' : ''}`}
            >
              <div className={`relative flex h-24 items-end bg-gradient-to-br p-5 ${LAB_COLORS[d.color] ?? LAB_COLORS.slate}`}>
                <p className="min-w-0 truncate font-display text-xl font-bold text-white">{d.name}</p>
                {d.hidden && <span className="ml-2 shrink-0 rounded-full bg-white/30 px-2 py-0.5 text-xs font-bold text-white">Hidden</span>}
                {admin && (
                  <button
                    onClick={(e) => (e.preventDefault(), setEditing(d))}
                    className="absolute top-3 right-3 rounded-full bg-white/25 px-3 py-1 text-xs font-semibold text-white backdrop-blur hover:bg-white/40"
                  >
                    Edit
                  </button>
                )}
              </div>
              {!s ? (
                <div className="h-20 animate-pulse" />
              ) : (
                <div className="grid grid-cols-3 gap-2 p-5 text-center">
                  <div>
                    <p className="font-display text-xl font-bold">{s.items.toLocaleString()}</p>
                    <p className="text-xs text-slate-500">items</p>
                  </div>
                  <div>
                    <p className="font-display text-xl font-bold">{s.out_now.toLocaleString()}</p>
                    <p className="text-xs text-slate-500">out now</p>
                  </div>
                  <div>
                    <p className={`font-display text-xl font-bold ${s.not_set ? 'text-amber-600' : ''}`}>{s.not_set.toLocaleString()}</p>
                    <p className="text-xs text-slate-500">no stock set</p>
                  </div>
                  {(low.get(d.id) ?? 0) > 0 && (
                    <p className="col-span-3 rounded-full bg-red-50 py-1 text-sm font-semibold text-flag dark:bg-red-900/20">{low.get(d.id)} running low</p>
                  )}
                </div>
              )}
            </Link>
          )
        })}
      </div>
      {editing && (
        <LabDialog
          lab={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            reloadLabs()
            loadLabSummary().then((rows) => setSummary(new Map(rows.map((r) => [r.department_id, r]))))
          }}
        />
      )}
    </div>
  )
}

// Add a lab, or rename, recolor, hide or remove one.
function LabDialog({ lab, onClose, onSaved }: { lab: Department | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(lab?.name ?? '')
  const [code, setCode] = useState(lab?.code ?? '')
  const [codeTouched, setCodeTouched] = useState(false)
  const [color, setColor] = useState<LabColor>(lab?.color ?? 'blue')
  const [hidden, setHidden] = useState(lab?.hidden ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Suggest a short code from the name, e.g. "Electronics Lab" -> "ELECTRONIC".
  const suggested = name
    .replace(/\blab(oratory)?\b/gi, '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase()
    .slice(0, 10)
  const finalCode = lab ? lab.code : codeTouched ? code : suggested

  function friendly(msg: string) {
    if (msg.includes('departments_name_unique')) return 'Another lab already has that name.'
    if (msg.includes('departments_code_key')) return 'Another lab already uses that short code.'
    if (msg.includes('departments_code_format')) return 'The short code needs 2 to 10 letters or numbers, no spaces.'
    if (msg.includes('departments_name_length')) return 'Give the lab a name (2 to 60 characters).'
    if (msg.includes('foreign key')) return 'This lab still has items, classes or people, so it can’t be removed. Hide it instead.'
    return msg
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = lab
      ? await supabase.from('departments').update({ name: name.trim(), color, hidden }).eq('id', lab.id)
      : await supabase.from('departments').insert({ name: name.trim(), code: finalCode, color })
    setBusy(false)
    if (error) return setError(friendly(error.message))
    onSaved()
    onClose()
  }

  async function remove() {
    if (!lab || !confirm(`Remove ${lab.name}? This only works if it has no items, classes or people.`)) return
    setBusy(true)
    const { error } = await supabase.from('departments').delete().eq('id', lab.id)
    setBusy(false)
    if (error) return setError(friendly(error.message))
    onSaved()
    onClose()
  }

  return (
    <Modal title={lab ? 'Edit lab' : 'Add lab'} onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <div className={`flex h-20 items-end rounded-2xl bg-gradient-to-br p-4 ${LAB_COLORS[color]}`}>
          <p className="truncate font-display text-xl font-bold text-white">{name.trim() || 'New lab'}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300" htmlFor="lab-name">
              Lab name
            </label>
            <input
              id="lab-name"
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Electronics Lab"
              maxLength={60}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300" htmlFor="lab-code">
              Short code
            </label>
            <input
              id="lab-code"
              className={`${inputClass} font-mono uppercase disabled:opacity-60`}
              value={finalCode}
              disabled={!!lab}
              onChange={(e) => {
                setCodeTouched(true)
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, '')
                    .slice(0, 10),
                )
              }}
              placeholder="ECE"
              required
            />
          </div>
        </div>
        <p className="-mt-2 text-xs text-slate-400">
          {lab ? 'The short code is used in links, so it stays the same.' : 'Used in links. It can’t be changed later.'}
        </p>
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Card color</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(LAB_COLORS) as LabColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={c}
                className={`h-9 w-9 rounded-full bg-gradient-to-br ${LAB_COLORS[c]} ${color === c ? 'ring-4 ring-brand-pastel ring-offset-2 dark:ring-offset-card-dark' : ''}`}
              />
            ))}
          </div>
        </div>
        {lab && (
          <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-700/40">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            <span>
              <b>Hide this lab</b>
              <span className="block text-slate-500">Teachers can't pick it for new classes and it's left out of lab lists. Its items and history stay.</span>
            </span>
          </label>
        )}
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          {lab ? (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:border-flag hover:text-flag dark:border-slate-600 dark:text-slate-300"
            >
              Remove lab
            </button>
          ) : (
            <span />
          )}
          <button type="submit" disabled={busy || name.trim().length < 2 || finalCode.length < 2} className={primaryButton}>
            {busy ? 'Saving…' : lab ? 'Save' : 'Add lab'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// One lab's inventory, 25 items at a time, searched on the server.
export function LabInventory() {
  const { lab = '' } = useParams()
  const { profile } = useAuth()
  const admin = profile?.role === 'admin'
  const [dept, setDept] = useState<Department | null | undefined>(undefined)
  const [rows, setRows] = useState<StockRow[] | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | 'equipment' | 'component' | 'not_set' | 'low'>('all')
  const [editing, setEditing] = useState<StockRow | 'new' | null>(null)
  const term = useDebounced(searchTerm(query))

  useEffect(() => {
    loadDepartments().then((d) => setDept(d.find((x) => x.code.toLowerCase() === lab) ?? null))
  }, [lab])

  const load = useCallback(async () => {
    if (!dept) return
    let q = supabase.from('inventory_items').select('*', { count: 'exact' }).eq('department_id', dept.id)
    if (kind === 'not_set') q = q.eq('total_qty', 0)
    else if (kind === 'low') {
      const ids = (await loadLowStock(dept.id)).map((r) => r.item_id)
      q = q.in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
    } else if (kind !== 'all') q = q.eq('kind', kind)
    if (term) q = q.or(`name.ilike.*${term}*,asset_tags.ilike.*${term}*`)
    const { data, count } = await q.order('name').range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)
    setRows(await withStock((data as InventoryItem[]) ?? []))
    setTotal(count ?? 0)
  }, [dept, kind, term, page])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    setPage(0)
  }, [kind, term])

  if (dept === null) return <p className="mx-auto max-w-6xl text-slate-500">That lab doesn't exist.</p>
  const shown = rows ?? []
  const FILTERS = [
    ['all', 'All'],
    ['component', 'Components'],
    ['equipment', 'Equipment'],
    ['not_set', 'No stock set'],
    ['low', 'Running low'],
  ] as const

  return (
    <div className="mx-auto max-w-6xl">
      <Link to="/inventory" className="text-sm font-semibold text-link">
        ← All labs
      </Link>
      <div className="mt-2 mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">{dept ? dept.name : '…'}</h1>
          <p className="text-slate-500">{admin ? 'Tap an item to update its stock.' : 'How much is free right now.'}</p>
        </div>
        {admin && (
          <button onClick={() => setEditing('new')} className={primaryButton}>
            + Add item
          </button>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="inline-flex rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
            {FILTERS.map(([k, l]) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${kind === k ? 'bg-brand text-white' : 'text-slate-500'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <input
          className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-72 dark:bg-card-dark"
          placeholder="Search name or asset tag"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">
          {term || kind !== 'all' ? 'No items match.' : admin ? 'No items yet. Tap + Add item.' : 'This lab has no items listed yet.'}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-card-dark">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400 dark:border-slate-700">
              <tr>
                <th className="px-5 py-3">Item</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="hidden px-3 py-3 text-right sm:table-cell">Out now</th>
                <th className="hidden px-3 py-3 text-right sm:table-cell">At counter</th>
                <th className="px-3 py-3 text-right">Available</th>
                <th className="hidden px-5 py-3 text-right md:table-cell">Lost / damaged</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {shown.map((r) => (
                <tr
                  key={r.id}
                  onClick={admin ? () => setEditing(r) : undefined}
                  className={admin ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50' : ''}
                >
                  <td className="px-5 py-3">
                    <p className="font-medium">
                      {r.name}{' '}
                      <Link to={`/inventory/item/${r.id}`} onClick={(e) => e.stopPropagation()} className="ml-1 text-xs font-semibold text-link">
                        History
                      </Link>
                    </p>
                    <p className="text-xs text-slate-400">
                      {r.kind === 'equipment' ? 'Equipment' : 'Component'}
                      {r.asset_tags && ` · ${r.asset_tags}`}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right">{r.total_qty === 0 ? <span className="text-amber-600">Not set</span> : `${r.total_qty} ${r.unit}`}</td>
                  <td className="hidden px-3 py-3 text-right sm:table-cell">{r.out_now || '–'}</td>
                  <td className="hidden px-3 py-3 text-right sm:table-cell">{r.reserved || '–'}</td>
                  <td className={`px-3 py-3 text-right font-semibold ${r.total_qty > 0 && (r.available === 0 || isLow(r)) ? 'text-flag' : 'text-brand'}`}>
                    {r.total_qty ? r.available : '–'}
                    {isLow(r) && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs dark:bg-red-900/20">Low</span>}
                  </td>
                  <td className="hidden px-5 py-3 text-right text-slate-500 md:table-cell">{r.lost || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager page={page} total={total} onPage={setPage} />

      {editing && dept && (
        <ItemEditor
          item={editing === 'new' ? null : editing}
          departmentId={dept.id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            load()
          }}
        />
      )}
    </div>
  )
}

function ItemEditor({ item, departmentId, onClose, onSaved }: { item: StockRow | null; departmentId: number; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: item?.name ?? '',
    kind: item?.kind ?? 'component',
    unit: item?.unit ?? 'pcs',
    total_qty: String(item?.total_qty ?? ''),
    asset_tags: item?.asset_tags ?? '',
    notes: item?.notes ?? '',
    low_stock_at: item?.low_stock_at ? String(item.low_stock_at) : '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const label = 'mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300'

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const fields = {
      name: form.name.trim(),
      kind: form.kind,
      unit: form.unit.trim() || 'pcs',
      total_qty: Math.max(0, Math.floor(Number(form.total_qty) || 0)),
      asset_tags: form.kind === 'equipment' ? form.asset_tags.trim() : '',
      notes: form.notes.trim(),
      low_stock_at: Math.max(0, Math.floor(Number(form.low_stock_at) || 0)),
      updated_at: new Date().toISOString(),
    }
    const { error } = item
      ? await supabase.from('inventory_items').update(fields).eq('id', item.id)
      : await supabase.from('inventory_items').insert({ ...fields, department_id: departmentId })
    setBusy(false)
    if (error) setError(error.message.includes('duplicate') ? 'This lab already has an item with that name.' : error.message)
    else onSaved()
  }

  async function remove() {
    if (!item || !confirm(`Remove ${item.name} from the inventory? Experiments that list it keep the name.`)) return
    const { error } = await supabase.from('inventory_items').delete().eq('id', item.id)
    if (error) setError(error.message)
    else onSaved()
  }

  return (
    <Modal title={item ? 'Edit item' : 'Add item'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className={label} htmlFor="iname">
            Name
          </label>
          <input
            id="iname"
            className={inputClass}
            placeholder="e.g. 7408 IC"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
        </div>
        <div className="flex gap-2">
          {(['component', 'equipment'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setForm({ ...form, kind: k, unit: k === 'equipment' ? 'units' : 'pcs' })}
              className={`flex-1 rounded-full border-2 py-2 font-semibold ${form.kind === k ? 'border-brand bg-brand-soft text-brand dark:bg-blue-900/20' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
            >
              {k === 'component' ? 'Component (ICs, wires…)' : 'Equipment (trainers…)'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={label} htmlFor="iqty">
              How many the lab has
            </label>
            <input
              id="iqty"
              type="number"
              min={0}
              className={inputClass}
              value={form.total_qty}
              onChange={(e) => setForm({ ...form, total_qty: e.target.value })}
            />
          </div>
          <div>
            <label className={label} htmlFor="iunit">
              Unit
            </label>
            <input id="iunit" className={inputClass} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
          </div>
        </div>
        <div>
          <label className={label} htmlFor="ilow">
            Warn me when only this many are left (optional)
          </label>
          <input
            id="ilow"
            type="number"
            min={0}
            className={inputClass}
            placeholder="e.g. 5"
            value={form.low_stock_at}
            onChange={(e) => setForm({ ...form, low_stock_at: e.target.value })}
          />
        </div>
        {form.kind === 'equipment' && (
          <div>
            <label className={label} htmlFor="itags">
              Asset tags
            </label>
            <input
              id="itags"
              className={inputClass}
              placeholder="e.g. DT-01, DT-02, DT-03"
              value={form.asset_tags}
              onChange={(e) => setForm({ ...form, asset_tags: e.target.value })}
            />
          </div>
        )}
        <div>
          <label className={label} htmlFor="inotes">
            Notes (optional)
          </label>
          <input
            id="inotes"
            className={inputClass}
            placeholder="e.g. Shelf B, top drawer"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>
        {item && item.lost > 0 && (
          <p className="text-sm text-slate-500">{item.lost} recorded lost or damaged. If they're gone for good, use Write off on the item's page.</p>
        )}
        {error && <p className="text-sm text-flag">{error}</p>}
        <div className="flex items-center justify-between pt-2">
          {item ? (
            <button type="button" onClick={remove} className="text-sm font-semibold text-flag">
              Remove item
            </button>
          ) : (
            <span />
          )}
          <button type="submit" disabled={busy || !form.name.trim()} className={primaryButton}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
