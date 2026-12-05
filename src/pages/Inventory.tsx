import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'
import Modal, { inputClass, primaryButton } from '../components/Modal'
import { LAB_NAME, loadDepartments, loadStock, type Department, type StockRow } from '../lib/inventory'

// Lab inventory per department. Only the Admin changes stock; NAS can look.
export default function Inventory() {
  const { profile } = useAuth()
  const admin = profile?.role === 'admin'
  const [depts, setDepts] = useState<Department[]>([])
  const [dept, setDept] = useState<number | null>(null)
  const [rows, setRows] = useState<StockRow[] | null>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<StockRow | 'new' | null>(null)

  useEffect(() => {
    loadDepartments().then((d) => {
      setDepts(d)
      setDept(profile?.department_id ?? d[0]?.id ?? null)
    })
  }, [profile?.department_id])

  const load = useCallback(() => {
    if (dept) loadStock(dept).then(setRows)
  }, [dept])
  useEffect(() => {
    setRows(null)
    load()
  }, [load])

  const q = query.trim().toLowerCase()
  const shown = (rows ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.asset_tags.toLowerCase().includes(q))
  const low = (rows ?? []).filter((r) => r.total_qty > 0 && r.available === 0).length
  const notSet = (rows ?? []).filter((r) => r.total_qty === 0).length

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-800 dark:text-white">Inventory</h1>
          <p className="text-slate-500">{admin ? 'Keep the stock up to date. Teachers and leaders pick from this list.' : 'What the lab has, and how much is free right now.'}</p>
        </div>
        {admin && (
          <button onClick={() => setEditing('new')} className={primaryButton}>
            + Add item
          </button>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex self-start rounded-full bg-white p-1 shadow-sm dark:bg-card-dark">
          {depts.map((d) => (
            <button key={d.id} onClick={() => setDept(d.id)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${dept === d.id ? 'bg-brand text-white' : 'text-slate-500'}`}>
              {LAB_NAME[d.code] ?? d.name}
            </button>
          ))}
        </div>
        <input
          className="w-full rounded-full bg-white px-5 py-2 text-sm shadow-sm outline-none sm:w-72 dark:bg-card-dark"
          placeholder="Search name or asset tag"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {admin && notSet > 0 && (
        <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          {notSet} item{notSet > 1 ? 's have' : ' has'} no stock yet. Tap an item to set how many the lab has.
        </p>
      )}
      {low > 0 && (
        <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200">
          {low} item{low > 1 ? 's are' : ' is'} fully in use right now.
        </p>
      )}

      {rows === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-card-dark">
          {rows.length === 0 ? (admin ? 'No items yet. Tap + Add item.' : 'This lab has no items listed yet.') : 'No items match.'}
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
                <tr key={r.id} onClick={admin ? () => setEditing(r) : undefined} className={admin ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50' : ''}>
                  <td className="px-5 py-3">
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-slate-400">
                      {r.kind === 'equipment' ? 'Equipment' : 'Component'}
                      {r.asset_tags && ` · ${r.asset_tags}`}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right">
                    {r.total_qty === 0 ? <span className="text-amber-600">Not set</span> : `${r.total_qty} ${r.unit}`}
                  </td>
                  <td className="hidden px-3 py-3 text-right sm:table-cell">{r.out_now || '–'}</td>
                  <td className="hidden px-3 py-3 text-right sm:table-cell">{r.reserved || '–'}</td>
                  <td className={`px-3 py-3 text-right font-semibold ${r.total_qty > 0 && r.available === 0 ? 'text-flag' : 'text-brand'}`}>{r.total_qty ? r.available : '–'}</td>
                  <td className="hidden px-5 py-3 text-right text-slate-500 md:table-cell">{r.lost || '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && dept && (
        <ItemEditor
          item={editing === 'new' ? null : editing}
          departmentId={dept}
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
          <label className={label} htmlFor="iname">Name</label>
          <input id="iname" className={inputClass} placeholder="e.g. 7408 IC" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div className="flex gap-2">
          {(['component', 'equipment'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setForm({ ...form, kind: k, unit: k === 'equipment' ? 'units' : 'pcs' })}
              className={`flex-1 rounded-full border-2 py-2 font-semibold ${form.kind === k ? 'border-brand bg-green-50 text-brand dark:bg-green-900/20' : 'border-slate-200 text-slate-500 dark:border-slate-600'}`}
            >
              {k === 'component' ? 'Component (ICs, wires…)' : 'Equipment (trainers…)'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={label} htmlFor="iqty">How many the lab has</label>
            <input id="iqty" type="number" min={0} className={inputClass} value={form.total_qty} onChange={(e) => setForm({ ...form, total_qty: e.target.value })} />
          </div>
          <div>
            <label className={label} htmlFor="iunit">Unit</label>
            <input id="iunit" className={inputClass} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
          </div>
        </div>
        {form.kind === 'equipment' && (
          <div>
            <label className={label} htmlFor="itags">Asset tags</label>
            <input id="itags" className={inputClass} placeholder="e.g. DT-01, DT-02, DT-03" value={form.asset_tags} onChange={(e) => setForm({ ...form, asset_tags: e.target.value })} />
          </div>
        )}
        <div>
          <label className={label} htmlFor="inotes">Notes (optional)</label>
          <input id="inotes" className={inputClass} placeholder="e.g. Shelf B, top drawer" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        {item && item.lost > 0 && (
          <p className="text-sm text-slate-500">
            {item.lost} recorded lost or damaged. Lower the total if they're gone for good.
          </p>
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
