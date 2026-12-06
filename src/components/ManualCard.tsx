import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { cleanLink, MAX_PDF_MB, openPdf, prepareManual, removePdf, uploadPdf } from '../lib/manuals'
import type { ClassRow } from '../lib/types'

// The whole-semester lab manual students print once.
export default function ManualCard({ cls, isOwner, onChange }: { cls: ClassRow; isOwner: boolean; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [linking, setLinking] = useState(false)
  const [link, setLink] = useState(cls.manual_url ?? '')
  const [confirming, setConfirming] = useState(false)
  useEffect(() => prepareManual(cls.manual_path), [cls.manual_path])
  const has = !!(cls.manual_path || cls.manual_url)

  if (!isOwner && !has) return null

  async function saveLink() {
    const url = cleanLink(link)
    if (!url) return setError('Paste a full link, like a Google Drive or OneDrive share link.')
    setBusy(true)
    setError('')
    const { error } = await supabase.from('classes').update({ manual_url: url, manual_path: null }).eq('id', cls.id)
    setBusy(false)
    if (error) return setError(error.message)
    await removePdf(cls.manual_path)
    setLinking(false)
    onChange()
  }

  async function upload(file: File) {
    setBusy(true)
    setError('')
    try {
      const path = await uploadPdf(cls.id, file, 'semester-manual')
      const { error } = await supabase.from('classes').update({ manual_path: path, manual_url: null }).eq('id', cls.id)
      if (error) throw error
      await removePdf(cls.manual_path)
      onChange()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  async function removeManual() {
    setBusy(true)
    setError('')
    const { error } = await supabase.from('classes').update({ manual_path: null, manual_url: null }).eq('id', cls.id)
    setBusy(false)
    setConfirming(false)
    if (error) return setError(error.message)
    await removePdf(cls.manual_path)
    setLink('')
    onChange()
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-xs font-bold text-rose-600">PDF</span>
        <div>
          <h2 className="font-display font-semibold text-slate-800 dark:text-white">Lab manual for the semester</h2>
          <p className="text-sm text-slate-500">
            {has
              ? 'All experiments in one file, ready to print.'
              : `Paste a Google Drive or OneDrive link (saves space), or upload one PDF up to ${MAX_PDF_MB} MB.`}
          </p>
          {error && <p className="text-sm text-flag">{error}</p>}
          {linking && (
            <div className="mt-2 flex gap-2">
              <input
                className="min-w-0 flex-1 rounded-full bg-slate-100 px-4 py-2 text-sm outline-none dark:bg-slate-700"
                placeholder="https://drive.google.com/…"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                autoFocus
              />
              <button onClick={saveLink} disabled={busy} className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                Save
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {cls.manual_url && (
          <a href={cls.manual_url} target="_blank" rel="noreferrer" className="rounded-full bg-brand px-6 py-2 font-semibold text-white hover:bg-brand-dark">
            Open manual
          </a>
        )}
        {cls.manual_path && (
          <button onClick={() => openPdf(cls.manual_path!)} className="rounded-full bg-brand px-6 py-2 font-semibold text-white hover:bg-brand-dark">
            Open PDF
          </button>
        )}
        {isOwner && (
          <>
            <button
              onClick={() => setLinking(!linking)}
              className="rounded-full border-2 border-brand px-5 py-2 font-semibold text-brand hover:bg-brand-soft dark:hover:bg-slate-700"
            >
              {cls.manual_url ? 'Change link' : 'Paste link'}
            </button>
            <button
              onClick={() => input.current?.click()}
              disabled={busy}
              className="rounded-full border-2 border-brand px-6 py-2 font-semibold text-brand hover:bg-brand-soft disabled:opacity-60 dark:hover:bg-slate-700"
            >
              {busy ? 'Saving…' : cls.manual_path ? 'Replace PDF' : 'Upload PDF'}
            </button>
            {has &&
              (confirming ? (
                <span className="flex items-center gap-2 text-sm">
                  <span className="text-slate-500">Remove manual?</span>
                  <button onClick={removeManual} disabled={busy} className="rounded-full bg-flag px-4 py-2 font-semibold text-white disabled:opacity-60">
                    Yes, remove
                  </button>
                  <button onClick={() => setConfirming(false)} className="btn-soft">
                    Cancel
                  </button>
                </span>
              ) : (
                <button onClick={() => setConfirming(true)} disabled={busy} className="px-3 py-2 text-sm font-semibold text-slate-400 hover:text-flag">
                  Remove
                </button>
              ))}
            <input
              ref={input}
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) upload(f)
                e.target.value = ''
              }}
            />
          </>
        )}
      </div>
    </section>
  )
}
