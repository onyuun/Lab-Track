import { supabase } from './supabase'

const BUCKET = 'lab-manuals'
export const MAX_PDF_MB = 10

/** Uploads a PDF under the class's folder and returns its storage path. */
export async function uploadPdf(classId: string, file: File, label: string): Promise<string> {
  if (file.type !== 'application/pdf') throw new Error('Please choose a PDF file.')
  if (file.size > MAX_PDF_MB * 1024 * 1024) throw new Error(`The PDF is larger than ${MAX_PDF_MB} MB.`)
  const path = `${classId}/${label}-${Date.now()}.pdf`
  // Each upload gets a new name, so browsers may keep it cached for a long time.
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'application/pdf', cacheControl: '31536000' })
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
  if (!path) return
  localStorage.removeItem(cacheKey(path))
  await supabase.storage.from(BUCKET).remove([path])
}

// Signed links are reused for the day, so opening the same manual again comes from the browser's cache
// instead of downloading the whole PDF each time.
const LINK_HOURS = 24
const cacheKey = (path: string) => `labtrack-pdf:${path}`

async function signedLink(path: string): Promise<string | null> {
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey(path)) ?? 'null') as { url: string; until: number } | null
    if (saved && saved.until > Date.now()) return saved.url
  } catch {
    /* ignore a broken cache entry */
  }
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, LINK_HOURS * 3600)
  if (error || !data) return null
  // Stop using it an hour before it expires.
  localStorage.setItem(cacheKey(path), JSON.stringify({ url: data.signedUrl, until: Date.now() + (LINK_HOURS - 1) * 3600e3 }))
  return data.signedUrl
}

/** Gets the link ready ahead of a tap, so opening is quicker. */
export function prepareManual(path: string | null | undefined) {
  if (path) void signedLink(path)
}

/** Opens a private PDF in a new tab. */
export async function openPdf(path: string) {
  // Open the tab first so phone browsers don't block it as a pop-up.
  const tab = window.open('', '_blank')
  if (tab) {
    tab.document.title = 'Opening lab manual…'
    tab.document.body.innerHTML =
      '<p style="font:16px system-ui,sans-serif;color:#475569;text-align:center;margin-top:30vh">Opening the lab manual…</p>'
  }
  const url = await signedLink(path)
  if (!url) {
    tab?.close()
    alert('Could not open the PDF. Please try again.')
    return
  }
  if (tab) tab.location.href = url
  else window.location.href = url
}
