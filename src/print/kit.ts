// What every PDF the app makes is built from: its typeface, its colours, and pictures got ready to go in.

import boldUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Bold.ttf?url'
import regularUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed.ttf?url'
import type { jsPDF } from 'jspdf'
import { addressLines } from '../model/address'
import type { Settings } from '../model/types'

export type RGB = [number, number, number]
export const INK: RGB = [22, 27, 34]
export const MUTED: RGB = [95, 105, 118]
export const LINE: RGB = [196, 202, 210]
export const BAR: RGB = [233, 236, 241]
export const ACCENT: RGB = [217, 138, 0]
export const RED: RGB = [190, 30, 30]
export const AMBER: RGB = [168, 100, 0]
export const GREEN: RGB = [18, 120, 62]

async function b64(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`font ${res.status}`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

let fonts: Promise<{ regular: string; bold: string } | null> | undefined
const loadFonts = () =>
  (fonts ??= Promise.all([b64(regularUrl), b64(boldUrl)])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch(() => {
      fonts = undefined
      return null
    }))

/** Without the embedded font only Latin-1 prints, so spell the symbols out. */
const ascii = (s: string) =>
  s
    .replace(/✓/g, 'OK')
    .replace(/✗/g, 'X')
    .replace(/Ω/g, 'ohm')
    .replace(/Δ/g, 'd')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[−–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[^\x00-\xff]/g, '')

const plain = (v: unknown): string => (v === undefined || v === null ? '' : String(v))

/** Put the app's own typeface into a document; falls back to the built-in one, with symbols spelled out. */
export async function appFont(doc: jsPDF): Promise<{ font: string; T: (v: unknown) => string }> {
  const f = await loadFonts()
  if (f) {
    try {
      doc.addFileToVFS('EpSans.ttf', f.regular)
      doc.addFont('EpSans.ttf', 'EpSans', 'normal')
      doc.addFileToVFS('EpSans-Bold.ttf', f.bold)
      doc.addFont('EpSans-Bold.ttf', 'EpSans', 'bold')
      return { font: 'EpSans', T: plain }
    } catch {
      /* fall through */
    }
  }
  return { font: 'helvetica', T: (v) => ascii(plain(v)) }
}

export interface Img {
  data: string
  w: number
  h: number
  type: 'PNG' | 'JPEG'
}

/** A picture ready to go into a PDF. A photograph stays a JPEG: as anything else it would be many times the size. */
export function loadImage(src: string | undefined): Promise<Img | null> {
  if (!src || !src.startsWith('data:image')) return Promise.resolve(null)
  return new Promise((res) => {
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      if (!w || !h) return res(null)
      if (src.startsWith('data:image/jpeg')) return res({ data: src, w, h, type: 'JPEG' })
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')
      if (!ctx) return res(null)
      ctx.drawImage(img, 0, 0)
      res({ data: c.toDataURL('image/png'), w, h, type: 'PNG' })
    }
    img.onerror = () => res(null)
    img.src = src
  })
}

/** Set the type for what is written next. */
export const penFor =
  (doc: jsPDF, font: string) =>
  (size: number, bold = false, colour: RGB = INK) => {
    doc.setFont(font, bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(...colour)
  }

/** Cut a line short, with a mark to say so, where it would run into what is printed beside it, or off the page. */
export function clip(doc: jsPDF, text: string, width: number, dots = '…'): string {
  if (doc.getTextWidth(text) <= width) return text
  let t = text
  while (t.length > 1 && doc.getTextWidth(t + dots) > width) t = t.slice(0, -1)
  return t.trimEnd() + dots
}

/** An address in as few lines as it takes, broken after a comma where it can be: a postcode is never left half on one line and half on the next. */
export function folded(doc: jsPDF, words: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const part of words.split(/,\s+/)) {
    const on = line ? `${line}, ${part}` : part
    if (doc.getTextWidth(`${on},`) <= width) {
      line = on
      continue
    }
    if (line) out.push(`${line},`)
    // one too long for a line of its own is broken where it can be, with room left for the comma after it
    const bits = doc.splitTextToSize(part || ' ', Math.max(4, width - doc.getTextWidth(','))) as string[]
    out.push(...bits.slice(0, -1))
    line = bits[bits.length - 1]
  }
  return line ? [...out, line] : out
}

/** The head of a page that goes to a customer: whose it is on the left, what it is on the right. Gives back how far down it came. */
export async function letterhead(
  doc: jsPDF,
  { font, T }: { font: ReturnType<typeof penFor>; T: (v: unknown) => string },
  co: Settings['company'],
  o: { M: number; y: number; title: string; facts: string[]; extra?: string },
): Promise<number> {
  const { M, y } = o
  const W = doc.internal.pageSize.getWidth()
  font(21, true)
  const wide = Math.max(58, doc.getTextWidth(T(o.title)))
  doc.text(T(o.title), W - M, y + 7, { align: 'right' })
  font(9, false, MUTED)
  o.facts.forEach((x, i) => doc.text(T(x), W - M, y + 12.6 + i * 4.3, { align: 'right' }))

  const logo = await loadImage(co.logo)
  let left = M
  let foot = y
  if (logo) {
    // one that is taller than it is wide is given the height to be read at
    const k = Math.min(38 / logo.w, (logo.h > logo.w * 0.8 ? 27 : 20) / logo.h)
    doc.addImage(logo.data, logo.type, M, y, logo.w * k, logo.h * k, 'logo', 'FAST')
    left += logo.w * k + 5
    foot = y + logo.h * k + 3
  }
  const room = W - M - wide - 4 - left
  font(12.5, true)
  let ly = y + 4.6
  for (const ln of doc.splitTextToSize(T(co.name || ' '), room) as string[]) {
    doc.text(ln, left, ly)
    ly += 5.2
  }
  ly -= 0.8
  font(8.2, false, MUTED)
  const lines = [addressLines(co.address, co.postcode, co.name).join(', '), [co.phone, co.email].filter(Boolean).join('  ·  '), co.website, o.extra ?? ''].filter(Boolean)
  for (const ln of lines)
    for (const part of folded(doc, T(ln), room)) {
      doc.text(part, left, ly)
      ly += 3.9
    }
  const to = Math.max(y + 12.6 + o.facts.length * 4.3, ly + 1, foot)
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.25)
  doc.line(M, to, W - M, to)
  return to + 5
}

/** A colour as it is, or so much of it on white paper. */
export function rgbOf(colour: string, solid = 1): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(colour.trim())
  if (!m) return INK
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(255 - (255 - c) * solid)) as RGB
}

/** A colour made to read on white paper: the bright ones chosen for a dark screen are brought down. */
export function onPaper(colour: string): RGB {
  let c = rgbOf(colour)
  for (let i = 0; i < 12 && 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 118; i++) c = [c[0] * 0.9, c[1] * 0.9, c[2] * 0.9]
  return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]
}
