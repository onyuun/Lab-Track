import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export const shortCode = (id: string) => id.slice(0, 6).toUpperCase()

// The group shows this at the lab desk; the NAS scans it to open the request.
export default function RequestQr({ id }: { id: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/requests/${id}`, { margin: 1, width: 360 }).then(setSrc)
  }, [id])
  return (
    <section className="flex items-center gap-5 rounded-2xl bg-white p-5 shadow-sm dark:bg-card-dark">
      {src ? (
        <img src={src} alt="Request QR code" className="h-32 w-32 shrink-0 rounded-lg bg-white p-1" />
      ) : (
        <div className="h-32 w-32 shrink-0 animate-pulse rounded-lg bg-slate-100" />
      )}
      <div>
        <p className="font-display font-semibold text-slate-800 dark:text-white">Show this at the lab desk</p>
        <p className="text-sm text-slate-500">The NAS scans it to open your request.</p>
        <p className="mt-2 text-sm text-slate-500">
          Or tell them the code <span className="font-display text-lg font-bold tracking-widest text-slate-800 dark:text-white">{shortCode(id)}</span>
        </p>
      </div>
    </section>
  )
}
