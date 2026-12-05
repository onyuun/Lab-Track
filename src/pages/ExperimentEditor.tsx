import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { cleanLink, MAX_PDF_MB, removePdf, uploadPdf } from '../lib/manuals'
import type { Experiment, Material } from '../lib/types'
import { inputClass, primaryButton } from '../components/Modal'
import ItemPicker from '../components/ItemPicker'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'
const label = 'mb-1 block text-sm font-semibold text-slate-600 dark:text-slate-300'

export default function ExperimentEditor() {
  const { id: classId = '', expId } = useParams()
  const navigate = useNavigate()
  const isNew = !expId
  const fileInput = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [labDate, setLabDate] = useState('')
  const [description, setDescription] = useState('')
  const [notes, setNotes] = useState('')
  const [groupsChoose, setGroupsChoose] = useState(false)
  const [closeAfter, setCloseAfter] = useState(false)
  const [archived, setArchived] = useState(false)
  const [materials, setMaterials] = useState<Material[]>([{ item_name: '', quantity: 1 }])
  const [manualPath, setManualPath] = useState<string | null>(null)
  const [newPdf, setNewPdf] = useState<File | null>(null)
  const [removeOldPdf, setRemoveOldPdf] = useState(false)
  const [manualUrl, setManualUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(isNew)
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
    if (isNew) return
    Promise.all([
      supabase.from('experiments').select('*').eq('id', expId).maybeSingle(),
      supabase.from('experiment_materials').select('*').eq('experiment_id', expId).order('position'),
    ]).then(([{ data: e }, { data: m }]) => {
      const x = e as Experiment | null
      if (x) {
        setTitle(x.title)
        setLabDate(x.lab_date ?? '')
        setDescription(x.description)
        setNotes(x.notes)
        setGroupsChoose(x.groups_choose_materials)
        setCloseAfter(!!x.close_after_date)
        setArchived(!!x.archived)
        setManualPath(x.manual_path)
        setManualUrl(x.manual_url ?? '')
      }
      if (m && m.length) setMaterials(m as Material[])
      setLoaded(true)
    })
  }, [expId, isNew])

  const setMaterial = (i: number, patch: Partial<Material>) =>
    setMaterials(materials.map((m, j) => (j === i ? { ...m, ...patch } : m)))

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const url = cleanLink(manualUrl)
      if (manualUrl.trim() && !url) throw new Error('The manual link is not a web link. Paste the full share link.')
      let pdfPath = removeOldPdf ? null : manualPath
      if (newPdf) pdfPath = await uploadPdf(classId, newPdf, 'experiment')

      const fields = {
        title: title.trim(),
        lab_date: labDate || null,
        description: description.trim(),
        notes: notes.trim(),
        groups_choose_materials: groupsChoose,
        close_after_date: closeAfter,
        manual_path: pdfPath,
        manual_url: url || null,
      }
      let experimentId = expId
      if (isNew) {
        const { data, error } = await supabase.from('experiments').insert({ class_id: classId, ...fields }).select('id').single()
        if (error) throw error
        experimentId = data.id
      } else {
        const { error } = await supabase.from('experiments').update(fields).eq('id', expId)
        if (error) throw error
        // Replace the materials list as a whole: simplest way to keep order and removals right.
        const { error: delError } = await supabase.from('experiment_materials').delete().eq('experiment_id', expId)
        if (delError) throw delError
      }

      const rows = materials
        .filter((m) => m.item_name.trim())
        .map((m, i) => ({ experiment_id: experimentId, item_id: m.item_id ?? null, item_name: m.item_name.trim(), quantity: Math.max(1, m.quantity || 1), position: i }))
      if (rows.length) {
        const { error } = await supabase.from('experiment_materials').insert(rows)
        if (error) throw error
      }
      if (manualPath && pdfPath !== manualPath) await removePdf(manualPath)
      navigate(`/classes/${classId}/experiments/${experimentId}`, { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  async function toggleArchive() {
    setBusy(true)
    setError('')
    const { error } = await supabase.from('experiments').update({ archived: !archived }).eq('id', expId)
    setBusy(false)
    if (error) return setError(error.message)
    navigate(`/classes/${classId}`, { replace: true })
  }

  async function remove() {
    if (!expId || !confirm('Delete this experiment for good? If you only want to hide it, archive it instead.')) return
    setBusy(true)
    const { error } = await supabase.from('experiments').delete().eq('id', expId)
    if (error) {
      setError(error.message)
      setBusy(false)
      return
    }
    await removePdf(manualPath)
    navigate(`/classes/${classId}`, { replace: true })
  }

  if (!loaded) return <div className="mx-auto h-40 max-w-3xl animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />

  const currentPdfName = newPdf?.name ?? (manualPath && !removeOldPdf ? 'Current PDF attached' : null)

  return (
    <form onSubmit={save} className="mx-auto max-w-3xl space-y-5">
      <Link to={isNew ? `/classes/${classId}` : `/classes/${classId}/experiments/${expId}`} className="text-sm font-semibold text-link">
        ← Back
      </Link>
      <h1 className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">
        {isNew ? 'New experiment' : 'Edit experiment'}
      </h1>

      <section className={`${card} space-y-4`}>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className={label} htmlFor="title">Title</label>
            <input id="title" className={inputClass} placeholder="e.g. Experiment 3: Logic Gates" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div>
            <label className={label} htmlFor="date">Lab date</label>
            <input id="date" type="date" className={inputClass} value={labDate} onChange={(e) => setLabDate(e.target.value)} />
          </div>
        </div>
        <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-700/50">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand" checked={closeAfter} onChange={(e) => setCloseAfter(e.target.checked)} />
          <span>
            <span className="font-semibold text-slate-700 dark:text-slate-100">Close requests after the lab date</span>
            <span className="block text-slate-500">
              Groups can't request materials once the date has passed. If the class has to redo it, move the date or turn this off.
            </span>
          </span>
        </label>
        <div>
          <label className={label} htmlFor="desc">Description</label>
          <textarea id="desc" rows={4} className={inputClass} placeholder="What students will do and learn" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </section>

      <section className={card}>
        <h2 className="font-display font-semibold text-slate-800 dark:text-white">Materials per group</h2>
        <p className="mb-3 text-sm text-slate-500">Pick from the lab inventory so the NAS can track stock. Each group's request starts with this list.</p>
        <label className="mb-4 flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-700/50">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand" checked={groupsChoose} onChange={(e) => setGroupsChoose(e.target.checked)} />
          <span>
            <span className="font-semibold text-slate-700 dark:text-slate-100">Groups choose their own parts</span>
            <span className="block text-slate-500">For design experiments. List only the basics (like the trainer); each group adds the ICs their circuit needs.</span>
          </span>
        </label>
        <div className="mb-1 flex gap-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
          <span className="min-w-0 flex-1">Item</span>
          <span className="w-20 shrink-0">Qty</span>
          <span className="w-9 shrink-0" />
        </div>
        <div className="space-y-2">
          {materials.map((m, i) => (
            <div key={i} className="flex items-center gap-2">
              <ItemPicker
                departmentId={deptId}
                value={{ item_id: m.item_id ?? null, item_name: m.item_name }}
                onChange={(v) => setMaterial(i, v)}
                label={`Material ${i + 1}`}
              />
              <input
                type="number"
                min={1}
                className={`${inputClass.replace('w-full', '')} w-20 shrink-0 px-3 text-center`}
                value={m.quantity}
                onChange={(e) => setMaterial(i, { quantity: Number(e.target.value) })}
                aria-label={`Quantity of material ${i + 1}`}
              />
              <button
                type="button"
                onClick={() => setMaterials(materials.length > 1 ? materials.filter((_, j) => j !== i) : [{ item_name: '', quantity: 1 }])}
                className="w-9 shrink-0 rounded-lg py-3 text-slate-400 hover:text-flag"
                aria-label={`Remove material ${i + 1}`}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setMaterials([...materials, { item_name: '', quantity: 1 }])} className="mt-3 text-sm font-semibold text-link">
          + Add material
        </button>
      </section>

      <section className={`${card} space-y-4`}>
        <div>
          <label className={label} htmlFor="notes">Additional notes</label>
          <textarea id="notes" rows={3} className={inputClass} placeholder="Safety reminders, what to bring, how to submit" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div>
          <label className={label} htmlFor="murl">
            Manual link (optional)
          </label>
          <input
            id="murl"
            className={`${inputClass} mb-3`}
            placeholder="Google Drive or OneDrive share link"
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
          />
          <span className={label}>Or upload a PDF (optional, up to {MAX_PDF_MB} MB)</span>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => fileInput.current?.click()} className="rounded-full border-2 border-slate-300 px-5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">
              {currentPdfName ? 'Choose another PDF' : 'Choose PDF'}
            </button>
            {currentPdfName && (
              <>
                <span className="text-sm text-slate-500">{currentPdfName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setNewPdf(null)
                    setRemoveOldPdf(true)
                  }}
                  className="text-sm text-slate-400 hover:text-flag"
                >
                  Remove
                </button>
              </>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) {
                  setNewPdf(f)
                  setRemoveOldPdf(false)
                }
                e.target.value = ''
              }}
            />
          </div>
        </div>
      </section>

      {error && <p className="text-sm text-flag">{error}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        {!isNew ? (
          <div className="flex gap-5">
            <button type="button" onClick={toggleArchive} disabled={busy} className="text-sm font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-white">
              {archived ? 'Restore experiment' : 'Archive experiment'}
            </button>
            <button type="button" onClick={remove} disabled={busy} className="text-sm font-semibold text-slate-400 hover:text-flag">
              Delete
            </button>
          </div>
        ) : (
          <span />
        )}
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? 'Saving…' : isNew ? 'Add experiment' : 'Save changes'}
        </button>
      </div>
    </form>
  )
}
