// Reading the schedule of circuits back off a PDF that this app drew before that page was laid out anew, where the PDF is
// all there is left of the certificate. Nothing here is a guess. Where each column began and ended is known, as is what
// each box was called, so everything on the page either belongs somewhere or the whole of it is given up: what was
// measured is never to come out as anything but what it was.

import type { Bit } from '../platform/pdf'
import { BEFORE as FORM, BOARD_BEFORE as BOARD_FIELDS } from './before'
import { type BoardSched, CIRCUIT_COLS, EXPECTED_NOTE, type FieldDef, type Row } from './schema'

/** In points, as the words are: an A4 page on its side, and its margins. */
const MM = 72 / 25.4
const M = 12 * MM
export const LONG = 297 * MM
export const SHORT = 210 * MM
/** The line under the letterhead. */
const HEAD = 29.2 * MM

export interface ReadBack {
  formId: 'eic' | 'eicr'
  /** The pages that it is on, from 1, and how many there are. */
  at: number[]
  of: number
  /** How many pages each board has. */
  each: number[]
  number: string
  standard: string
  /** What it is called, and how far across its logo may go. */
  company: { name: string; x: number }
  /** What stands under that. */
  contact: string[]
  /** What stands along the foot, on the left and in the middle. */
  foot: string
  state: string
  boards: BoardSched[]
  instruments?: Record<string, string>
  tester?: { name: string; position: string; date: string; /** Where it is signed: the page, and the inside of the box. */ box: { page: number; x: number; y: number; w: number; h: number } }
}

const squash = (s: string) => s.replace(/\s+/g, '')
const middle = (b: Bit) => b.x + b.w / 2
/** Where a line of writing stands: the words are given by their tops. */
const base = (b: Bit) => b.y + b.h * 0.8
function sure(ok: unknown, why: string): asserts ok {
  if (!ok) throw new Error(why)
}

/** Bits on lines, from the top, each line from the left, put together as they were written. */
function linesOf(bits: readonly Bit[]): { s: string; y: number; bits: Bit[] }[] {
  const out: { s: string; y: number; bits: Bit[] }[] = []
  for (const b of [...bits].sort((a, b) => base(a) - base(b) || a.x - b.x)) {
    const line = out.at(-1)
    if (line && Math.abs(line.y - base(b)) < 1) line.bits.push(b)
    else out.push({ s: '', y: base(b), bits: [b] })
  }
  for (const l of out) {
    l.bits.sort((a, b) => a.x - b.x)
    l.s = l.bits.reduce((s, b, i) => s + (i && b.x - (l.bits[i - 1].x + l.bits[i - 1].w) > b.h * 0.12 && !/\s$/.test(s) && !/^\s/.test(b.s) ? ' ' : '') + b.s, '').trim()
  }
  return out
}

/** What stands in some boxes with their names over them, `cols` to the width. */
function boxes(bits: readonly Bit[], fields: readonly FieldDef[], cols: number, wide: number): { got: Record<string, string>; used: Set<Bit> } {
  const unit = (wide - 2 * M) / cols
  const used = new Set<Bit>()
  const got: Record<string, string> = {}
  let at = 0
  let from = -Infinity
  let rowTop = -Infinity
  for (const f of fields) {
    const span = f.w ?? 6
    if (at + span > cols) {
      at = 0
      from = rowTop + 1
    }
    const [left, right] = [M + at * unit, M + (at + span) * unit]
    at += span
    const inside = linesOf(bits.filter((b) => !used.has(b) && b.x >= left - 0.5 && b.x < right - 0.5 && base(b) > from))
    let label = ''
    let n = 0
    while (n < inside.length && label.length < squash(f.label).length) label += squash(inside[n++].s)
    sure(label === squash(f.label), `no box for ${f.label}`)
    sure(inside[0].bits.every((b) => b.x + b.w <= right + 0.5), `${f.label} runs over`)
    if (at === span) rowTop = inside[0].y
    sure(Math.abs(inside[0].y - rowTop) < 1, `${f.label} is not on its line`)
    // what is in it comes straight after, a line at a time
    let last = inside[n - 1].y
    const value = []
    for (const l of inside.slice(n)) {
      if (l.y - last > 13) break
      value.push(l)
      last = l.y
    }
    for (const l of [...inside.slice(0, n), ...value]) for (const b of l.bits) used.add(b)
    const text = value.map((l) => l.s).join(' ')
    // it is put back when it is printed
    got[f.id] = f.unit && /\d/.test(text) && text.endsWith(` ${f.unit}`) ? text.slice(0, -f.unit.length - 1) : text
  }
  return { got, used }
}

/** No letter is wider than this many times its size. */
const widest = (s: string) => (/^[\p{Lu}mw@%—…]/u.test(s) ? 1.05 : 0.75)
/**
 * The lines of a cell as what was written in it. A word too long for its column was broken wherever it came to the edge,
 * and where that may be what happened the lines are kept as they were: one word is not to be made two, nor two one.
 */
function joined(lines: { s: string; bits: Bit[] }[], room: number): string {
  return lines.reduce((out, b, i) => {
    if (!i) return b.s
    const a = lines[i - 1]
    const wide = (x: typeof a) => x.bits.at(-1)!.x + x.bits.at(-1)!.w - x.bits[0].x
    const each = (x: typeof a) => wide(x) / Math.max(1, x.s.length)
    const [tail, head] = [a.s.split(/\s+/).at(-1)!, b.s.split(/\s+/)[0]]
    // another letter would have gone on the line, or the two of them would have made a word that fits
    const two = wide(a) + widest(b.s) * b.bits[0].h < room || tail.length * each(a) + head.length * each(b) < room * 0.85
    return `${out}${two ? ' ' : '\n'}${b.s}`
  }, '')
}

const TITLE = 'SCHEDULE OF CIRCUIT DETAILS AND TEST RESULTS'
const AGAIN = /\(CONTINUED\)\s*$/
/** The columns as they were, the ones with a standard in them narrower at first. */
const WIDTHS = [6, 5].map((bs) => {
  const w = CIRCUIT_COLS.map((c) => (c.id === 'bs' || c.id === 'rcdBs' ? bs : (c.w ?? 3)))
  const all = w.reduce((n, x) => n + x, 0)
  let at = M
  return CIRCUIT_COLS.map((c, i) => {
    const wide = ((LONG - 2 * M) * w[i]) / all
    at += wide
    return { id: c.id, says: squash(c.short ?? c.label), x: at - wide, w: wide }
  })
})
type Cols = (typeof WIDTHS)[number]

/** The lines of the table on one page: `bits` is all that is in it, headings and all. */
function table(bits: readonly Bit[]): Row[] {
  const [over, rest] = [bits.filter((b) => /^(CIRCUIT DETAILS|TEST RESULTS)$/.test(b.s.trim())), bits.filter((b) => !/^(CIRCUIT DETAILS|TEST RESULTS)$/.test(b.s.trim()))]
  sure(over.length === 2, 'no headings over the table')
  const split = (cols: Cols) => {
    const cells = cols.map((c) => rest.filter((b) => middle(b) >= c.x && middle(b) < c.x + c.w))
    const body: Bit[][] = []
    for (const [i, c] of cols.entries()) {
      const lines = linesOf(cells[i])
      let said = ''
      let n = 0
      while (n < lines.length && said.length < c.says.length) said += squash(lines[n++].s)
      if (said !== c.says || lines.slice(0, n).some((l) => Math.abs((l.bits[0].x + l.bits.at(-1)!.x + l.bits.at(-1)!.w) / 2 - (c.x + c.w / 2)) > 0.8)) return undefined
      body.push(lines.slice(n).flatMap((l) => l.bits))
    }
    return { cols, body }
  }
  const found = WIDTHS.map(split).find(Boolean)
  sure(found, 'the columns are not where they were')
  const { cols, body } = found
  const all = body.flat()
  if (linesOf(all).map((l) => l.s).join(' ') === 'No circuits recorded.') return []
  sure(all.length, 'nothing under the headings')
  for (const [i, c] of cols.entries())
    for (const { s, bits: on } of linesOf(body[i])) {
      const [from, to] = [on[0].x, on.at(-1)!.x + on.at(-1)!.w]
      sure(from >= c.x - 0.3 && to <= c.x + c.w + 0.3, `"${s}" is over the edge of its column`)
      // a figure was always in the middle of its column, and words began at the left of theirs
      sure(Math.abs(c.id === 'desc' || c.id === 'remarks' ? from - c.x - 0.7 * MM : (from + to) / 2 - c.x - c.w / 2) < 1.8, `"${s}" is not where it was put`)
    }

  // each has its number in the middle of its height, and touches the next: how tall one is says how tall they all are
  const mid = linesOf(body[0])
  const at = mid.map((l) => l.y)
  const tall = (first: number) => at.slice(1).reduce((hs, y, i) => [...hs, 2 * (y - at[i]) - hs[i]], [first])
  const tries = [1.4, 2].flatMap((pad) => Array.from({ length: 14 }, (_, n) => (n + 1) * 6.3 * 1.15 + pad * MM))
  for (const first of tries) {
    const hs = tall(first)
    if (hs.some((h) => h < 8)) continue
    const rows = at.map((y, i) => cols.map((_, c) => linesOf(body[c].filter((b) => base(b) > y - hs[i] / 2 - 1 && base(b) <= y + hs[i] / 2 - 1 + (i === at.length - 1 ? 2 : 0)))))
    // all of it is in one of them, and stands in the middle of it, one line straight under another
    const n = rows.flat(2).reduce((n, l) => n + l.bits.length, 0)
    const even = rows.every((r, i) => r.every((cell) => !cell.length || (Math.abs((cell[0].y + cell.at(-1)!.y) / 2 - at[i]) < 1.3 && cell.every((l, k) => !k || Math.abs(l.y - cell[k - 1].y - l.bits[0].h * 1.15) < 0.6))))
    if (n !== all.length || !even) continue
    return rows.map((r) => {
      const out: Row = {}
      r.forEach((cell, c) => {
        const text = joined(cell, cols[c].w - 1.4 * MM + 1)
        if (text) out[cols[c].id] = text
      })
      return out
    })
  }
  throw new Error('the lines of the table could not be told apart')
}

/** The mark beside a figure that was only expected, where the page says that this is what it is, kept as the certificate keeps it. */
function unmarked(r: Row): Row {
  const out = { ...r }
  const exp = Object.keys(r).filter((k) => /\S\*$/.test(r[k]))
  for (const k of exp) out[k] = r[k].slice(0, -1)
  return exp.length ? { ...out, exp: exp.join(',') } : out
}

/** Everything on the pages with a schedule on them. It fails, saying why, where there is anything that it cannot place. */
export function readBack(pages: readonly (readonly Bit[])[]): ReadBack {
  const starts = pages.flatMap((bits, i) => (bits.some((b) => b.s.trim().startsWith(TITLE) && !AGAIN.test(b.s)) ? [i] : []))
  sure(starts.length, 'no schedule in it')
  let whole: Omit<ReadBack, 'at' | 'of' | 'each' | 'boards'> | undefined
  const [at, each, boards]: [number[], number[], BoardSched[]] = [[], [], []]
  for (const start of starts) {
    const rows: Row[] = []
    let f: Record<string, string> = {}
    // what is in small print under the table, which can run on to another page
    let small = ''
    let expected = false
    for (let n = start; ; n++) {
      sure(pages[n] && (n === start || !starts.includes(n)), 'a schedule that does not end')
      const left = new Set(pages[n].filter((b) => b.s.trim()))
      const take = (bits: Iterable<Bit>) => {
        for (const b of bits) left.delete(b)
      }
      // ── along the foot ──
      const low = Math.max(...[...left].map(base))
      const foot = linesOf([...left].filter((b) => low - base(b) < 1))[0].bits
      const mid = foot.findIndex((b) => /^Issued \d/.test(b.s.trim()))
      const [last] = foot.slice(-1)
      sure(mid > 0 && mid === foot.length - 2 && /^Page \d+ of \d+$/.test(last.s.trim()), 'the foot of the page')
      sure(last.s.trim() === `Page ${n + 1} of ${pages.length}`, 'its pages are not all there')
      take(foot)
      // ── the letterhead ──
      const head = [...left].filter((b) => base(b) < HEAD)
      take(head)
      const right = linesOf(head.filter((b) => Math.abs(b.x + b.w - (LONG - M)) < 1.5))
      const firm = linesOf(head.filter((b) => !right.some((l) => l.bits.includes(b))))
      const [no, standard] = [right.at(-1)?.s ?? '', right.at(-2)?.s ?? '']
      const formId = (['eic', 'eicr'] as const).find((id) => squash(FORM[id].title.toUpperCase()) === squash(right.slice(0, -2).map((l) => l.s).join('')))
      sure(formId && /^No\. \S/.test(no) && firm.length, 'the letterhead')
      const names = firm.filter((l) => Math.abs(l.bits[0].h - firm[0].bits[0].h) < 0.05)
      const said = { formId, number: no.slice(4), standard, company: { name: names.map((l) => l.s).join(' '), x: Math.min(...firm.flatMap((l) => l.bits.map((b) => b.x))) }, contact: firm.slice(names.length).map((l) => l.s), foot: foot.slice(0, mid).map((b) => b.s).join('').trim(), state: foot[mid].s.trim() }
      sure(!whole || JSON.stringify(whole) === JSON.stringify(said), 'pages of two certificates')
      whole = said
      // ── the board ──
      if (n === start) {
        const title = [...left].filter((b) => b.s.trim().startsWith(TITLE))
        sure(title.length === 1, 'two boards on a page')
        const top = Math.min(...[...left].filter((b) => /^(CIRCUIT DETAILS|TEST RESULTS)$/.test(b.s.trim())).map(base))
        const about = [...left].filter((b) => b !== title[0] && base(b) < top - 1)
        const { got, used } = boxes(about, BOARD_FIELDS, 24, LONG)
        sure(used.size === about.length, 'something beside the boxes about the board')
        f = got
        take([...title, ...about])
      }
      take([...left].filter((b) => n > start && AGAIN.test(b.s) && b.s.trim().startsWith(TITLE)))
      // ── under the table ──
      const key = [...left].find((b) => b.s.trim().startsWith('No. = Circuit number'))
      const note = [...left].filter((b) => b.s.trim() === EXPECTED_NOTE)
      const under = [...left].filter((b) => (key ? base(b) > base(key) - 1 : small))
      sure(under.every((b) => b.h < 6.1), 'something under the table')
      sure(note.every((b) => !key || base(b) < base(key)), 'where it says what is expected')
      take([...under, ...note])
      small += squash(linesOf(under).map((l) => l.s).join(''))
      if (left.size || n === start) rows.push(...table([...left]))
      expected ||= note.length > 0
      at.push(n + 1)
      if (small.endsWith('Oother')) {
        each.push(n - start + 1)
        break
      }
    }
    sure(rows.every((r) => r.no), 'a circuit with no number')
    boards.push({ id: `b${boards.length}`, f, circuits: expected ? rows.map(unmarked) : rows })
  }
  const others = pages.map((bits, i) => (at.includes(i + 1) ? [] : bits))
  return { ...whole!, at, of: pages.length, each, boards, ...extras(others, whole!.formId) }
}

/** The testers that were used and who tested it, from the other pages. They are there to be read whatever becomes of this: without them the page does without. */
function extras(pages: readonly (readonly Bit[])[], formId: 'eic' | 'eicr'): Pick<ReadBack, 'instruments' | 'tester'> {
  const out: Pick<ReadBack, 'instruments' | 'tester'> = {}
  const tools = FORM[formId].sections.find((s) => s.id === 'instruments')
  const role = FORM[formId].sections.flatMap((s) => (s.kind === 'signatures' ? s.roles : [])).find((r) => r.id === (formId === 'eic' ? 'inspection' : 'inspector'))
  pages.forEach((bits, i) => {
    const title = tools?.kind === 'fields' && !out.instruments && bits.find((b) => b.s.trim() === tools.title.toUpperCase())
    if (title && tools.kind === 'fields')
      try {
        const under = bits.filter((b) => base(b) > base(title) + 1 && b.s.trim() !== tools.note)
        out.instruments = boxes(under, tools.fields, 12, SHORT).got
      } catch {
        /* it does without */
      }
    const who = role && !out.tester && bits.find((b) => b.s.trim() === role.label)
    if (!who) return
    const under = bits.filter((b) => base(b) > base(who) + 1)
    const [name, position, date, sign] = ['Name', 'Position', 'Date', 'Signature'].map((s) => under.filter((b) => b.s.trim() === s).sort((a, b) => base(a) - base(b))[0])
    if (!name || !position || !date || !sign || Math.abs(base(name) - base(sign)) > 1 || Math.abs(base(name) - base(position)) > 1) return
    const half = base(date) - base(name)
    if (half < 20 || half > 50) return
    const value = (label: Bit, to: number) => linesOf(under.filter((b) => b !== label && b.x >= label.x - 1 && b.x < to - 2 && base(b) > base(label) + 4 && base(b) < base(label) + half - 4)).map((l) => l.s).join(' ')
    const top = base(sign) - 3.3 * MM
    out.tester = {
      name: value(name, position.x),
      position: value(position, sign.x),
      date: value(date, sign.x),
      box: { page: i + 1, x: sign.x, y: top + 4 * MM, w: SHORT - M - MM - sign.x, h: 2 * half - 4.8 * MM },
    }
  })
  return out
}
