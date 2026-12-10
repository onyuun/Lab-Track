import { useBackTo } from '../../lib/back'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import jsQR from 'jsqr'
import { supabase } from '../../lib/supabase'
import Modal, { inputClass, primaryButton } from '../Modal'

const ID = /requests\/([0-9a-f-]{36})/i

// NAS: scan a group's QR code with the camera, or type its 6-letter code.
export default function ScanDialog({ onClose }: { onClose: () => void }) {
  const backState = useBackTo('lab desk')
  const navigate = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const [camError, setCamError] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    function tick() {
      if (stopped) return
      const v = video.current
      if (v && v.readyState >= 2 && ctx) {
        canvas.width = v.videoWidth
        canvas.height = v.videoHeight
        ctx.drawImage(v, 0, 0)
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const hit = jsQR(img.data, img.width, img.height)
        const m = hit?.data.match(ID)
        if (m) {
          stopped = true
          onClose()
          navigate(`/requests/${m[1]}`, { state: backState })
          return
        }
      }
      frame = requestAnimationFrame(tick)
    }
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((s) => {
        stream = s
        if (video.current) {
          video.current.srcObject = s
          video.current.play()
        }
        tick()
      })
      .catch(() => setCamError('The camera is not available. Type the code instead.'))
    if (!navigator.mediaDevices) setCamError('The camera is not available. Type the code instead.')
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [navigate, onClose])

  async function find(e: FormEvent) {
    e.preventDefault()
    setError('')
    const c = code.trim().toUpperCase()
    const { data } = await supabase.from('material_requests').select('id').eq('code', c).order('created_at', { ascending: false }).limit(1)
    const id = (data as { id: string }[] | null)?.[0]?.id
    if (!id) return setError('No request has that code.')
    onClose()
    navigate(`/requests/${id}`, { state: backState })
  }

  return (
    <Modal title="Scan a request" onClose={onClose}>
      {camError ? (
        <p className="mb-4 rounded-xl bg-slate-100 p-4 text-sm text-slate-600 dark:bg-slate-700 dark:text-slate-200">{camError}</p>
      ) : (
        <video ref={video} playsInline muted className="mb-4 aspect-square w-full rounded-xl bg-black object-cover" />
      )}
      <form onSubmit={find} className="flex gap-2">
        <input
          className={`${inputClass} uppercase tracking-widest`}
          placeholder="6-letter code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button className={primaryButton} disabled={code.trim().length < 6}>
          Open
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-flag">{error}</p>}
    </Modal>
  )
}
