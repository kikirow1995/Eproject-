// Pages of a PDF as pictures, so that a drawing sent by an architect can be
// put under a plan. What reads them is big, and most people never need it: it
// is only fetched when a PDF is chosen. All of it comes with the app, so it
// works with no connection, but for what opens two kinds of scan (UNPACK).

import type { Picture } from './pictures'

/** A few words on a page, and where: across and down from the top left, in points. */
export interface Bit {
  s: string
  x: number
  y: number
  w: number
  h: number
}

/** What is on a page the way it was put there, rather than as lines to be read: each piece of writing by itself, and what it stands in. All in points from the top left. */
export interface Drawn {
  w: number
  h: number
  /** `y` is the line it stands on. `tick`, `cross`: one of those, which the PDF itself may have down as a letter or a figure. `up`: it stands on end. */
  words: { s: string; x: number; y: number; w: number; size: number; tick?: true; cross?: true; up?: true }[]
  /** The boxes filled with a colour. `line`: it has an edge as well, in the colour `edge`. */
  boxes: { x: number; y: number; w: number; h: number; fill: string; line: boolean; edge?: string }[]
  /** The lines ruled by themselves, as those of a table are. */
  lines: { x: number; y: number; w: number; h: number; ink: string }[]
  /** The pictures on it, each in its own shape and as big as it was put in, whatever has been done to it to fit. */
  pics: { x: number; y: number; w: number; h: number; get: () => Promise<Picture | undefined> }[]
}

export interface Pdf {
  pages: number
  /** One page as a picture, with its longer side this many dots. */
  page(n: number, side: number): Promise<Picture>
  /** How big a page is, in points. */
  size(n: number): Promise<{ w: number; h: number }>
  /** A part of a page, in points from its top left, cut down to what is on it. Undefined: nothing is. */
  part(n: number, box: { x: number; y: number; w: number; h: number }): Promise<Picture | undefined>
  /** The same PDF with some of its pages, from 1, changed for the pages of another, in order. */
  swap(at: readonly number[], from: Blob): Promise<Blob>
  /** The same PDF with the pages of others after its own. */
  join(others: readonly Blob[]): Promise<Blob>
  /** The words on one page, and where each stands, with whatever has been typed into its boxes. None on a scan. */
  words(n: number): Promise<Bit[]>
  drawn(n: number): Promise<Drawn>
  close(): void
}

/**
 * Some drawings are scans packed in ways the browser cannot open by itself. What opens those is big, and few people ever have one: it is
 * the only part of reading a PDF that does not come with the app (globIgnores in vite.config.ts). `packed`: what a PDF calls each way.
 */
const UNPACK: Record<string, { packed: string[]; load: () => Promise<{ default: string }> }> = {
  'jbig2.wasm': { packed: ['JBIG2Decode', 'CCITTFaxDecode'], load: () => import('pdfjs-dist/wasm/jbig2.wasm?url&inline') },
  'openjpeg.wasm': { packed: ['JPXDecode'], load: () => import('pdfjs-dist/wasm/openjpeg.wasm?url&inline') },
}

/** Which of those a PDF will ask for. How a picture is packed is written in plain letters beside it, however the rest of the file is squeezed. */
export function needed(all: Uint8Array): string[] {
  const at = (i: number, word: string) => [...word].every((c, k) => all[i + k] === c.charCodeAt(0))
  const found = new Set<string>()
  // a name starts with a stroke, and there are few enough of those to stop at each
  for (let i = all.indexOf(47); i >= 0; i = all.indexOf(47, i + 1))
    if (all[i + 1] === 74 || all[i + 1] === 67) for (const [part, { packed }] of Object.entries(UNPACK)) if (packed.some((word) => at(i + 1, word))) found.add(part)
  return [...found]
}

/** Hands over the parts that are asked for by name; there is nowhere else they are ever looked for. `missed`: one of them could not be had. */
const partsFrom = (missed: () => void) =>
  class {
    async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
      const part = UNPACK[filename]
      if (!part) throw new Error(`Not included: ${filename}`)
      const { default: url } = await part.load().catch((e: unknown) => {
        missed()
        throw e
      })
      return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
    }
  }

let ready = false
/** Somebody who opens one PDF opens others: once one is open and there is nothing else to do, all of it is put on the device, where public/older.js keeps it for when there is no signal. */
async function getReady() {
  if (ready || !('serviceWorker' in navigator)) return
  ready = true
  // where nothing keeps it there is no use in it: this is never settled there
  await navigator.serviceWorker.ready
  await new Promise<void>((done) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => done(), { timeout: 8000 }) : setTimeout(done, 3000)))
  await Promise.all(Object.values(UNPACK).map((x) => x.load())).catch(() => void (ready = false))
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

type Way = [number, number, number, number, number, number]
const START: Way = [1, 0, 0, 1, 0, 0]
/** One way of moving and stretching inside another. */
const within = (a: Way, b: Way): Way => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]
const [TICKS, CROSSES] = [/[\u2713\u2714\u221a]/, /[\u2715-\u2718]/]

/** A picture as a PDF hands it over: ready to be drawn, or as its dots in one of three ways. */
interface Dots {
  width: number
  height: number
  bitmap?: CanvasImageSource
  data?: Uint8Array | Uint8ClampedArray
  kind?: number
}
function pictureOf(o: Dots | undefined): Picture | undefined {
  if (!o?.width || !o.height || (!o.bitmap && !o.data)) return undefined
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [o.width, o.height]
  const g = canvas.getContext('2d')
  if (!g) return undefined
  try {
    if (o.bitmap) g.drawImage(o.bitmap, 0, 0)
    else {
      const [from, all, dots] = [o.data!, o.width * o.height, g.createImageData(o.width, o.height)]
      const wide = (o.width + 7) >> 3
      for (let i = 0; i < all; i++) {
        const to = i * 4
        if (o.kind === 1) dots.data[to] = dots.data[to + 1] = dots.data[to + 2] = from[Math.floor(i / o.width) * wide + ((i % o.width) >> 3)] & (128 >> (i % o.width & 7)) ? 255 : 0
        else {
          const at = i * (o.kind === 3 ? 4 : 3)
          for (let k = 0; k < 3; k++) dots.data[to + k] = from[at + k]
        }
        dots.data[to + 3] = o.kind === 3 ? from[i * 4 + 3] : 255
      }
      g.putImageData(dots, 0, 0)
    }
    // writing is small as a PNG, and a photo is not
    const big = o.width * o.height > 250_000
    return { data: big ? canvas.toDataURL('image/jpeg', 0.86) : canvas.toDataURL('image/png'), w: o.width, h: o.height }
  } finally {
    canvas.width = canvas.height = 0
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

export { holdsPdf, isPdf } from './isPdf'

/** A scan that needs a part of the app which is not on this device yet, and there is no signal to fetch it with. */
export class NeedsSignal extends Error {
  readonly signal = true
  constructor() {
    super('This is a kind of scan that needs a signal the first time one is opened here. After that they open anywhere.')
  }
}

/** One that cannot be opened here. It may still open somewhere else, with its password or in another reader. */
export class Shut extends Error {
  constructor(readonly password: boolean) {
    super(password ? 'That PDF has a password on it. Save a copy without one, or take a picture of the page.' : 'That PDF could not be read. Try a picture of the page instead.')
  }
}

type Lib = typeof import('pdfjs-dist/legacy/build/pdf.mjs')
/** What reads them, beside the page. Starting it takes longer than reading most of them does, so one is kept for all that are read soon after one another. */
let reader: { it: Promise<InstanceType<Lib['PDFWorker']>>; open: number; stop?: ReturnType<typeof setTimeout> } | undefined
function borrow(lib: Lib) {
  // Where one beside the page is not allowed, as in some frames, the same file is read in the page itself.
  const mine = (reader ??= {
    it: import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url').then(async (at) => {
      lib.GlobalWorkerOptions.workerSrc = await asScript(new URL(at.default, document.baseURI).href)
      return new lib.PDFWorker({ verbosity: 0 })
    }),
    open: 0,
  })
  mine.open++
  clearTimeout(mine.stop)
  const stop = () => {
    if (reader === mine) reader = undefined
    void mine.it.then((x) => x.destroy(), () => {})
  }
  let given = false
  return {
    it: mine.it,
    /** Done with it. `spoilt`: it may be in no state to read another, so the next has one of its own. */
    back(spoilt?: boolean) {
      if (given) return
      given = true
      mine.open--
      if (spoilt && reader === mine) reader = undefined
      if (mine.open) return
      if (reader === mine) mine.stop = setTimeout(stop, 20_000)
      else stop()
    },
    /** It could not have a part of the app that it asked for, and does not ask again while anything is open in it: whatever is opened next has one of its own. */
    spoil() {
      if (reader === mine) reader = undefined
    },
  }
}

export async function openPdf(file: Blob): Promise<Pdf> {
  const data = new Uint8Array(await file.arrayBuffer())
  let short = false
  // all that it will ask for is here before any of it is opened: otherwise a page would come out with a hole where a picture is, and nobody would be told
  await Promise.all(needed(data).map((x) => UNPACK[x].load())).catch(() => {
    throw new NeedsSignal()
  })
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const lent = borrow(lib)
  const worker = await lent.it.catch((e: unknown) => {
    lent.back(true)
    throw e
  })
  const task = lib.getDocument({
    data,
    worker,
    BinaryDataFactory: partsFrom(() => {
      short = true
      lent.spoil()
    }),
    useWorkerFetch: false,
    useSystemFonts: true,
    disableWorkerRendering: true,
    verbosity: 0,
  } as Parameters<typeof lib.getDocument>[0])
  const doc = await task.promise.catch(async (e: { name?: string }) => {
    await task.destroy().catch(() => {})
    lent.back(e?.name !== 'PasswordException')
    throw new Shut(e?.name === 'PasswordException')
  })
  void getReady()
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
        // one that was packed out of sight of `needed`. It is asked for once, so every page after it may have a hole in it as well
        if (short) throw new NeedsSignal()
        if (blank(canvas)) throw new Error('That page came out blank. Try a picture of it instead.')
        return { data: canvas.toDataURL('image/jpeg', 0.82), w: canvas.width, h: canvas.height }
      } finally {
        page.cleanup()
        // phones are slow to give the memory of a canvas back unless it is emptied
        canvas.width = canvas.height = 0
      }
    },
    async size(n) {
      const { width, height } = (await doc.getPage(n)).getViewport({ scale: 1 })
      return { w: width, h: height }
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
        if (short) throw new NeedsSignal()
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
    async join(others) {
      const more = await Promise.all(others.map(async (x) => ({ document: new Uint8Array(await x.arrayBuffer()) })))
      const made = await doc.extractPages([{ document: null }, ...more])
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
    async drawn(n) {
      const page = await doc.getPage(n)
      const view = page.getViewport({ scale: 1 })
      const { fnArray, argsArray } = await page.getOperatorList()
      const O = lib.OPS
      const out: Drawn = { w: view.width, h: view.height, words: [], boxes: [], lines: [], pics: [] }
      const base = view.transform as Way
      let now: { at: Way; fill: string; ink: string } = { at: base, fill: '#000000', ink: '#000000' }
      const kept: (typeof now)[] = []
      let [text, line, lead, size] = [START, START, 0, 10]
      const move = (x: number, y: number) => void (text = line = within(line, [1, 0, 0, 1, x, y]))
      const boxAt = ([a, b, c, d]: ArrayLike<number> & Iterable<number>) => {
        const at = (x: number, y: number) => [now.at[0] * x + now.at[2] * y + now.at[4], now.at[1] * x + now.at[3] * y + now.at[5]]
        const [[x1, y1], [x2, y2]] = [at(a, b), at(c, d)]
        return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }
      }
      const filled = new Set<number>([O.fill, O.eoFill, O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke])
      const lined = new Set<number>([O.fillStroke, O.eoFillStroke, O.closeFillStroke, O.closeEOFillStroke])
      for (const [i, fn] of fnArray.entries()) {
        const a = argsArray[i] ?? []
        if (fn === O.save) kept.push({ ...now })
        else if (fn === O.restore) now = kept.pop() ?? now
        else if (fn === O.transform) now.at = within(now.at, a)
        // a page that has been through another program can have what is on it kept inside it, moved or made smaller
        else if (fn === O.paintFormXObjectBegin) {
          kept.push({ ...now })
          if (a[0]) now.at = within(now.at, [...a[0]] as Way)
        } else if (fn === O.paintFormXObjectEnd) now = kept.pop() ?? now
        else if (fn === O.setFillRGBColor) now.fill = String(a[0])
        else if (fn === O.setStrokeRGBColor) now.ink = String(a[0])
        else if (fn === O.beginText) text = line = START
        else if (fn === O.setLeading) lead = -a[0]
        else if (fn === O.moveText) move(a[0], a[1])
        else if (fn === O.setLeadingMoveText) {
          lead = a[1]
          move(a[0], a[1])
        } else if (fn === O.nextLine) move(0, lead)
        else if (fn === O.setTextMatrix) text = line = [...(typeof a[0] === 'number' ? a : a[0])] as Way
        else if (fn === O.setFont) size = a[1]
        else if (fn === O.showText) {
          let [s, w, tick, cross] = ['', 0, false, false]
          const written = () => {
            const at = within(now.at, text)
            const k = Math.hypot(at[0], at[1])
            if (s.trim()) out.words.push({ s: cross ? '✗' : s, x: at[4], y: at[5], w: w * k, size: size * k, ...(tick ? { tick } : {}), ...(cross ? { cross } : {}), ...(Math.abs(at[1]) > 0.01 ? { up: true } : {}) })
            text = within(text, [1, 0, 0, 1, w, 0])
            ;[s, w, tick, cross] = ['', 0, false, false]
          }
          for (const g of a[0])
            if (typeof g === 'number') {
              // some programs write what is in two boxes beside each other as one, with a gap in it
              if (g < -600) written()
              w -= (g / 1000) * size
              if (g < -600) text = within(text, [1, 0, 0, 1, w, 0])
              if (g < -600) w = 0
            } else if (g) {
              s += g.unicode
              w += (g.width / 1000) * size
              const looks = `${g.fontChar ?? ''}${g.unicode}`
              tick ||= TICKS.test(looks)
              cross ||= CROSSES.test(looks)
            }
          written()
        } else if (fn === O.constructPath && a[2] && filled.has(a[0])) out.boxes.push({ ...boxAt(a[2]), fill: now.fill, line: lined.has(a[0]), ...(lined.has(a[0]) ? { edge: now.ink } : {}) })
        else if (fn === O.constructPath && a[2] && (a[0] === O.stroke || a[0] === O.closeStroke)) out.lines.push({ ...boxAt(a[2]), ink: now.ink })
        else if (fn === O.paintImageXObject || fn === O.paintInlineImageXObject) {
          const id: unknown = a[0]
          // one that is on several pages is kept with the whole of it, not with the page
          const held = () => (typeof id !== 'string' ? Promise.resolve(id) : new Promise((done) => (id.startsWith('g_') ? page.commonObjs : page.objs).get(id, done))) as Promise<Dots | undefined>
          out.pics.push({ ...boxAt([0, 0, 1, 1]), get: async () => pictureOf(await held()) })
        }
      }
      return out
    },
    close() {
      // one that does not answer is stuck on what is in it, and the next is not kept waiting for it
      const late = setTimeout(() => lent.back(true), 3000)
      void task.destroy().then(() => lent.back(), () => lent.back(true)).finally(() => clearTimeout(late))
    },
  }
}
