// What is done to the lines of a table on a certificate: a new one, the last one once more, and what is offered for a box of
// it. No screen code, so that the whole form and the quick way through do the same thing.

import { TABLE_RESULTS } from './life'
import { goesHere, offered } from './quick'
import { answersOf, needsRow } from './answers'
import { blank, holds, notHere, RESULT_COLS, rowsOf, type ColumnDef, type Row, type SectionDef } from './schema'

export type Table = Extract<SectionDef, { kind: 'table' }>
type Lines = Pick<Table, 'columns' | 'numbered'>

/** A date that is the same for the next of the same kind, unlike the day that one was tested. */
const OF_THE_THING = /replac|expir|install|fitted|made|manufact/i
/** What was found, read or done on the one line, and is not so of another. */
export const isResult = (c: ColumnDef): boolean => TABLE_RESULTS.has(c.id) || c.type === 'tick' || (c.type === 'date' && !OF_THE_THING.test(c.label))
/** The same on the schedule of a board, which has names of its own for what was read. How many points a circuit serves is counted on each of them. */
export const isReading = (c: ColumnDef): boolean => RESULT_COLS.has(c.id) || c.id === 'points'
/** What one line is known by, and no other: its number, its tag, its place on the loop. Not the number of something that several of them share, as a zone or a certificate is. */
const ITS_OWN = /^((id|no|ref|reference|tag|number|string|address|loop address)\.?|(alarm|appliance|asset|detector|device|extinguisher|fitting|item|light|luminaire|point|string|unit) (no|number|ref|id|tag|address)\.?)$/i
export const isNumber = (c: ColumnDef): boolean => !c.type && (c.id === 'no' || ITS_OWN.test(c.label.trim()))
const isSerial = (c: ColumnDef): boolean => /\bserial\b/i.test(c.label)
/** What a line came to: the box of it that is a pass or a fail. */
export const outcomeOf = (columns: readonly ColumnDef[]): ColumnDef | undefined => columns.find((c) => c.type === 'select' && !!c.options?.includes('Pass') && c.options.includes('Fail'))
/** Where it is, or what it is on: the next of the same is often in the next one along. */
const isPlace = (c: ColumnDef): boolean => !c.type && /^(location|where|room|area|floor|circuit|zone|loop)\b/i.test(c.label)

/** A table with only the columns that are wanted on this certificate, going by what its boxes say. A heading over several of them goes over as many as are left. */
export function tableOn(t: Table, data: Record<string, unknown>): Table {
  const columns = t.columns.filter((c) => holds(c.when, data) || rowsOf(t, data).some((r) => !blank(r[c.id])))
  if (columns.length === t.columns.length) return t
  let at = 0
  const groups = t.groups?.map(([label, over]): [string, number] => [label, t.columns.slice(at, (at += over)).filter((c) => columns.includes(c)).length]).filter(([, over]) => over)
  return { ...t, columns, groups }
}
/** What goes over the lines of it: the name of each column, and the headings over several of them. */
export const headOf = ({ columns, groups }: Table): Pick<Table, 'columns' | 'groups'> => ({ columns, groups })
/** The boxes of a line: every column but the one that counts by itself. */
export const boxesOf = (t: Lines): ColumnDef[] => t.columns.filter((c) => c.id !== t.numbered)

/** The next number after one like it that is not in use: "EL9" is followed by "EL10", "007" by "008", and "3L2" by "3L3" and then "4L1". Nothing, where there is no number in it. */
export function nextAfter(v: string, used: ReadonlySet<string>): string {
  const way = /^(\d+)(\s?\/?\s?L)([123])$/.exec(v.trim())
  if (way)
    for (let n = Number(way[1]) * 3 + Number(way[3]); ; n++) {
      const t = `${Math.floor(n / 3)}${way[2]}${(n % 3) + 1}`
      if (!used.has(t)) return t
    }
  const m = /^(.*?)(\d+)(\D*)$/.exec(v.trim())
  if (!m) return ''
  for (let n = Number(m[2]) + 1; ; n++) {
    const t = `${m[1]}${String(n).padStart(m[2].length, '0')}${m[3]}`
    if (!used.has(t)) return t
  }
}

// ───────── A table on a wide screen ─────────

/** With more boxes to a line than this, the table slides, and what a line is known by stays in sight. */
const FIT = 8
export const slides = (columns: readonly ColumnDef[]): boolean => columns.length > FIT
/** More letters than this is a sentence. */
const SENTENCE = 26
/** What a column is made wider for at the most. */
const MOST = 250
/** What fits in this is never cut short: a number, a size, a make. What a line is known by comes first on it, and has more. */
const SHORT = 120
const KNOWN = 200
/** About how wide a box has to be for all of some words to be seen in it. */
export const wideOf = (v: string): number => 26 + v.length * 4.2 + (v.match(/[a-z]/g)?.length ?? 0) * 2.7 + (v.match(/[^a-z .,:/()-]/g)?.length ?? 0) * 4.5
/** A list is as wide as its longest answer, up to this. Where the table slides anyway it gives way to the rest of them. */
const listedIn = (columns: readonly ColumnDef[]): number => (slides(columns) ? 170 : 255)
function leastOf(c: ColumnDef, unit: number, listed: number): number {
  if (c.type === 'tick') return 46
  if (c.type === 'date') return 136
  if (c.type === 'select') return Math.max(74, Math.min(listed, Math.max(...answersOf(c).map((o) => o.length)) * 7 + 38))
  if (c.id === 'bs' || c.id === 'rcdBs') return 112
  return Math.max(c.id === 'irLL' || c.id === 'irLE' ? 58 : 46, (c.w ?? 4) * unit)
}
/**
 * How wide one is said to be is for the printed page, beside the others that are on it: in a table that slides the middle one of
 * those that are written in gets room for a word or two, and the others go by that.
 */
function unitOf(columns: readonly ColumnDef[]): number {
  const written = columns.filter((c) => !c.type).map((c) => c.w ?? 4).sort((a, b) => a - b)
  return slides(columns) && written.length ? Math.min(15, 100 / written[written.length >> 1]) : 15
}
/** How wide what is in a column is. */
const heldIn = (c: ColumnDef, rows: readonly Row[]): number => (c.type ? 0 : Math.max(0, ...rows.map((r) => wideOf(r[c.id] ?? ''))))
/** The width each column has to have, in pixels, where the table is to fit the page if it can. */
export function leastsOf(columns: readonly ColumnDef[], rows: readonly Row[] = []): number[] {
  const [unit, listed] = [unitOf(columns), listedIn(columns)]
  return columns.map((c, i) => (c.type ? leastOf(c, unit, listed) : Math.max(Math.min(SHORT, leastOf(c, unit, listed)), Math.min(i ? SHORT : KNOWN, heldIn(c, rows)))))
}
/** The width each should have. What is in them already is not cut short if it can be helped. */
export function widthsOf(columns: readonly ColumnDef[], rows: readonly Row[] = []): number[] {
  const [unit, listed] = [unitOf(columns), listedIn(columns)]
  return columns.map((c) => Math.max(leastOf(c, unit, listed), Math.min(MOST, heldIn(c, rows))))
}
/** Whether something that has just been put in a box is cut short in it, and need not be. */
export const isTight = (width: number, v: string): boolean => width < MOST && wideOf(v) > width
/** The columns with a sentence in them, where the lines are always the same ones: a box of theirs is as tall as what it says. */
export const sentencesIn = (columns: readonly ColumnDef[], rows: readonly Row[]): Set<string> => new Set(columns.flatMap((c) => (!c.type && rows.some((r) => (r[c.id] ?? '').length > SENTENCE) ? [c.id] : [])))

/** A table with everything on it from the start, such as the limits that readings are held to: it is there to be read, and nobody fills it in. */
export const isGiven = (t: Pick<Table, 'columns' | 'numbered' | 'fixed' | 'starts'>): boolean => !!t.fixed && !!t.starts?.length && t.starts.every((r) => boxesOf(t).every((c) => !blank(r[c.id])))

/** A line with nothing on it. */
export const newLine = (t: Lines): Row => Object.fromEntries(boxesOf(t).map((c) => [c.id, '']))

/**
 * The last line once more, `times` over: the same thing in the next place, with the next number, and none of what was found
 * on the last. What did not apply to that one does not apply to this either. Nothing where there is no line to go by.
 */
export function sameAgain(t: Lines, rows: readonly Row[], times = 1, result = isResult): Row[] {
  const cols = boxesOf(t)
  const out: Row[] = []
  for (let i = 0; i < times; i++) {
    const last = out.at(-1) ?? rows.at(-1)
    if (!last) return []
    const used = (id: string) => new Set([...rows, ...out].map((r) => (r[id] ?? '').trim()))
    out.push(
      Object.fromEntries(
        cols.map((c, k) => {
          const v = last[c.id] ?? ''
          if (result(c)) return [c.id, notHere(v) ? v : '']
          if (isSerial(c)) return [c.id, '']
          if (isNumber(c)) return [c.id, nextAfter(v, used(c.id))]
          // the first thing on the line is what tells it from the others: "Bedroom 1" is followed by "Bedroom 2"
          return [c.id, (!k && isPlace(c) && /(^|[^\d.])\d{1,4}\s*$/.test(v) && nextAfter(v, used(c.id))) || v]
        }),
      ),
    )
  }
  return out
}

/**
 * The same again, put where it goes: after the last line with anything on it, in the first of the empty ones that stand
 * there and otherwise at the end. Undefined: there is no line to go by.
 */
export function goOn(t: Lines, rows: readonly Row[], result = isResult): { rows: Row[]; at: number } | undefined {
  const boxes = boxesOf(t)
  const last = rows.findLastIndex((r) => boxes.some((c) => !blank(r[c.id])))
  if (last < 0) return undefined
  const [line] = sameAgain(t, rows.slice(0, last + 1), 1, result)
  const at = last + 1
  return { at, rows: at < rows.length ? rows.map((r, i) => (i === at ? { ...r, ...line } : r)) : [...rows, line] }
}

/** What goes by something else on the line, and is only so of another one that has the same: the highest Zs that a circuit may have by its device, and what an extinguisher holds and what it is for by what is in it. */
const GOES_BY: Record<string, readonly string[]> = { maxZs: ['bs', 'type', 'rating', 'maxT'], capacity: ['type'] }

/** What is offered for a box, the likeliest first: what it nearly always says, what it can be, and what stands in that column already. Never the number of another line, nor what was found on it. */
export function offers(col: ColumnDef, rows: readonly Row[], remembered: readonly string[] = [], row?: Row, max = 9): string[] {
  const out = [...new Set([...(col.usual ? [col.usual] : []), ...offered(col, rows, remembered, row)])]
  if (col.type || isResult(col) || isReading(col) || isNumber(col) || isSerial(col)) return out
  const fits = (r: Row) => (GOES_BY[col.id] ?? []).every((k) => (r[k] ?? '').trim() === (row?.[k] ?? '').trim())
  const most = Math.max(max, out.length)
  for (let i = rows.length - 1; i >= 0 && out.length < most; i--) {
    const v = (rows[i][col.id] ?? '').trim()
    if (v && rows[i] !== row && v.length <= 28 && !out.includes(v) && goesHere(col, v, row) && fits(rows[i])) out.push(v)
  }
  return out
}

/** Which box each heading over several of them starts at, by the place of the box among the ones to fill in. */
export function headsOver(t: Pick<Table, 'columns' | 'numbered' | 'groups'>): Map<string, string> {
  const out = new Map<string, string>()
  let at = 0
  for (const [label, over] of t.groups ?? []) {
    const first = t.columns.slice(at, at + over).find((c) => c.id !== t.numbered)
    if (first) out.set(first.id, label)
    at += over
  }
  return out
}

export interface Place {
  /** A small heading before it. */
  head?: string
  /** It has the whole width. */
  full: boolean
  /** More than a word or two goes in it, so it grows as it is typed in. */
  grows?: boolean
  /** The last box on the same line as this one, so that what is offered for it can go under them both. */
  last: number
}
/**
 * How the boxes of one line are laid out where there is room for two beside each other. The widths on the form are only of use
 * against each other: one that takes far more of the page than the rest is for a sentence and has the whole width, and so has a
 * long one that begins a line, one whose answers do not fit in half of it, and one that would stand alone in half.
 */
export function twoToALine(columns: readonly ColumnDef[], heads: ReadonlyMap<string, string>): Place[] {
  const out: Place[] = []
  const wide = (c: ColumnDef) => c.w ?? 4
  const mean = columns.reduce((n, c) => n + wide(c), 0) / Math.max(1, columns.length)
  let open = -1
  const close = () => {
    if (open >= 0 && !columns[open].type) out[open].full = true
    open = -1
  }
  columns.forEach((c, i) => {
    const head = heads.get(c.id)
    if (head !== undefined) close()
    const full = c.type ? c.type === 'select' && needsRow({ type: 'select', options: c.options }) : wide(c) >= mean * 1.85 || (open < 0 && wide(c) >= Math.max(7, mean * 1.3))
    if (full) close()
    out.push({ ...(head ? { head } : {}), full, ...(!c.type && wide(c) >= Math.min(8, mean * 1.3) ? { grows: true } : {}), last: i })
    if (full) return
    if (open < 0) open = i
    else {
      out[open].last = i
      open = -1
    }
  })
  close()
  return out
}

/** What was done about something that was found, and on which day, is only there to be said once it has been done, and nothing was done to one that was not serviced. */
export const onceDone = (t: Pick<Table, 'columns'>, c: Pick<ColumnDef, 'id'>, r: Row): boolean => ((c.id === 'how' || c.id === 'date') && t.columns.some((x) => x.id === 'done') && r.done !== '✓') || (c.id === 'codes' && r.result === 'Not serviced')

/** Whether anything has been put on a line besides what it began with. */
export const saysMore = (t: Pick<Table, 'columns' | 'numbered'>, r: Row, start?: Row): boolean => boxesOf(t).some((c) => !blank(r[c.id]) && r[c.id] !== start?.[c.id])
