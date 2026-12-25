// The title block in the corner of every drawing: whose it is, where the work is, what is drawn, and how it is numbered.

import type { jsPDF } from 'jspdf'
import { INK, LINE, MUTED, clip, type Img, type RGB } from './kit'

export interface BlockFacts {
  /** Who the drawing is from. */
  name: string
  phone: string
  logo: Img | null
  /** Each with what it is called: the client, the address. One with nothing in it is left out. */
  who: [string, string][]
  title: string
  /** What sort of drawing it is. */
  what: string
  /** Along the bottom, a row at a time, three to a row. */
  cells: [string, string][][]
}

type Font = (size: number, bold?: boolean, colour?: RGB) => void
const M = 4
/** How the width is shared between the three of a row. */
const SHARES = [0.4, 0.3, 0.3]
const ROW = 9
const flat = (x: string) => x.trim().replace(/\s*\n\s*/g, ', ')

/** Words in a width: a little smaller where they need it, and only then cut short. */
export function fitted(doc: jsPDF, { font, T }: { font: Font; T: (v: unknown) => string }, words: string, x: number, y: number, w: number, size: number, bold = false, colour: RGB = INK) {
  font(size, bold, colour)
  const wide = doc.getTextWidth(T(words))
  // a hair less than would just fit, or it is taken to be too long after all
  if (wide > w) font(Math.max(size * 0.76, (size * w * 0.99) / wide), bold, colour)
  doc.text(clip(doc, T(words), w, T('…')), x, y)
}

/** The block for a drawing, so wide: how high it comes out, and how to put it on the page. Every sheet of a job has one the same height. */
export function titleBlock(doc: jsPDF, by: { font: Font; T: (v: unknown) => string }, f: BlockFacts, w: number): { h: number; draw: (x: number, y: number) => void } {
  const { font, T } = by
  const inside = w - 2 * M
  const parts: { h: number; draw: (x: number, y: number) => void }[] = []

  const k = f.logo ? Math.min(26 / f.logo.w, 11 / f.logo.h) : 0
  if (f.logo || f.name.trim()) {
    const [lw, lh] = f.logo ? [f.logo.w * k, f.logo.h * k] : [0, 0]
    const left = lw ? lw + 3 : 0
    font(8.4, true)
    const lines = (doc.splitTextToSize(T(f.name.trim()), inside - left) as string[]).filter(Boolean).slice(0, 2)
    const tall = lines.length * 3.7 + (f.phone ? 3.4 : 0)
    const h = Math.max(lh, tall)
    parts.push({
      h: h + 5,
      draw: (x, y) => {
        if (f.logo) doc.addImage(f.logo.data, f.logo.type, x + M, y + 2.5 + (h - lh) / 2, lw, lh, 'logo', 'FAST')
        let ty = y + 2.5 + (h - tall) / 2 + 2.9
        for (const ln of lines) {
          fitted(doc, by, ln, x + M + left, ty, inside - left, 8.4, true)
          ty += 3.7
        }
        if (f.phone) fitted(doc, by, f.phone, x + M + left, ty - 0.2, inside - left, 6.6, false, MUTED)
      },
    })
  }

  const who = f.who.flatMap(([head, words]) => {
    font(7.2)
    const lines = flat(words) ? (doc.splitTextToSize(T(flat(words)), inside - 11) as string[]).slice(0, 3) : []
    return lines.map((ln, i) => ({ head: i ? '' : head, ln }))
  })
  if (who.length)
    parts.push({
      h: who.length * 3.5 + 3.4,
      draw: (x, y) =>
        who.forEach(({ head, ln }, i) => {
          const at = y + 4.4 + i * 3.5
          font(5.8, false, MUTED)
          doc.text(T(head), x + M, at)
          fitted(doc, by, ln, x + M + 11, at, inside - 11, 7.2)
        }),
    })

  parts.push({
    h: 11,
    draw: (x, y) => {
      fitted(doc, by, f.title, x + M, y + 5, inside, 9.4, true)
      fitted(doc, by, f.what, x + M, y + 8.7, inside, 6.8, false, MUTED)
    },
  })

  for (const row of f.cells)
    parts.push({
      h: ROW,
      draw: (x, y) => {
        let cx = x
        row.forEach(([head, words], i) => {
          const cw = w * SHARES[i]
          if (i) doc.line(cx, y, cx, y + ROW)
          const pad = i ? 2.2 : M
          fitted(doc, by, head, cx + pad, y + 3.2, cw - pad - 1, 5.6, false, MUTED)
          fitted(doc, by, words, cx + pad, y + 6.9, cw - pad - 1, 7.4, true)
          cx += cw
        })
      },
    })

  return {
    h: parts.reduce((a, x) => a + x.h, 0),
    draw: (x, y) => {
      for (const [i, part] of parts.entries()) {
        doc.setDrawColor(...LINE)
        doc.setLineWidth(0.2)
        if (i) doc.line(x, y, x + w, y)
        part.draw(x, y)
        y += part.h
      }
    },
  }
}
