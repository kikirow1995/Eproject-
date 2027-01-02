// Something written up as a PDF, with the company's name and logo on it: the page, the words, the tables, and the
// line at the foot of each page. A job's record and an equipment list are both made with this.

import type { jsPDF } from 'jspdf'
import { LOGO } from '../ui/brand'
import { blobOf } from './files'
import { thereAt } from '../model/scenes'
import type { Filed, ScenePic } from '../model/types'
import { choicesNow, theHost } from './store'

export const M = 16
export const W = 210
const H = 297
export const INK: [number, number, number] = [21, 21, 19]
export const SOFT: [number, number, number] = [96, 97, 88]
export const YELLOW: [number, number, number] = [251, 206, 10]
const LINE: [number, number, number] = [219, 221, 211]

/** The letters a PDF's own typeface has. Anything else is put the nearest way it can be. */
export const plain = (s: string): string =>
  s
    .replace(/\s?Ω/g, ' ohms')
    .replace(/−/g, '-')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[^\x20-\x7e\n\xa0-\xff‘’“”–—•…€]/g, (c) => c.normalize('NFD').replace(/[^\x20-\x7e]/g, ''))

/** Any picture, as something a PDF can hold. */
async function asImage(src: string, side: number, type = 'image/jpeg'): Promise<{ data: string; w: number; h: number }> {
  const img = new Image()
  img.src = src
  await img.decode()
  const [w, h] = [img.naturalWidth || 1200, img.naturalHeight || 900]
  const k = Math.min(type === 'image/png' ? 9 : 1, side / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * k)
  c.height = Math.round(h * k)
  const g = c.getContext('2d')!
  // on paper, not see-through: a PDF draws a grey line round anything that fades out at its edge
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  const data = c.toDataURL(type, 0.82)
  c.width = c.height = 0
  return { data, w, h }
}
export async function photo(f: Filed) {
  const url = URL.createObjectURL(await blobOf(f.path, false))
  try {
    return await asImage(url, 1100)
  } finally {
    URL.revokeObjectURL(url)
  }
}
/** One that is kept in EProject, with what was drawn on it by hand. A plan is dark on white on paper, whatever the colours of the screen it was taken on. */
export async function scenePhoto(p: ScenePic, view: string) {
  const url = URL.createObjectURL(await blobOf(thereAt(p.path), false))
  try {
    const mark = theHost().marked
    const to = mark && (p.marks.length || view === 'plan' || view === 'wall') ? await mark(url, { ...p, view }).catch(() => url) : url
    return await asImage(to, 1100)
  } finally {
    URL.revokeObjectURL(url)
  }
}


type Look = { size?: number; bold?: boolean; rgb?: [number, number, number]; x?: number; w?: number; gap?: number }
/** A page to write on, from the top down. `y` is how far down it has got. */
export async function paper(title: string) {
  const co = choicesNow().company
  const [{ jsPDF: Pdf }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const d: jsPDF = new Pdf({ unit: 'mm', format: 'a4', compress: true })
  d.setProperties({ title, author: co.name, creator: co.name })
  const on = {
    y: 0,
    d,
    autoTable,
    ink: (rgb = INK) => d.setTextColor(...rgb),
    /** On to another page, if there is not this much left of it. */
    room(h: number) {
      if (on.y + h <= H - 20) return
      d.addPage()
      on.y = 20
    },
    text(s: string, { size = 10.5, bold = false, rgb = INK, x = M, w = W - 2 * M, gap = 2 }: Look = {}) {
      d.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
      const lh = size * 0.46
      for (const line of d.splitTextToSize(plain(s), w) as string[]) {
        on.room(lh)
        on.ink(rgb)
        d.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
        d.text(line, x, on.y + lh * 0.8)
        on.y += lh
      }
      on.y += gap
    },
    heading(s: string) {
      on.room(22)
      on.y += 5
      d.setFillColor(...YELLOW).rect(M, on.y + 0.4, 1.6, 5.4, 'F')
      on.text(s, { size: 13, bold: true, x: M + 4.5, gap: 2.5 })
    },
    /** The yellow bar, the logo, and what this is. */
    async top(kind: string, name: string, tag?: string) {
      d.setFillColor(...YELLOW).rect(0, 0, W, 5, 'F')
      try {
        const logo = await asImage(LOGO, 1000, 'image/png')
        const h = 34
        d.addImage(logo.data, 'PNG', W - M - (h * logo.w) / logo.h, 11, (h * logo.w) / logo.h, h, undefined, 'FAST')
      } catch {
        // it still says what it has to without it
      }
      on.y = 16
      on.text(kind, { size: 11, bold: true, rgb: SOFT, w: 110, gap: 1.5 })
      on.text(name, { size: 21, bold: true, w: 112, gap: 3 })
      if (tag) {
        d.setFont('courier', 'bold').setFontSize(13)
        const wide = d.getTextWidth(plain(tag)) + 8
        d.setFillColor(...YELLOW).roundedRect(M, on.y, wide, 8.4, 1.6, 1.6, 'F')
        on.ink()
        d.text(plain(tag), M + 4, on.y + 5.9)
        on.y += 14
      }
      on.y = Math.max(on.y, 52)
    },
    /** A few things side by side, each with what it is above it, and a line under them all. */
    facts(some: [string, string][]) {
      autoTable(d, {
        startY: on.y,
        margin: { left: M, right: M },
        theme: 'plain',
        styles: { font: 'helvetica', fontSize: 10, textColor: INK, cellPadding: { top: 0.6, right: 5, bottom: 0.6, left: 0 }, valign: 'top' },
        head: [some.map((f) => f[0])],
        headStyles: { textColor: SOFT, fontStyle: 'normal', fontSize: 9 },
        body: [some.map((f) => plain(f[1]))],
      })
      on.y = on.after() + 3
      d.setDrawColor(200, 201, 192).setLineWidth(0.25).line(M, on.y, W - M, on.y)
    },
    /** Where the last table ended. */
    after: () => (d as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY,
    table(name: string, head: string[], body: (string | number)[][], right: number[] = [], widths: number[] = []) {
      on.heading(name)
      autoTable(d, {
        startY: on.y,
        margin: { left: M, right: M, bottom: 20 },
        theme: 'plain',
        styles: { font: 'helvetica', fontSize: 10, textColor: INK, cellPadding: { top: 1.7, right: 3, bottom: 1.7, left: 0 }, lineColor: [219, 221, 211], lineWidth: { bottom: 0.2 } },
        headStyles: { textColor: SOFT, fontStyle: 'normal', fontSize: 9 },
        columnStyles: Object.fromEntries([...right.map((i) => [i, { halign: 'right' as const }]), ...widths.map((w, i) => [i, { cellWidth: w }])]),
        didParseCell: (h) => {
          if (h.section === 'head' && right.includes(h.column.index)) h.cell.styles.halign = 'right'
        },
        head: head.some(Boolean) ? [head] : undefined,
        body: body.map((r) => r.map((x) => plain(String(x)))),
      })
      on.y = on.after() + 2
    },
    /** What it is made up of, as on an invoice or a quote: what each is, with more of it under that where there is any, and what goes at the end of its line. */
    lines(head: [string, ...string[]], rows: { words: string; more?: string; end: string[] }[], widths: number[]) {
      const pad = { top: 1.7, right: 0, bottom: 1.7, left: 0 }
      autoTable(d, {
        startY: on.y,
        margin: { left: M, right: M, bottom: 20 },
        theme: 'plain',
        styles: { font: 'helvetica', fontSize: 10.5, textColor: INK, cellPadding: pad, lineColor: LINE, lineWidth: { bottom: 0.2 }, valign: 'top' },
        headStyles: { textColor: SOFT, fontStyle: 'normal', fontSize: 9 },
        columnStyles: Object.fromEntries(widths.map((cellWidth, i) => [i + 1, { halign: 'right' as const, cellWidth }])),
        // the letters of VAT are measured closer together than they are drawn, and would stick out
        head: [[head[0], ...head.slice(1).map((content) => ({ content, styles: { halign: 'right' as const, cellPadding: { ...pad, right: /VAT$/.test(content) ? 0.7 : 0 } } }))]],
        body: rows.flatMap((l) => {
          const under = l.more ? plain(l.more) : ''
          const styles = { lineWidth: under ? 0 : { bottom: 0.2 } }
          const first = [{ content: plain(l.words), styles: { ...styles, cellPadding: under ? { ...pad, right: 4, bottom: 0.4 } : { ...pad, right: 4 } } }, ...l.end.map((x) => ({ content: plain(x), styles }))]
          return under ? [first, [{ content: under, colSpan: 1 + widths.length, styles: { textColor: SOFT, fontSize: 9.5, cellPadding: { ...pad, top: 0 } } }]] : [first]
        }),
      })
      on.y = on.after() + 3
    },
    /** What it comes to, and under that the one figure that whoever gets it looks for. */
    sums(sums: [string, string][], [name, sum]: [string, string]) {
      on.room(8 * (sums.length + 1) + 6)
      if (sums.length) {
        autoTable(d, {
          startY: on.y,
          margin: { left: 112, right: M },
          theme: 'plain',
          styles: { font: 'helvetica', fontSize: 10.5, textColor: INK, cellPadding: { top: 1.4, right: 0, bottom: 1.4, left: 0 } },
          columnStyles: { 1: { halign: 'right' } },
          body: sums.map(([a, b], i) => [{ content: plain(a), styles: { textColor: a === 'Total' ? INK : SOFT, fontStyle: a === 'Total' ? 'bold' : 'normal' } }, { content: plain(b), styles: { fontStyle: i === sums.findIndex(([n]) => n === 'Total') ? 'bold' : 'normal' } }]),
        })
        on.y = on.after() + 1.5
      }
      d.setFillColor(...INK).rect(108, on.y, W - M - 108, 11, 'F')
      d.setFont('helvetica', 'bold').setFontSize(12.5)
      d.setTextColor(255, 255, 255)
      d.text(plain(name), 112, on.y + 7.3)
      d.text(plain(sum), W - M - 4, on.y + 7.3, { align: 'right' })
      on.y += 15
    },
    /** What somebody drew to sign it, over a line, with who and when under that. */
    async signed(f: Filed | undefined, under: string) {
      try {
        if (!f) throw new Error()
        const pic = await photo(f)
        const w = 78
        d.addImage(pic.data, 'JPEG', M, on.y, w, (w * pic.h) / pic.w, undefined, 'FAST')
        on.y += (w * pic.h) / pic.w + 1.5
      } catch {
        // the name and the day still say who
      }
      d.setDrawColor(...INK).setLineWidth(0.3).line(M, on.y, M + 78, on.y)
      on.y += 1.5
      on.text(under, { size: 9.5, rgb: SOFT })
    },
    /** The company at the foot of every page, and which page it is. */
    finish(): Blob {
      const n = d.getNumberOfPages()
      for (let i = 1; i <= n; i++) {
        d.setPage(i)
        d.setFont('helvetica', 'normal').setFontSize(8.5)
        on.ink(SOFT)
        d.text(plain([co.name, co.phone, co.email, co.web].filter(Boolean).join('  ·  ')), M, H - 9)
        d.text(`${i} of ${n}`, W - M, H - 9, { align: 'right' })
      }
      return d.output('blob')
    },
  }
  return on
}
