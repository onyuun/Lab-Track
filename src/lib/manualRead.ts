// Reads a PDF's text in the browser. Nothing is uploaded: the file stays on the teacher's device.
// Pages that are only a picture (a scanned manual) are read with OCR (Tesseract, open source).

import type { PDFPageProxy } from 'pdfjs-dist'

export type ReadProgress = { page: number; pages: number; ocr: boolean }

const OCR_MIN_CHARS = 40 // a page with less real text than this is treated as a scan

export async function readPdfPages(data: ArrayBuffer, onProgress?: (p: ReadProgress) => void): Promise<{ pages: string[]; ocrPages: number }> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise
  const pages: string[] = []
  let ocr: Awaited<ReturnType<typeof makeOcr>> | null = null
  let ocrPages = 0
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      // Rebuild lines from the text pieces' positions.
      let text = ''
      let line = ''
      let lastY: number | null = null
      for (const it of content.items) {
        if (!('str' in it)) continue
        const y = Math.round(it.transform[5])
        if (lastY !== null && Math.abs(y - lastY) > 2) {
          text += line + '\n'
          line = ''
        }
        line += it.str
        lastY = y
      }
      text += line
      if (text.replace(/\s/g, '').length < OCR_MIN_CHARS) {
        onProgress?.({ page: n, pages: doc.numPages, ocr: true })
        ocr ??= await makeOcr()
        text = await ocr.read(page)
        ocrPages++
      } else onProgress?.({ page: n, pages: doc.numPages, ocr: false })
      pages.push(text)
    }
  } finally {
    await ocr?.done()
    await doc.loadingTask.destroy()
  }
  return { pages, ocrPages }
}

async function makeOcr() {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('eng') // downloads the English model once (cached by the browser)
  return {
    async read(page: PDFPageProxy) {
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
      const { data } = await worker.recognize(canvas)
      return data.text
    },
    done: () => worker.terminate(),
  }
}
