import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

// One-question dialog in the style of the Join Class popup.
// Closes with the × button, the Esc key, or a tap on the dark area around it.
export default function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  // Rendered on <body> so page animations (which use transforms) can't trap it under the header.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl dark:bg-card-dark">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-600">
          <span className="font-semibold text-link">{title}</span>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-flag text-xl text-white" aria-label="Close">
            ×
          </button>
        </div>
        <div className="px-6 py-8 md:px-10">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export const inputClass =
  'w-full rounded-lg border-b-2 border-slate-300 bg-slate-100 px-4 py-3 outline-none focus:border-link dark:border-slate-600 dark:bg-slate-700'

export const primaryButton =
  'rounded-full bg-brand px-10 py-3 font-semibold text-white shadow-lg shadow-blue-200 hover:bg-brand-dark disabled:opacity-60 dark:shadow-none'
