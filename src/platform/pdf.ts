// Pages of a PDF as pictures, so that a drawing sent by an architect can be
// put under a plan. What reads them is big, and most people never need it: it
// is only fetched when a PDF is chosen. All of it comes with the app, so it
// works with no connection.

import type { Picture } from './pictures'

/** A few words on a page, and where: across and down from the top left, in points. */
export interface Bit {
  s: string
  x: number
  y: number
  w: number
  h: number
}

export interface Pdf {
  pages: number
  /** One page as a picture, with its longer side this many dots. */
  page(n: number, side: number): Promise<Picture>
  /** A part of a page, in points from its top left, cut down to what is on it. Undefined: nothing is. */
  part(n: number, box: { x: number; y: number; w: number; h: number }): Promise<Picture | undefined>
  /** The same PDF with some of its pages, from 1, changed for the pages of another, in order. */
  swap(at: readonly number[], from: Blob): Promise<Blob>
  /** The words on one page, and where each stands, with whatever has been typed into its boxes. None on a scan. */
  words(n: number): Promise<Bit[]>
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
/** Whether it is one, going by what is in it: a phone does not always say what a file from another app is, nor keep the end of its name. Some have a few other words in front. */
export const holdsPdf = async (file: Blob): Promise<boolean> => /%PDF-\d/.test(await file.slice(0, 1024).text().catch(() => ''))

/** One that cannot be opened here. It may still open somewhere else, with its password or in another reader. */
export class Shut extends Error {
  constructor(readonly password: boolean) {
    super(password ? 'That PDF has a password on it. Save a copy without one, or take a picture of the page.' : 'That PDF could not be read. Try a picture of the page instead.')
  }
}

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
    throw new Shut(e?.name === 'PasswordException')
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
    async part(n, box) {
      const page = await doc.getPage(n)
      const scale = 4
      const viewport = page.getViewport({ scale, offsetX: -box.x * scale, offsetY: -box.y * scale })
      const canvas = document.createElement('canvas')
      const [w, h] = [(canvas.width = Math.max(1, Math.round(box.w * scale))), (canvas.height = Math.max(1, Math.round(box.h * scale)))]
      const out = document.createElement('canvas')
      try {
        await page.render({ canvas, viewport, background: '#fff' }).promise
        const d = canvas.getContext('2d')!.getImageData(0, 0, w, h).data
        let [l, t, r, b] = [w, h, -1, -1]
        for (let i = 0; i < d.length; i += 4)
          if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) {
            const [x, y] = [(i / 4) % w, Math.floor(i / 4 / w)]
            if (x < l) l = x
            if (x > r) r = x
            if (y < t) t = y
            if (y > b) b = y
          }
        if (r < 0) return undefined
        out.width = r - l + 1
        out.height = b - t + 1
        out.getContext('2d')!.drawImage(canvas, -l, -t)
        return { data: out.toDataURL('image/png'), w: out.width, h: out.height }
      } finally {
        page.cleanup()
        canvas.width = canvas.height = out.width = out.height = 0
      }
    },
    async swap(at, from) {
      const less = at.map((n) => n - 1)
      const made = await doc.extractPages([{ document: null, excludePages: less, pageIndices: Array.from({ length: doc.numPages }, (_, i) => i).filter((i) => !less.includes(i)) }, { document: new Uint8Array(await from.arrayBuffer()), pageIndices: less }])
      return new Blob([made as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
    },
    async words(n) {
      const page = await doc.getPage(n)
      const view = page.getViewport({ scale: 1 })
      const out: Bit[] = []
      for (const it of (await page.getTextContent()).items) {
        if (!('str' in it) || !it.str.trim()) continue
        const h = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10
        const [x, y] = view.convertToViewportPoint(it.transform[4], it.transform[5])
        // where the letters start is where they stand: the top is a little above
        out.push({ s: it.str, x, y: y - h * 0.8, w: it.width, h })
      }
      // a form filled in on a computer keeps what was typed apart from the page
      for (const a of (await page.getAnnotations().catch(() => [])) as { fieldValue?: unknown; rect?: number[]; checkBox?: boolean; radioButton?: boolean }[]) {
        const v = Array.isArray(a.fieldValue) ? a.fieldValue.join(', ') : a.fieldValue
        if (typeof v !== 'string' || !v.trim() || !a.rect || a.checkBox || a.radioButton) continue
        const [x1, y1] = view.convertToViewportPoint(a.rect[0], a.rect[1])
        const [x2, y2] = view.convertToViewportPoint(a.rect[2], a.rect[3])
        const [top, tall] = [Math.min(y1, y2), Math.abs(y2 - y1)]
        const lines = v.split(/\r\n?|\n/)
        const h = Math.min(11, (tall / lines.length) * 0.75)
        lines.forEach((s, i) => s.trim() && out.push({ s, x: Math.min(x1, x2), y: top + (lines.length > 1 ? 2 + i * h * 1.2 : (tall - h) / 2), w: Math.min(Math.abs(x2 - x1), s.length * h * 0.5), h }))
      }
      page.cleanup()
      return out
    },
    close: () => void task.destroy(),
  }
}
