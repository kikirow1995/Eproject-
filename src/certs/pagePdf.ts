// The page of a certificate that is being filled, from the top of it to the foot: how far down the writing has got, and the box of
// the part that is being drawn. Every part is in a box of its own, under a bar with its number and what it is called, and there is
// always the same gap between one box and the next. One that goes on over the page is shut at the foot of this one and opened again
// on the next, where it says that it is continued. What is in the boxes is drawn by boxesPdf.ts, linesPdf.ts and schedulePdf.ts.

import type { jsPDF } from 'jspdf'
import { ACCENT, clip, INK, penFor, type Img, type RGB } from '../print/kit'

/** The margin at either side, and how far down the writing begins and ends. On a page that lies on its side the heading is kept low, and what is on it has the rest. */
export const M = 12
export const TOP = 33
export const TOP_WIDE = 23.4
export const FOOT = 13
/** How tall the bar over a part is, and how much is left between one part and the next. */
export const BAR_H = 6.6
export const GAP = 3.4
/** How far in from the side of its box a line of writing begins. */
const INSET = 2.2

export const WHITE: RGB = [255, 255, 255]
/** The bar over a part. */
export const SLATE: RGB = [52, 64, 80]
/** The line round its box and between the groups in it, and the lines within a group. */
export const RULE: RGB = [92, 104, 120]
export const THIN: RGB = [184, 191, 201]
/** The ground that a label is on, and that the name of a group is. */
export const LABEL: RGB = [240, 243, 247]
export const GROUP: RGB = [223, 229, 236]
/** Every other line of a list or a table, for the eye to keep to. */
export const STRIPE: RGB = [246, 248, 250]
/** What a label or a note is written in: softer than what was filled in, and dark enough to be read. */
export const SOFT: RGB = [74, 85, 100]

export const lineH = (size: number): number => size * 0.3528 * 1.22

/** A standard or a regulation with its number after it, and everything in between, and the two halves of a postcode. */
const NUMBERED = /\b(?:(?:BS|EN|IEC|ISO|HD|PD|TS) )+(?=\d)|\b(?:Regulations?|Sections?|Chapters?|Parts?|Appendix) (?=\d)|\b[A-Z]{1,2}\d[A-Z\d]? (?=\d[A-Z]{2}\b)/g
/** Held together so that a line does not end between the two. `parted`: as it is printed, once it is known where each line ends. */
export const held = (v: string): string => v.replace(NUMBERED, (m) => m.replaceAll(' ', '\u00a0'))
export const parted = (v: string): string => v.replaceAll('\u00a0', ' ')

interface Box {
  title: string
  mark: string
  top: number
  /** What is said again under its bar on each page that it goes on to, and how tall that is. */
  again?: Again
}
export interface Again {
  h: number
  draw: () => void
}
interface NoteLook {
  size?: number
  bold?: boolean
  colour?: RGB
  /** How far in from the sides it begins: nothing where it is in no box. */
  inset?: number
  /** How much is left over it and under it. */
  pad?: number
}

export interface Page {
  readonly doc: jsPDF
  /** The name of the letters it is set in. */
  readonly letters: string
  readonly font: ReturnType<typeof penFor>
  readonly T: (v: unknown) => string
  W: () => number
  H: () => number
  /** How wide what is on it may be. */
  full: () => number
  /** How far down this page the next thing goes. */
  y: number
  readonly landscape: boolean
  /** Where the writing begins on a page like this one, and how far down it may go. */
  top: () => number
  bottom: () => number
  /** How much there is for one part on a page of its own, under its bar. */
  room: () => number
  clip: (text: string, width: number) => string
  wrap: (text: string, width: number) => string[]
  /** As that, with no standard parted from its number at the end of a line, where there is room for the whole of its name on one. */
  wrapWell: (text: string, width: number) => string[]
  /** What the next lines are drawn with. */
  pen: (colour: RGB, width: number) => void
  /** A cell, with the ground it is on. */
  cell: (x: number, y: number, w: number, h: number, fill?: RGB) => void
  /** What the cell beside it is for, in the middle of its own. */
  label: (text: string, x: number, y: number, w: number, h: number) => void
  /** As large as goes into this much room, in the middle of it. */
  picture: (img: Img | null, x: number, y: number, w: number, h: number) => void
  /** A heavier line than those between cells, across the page: where one group ends and the next begins. */
  rule: (y: number) => void
  newPage: (landscape?: boolean) => void
  /** Room for this much, over the page where there is no more on this one. */
  ensure: (h: number) => void
  orient: (landscape: boolean) => void
  /** What a part is called, with its number before it. `x` and `w`: where two stand side by side. */
  bar: (title: string, mark: string, x?: number, w?: number, h?: number) => void
  /** Begin a part. `keep`: how much of what comes under its bar has to be on the same page. */
  open: (title: string, mark: string, keep?: number, again?: Again) => void
  /** The part that is open. */
  readonly box: Box | undefined
  /** Somebody else has put the box that is open on another page: shut it at `to` on the one before, and open it again at the top of this. */
  turned: (to: number) => void
  /** That is the end of it. */
  shut: () => void
  /** How tall a note is, and to write it, over as many pages as it takes. */
  noteHeight: (text: string, look?: NoteLook) => number
  note: (text: string, look?: NoteLook) => void
  /** A line across the box that is open, between what was said and what comes next. */
  under: () => void
  /** What a group of lines in a part is called, across the whole of it. */
  band: (text: string, more?: string) => void
}
/** How tall one of those is. */
export const BAND = 5.4

export function pageFor(doc: jsPDF, letters: string, T: (v: unknown) => string): Page {
  const font = penFor(doc, letters)
  const W = () => doc.internal.pageSize.getWidth()
  const H = () => doc.internal.pageSize.getHeight()
  const full = () => W() - 2 * M
  let landscape = false
  let box: Box | undefined

  const wrap = (text: string, width: number): string[] => doc.splitTextToSize(text || ' ', Math.max(4, width)) as string[]
  const pen = (colour: RGB, width: number) => {
    doc.setDrawColor(...colour)
    doc.setLineWidth(width)
  }
  /** The line round as much of the box as there is on this page. */
  const edge = (to: number) => {
    if (!box) return
    pen(RULE, 0.4)
    doc.rect(M, box.top, full(), to - box.top)
  }
  /** The same part again, on another page. */
  const goOn = () => {
    if (!box) return
    box.top = page.y
    page.bar(`${box.title} (continued)`, box.mark)
    box.again?.draw()
  }

  const page: Page = {
    doc,
    letters,
    font,
    T,
    W,
    H,
    full,
    y: TOP,
    get landscape() {
      return landscape
    },
    top: () => (landscape ? TOP_WIDE : TOP),
    bottom: () => H() - FOOT,
    room: () => page.bottom() - page.top() - BAR_H,
    clip: (text, width) => clip(doc, text, width, T('…')),
    wrap,
    wrapWell: (text, width) => {
      const one = held(text)
      return one === text || one.split(/[ \n]/).some((x) => doc.getTextWidth(x) > width) ? wrap(text, width) : wrap(one, width).map(parted)
    },
    pen,
    cell: (x, y, w, h, fill) => {
      pen(THIN, 0.2)
      if (fill) doc.setFillColor(...fill)
      doc.rect(x, y, w, h, fill ? 'FD' : 'S')
    },
    label: (text, x, y, w, h) => {
      const size = 7
      font(size, false, SOFT)
      const lines = page.wrapWell(T(text), w - 2.4)
      doc.text(lines, x + 1.5, y + (h - lines.length * lineH(size)) / 2 + size * 0.3528 * 0.98, { lineHeightFactor: 1.22 })
    },
    picture: (img, x, y, w, h) => {
      if (!img) return
      const k = Math.min(w / img.w, h / img.h)
      try {
        doc.addImage(img.data, img.type, x + (w - img.w * k) / 2, y + (h - img.h * k) / 2, img.w * k, img.h * k)
      } catch {
        /* its place is left empty */
      }
    },
    rule: (y) => {
      pen(RULE, 0.4)
      doc.line(M, y, M + full(), y)
    },

    newPage: (wantLandscape = landscape) => {
      edge(page.y)
      doc.addPage('a4', wantLandscape ? 'landscape' : 'portrait')
      landscape = wantLandscape
      page.y = page.top()
      goOn()
    },
    ensure: (h) => {
      if (page.y + h > page.bottom() + 0.01) page.newPage()
    },
    orient: (wantLandscape) => {
      if (landscape !== wantLandscape) page.newPage(wantLandscape)
    },

    bar: (title, mark, x = M, w = full(), h = BAR_H) => {
      const { y } = page
      const size = h * 1.42
      doc.setFillColor(...SLATE)
      doc.rect(x, y, w, h, 'F')
      font(size + 0.4, true, INK)
      const badge = Math.max(h + 0.6, doc.getTextWidth(mark) + 3.4)
      doc.setFillColor(...ACCENT)
      doc.rect(x, y, badge, h, 'F')
      doc.text(mark, x + badge / 2, y + h / 2 + (size + 0.4) * 0.126, { align: 'center' })
      let small = size
      font(small, true, WHITE)
      const text = T(title.toUpperCase())
      const room = w - badge - 4.4
      while (small > size * 0.78 && doc.getTextWidth(text) > room) font((small -= 0.2), true, WHITE)
      doc.text(page.clip(text, room), x + badge + 2.2, y + h / 2 + small * 0.126)
      page.y += h
    },
    open: (title, mark, keep = 16, again) => {
      page.ensure(BAR_H + keep)
      box = { title, mark, top: page.y, again }
      page.bar(title, mark)
    },
    get box() {
      return box
    },
    turned: (to) => {
      const on = doc.getCurrentPageInfo().pageNumber
      doc.setPage(on - 1)
      edge(to)
      doc.setPage(on)
      page.y = page.top()
      goOn()
    },
    shut: () => {
      edge(page.y)
      box = undefined
      page.y += GAP
    },

    noteHeight: (text, { size = 7.2, bold = false, inset = INSET, pad = inset ? 1.3 : 0 } = {}) => {
      font(size, bold)
      return page.wrapWell(T(text), full() - 2 * inset).length * lineH(size) + 2 * pad
    },
    note: (text, { size = 7.2, bold = false, colour = SOFT, inset = INSET, pad = inset ? 1.3 : 0 } = {}) => {
      font(size, bold, colour)
      const lines = page.wrapWell(T(text), full() - 2 * inset)
      page.y += pad
      for (const [i, ln] of lines.entries()) {
        // the first two lines of it stay together, and so do the last two
        const few = lines.length > 1 && (i === 0 || i === lines.length - 2) ? (i === 0 && lines.length === 3 ? 3 : 2) : 1
        const on = doc.getNumberOfPages()
        page.ensure(few * lineH(size) + (i >= lines.length - 2 ? pad : 0))
        if (doc.getNumberOfPages() > on) {
          page.y += pad
          font(size, bold, colour)
        }
        doc.text(ln, M + inset, page.y + size * 0.3528 * 1.03)
        page.y += lineH(size)
      }
      page.y += pad
    },
    under: () => {
      pen(THIN, 0.2)
      doc.line(M, page.y, M + full(), page.y)
    },
    band: (text, more) => {
      doc.setFillColor(...GROUP)
      pen(RULE, 0.25)
      doc.rect(M, page.y, full(), BAND, 'FD')
      font(8, true, INK)
      doc.text(T(text), M + INSET, page.y + BAND / 2 + 8 * 0.126)
      if (more) {
        const at = M + INSET + doc.getTextWidth(T(text)) + 2.5
        font(6.8, false, SOFT)
        doc.text(page.clip(T(more), M + full() - at - 2), at, page.y + BAND / 2 + 6.8 * 0.126)
      }
      page.y += BAND
    },
  }
  return page
}
