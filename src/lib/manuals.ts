import { supabase } from './supabase'

const BUCKET = 'lab-manuals'
export const MAX_PDF_MB = 10

/** Uploads a PDF under the class's folder and returns its storage path. */
export async function uploadPdf(classId: string, file: File, label: string): Promise<string> {
  if (file.type !== 'application/pdf') throw new Error('Please choose a PDF file.')
  if (file.size > MAX_PDF_MB * 1024 * 1024) throw new Error(`The PDF is larger than ${MAX_PDF_MB} MB.`)
  const path = `${classId}/${label}-${Date.now()}.pdf`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'application/pdf' })
  if (error) throw error
  return path
}

/** A shared link (Google Drive, OneDrive…) or '' when the text isn't a web link. */
export function cleanLink(raw: string): string {
  const s = raw.trim()
  if (!s) return ''
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
  } catch {
    return ''
  }
}

export async function removePdf(path: string | null) {
  if (path) await supabase.storage.from(BUCKET).remove([path])
}

/** Opens a private PDF in a new tab through a short-lived link. */
export async function openPdf(path: string) {
  // Open the tab first so phone browsers don't block it as a pop-up.
  const tab = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 10)
  if (error || !data) {
    tab?.close()
    alert('Could not open the PDF. Please try again.')
    return
  }
  if (tab) tab.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}
