import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { inputClass, primaryButton } from '../components/Modal'
import type { Experiment, Material } from '../lib/types'
import ItemPicker from '../components/ItemPicker'
import LabRulesAgreement from '../components/rules/LabRules'
import { useAuth } from '../auth/AuthProvider'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'

type Row = { item_id: string | null; item_name: string; quantity: number; is_extra: boolean; include: boolean }

// The group leader asks the NAS for this experiment's materials, plus any extra parts.
export default function RequestForm() {
  const { id: classId = '', expId = '' } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [exp, setExp] = useState<Experiment | null | undefined>(undefined)
  const [rows, setRows] = useState<Row[]>([])
  const [isFollowUp, setIsFollowUp] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deptId, setDeptId] = useState<number | null>(null)

  useEffect(() => {
    supabase
      .from('classes')
      .select('department_id')
      .eq('id', classId)
      .maybeSingle()
      .then(({ data }) => setDeptId(data?.department_id ?? null))
  }, [classId])

  useEffect(() => {
    Promise.all([
      supabase.from('experiments').select('*').eq('id', expId).maybeSingle(),
      supabase.from('experiment_materials').select('*').eq('experiment_id', expId).order('position'),
      supabase.from('material_requests').select('status').eq('experiment_id', expId).in('status', ['submitted', 'approved', 'released']),
    ]).then(([{ data: e }, { data: m }, { data: r }]) => {
      setExp(e as Experiment | null)
      const followUp = (r?.length ?? 0) > 0
      setIsFollowUp(followUp)
      // A second request is for extras only, so it starts empty.
      setRows(
        followUp
          ? [{ item_id: null, item_name: '', quantity: 1, is_extra: true, include: true }]
          : ((m as Material[]) ?? []).map((x) => ({ item_id: x.item_id ?? null, item_name: x.item_name, quantity: x.quantity, is_extra: false, include: true })),
      )
    })
  }, [expId])

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const chosen = rows.filter((r) => r.include && r.item_name.trim() && r.quantity > 0)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (chosen.length === 0) return setError('Add at least one item.')
    const unlisted = chosen.find((r) => r.is_extra && !r.item_id)
    if (unlisted) return setError(`“${unlisted.item_name.trim()}” isn't in the lab's list. Pick items from the list that appears as you type.`)
    if (chosen.some((r) => r.quantity > 100)) return setError('Ask for 100 or fewer of each item.')
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('submit_request', {
      p_experiment: expId,
      p_items: chosen.map(({ item_id, item_name, quantity, is_extra }) => ({ item_id: item_id ?? '', item_name: item_name.trim(), quantity, is_extra })),
      p_note: note,
    })
    if (error) {
      setError(error.message)
      setBusy(false)
    } else navigate(`/requests/${data}`, { replace: true })
  }

  if (exp === undefined) return <div className="mx-auto h-40 max-w-3xl animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
  if (exp === null) return <p className="mx-auto max-w-3xl text-slate-500">This experiment doesn't exist.</p>
  if (profile && profile.rules_agreed_at === null)
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <Link to={`/classes/${classId}/experiments/${expId}`} className="text-sm font-semibold text-link">
          ← Back to experiment
        </Link>
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">Request materials</h1>
          <p className="text-slate-500">{exp.title}</p>
        </div>
        <LabRulesAgreement />
      </div>
    )

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-5">
      <Link to={`/classes/${classId}/experiments/${expId}`} className="text-sm font-semibold text-link">
        ← Back to experiment
      </Link>
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">
          {isFollowUp ? 'Request extra items' : 'Request materials'}
        </h1>
        <p className="text-slate-500">{exp.title}</p>
      </div>

      <section className={card}>
        <h2 className="font-display font-semibold text-slate-800 dark:text-white">Items</h2>
        <p className="mb-4 text-sm text-slate-500">
          {isFollowUp
            ? 'Your group already has a request open. Add only what else you need.'
            : "Untick anything your group doesn't need, change amounts, or add more."}
        </p>
        {exp.groups_choose_materials && (
          <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
            Parts depend on your design. Tap + Add item and pick the ICs your circuit needs from the lab's list.
          </p>
        )}

        <div className="mb-1 flex gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <span className="w-6 shrink-0" />
          <span className="min-w-0 flex-1">Item</span>
          <span className="w-20 shrink-0">Qty</span>
          <span className="w-9 shrink-0" />
        </div>
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className={`flex items-center gap-2 ${r.include ? '' : 'opacity-50'}`}>
              <input
                type="checkbox"
                className="h-5 w-6 shrink-0 accent-brand"
                checked={r.include}
                onChange={(e) => setRow(i, { include: e.target.checked })}
                aria-label={`Include ${r.item_name || 'item'}`}
              />
              {r.is_extra ? (
                <ItemPicker
                  departmentId={deptId}
                  value={{ item_id: r.item_id, item_name: r.item_name }}
                  onChange={(v) => setRow(i, v)}
                  label={`Item ${i + 1}`}
                  allowOther={false}
                />
              ) : (
                <span className="min-w-0 flex-1 break-words px-1 py-2 leading-snug">{r.item_name}</span>
              )}
              <input
                type="number"
                min={1}
                max={100}
                className={`${inputClass.replace('w-full', '')} w-20 shrink-0 px-3 text-center`}
                value={r.quantity}
                onChange={(e) => setRow(i, { quantity: Number(e.target.value) })}
                aria-label={`Quantity of ${r.item_name || `item ${i + 1}`}`}
              />
              {r.is_extra ? (
                <button
                  type="button"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  className="w-9 shrink-0 rounded-lg py-3 text-slate-400 hover:text-flag"
                  aria-label={`Remove item ${i + 1}`}
                >
                  ✕
                </button>
              ) : (
                <span className="w-9 shrink-0" />
              )}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setRows([...rows, { item_id: null, item_name: '', quantity: 1, is_extra: true, include: true }])}
          className="btn-soft mt-3"
        >
          + Add item
        </button>
      </section>

      <section className={card}>
        <label className="mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300" htmlFor="note">
          Note to the NAS (optional)
        </label>
        <textarea id="note" rows={2} className={inputClass} placeholder="e.g. We need a trainer with a working 5V supply" value={note} onChange={(e) => setNote(e.target.value)} />
      </section>

      <div className="rounded-2xl bg-sky-50 p-4 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">
        When it's approved, go to the counter. As the leader, you leave your school ID with the NAS until everything is returned and checked.
      </div>

      {error && <p className="text-sm text-flag">{error}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={busy || chosen.length === 0} className={primaryButton}>
          {busy ? 'Sending…' : `Send request (${chosen.length})`}
        </button>
      </div>
    </form>
  )
}
