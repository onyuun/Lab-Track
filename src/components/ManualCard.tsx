import { useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { openPdf, removePdf, uploadPdf } from '../lib/manuals'
import type { ClassRow } from '../lib/types'

// The whole-semester lab manual students print once.
export default function ManualCard({ cls, isOwner, onChange }: { cls: ClassRow; isOwner: boolean; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!isOwner && !cls.manual_path) return null

  async function upload(file: File) {
    setBusy(true)
    setError('')
    try {
      const path = await uploadPdf(cls.id, file, 'semester-manual')
      const { error } = await supabase.from('classes').update({ manual_path: path }).eq('id', cls.id)
      if (error) throw error
      await removePdf(cls.manual_path)
      onChange()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:bg-card-dark">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-xs font-bold text-rose-600">PDF</span>
        <div>
          <h2 className="font-display font-semibold text-slate-800 dark:text-white">Lab manual for the semester</h2>
          <p className="text-sm text-slate-500">
            {cls.manual_path ? 'All experiments in one file, ready to print.' : 'Upload one PDF with every experiment for students to print.'}
          </p>
          {error && <p className="text-sm text-flag">{error}</p>}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {cls.manual_path && (
          <button onClick={() => openPdf(cls.manual_path!)} className="rounded-full bg-brand px-6 py-2 font-semibold text-white hover:bg-brand-dark">
            Open PDF
          </button>
        )}
        {isOwner && (
          <>
            <button
              onClick={() => input.current?.click()}
              disabled={busy}
              className="rounded-full border-2 border-brand px-6 py-2 font-semibold text-brand hover:bg-green-50 disabled:opacity-60 dark:hover:bg-slate-700"
            >
              {busy ? 'Uploading…' : cls.manual_path ? 'Replace' : 'Upload PDF'}
            </button>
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
