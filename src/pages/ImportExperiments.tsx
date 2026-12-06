import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { inputClass, primaryButton } from '../components/Modal'
import ItemPicker from '../components/ItemPicker'
import { matchAll, parseManual, type DraftExperiment, type InventoryRef } from '../lib/manualParse'
import type { ReadProgress } from '../lib/manualRead'
import { MAX_PDF_MB } from '../lib/manuals'

const card = 'rounded-2xl bg-white p-6 shadow-sm dark:bg-card-dark'
type Cls = { id: string; subject_code: string; section: string; department_id: number | null; manual_path: string | null; faculty_id: string }
type Draft = DraftExperiment & { pick: boolean; lab_date: string; duplicate: boolean }

type AiExperiment = {
  number?: number | null
  title?: string
  objectives?: string
  materials?: { name?: string; quantity?: number }[]
  groups_choose_materials?: boolean
}

/** The AI's answer, shaped like the regular reader's drafts. */
function fromAi(list: AiExperiment[]): DraftExperiment[] {
  return list
    .filter((e) => e.title?.trim())
    .slice(0, 60)
    .map((e, i) => {
      const n = Number.isInteger(e.number) ? (e.number as number) : null
      const title = e.title!.trim().replace(/^(experiment|exp\.?|activity)\s*(no\.?)?\s*\d+\s*[:.\-–—]?\s*/i, '')
      const objectives = (e.objectives ?? '').trim()
      return {
        key: `ai-${i}`,
        number: n,
        title: (n !== null ? `Experiment ${n}: ${title}` : title).slice(0, 120),
        description: objectives ? `Objectives:\n${objectives}` : '',
        materials: (e.materials ?? [])
          .filter((m) => m.name?.trim())
          .slice(0, 40)
          .map((m) => ({ item_name: m.name!.trim().slice(0, 80), quantity: Math.min(Math.max(Math.round(m.quantity ?? 1), 1), 100), item_id: null })),
        groups_choose_materials: !!e.groups_choose_materials,
        pages: '',
      }
    })
}

// Teacher: turn a lab manual PDF into experiments. The PDF is read on this device; nothing is saved until "Add".
export default function ImportExperiments() {
  const { id: classId = '' } = useParams()
  const navigate = useNavigate()
  const [cls, setCls] = useState<Cls | null | undefined>(undefined)
  const [inventory, setInventory] = useState<InventoryRef[]>([])
  const [existing, setExisting] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<ReadProgress | null>(null)
  const [reading, setReading] = useState(false)
  const [fileName, setFileName] = useState('')
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pageTexts, setPageTexts] = useState<string[] | null>(null)
  const [aiBusy, setAiBusy] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data: c } = await supabase
        .from('classes')
        .select('id, subject_code, section, department_id, manual_path, faculty_id')
        .eq('id', classId)
        .maybeSingle()
      setCls(c as Cls | null)
      if (!c) return
      let q = supabase.from('inventory_items').select('id, name').order('name').limit(3000)
      if (c.department_id) q = q.eq('department_id', c.department_id)
      const [{ data: inv }, { data: ex }] = await Promise.all([q, supabase.from('experiments').select('title').eq('class_id', classId)])
      setInventory((inv as InventoryRef[]) ?? [])
      setExisting(new Set(((ex as { title: string }[]) ?? []).map((e) => e.title.trim().toLowerCase())))
    })()
  }, [classId])

  function show(found: DraftExperiment[], how: string) {
    const matched = matchAll(found, inventory)
    setDrafts(
      matched.map((d) => {
        const duplicate = existing.has(d.title.trim().toLowerCase())
        return { ...d, pick: !duplicate, lab_date: '', duplicate }
      }),
    )
    setNote(how)
  }

  async function readPdf(data: ArrayBuffer) {
    setReading(true)
    setError('')
    setDrafts(null)
    try {
      const { readPdfPages } = await import('../lib/manualRead')
      const { pages, ocrPages } = await readPdfPages(data, setProgress)
      setPageTexts(pages)
      const found = parseManual(pages)
      if (!found.length)
        throw new Error(
          'No experiments found. LabTrack looks for headings like “Experiment No. 1”; this manual may use a different layout. Try “Read with AI”, or add experiments by hand.',
        )
      show(
        found,
        `Found ${found.length} experiment${found.length === 1 ? '' : 's'} in ${pages.length} pages${ocrPages ? ` (${ocrPages} scanned page${ocrPages === 1 ? '' : 's'} read with OCR)` : ''}.`,
      )
    } catch (e) {
      setError((e as Error).message || 'Could not read that PDF.')
    }
    setReading(false)
    setProgress(null)
  }

  // Send the text (not the file) to Gemini through our Edge Function; the API key stays on the server.
  async function readWithAi() {
    if (!pageTexts) return
    setAiBusy(true)
    setError('')
    const { data, error } = await supabase.functions.invoke('read-manual', {
      body: { text: pageTexts.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n') },
    })
    setAiBusy(false)
    if (error) {
      let msg = 'AI reading failed. Try again later, or use the regular reader.'
      try {
        msg = (await (error as { context?: Response }).context?.json())?.error ?? msg
      } catch {
        /* keep the default message */
      }
      return setError(msg)
    }
    const found = fromAi((data as { experiments?: AiExperiment[] }).experiments ?? [])
    if (!found.length) return setError('The AI found no experiments in this PDF.')
    show(found, `AI found ${found.length} experiment${found.length === 1 ? '' : 's'}.`)
  }

  async function pickFile(f: File) {
    if (f.type !== 'application/pdf') return setError('Please choose a PDF file.')
    if (f.size > 40 * 1024 * 1024) return setError('That PDF is over 40 MB. Try a smaller copy.')
    setFileName(f.name)
    setPageTexts(null)
    readPdf(await f.arrayBuffer())
  }

  async function useClassManual() {
    if (!cls?.manual_path) return
    setError('')
    const { data, error } = await supabase.storage.from('lab-manuals').download(cls.manual_path)
    if (error || !data) return setError('Could not open the class manual.')
    setFileName("This class's lab manual")
    readPdf(await data.arrayBuffer())
  }

  // Start over: forget the PDF and every draft. Nothing was saved, so there's nothing to delete.
  function clearAll() {
    setDrafts(null)
    setPageTexts(null)
    setFileName('')
    setNote('')
    setError('')
  }

  const set = (i: number, patch: Partial<Draft>) => setDrafts((ds) => ds && ds.map((d, j) => (j === i ? { ...d, ...patch } : d)))
  const setMat = (i: number, k: number, patch: Partial<Draft['materials'][number]>) =>
    setDrafts((ds) => ds && ds.map((d, j) => (j === i ? { ...d, materials: d.materials.map((m, n) => (n === k ? { ...m, ...patch } : m)) } : d)))

  const chosen = (drafts ?? []).filter((d) => d.pick)

  async function save() {
    if (!chosen.length) return
    setSaving(true)
    setError('')
    for (const d of chosen) {
      const { data, error } = await supabase
        .from('experiments')
        .insert({
          class_id: classId,
          title: d.title.trim(),
          description: d.description.trim(),
          lab_date: d.lab_date || null,
          groups_choose_materials: d.groups_choose_materials,
        })
        .select('id')
        .single()
      if (error) {
        setSaving(false)
        return setError(`“${d.title}”: ${error.message}`)
      }
      const rows = d.materials
        .filter((m) => m.item_name.trim() && m.quantity > 0)
        .map((m, position) => ({ experiment_id: data.id, item_name: m.item_name.trim(), item_id: m.item_id, quantity: m.quantity, position }))
      if (rows.length) {
        const { error: me } = await supabase.from('experiment_materials').insert(rows)
        if (me) {
          setSaving(false)
          return setError(`Materials of “${d.title}”: ${me.message}`)
        }
      }
    }
    navigate(`/classes/${classId}`)
  }

  if (cls === undefined) return <div className="mx-auto h-40 max-w-3xl animate-pulse rounded-2xl bg-white/70 dark:bg-card-dark" />
  if (cls === null) return <p className="mx-auto max-w-3xl text-slate-500">This class doesn't exist.</p>

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to={`/classes/${classId}`} className="text-sm font-semibold text-link">
        ← Back to class
      </Link>
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-800 md:text-3xl dark:text-white">Import experiments</h1>
        <p className="text-slate-500">
          {cls.subject_code} {cls.section} · Turn a lab manual PDF into experiments. You review everything before it's added.
        </p>
      </div>

      <section className={card}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            LabTrack looks for headings like “Experiment No. 1”, then the objectives and the materials list. The PDF is read on this device and isn't uploaded.
            Scanned pages are read with OCR, which takes longer.
          </p>
          <div className="flex flex-wrap gap-3">
            <label className={`${primaryButton} cursor-pointer ${reading ? 'pointer-events-none opacity-60' : ''}`}>
              Choose a PDF
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                disabled={reading}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) pickFile(f)
                  e.target.value = ''
                }}
              />
            </label>
            {cls.manual_path && (
              <button
                onClick={useClassManual}
                disabled={reading}
                className="rounded-full border-2 border-brand px-6 py-2 font-semibold text-brand hover:bg-brand-soft disabled:opacity-50 dark:hover:bg-slate-700"
              >
                Use this class's lab manual
              </button>
            )}
          </div>
          {reading && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                <div className="h-full bg-brand transition-all" style={{ width: `${progress ? (progress.page / progress.pages) * 100 : 5}%` }} />
              </div>
              <p className="mt-2 text-sm text-slate-500">
                {progress ? `${progress.ocr ? 'Reading scanned page' : 'Reading page'} ${progress.page} of ${progress.pages}…` : 'Opening the PDF…'}
              </p>
            </div>
          )}
          {fileName && !reading && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-700/50">
              <span className="min-w-0 truncate">
                📄 <b>{fileName}</b> <span className="text-slate-500">· read on this device, not saved</span>
              </span>
              <span className="flex shrink-0 gap-2">
                {pageTexts && (
                  <button
                    onClick={readWithAi}
                    disabled={aiBusy}
                    className="rounded-full bg-brand px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
                    title="Sends the manual's text to Google Gemini (free). The file itself isn't uploaded."
                  >
                    {aiBusy ? 'AI is reading…' : '✨ Read with AI'}
                  </button>
                )}
                <button onClick={clearAll} className="btn-soft" aria-label="Remove this PDF and the drafts">
                  ✕ Remove
                </button>
              </span>
            </div>
          )}
          {pageTexts && (
            <p className="text-xs text-slate-500">
              Wrong materials? Try <b>✨ Read with AI</b>. It sends the manual's text to Google Gemini's free tier and gives you new drafts to check.
            </p>
          )}
          <p className="text-xs text-slate-400">Manuals up to {MAX_PDF_MB} MB can also be attached to the class for students.</p>
        </div>
        {error && <p className="mt-4 text-sm text-flag">{error}</p>}
      </section>

      {drafts && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600 dark:text-slate-300">{note} Check each one, then add the ones you want.</p>
            <div className="flex gap-2">
              <button className="btn-soft" onClick={() => setDrafts(drafts.map((d) => ({ ...d, pick: true })))}>
                Select all
              </button>
              <button className="btn-soft" onClick={() => setDrafts(drafts.map((d) => ({ ...d, pick: false })))}>
                Select none
              </button>
              <button
                className="rounded-full border border-slate-300 px-3.5 py-1.5 text-sm font-semibold text-slate-600 hover:border-flag hover:text-flag dark:border-slate-600 dark:text-slate-300"
                onClick={clearAll}
              >
                Clear all
              </button>
            </div>
          </div>

          {drafts.map((d, i) => (
            <section key={d.key} className={`${card} space-y-4 ${d.pick ? '' : 'opacity-60'}`}>
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-3 h-5 w-5 shrink-0 accent-brand"
                  checked={d.pick}
                  onChange={(e) => set(i, { pick: e.target.checked })}
                  aria-label={`Add ${d.title}`}
                />
                <div className="min-w-0 flex-1 space-y-3">
                  <input
                    className={`${inputClass} font-semibold`}
                    value={d.title}
                    onChange={(e) => set(i, { title: e.target.value })}
                    aria-label="Title"
                    maxLength={120}
                  />
                  <div className="flex flex-wrap gap-2 text-xs">
                    {d.pages && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-500 dark:bg-slate-700">Pages {d.pages}</span>}
                    {d.duplicate && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                        Already in this class
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {d.pick && (
                <div className="space-y-4 sm:pl-8">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                      Lab date (optional)
                      <input
                        type="date"
                        className={`${inputClass} mt-1 font-normal`}
                        value={d.lab_date}
                        onChange={(e) => set(i, { lab_date: e.target.value })}
                      />
                    </label>
                    <label className="flex items-center gap-2 self-end pb-3 text-sm sm:col-span-2">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-brand"
                        checked={d.groups_choose_materials}
                        onChange={(e) => set(i, { groups_choose_materials: e.target.checked })}
                      />
                      Groups choose their own parts (depends on their design)
                    </label>
                  </div>
                  <label className="block text-sm font-semibold text-slate-600 dark:text-slate-300">
                    Description
                    <textarea
                      className={`${inputClass} mt-1 min-h-24 font-normal`}
                      value={d.description}
                      onChange={(e) => set(i, { description: e.target.value })}
                    />
                  </label>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">Materials per group</p>
                    {d.materials.length === 0 && <p className="mb-2 text-sm text-slate-400">None found.</p>}
                    <div className="space-y-2">
                      {d.materials.map((m, k) => (
                        <div key={k} className="flex items-center gap-2">
                          <ItemPicker
                            departmentId={cls.department_id}
                            value={{ item_id: m.item_id, item_name: m.item_name }}
                            onChange={(v) => setMat(i, k, v)}
                            label={`Material ${k + 1}`}
                          />
                          <input
                            type="number"
                            min={1}
                            max={100}
                            className={`${inputClass.replace('w-full', '')} w-20 shrink-0 px-3 text-center`}
                            value={m.quantity}
                            onChange={(e) => setMat(i, k, { quantity: Number(e.target.value) })}
                            aria-label={`Quantity of ${m.item_name}`}
                          />
                          <button
                            type="button"
                            onClick={() => set(i, { materials: d.materials.filter((_, n) => n !== k) })}
                            className="w-9 shrink-0 rounded-lg py-3 text-slate-400 hover:text-flag"
                            aria-label={`Remove ${m.item_name}`}
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                    {d.materials.some((m) => !m.item_id) && (
                      <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                        Items without a ✓ aren't in the lab's inventory yet. Pick the matching item, or the admin can add it.
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn-soft mt-3"
                      onClick={() => set(i, { materials: [...d.materials, { item_name: '', quantity: 1, item_id: null }] })}
                    >
                      + Add item
                    </button>
                  </div>
                </div>
              )}
            </section>
          ))}

          <div className="sticky bottom-4 flex items-center justify-between gap-3 rounded-2xl bg-white/90 p-4 shadow-lg backdrop-blur dark:bg-card-dark/90">
            <span className="text-sm text-slate-600 dark:text-slate-300">
              {chosen.length} of {drafts.length} selected
            </span>
            <button onClick={save} disabled={saving || !chosen.length || chosen.some((d) => !d.title.trim())} className={primaryButton}>
              {saving ? 'Adding…' : `Add ${chosen.length} experiment${chosen.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
