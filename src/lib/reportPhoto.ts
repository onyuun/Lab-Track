import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const BUCKET = 'report-photos'

// Shrinks a phone photo to at most 1280 px on the long side, as JPEG.
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1280 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * k)
  canvas.height = Math.round(img.height * k)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read that picture.'))), 'image/jpeg', 0.8))
}

export async function uploadReportPhoto(requestId: string, file: File): Promise<string> {
  const path = `${requestId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(BUCKET).upload(path, await shrink(file), { contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  return path
}

export function useReportPhoto(path?: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!path) return
    let live = true
    supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, 3600)
      .then(({ data }) => live && setUrl(data?.signedUrl ?? null))
    return () => {
      live = false
    }
  }, [path])
  return url
}
