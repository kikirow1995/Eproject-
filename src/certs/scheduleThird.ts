// The schedule of circuits as it was printed on the first three layouts. It goes with pdfThird.ts, and like that is never changed.
//
// The schedule of circuit details and test results, as a page that lies on its side and is filled from top to bottom: the
// board, its circuits under headings that stand on end, what the letters for the wiring mean, the testers that were used,
// and who tested it. A small board has lines left over under its circuits, and a large one is set closer, or runs on to
// another page. One board to a page.

import type { jsPDF } from 'jspdf'
import { ACCENT, AMBER, BAR, GREEN, INK, LINE, MUTED, RED, type Img, type penFor, type RGB } from '../print/kit'
import { CIRCUIT_COLS, EXPECTED_MARK, EXPECTED_NOTE, FIRST_RESULT, isExpectedIn, str, WIRING_KEY, type BoardSched, type Row } from './schema'
import { FEW_ROWS } from './tablePdf'

/** How wide each column is beside the others, and what stands over it where that is not what the box is called on the screen. */
const PRINT: Record<string, [w: number, label?: string]> = {
  no: [9],
  desc: [40],
  wiring: [7.2],
  method: [8],
  points: [7.4],
  live: [7.8, 'Live (mm²)'],
  cpc: [7.8, 'cpc (mm²)'],
  maxT: [8.4, 'Max. disconnect time (s)'],
  bs: [13, 'BS (EN)'],
  type: [7.2, 'Type'],
  rating: [8],
  ka: [8],
  maxZs: [10.4],
  rcdBs: [13, 'BS (EN)'],
  rcdType: [7.2, 'Type'],
  rcdIdn: [8.4, 'Rated residual current IΔn (mA)'],
  rcdRating: [8, 'Rating (A)'],
  r1: [9.4, 'r1 (line)'],
  rn: [9.4, 'rn (neutral)'],
  r2: [9.4, 'r2 (cpc)'],
  r1r2: [10, 'R1+R2'],
  r2only: [8.6, 'R2'],
  irV: [8.6, 'Test voltage (V)'],
  irLL: [10.4, 'Live – live (MΩ)'],
  irLE: [10.4, 'Live – earth (MΩ)'],
  pol: [7.6],
  zs: [10.4, 'Maximum measured (Ω)'],
  rcdMs: [9.6, 'Disconnection time (ms)'],
  rcdBtn: [7.8, 'Test button'],
  afdd: [7.8, 'Test button'],
  remarks: [22],
}
/** What the name of a circuit can have of the room that there is for it and for its remarks: as it always is first, where nothing is gained by another. */
const SHARES = [PRINT.desc[0], 44, 48, 36, 32, 28]
/** What stands over several columns, from the first of them to the last, and over some of those again. */
const GROUPS: { from: string; to: string; label: string; under?: { from: string; to: string; label: string }[] }[] = [
  { from: 'wiring', to: 'cpc', label: 'Conductor details', under: [{ from: 'live', to: 'cpc', label: 'Size' }] },
  { from: 'bs', to: 'maxZs', label: 'Overcurrent protective device' },
  { from: 'rcdBs', to: 'rcdRating', label: 'RCD' },
  {
    from: 'r1',
    to: 'r2only',
    label: 'Continuity (Ω)',
    under: [
      { from: 'r1', to: 'r2', label: 'Ring final circuit' },
      { from: 'r1r2', to: 'r2only', label: 'R1+R2 or R2' },
    ],
  },
  { from: 'irV', to: 'irLE', label: 'Insulation resistance' },
  { from: 'zs', to: 'zs', label: 'Zs' },
  { from: 'rcdMs', to: 'rcdBtn', label: 'RCD' },
  { from: 'afdd', to: 'afdd', label: 'AFDD' },
]

const TIER = [5, 4.2, 4.2, 22]
const HEAD = TIER.reduce((n, x) => n + x, 0)
/** How tall a line of the table is at the least. */
const EASY = 6.4
/** How the lines are set: as they are where there is room, then closer, then smaller as well, which is what an 18-way board takes to stay on one page. */
const SET: { size: number; least: number; pad: number }[] = [
  { size: 7.4, least: EASY, pad: 1.4 },
  { size: 7.4, least: 4.5, pad: 1.2 },
  { size: 6.6, least: 3.8, pad: 0.8 },
]
const KEY = 9.6
const FOOT = 5.4 + 16.8
const GAP = 2

/**
 * Which lines go on which page. All on one where they can be, with what stands at the foot of it; where not, as many as go
 * on each, and at least one left for the page that has the foot.
 */
export function paged(needs: number[], room: { only: number; first: number; mid: number; last: number }): number[][] {
  const sum = (of: number[]) => of.reduce((n, i) => n + needs[i], 0)
  let rest = needs.map((_, i) => i)
  if (sum(rest) <= room.only) return [rest]
  const out: number[][] = []
  while (rest.length) {
    if (out.length && sum(rest) <= room.last) {
      out.push(rest)
      break
    }
    const cap = out.length ? room.mid : room.first
    let n = 1
    while (n < rest.length - 1 && sum(rest.slice(0, n + 1)) <= cap) n++
    out.push(rest.slice(0, n))
    rest = rest.slice(n)
  }
  return out
}

/** The same lines over more pages than they need, as evenly as they go. */
export function spread(pages: number[][], least: number): number[][] {
  const all = pages.flat()
  if (pages.length >= least || all.length < least) return pages
  return Array.from({ length: least }, (_, i) => all.slice(Math.round((i * all.length) / least), Math.round(((i + 1) * all.length) / least)))
}

/** The last page of a long one is not left with a circuit or two: some of the page before it go over with them, as far as there is `last` for them. */
export function evened(pages: number[][], needs: number[], last: number): number[][] {
  const end = [...(pages.at(-1) ?? [])]
  const over = [...(pages.at(-2) ?? [])]
  if (over.length < 2 * FEW_ROWS) return pages
  let left = last - end.reduce((n, i) => n + needs[i], 0)
  while (end.length < FEW_ROWS && needs[over.at(-1)!] <= left) {
    left -= needs[over.at(-1)!]
    end.unshift(over.pop()!)
  }
  return [...pages.slice(0, -2), over, end]
}

/** How tall each line is so that the page is full, with how many empty ones there are under them. `goesOn`: more of them come on the next page, so none is left empty. */
export function filled(needs: number[], room: number, goesOn = false): { rows: number[]; blank: number } {
  const over = Math.max(0, room - needs.reduce((n, x) => n + x, 0))
  // no taller than the lines over them
  const line = Math.min(EASY, ...needs)
  const blank = goesOn ? 0 : Math.floor(over / line)
  const more = (over - blank * line) / (needs.length + blank)
  return { rows: [...needs.map((h) => h + more), ...Array.from({ length: blank }, () => line + more)], blank }
}

export interface Tester {
  name: string
  position: string
  date: string
  signature: Img | null
}

interface Sheet {
  doc: jsPDF
  font: ReturnType<typeof penFor>
  T: (v: unknown) => string
  M: number
  /** Where what is written on a page begins and ends. */
  top: number
  bottom: number
  title: string
  board: BoardSched
  /** The boxes about the board: how far down they go, and to draw them from there. */
  boxes: { h: number; draw: (y: number) => void }
  heading: (text: string, y: number) => void
  newPage: () => void
  instruments?: [label: string, serial: string][]
  tester?: Tester
  /** How many pages it is to take, where that is more than it needs. */
  least?: number
  /** What is printed on the newest layout: no circuit or two by themselves on the last page, and no empty line before one that goes on. */
  even?: boolean
}

const lineH = (size: number) => size * 0.3528 * 1.18
const HEADING = 7.8

export function drawSchedule(o: Sheet): void {
  const { doc, font, T, M, board } = o
  const full = doc.internal.pageSize.getWidth() - 2 * M
  const all = CIRCUIT_COLS.reduce((n, c) => n + PRINT[c.id][0], 0)
  /** `desc`: how much the name of a circuit has of what there is for that and for its remarks. */
  const across = (desc: number) => {
    let at = M
    const own: Record<string, number> = { desc, remarks: PRINT.desc[0] + PRINT.remarks[0] - desc }
    return CIRCUIT_COLS.map((c) => {
      const w = (full * (own[c.id] ?? PRINT[c.id][0])) / all
      at += w
      return { ...c, x: at - w, w, says: PRINT[c.id][1] ?? c.label }
    })
  }
  let cols = across(PRINT.desc[0])
  const col = (id: string) => cols.find((c) => c.id === id)!
  const wrap = (text: string, w: number) => doc.splitTextToSize(text || ' ', Math.max(3, w)) as string[]
  const pen = (colour: RGB = LINE, w = 0.2) => {
    doc.setDrawColor(...colour)
    doc.setLineWidth(w)
  }
  const cell = (x: number, y: number, w: number, h: number, fill?: RGB) => {
    pen()
    if (fill) doc.setFillColor(...fill)
    doc.rect(x, y, w, h, fill ? 'FD' : 'S')
  }

  /** Lines of writing in the middle of a cell. */
  const middle = (lines: string[], size: number, x: number, y: number, w: number, h: number, left = false) => {
    const from = y + (h - lines.length * lineH(size)) / 2 + size * 0.3528 * 0.93
    lines.forEach((ln, i) => (left ? doc.text(ln, x + 1.2, from + i * lineH(size)) : doc.text(ln, x + w / 2, from + i * lineH(size), { align: 'center' })))
  }
  /** The same, standing on end and read from the bottom up. */
  const onEnd = (text: string, x: number, y: number, w: number, h: number) => {
    let size = 6.4
    font(size, true)
    let lines = wrap(text, h - 2)
    while (size > 4.8 && lines.length * lineH(size) > w - 0.6) {
      font((size -= 0.2), true)
      lines = wrap(text, h - 2)
    }
    const from = x + (w - lines.length * lineH(size)) / 2 + size * 0.3528 * 0.93
    lines.forEach((ln, i) => doc.text(ln, from + i * lineH(size), y + h - 1.2, { angle: 90 }))
  }

  const head = (y: number) => {
    const [split, end] = [cols[FIRST_RESULT].x, M + full]
    for (const [x, w, text] of [[M, split - M, 'Circuit details'], [split, end - split, 'Test results']] as const) {
      cell(x, y, w, TIER[0], BAR)
      font(7.6, true)
      middle([T(text.toUpperCase())], 7.6, x, y, w, TIER[0])
    }
    const [two, three, four] = [y + TIER[0], y + TIER[0] + TIER[1], y + TIER[0] + TIER[1] + TIER[2]]
    const over = (g: { from: string; to: string; label: string }, y: number, h: number) => {
      const [a, b] = [col(g.from), col(g.to)]
      const w = b.x + b.w - a.x
      cell(a.x, y, w, h, BAR)
      let size = 6.4
      font(size, true)
      while (size > 4.6 && doc.getTextWidth(T(g.label)) > w - 1) font((size -= 0.2), true)
      middle([T(g.label)], size, a.x, y, w, h)
    }
    for (const c of cols) {
      const within = (g: { from: string; to: string }) => col(g.from).x <= c.x && c.x <= col(g.to).x
      const g = GROUPS.find(within)
      const from = !g ? two : g.under?.some(within) ? four : three
      cell(c.x, from, c.w, y + HEAD - from, BAR)
      if (c.id === 'desc' || c.id === 'remarks') {
        font(6.8, true)
        middle(wrap(T(c.says), c.w - 2), 6.8, c.x, from, c.w, y + HEAD - from)
      } else onEnd(T(c.says), c.x, from, c.w, y + HEAD - from)
    }
    for (const g of GROUPS) {
      over(g, two, TIER[1])
      for (const u of g.under ?? []) over(u, three, TIER[2])
    }
  }

  // ───────── The lines ─────────

  // what the heading says already is not said again on every line
  const says = (r: Row, id: string) => (id === 'bs' || id === 'rcdBs' ? str(r[id]).trim().replace(/^BS(\s*\(?EN\)?)?\s+(?=\d)/i, '') : str(r[id]).trim())
  const lay = (r: Row, c: (typeof cols)[number], full: number): { lines: string[]; size: number } => {
    const text = T(says(r, c.id) + (r[c.id] && isExpectedIn(r, c.id) ? EXPECTED_MARK : ''))
    if (!text) return { lines: [], size: full }
    font(full)
    const room = c.w - (c.id === 'desc' || c.id === 'remarks' ? 2.2 : 1)
    const over = doc.getTextWidth(text) / room
    // a reading broken over two lines reads as another figure: it is set smaller, and stays on one
    const whole = !text.includes('\n') && (over <= 1 || (over < 1.6 && !/\s/.test(text)))
    const size = whole ? full / Math.max(1, over) : c.id === 'desc' ? full : 6
    font(size)
    return { lines: whole ? [text] : wrap(text, room), size }
  }
  const circuits: Row[] = board.circuits.length ? board.circuits : [{ desc: 'No circuits recorded.' }]
  if (o.even) {
    // what was worked out says so in the remarks, and where the names are short there is room for it beside them and not only down the page
    const tall = (desc: number) => {
      cols = across(desc)
      const two = [col('desc'), col('remarks')]
      return circuits.reduce((n, r) => n + Math.max(EASY, ...two.map((c) => lay(r, c, SET[0].size)).map((x) => x.lines.length * lineH(x.size) + SET[0].pad)), 0)
    }
    const best = SHARES.map((w) => ({ w, h: tall(w) })).reduce((a, b) => (b.h < a.h - 1 ? b : a))
    cols = across(best.w)
  }
  const ways = (s: (typeof SET)[number]) => {
    const laid = circuits.map((r) => cols.map((c) => lay(r, c, s.size)))
    return { laid, heights: laid.map((cells) => Math.max(s.least, ...cells.map((c) => c.lines.length * lineH(c.size) + s.pad))) }
  }

  const expected = board.circuits.some((r) => CIRCUIT_COLS.some((c) => r[c.id] && isExpectedIn(r, c.id)))
  const foot = GAP + KEY + (expected ? 4.4 : 0) + (o.instruments || o.tester ? GAP + FOOT : 0)
  const page = o.bottom - o.top - HEADING - HEAD
  const info = o.boxes.h + GAP
  const room = { only: page - info - foot, first: page - info, mid: page, last: page - foot }
  // set close only where that keeps it to one page: where it takes more whatever is done, it may as well be easy to read
  const least = o.least ?? 1
  const tries = SET.map(ways).map((x) => ({ ...x, pages: paged(x.heights, room) }))
  const { laid, heights, pages: fewest } = tries.find((x) => x.pages.length <= least) ?? tries[0]
  const pages = o.even ? evened(spread(fewest, least), heights, room.last) : spread(fewest, least)

  const drawRow = (i: number | undefined, y: number, h: number) => {
    cols.forEach((c, n) => {
      cell(c.x, y, c.w, h)
      const it = i === undefined ? undefined : laid[i][n]
      if (!it?.lines.length) return
      const v = str(circuits[i!][c.id])
      font(it.size, false, c.type === 'tick' ? (v === '✓' ? GREEN : v === '✗' ? RED : INK) : INK)
      middle(it.lines, it.size, c.x, y, c.w, h, c.id === 'desc' || c.id === 'remarks')
    })
  }

  for (const [n, of] of pages.entries()) {
    if (n) o.newPage()
    const last = n === pages.length - 1
    let y = o.top
    o.heading(o.title + (n ? ' (continued)' : ''), y)
    y += HEADING
    if (!n) {
      o.boxes.draw(y)
      y += info
    }
    head(y)
    y += HEAD
    const start = y
    const space = pages.length === 1 ? room.only : !n ? room.first : last ? room.last : room.mid
    const { rows } = filled(of.map((i) => heights[i]), space, o.even && !last)
    rows.forEach((h, k) => {
      drawRow(of[k], y, h)
      y += h
    })
    // the details on one side and what was found on the other
    pen(MUTED, 0.45)
    doc.line(cols[FIRST_RESULT].x, start - HEAD, cols[FIRST_RESULT].x, y)
    if (last) drawFoot(y)
  }

  // ───────── The foot ─────────

  function drawFoot(y: number) {
    // said in full under the table, where nobody can miss it
    if (expected) {
      font(7.4, true, AMBER)
      doc.text(T(EXPECTED_NOTE), M, y + 3.6)
      y += 4.4
    }
    y += GAP
    const first = 20
    const each = (full - first) / WIRING_KEY.length
    cell(M, y, first, KEY, BAR)
    font(6, true)
    middle([T('Codes for'), T('type of wiring')], 6, M, y, first, KEY)
    WIRING_KEY.forEach(([letter, text], i) => {
      const x = M + first + i * each
      const says = letter === 'O' && board.f.other?.trim() ? `${text}: ${board.f.other.trim()}` : text
      cell(x, y, each, 3.4, BAR)
      font(6.4, true)
      middle([letter], 6.4, x, y, each, 3.4)
      cell(x, y + 3.4, each, KEY - 3.4)
      let size = 5.8
      font(size)
      while (size > 4.6 && wrap(T(says), each - 1.6).length > 2) font((size -= 0.2))
      middle(wrap(T(says), each - 1.6).slice(0, 2), size, x, y + 3.4, each, KEY - 3.4)
    })
    y += KEY + GAP

    const bar = (text: string, x: number, w: number) => {
      doc.setFillColor(...BAR)
      doc.rect(x, y, w, 5, 'F')
      doc.setFillColor(...ACCENT)
      doc.rect(x, y, 1.2, 5, 'F')
      font(8, true)
      doc.text(T(text.toUpperCase()), x + 3, y + 3.5)
    }
    const box = (label: string, value: string, x: number, y: number, w: number, h: number) => {
      cell(x, y, w, h)
      font(6, false, MUTED)
      doc.text(T(label), x + 1.4, y + 2.9)
      let size = 8.4
      font(size)
      while (size > 5 && doc.getTextWidth(T(value)) > w - 2.8) font((size -= 0.2))
      const lines = value ? wrap(T(value), w - 2.6).slice(0, 2) : []
      lines.forEach((ln, i) => doc.text(ln, x + 1.4, y + (lines.length > 1 ? 5.4 : 6.8) + i * 2.1))
    }
    const half = FOOT - 5.4
    const h = half / 2
    const [left, gap] = [o.tester ? full * 0.54 : full, 3]
    if (o.instruments) {
      bar('Test instruments used (serial or asset numbers)', M, left)
      const w = left / 3
      o.instruments.slice(0, 6).forEach(([label, v], i) => box(label, v, M + (i % 3) * w, y + 5.4 + Math.floor(i / 3) * h, w, h))
    }
    if (o.tester) {
      const x = o.instruments ? M + left + gap : M
      const w = M + full - x
      const t = o.tester
      bar('Tested by', x, w)
      const [a, b] = [w * 0.3, w * 0.25]
      box('Name', t.name, x, y + 5.4, a + b, h)
      box('Position', t.position, x, y + 5.4 + h, a, h)
      box('Date', t.date, x + a, y + 5.4 + h, b, h)
      box('Signature', '', x + a + b, y + 5.4, w - a - b, half)
      if (t.signature) {
        const [mw, mh] = [w - a - b - 6, half - 5]
        const k = Math.min(mw / t.signature.w, mh / t.signature.h)
        try {
          doc.addImage(t.signature.data, t.signature.type, x + a + b + 3 + (mw - t.signature.w * k) / 2, y + 5.4 + 3.6 + (mh - t.signature.h * k) / 2, t.signature.w * k, t.signature.h * k)
        } catch {
          /* leave the box empty */
        }
      }
    }
  }
}
