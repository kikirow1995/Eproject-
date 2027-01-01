// The schedule of circuit details and test results, as a page that lies on its side and is filled from top to bottom: the
// board, its circuits under headings that stand on end, what the letters for the wiring mean, the testers that were used,
// and who tested it. A small board has lines left over under its circuits, and a large one is set closer, or runs on to
// another page, which says again which board it is of. One board to a page. A heavier line stands between one group of columns
// and the next, and every other line has a grey ground, for the eye to keep to its column and its row all the way across.

import { AMBER, GREEN, INK, RED, type Img, type RGB } from '../print/kit'
import { drawStrip, stripLabels, type Strip } from './boxesPdf'
import { BAR_H, GAP, GROUP, LABEL, M, RULE, SLATE, STRIPE, type Page } from './pagePdf'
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
  r1: [9.4, 'r1, line (Ω)'],
  rn: [9.4, 'rn, neutral (Ω)'],
  r2: [9.4, 'r2, cpc (Ω)'],
  r1r2: [10, 'R1+R2 (Ω)'],
  r2only: [8.6, 'R2 (Ω)'],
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
    label: 'Continuity',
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
/** The columns that a heavier line stands before: where one group ends and the next begins. */
const PARTS = new Set(['wiring', 'maxT', 'bs', 'rcdBs', 'r1r2', 'irV', 'pol', 'zs', 'rcdMs', 'afdd', 'remarks'])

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
/** The bars over what stands at the foot of it, and the two lines of boxes under each of those. */
const LOW = 5.4
const FOOT = LOW + 15.6
const SPACE = 2
/** How tall a line of boxes about the board is, and one that is to be written on. */
const STRIP = 6.6
const BY_HAND = 7.4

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
  page: Page
  title: string
  /** The number of the part, and of the testers and of who tested it, which are parts of their own. */
  marks: { schedule: string; instruments: string; tester: string }
  board: BoardSched
  /** What there is to say of the board, in lines of boxes: again on each page that it goes on to. */
  about: Strip[][]
  /** What stands over that on the first page alone, and how tall it is: what an extra sheet belongs with. */
  over?: { h: number; draw: () => void }
  instruments?: [label: string, serial: string][]
  tester?: Tester
  /** It is printed to be filled in with a pen. */
  byHand?: boolean
}

const lineH = (size: number) => size * 0.3528 * 1.18

export function drawSchedule(o: Sheet): void {
  const { page, board } = o
  const { doc, font, T } = page
  const full = page.full()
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
  const { cell } = page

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
      cell(x, y, w, TIER[0], GROUP)
      font(7.8, true)
      middle([T(text.toUpperCase())], 7.8, x, y, w, TIER[0])
    }
    const [two, three, four] = [y + TIER[0], y + TIER[0] + TIER[1], y + TIER[0] + TIER[1] + TIER[2]]
    const over = (g: { from: string; to: string; label: string }, y: number, h: number, fill: RGB) => {
      const [a, b] = [col(g.from), col(g.to)]
      const w = b.x + b.w - a.x
      cell(a.x, y, w, h, fill)
      let size = 6.4
      font(size, true)
      while (size > 4.6 && doc.getTextWidth(T(g.label)) > w - 1) font((size -= 0.2), true)
      middle([T(g.label)], size, a.x, y, w, h)
    }
    for (const c of cols) {
      const within = (g: { from: string; to: string }) => col(g.from).x <= c.x && c.x <= col(g.to).x
      const g = GROUPS.find(within)
      const from = !g ? two : g.under?.some(within) ? four : three
      cell(c.x, from, c.w, y + HEAD - from, LABEL)
      if (c.id === 'desc' || c.id === 'remarks') {
        font(6.8, true)
        middle(wrap(T(c.says), c.w - 2), 6.8, c.x, from, c.w, y + HEAD - from)
      } else onEnd(T(c.says), c.x, from, c.w, y + HEAD - from)
    }
    for (const g of GROUPS) {
      over(g, two, TIER[1], GROUP)
      for (const u of g.under ?? []) over(u, three, TIER[2], LABEL)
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
  // what was worked out says so in the remarks, and where the names are short there is room for it beside them and not only down the page
  const tall = (desc: number) => {
    cols = across(desc)
    const two = [col('desc'), col('remarks')]
    return circuits.reduce((n, r) => n + Math.max(EASY, ...two.map((c) => lay(r, c, SET[0].size)).map((x) => x.lines.length * lineH(x.size) + SET[0].pad)), 0)
  }
  const best = SHARES.map((w) => ({ w, h: tall(w) })).reduce((a, b) => (b.h < a.h - 1 ? b : a))
  cols = across(best.w)
  const ways = (s: (typeof SET)[number]) => {
    const laid = circuits.map((r) => cols.map((c) => lay(r, c, s.size)))
    return { laid, heights: laid.map((cells) => Math.max(s.least, ...cells.map((c) => c.lines.length * lineH(c.size) + s.pad))) }
  }

  const expected = board.circuits.some((r) => CIRCUIT_COLS.some((c) => r[c.id] && isExpectedIn(r, c.id)))
  const foot = SPACE + KEY + (expected ? 4.4 : 0) + (o.instruments || o.tester ? GAP + FOOT : 0)
  const strip = o.byHand ? BY_HAND : STRIP
  const about = o.about.length * strip
  const room = page.bottom() - page.top() - BAR_H - about - HEAD
  const first = room - (o.over?.h ?? 0)
  // set close only where that keeps it to one page: where it takes more whatever is done, it may as well be easy to read
  const tries = SET.map(ways).map((x) => ({ ...x, pages: paged(x.heights, { only: first - foot, first, mid: room, last: room - foot }) }))
  const { laid, heights, pages: fewest } = tries.find((x) => x.pages.length <= 1) ?? tries[0]
  const pages = evened(fewest, heights, room - foot)

  const drawRow = (i: number | undefined, y: number, h: number, striped: boolean) => {
    cols.forEach((c, n) => {
      cell(c.x, y, c.w, h, striped ? STRIPE : undefined)
      const it = i === undefined ? undefined : laid[i][n]
      if (!it?.lines.length) return
      const v = str(circuits[i!][c.id])
      // a tick and a cross are larger than the figures beside them, so that one is not taken for the other
      const mark = v === '✓' ? GREEN : v === '✗' ? RED : undefined
      const size = c.type === 'tick' && mark ? Math.max(it.size, 9) : it.size
      font(size, c.id === 'no', (c.type === 'tick' && mark) || INK)
      middle(it.lines, size, c.x, y, c.w, h, c.id === 'desc' || c.id === 'remarks')
    })
  }

  for (const [n, of] of pages.entries()) {
    if (n) page.newPage()
    else page.open(o.title, o.marks.schedule, 0, { h: about, draw: () => o.about.forEach((line) => drawStrip(page, line, strip)) })
    const last = n === pages.length - 1
    if (!n) {
      o.over?.draw()
      page.box!.again!.draw()
    }
    const top = page.y
    head(top)
    page.y += HEAD
    const start = page.y
    const space = pages.length === 1 ? first - foot : !n ? first : last ? room - foot : room
    const { rows } = filled(of.map((i) => heights[i]), space, !last)
    rows.forEach((h, k) => {
      drawRow(of[k], page.y, h, k % 2 === 1)
      page.y += h
    })
    const down = (x: number, from: number, colour: RGB, width: number) => {
      page.pen(colour, width)
      doc.line(x, from, x, page.y)
    }
    for (const c of cols) if (PARTS.has(c.id)) down(c.x, top + TIER[0] + (c.id === 'r1r2' ? TIER[1] : 0), RULE, 0.35)
    page.rule(top)
    page.rule(start)
    // the details on one side and what was found on the other
    down(cols[FIRST_RESULT].x, top, SLATE, 0.8)
    if (last) drawFoot()
  }

  // ───────── The foot ─────────

  function drawFoot() {
    // said in full under the table, where nobody can miss it
    if (expected) {
      font(7.4, true, AMBER)
      doc.text(T(EXPECTED_NOTE), M + 2, page.y + 3.2)
      page.y += 4.4
    }
    const y = page.y
    page.rule(y)
    const first = 20
    const each = (full - first) / WIRING_KEY.length
    cell(M, y, first, KEY, GROUP)
    font(6, true)
    middle([T('Codes for'), T('type of wiring')], 6, M, y, first, KEY)
    WIRING_KEY.forEach(([letter, text], i) => {
      const x = M + first + i * each
      const says = letter === 'O' && board.f.other?.trim() ? `${text}: ${board.f.other.trim()}` : text
      cell(x, y, each, 3.4, LABEL)
      font(6.4, true)
      middle([letter], 6.4, x, y, each, 3.4)
      cell(x, y + 3.4, each, KEY - 3.4)
      let size = 5.8
      font(size)
      while (size > 4.6 && wrap(T(says), each - 1.6).length > 2) font((size -= 0.2))
      middle(wrap(T(says), each - 1.6).slice(0, 2), size, x, y + 3.4, each, KEY - 3.4)
    })
    page.y += KEY
    page.shut()
    if (!o.instruments && !o.tester) return

    const low = page.y
    const h = (FOOT - LOW) / 2
    const [left, gap] = [o.tester ? full * 0.53 : full, 3]
    const edge = (x: number, w: number) => {
      page.pen(RULE, 0.4)
      doc.rect(x, low, w, FOOT)
    }
    if (o.instruments) {
      page.bar('Test instruments used (serial or asset numbers)', o.marks.instruments, M, left, LOW)
      const six = o.instruments.slice(0, 6)
      const wide = stripLabels(page, six.map(([label]) => label))
      for (const line of [six.slice(0, 3), six.slice(3)]) drawStrip(page, [{ boxes: line.map(([label, value]) => ({ label, value, share: 1 })) }], h, M, left, wide)
      edge(M, left)
    }
    if (o.tester) {
      const t = o.tester
      const x = o.instruments ? M + left + gap : M
      const w = M + full - x
      page.y = low
      page.bar('Tested by', o.marks.tester, x, w, LOW)
      const [mine, label] = [w * 0.57, 14]
      drawStrip(page, [{ boxes: [{ label: 'Name', value: t.name, share: 1 }] }], h, x, mine)
      drawStrip(page, [{ boxes: [{ label: 'Position', value: t.position, share: 1.5 }, { label: 'Date', value: t.date, share: 1 }] }], h, x, mine)
      cell(x + mine, low + LOW, label, 2 * h, LABEL)
      page.label('Signature', x + mine, low + LOW, label, 2 * h)
      cell(x + mine + label, low + LOW, w - mine - label, 2 * h)
      if (t.signature) page.picture(t.signature, x + mine + label + 2, low + LOW + 1, w - mine - label - 4, 2 * h - 2)
      edge(x, w)
    }
    page.y = low + FOOT
  }
}
