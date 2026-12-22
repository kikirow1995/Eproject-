// Pages of a PDF as pictures, so that a drawing sent by an architect can be
// put under a plan. What reads them is big, and most people never need it: it
// is only fetched when a PDF is chosen. All of it comes with the app, so it
// works with no connection.

import type { Picture } from './pictures'

export interface Pdf {
  pages: number
  /** One page as a picture, with its longer side this many dots. */
  page(n: number, side: number): Promise<Picture>
  close(): void
}

/** Some drawings are scans packed in ways the browser cannot open by itself. Each of these is fetched only for one of those. */
const UNPACK: Record<string, () => Promise<{ default: string }>> = {
  'jbig2.wasm': () => import('pdfjs-dist/wasm/jbig2.wasm?url&inline'),
  'openjpeg.wasm': () => import('pdfjs-dist/wasm/openjpeg.wasm?url&inline'),
}

/** Hands over the parts that are asked for by name; there is nowhere else they are ever looked for. */
class Parts {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const part = UNPACK[filename]
    if (!part) throw new Error(`Not included: ${filename}`)
    const { default: url } = await part()
    return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  }
}

/** Not every place the app is put knows that a file ending in .mjs is a script, and one that is not called a script will not be run: it is handed over as one. */
async function asScript(url: string): Promise<string> {
  try {
    const got = await fetch(url)
    if (!got.ok || /javascript/.test(got.headers.get('content-type') ?? '')) return url
    return URL.createObjectURL(new Blob([await got.text()], { type: 'text/javascript' }))
  } catch {
    return url
  }
}

/** Whether there is nothing on a page: an empty one, or one made in a way that cannot be read. */
function blank(from: HTMLCanvasElement): boolean {
  const small = document.createElement('canvas')
  small.width = small.height = 256
  const g = small.getContext('2d')
  if (!g) return false
  g.imageSmoothingQuality = 'high'
  g.drawImage(from, 0, 0, 256, 256)
  return g.getImageData(0, 0, 256, 256).data.every((n) => n > 248)
}

export const isPdf = (file: File): boolean => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)

export async function openPdf(file: Blob): Promise<Pdf> {
  const [lib, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
  // Read beside the page, in a worker. Where one is not allowed — some frames — the same file is read in the page itself.
  lib.GlobalWorkerOptions.workerSrc = await asScript(new URL(worker.default, document.baseURI).href)
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    BinaryDataFactory: Parts,
    useWorkerFetch: false,
    useSystemFonts: true,
    disableWorkerRendering: true,
    verbosity: 0,
  } as Parameters<typeof lib.getDocument>[0])
  const doc = await task.promise.catch((e: { name?: string }) => {
    void task.destroy()
    throw new Error(e?.name === 'PasswordException' ? 'That PDF has a password on it. Save a copy without one, or take a picture of the page.' : 'That PDF could not be read. Try a picture of the page instead.')
  })
  return {
    pages: doc.numPages,
    async page(n, side) {
      const page = await doc.getPage(n)
      const one = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: side / Math.max(one.width, one.height) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(viewport.width))
      canvas.height = Math.max(1, Math.round(viewport.height))
      try {
        await page.render({ canvas, viewport, background: '#fff' }).promise
        if (blank(canvas)) throw new Error('That page came out blank. Try a picture of it instead.')
        return { data: canvas.toDataURL('image/jpeg', 0.82), w: canvas.width, h: canvas.height }
      } finally {
        page.cleanup()
        // phones are slow to give the memory of a canvas back unless it is emptied
        canvas.width = canvas.height = 0
      }
    },
    close: () => void task.destroy(),
  }
}
