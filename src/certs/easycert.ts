// Certificates made in Tysoft EasyCert, read off their PDFs box by box, so that each becomes one of this app's with
// everything that was on it. Nothing goes by where a box is on the page, as that is not the same on any two of the forms:
// every answer is in a white box, and what it is the answer to is what is written beside it, under one of the blue headings.
// Whatever is found and has no box here is kept as well, in words, and said to whoever is bringing it in.

import type { CertFrom, Settings } from '../model/types'
import type { Drawn } from '../platform/pdf'
import type { Picture } from '../platform/pictures'
import { EICR_ITEMS, EIC_ITEMS } from './schedules'
import { ASKS, chkKey, CIRCUIT_COLS, itemLabel, listKey, sayKey, sigKey, type BoardSched, type CheckItem, type ObsRow, type Row } from './schema'

type Word = Drawn['words'][number]
type Box = Drawn['boxes'][number]
export type Sheet = Omit<Drawn, 'pics'> & { pics: { x: number; y: number; w: number; h: number; get: () => Promise<Pick<Picture, 'data'> | undefined> }[] }

/** What one of them says, in this app's boxes. */
export interface Copied {
  formId: 'eic' | 'eicr'
  number: string
  issued?: string
  data: Record<string, unknown>
  /** Who issued it, as they were on the day. */
  company: Pick<Settings['company'], 'name' | 'address' | 'postcode' | 'phone' | 'registration'>
  from: Omit<CertFrom, 'pdf' | 'at'>
  photos: { data: string; caption: string }[]
  /** What whoever brings it in should look at. */
  see: string[]
}

export const EASYCERT = 'Tysoft EasyCert'
/** Whether a PDF is one of theirs, and of a kind that can be read into a certificate here. */
export function isEasyCert(words: readonly (readonly { s: string }[])[]): boolean {
  const all = words.map((p) => p.map((w) => w.s).join(' '))
  const front = all[0] ?? ''
  // only some of its pages say what made it. The rest go by how the front page is headed and numbered
  const theirs = /requirements for electrical installations - bs 7671/i.test(front) && /certificate number:/i.test(front) && /this form is based on the model shown in appendix/i.test(front) && /\bpage: 1 of \d/i.test(front)
  return !!kindOf(front) && (theirs || all.some((s) => /tysoft|easycert/i.test(s)))
}
/** Whether two numbers are of two certificates of theirs. Whoever filed one may have called it something of their own, which says nothing. */
export function isAnother(a: string, b: string): boolean {
  const [x, y] = [a.trim(), b.trim()]
  return x !== y && [x, y].every((n) => /^\d{9,}$/.test(n))
}
const kindOf = (s: string): Copied['formId'] | undefined => (/electrical installation condition\s+report/i.test(s) ? 'eicr' : /electrical installation certificate/i.test(s) ? 'eic' : undefined)

// ───────────────────────── a page as boxes with something written beside them ─────────────────────────

interface Cell {
  box: Box
  page: number
  /** The blue heading it comes under, and the small one, in small letters. */
  sec: string
  under: string
  /** What is written beside it, or else over it. */
  label: string
  words: Word[]
  pic?: Sheet['pics'][number]
  used?: boolean
}

const WHITE = '#ffffff'
const BLUE = '#0080ff'
/** The middle of a piece of writing. */
const mid = (w: Word) => w.y - 0.3 * w.size
const inside = (b: { x: number; y: number; w: number; h: number }, w: Word) => w.x > b.x - 1 && w.x < b.x + b.w && mid(w) > b.y - 1 && mid(w) < b.y + b.h + 1
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/ ([,.;])/g, '$1').trim()
const small = (s: string) => tidy(s).toLowerCase().replace(/[’‘]/g, "'").replace(/:$/, '')

/** Writing in lines, top to bottom, each from left to right. */
function linesOf(words: readonly Word[]): Word[][] {
  const out: { at: number; words: Word[] }[] = []
  for (const w of [...words].sort((a, b) => mid(a) - mid(b))) {
    const last = out.at(-1)
    if (last && mid(w) - last.at < 4) last.words.push(w)
    else out.push({ at: mid(w), words: [w] })
  }
  return out.map((l) => l.words.sort((a, b) => a.x - b.x))
}
const lineText = (l: readonly Word[]) => tidy(l.map((w) => (w.tick ? '✓' : w.s)).join(' '))
const textOf = (words: readonly Word[]) => tidy(linesOf(words).map(lineText).join(' '))

/** Lines as they were typed: one that stops short of the edge was ended there, and one that does not ran on. */
function flow(words: readonly Word[], width: number): string {
  const lines = linesOf(words)
  return lines.reduce((s, l, i) => {
    const now = lineText(l)
    if (!i) return now
    const was = lines[i - 1]
    const first = (l[0].w * (l[0].s.trim().split(/\s/)[0].length + 1)) / Math.max(1, l[0].s.length)
    const end = was.at(-1)!
    return `${s}${end.x + end.w - was[0].x + first < width - 6 ? '\n' : ' '}${now}`
  }, '')
}

/** The part of each line that is next to a box, without what is further along and belongs to another. */
function nextTo(words: readonly Word[], side: 'left' | 'right'): Word[] {
  return linesOf(words).flatMap((l) => {
    const from = side === 'left' ? l : [...l].reverse()
    const cut = from.findIndex((w, i) => i > 0 && (side === 'left' ? w.x - (from[i - 1].x + from[i - 1].w) : from[i - 1].x - (w.x + w.w)) > 40)
    return cut < 0 ? from : from.slice(0, cut)
  })
}

interface Page {
  n: number
  sheet: Sheet
  cells: Cell[]
  /** The writing that is in no box, which is what the form itself says. */
  form: Word[]
  bars: { at: number; title: string }[]
}

function pageOf(sheet: Sheet, n: number): Page {
  const white = sheet.boxes.filter((b) => b.fill === WHITE && b.line)
  const blue = sheet.boxes.filter((b) => b.fill === BLUE)
  const size = (b: Box) => b.w * b.h
  const smallest = (list: readonly Box[], w: Word) => list.filter((b) => inside(b, w)).sort((a, b) => size(a) - size(b))[0]
  const bars = blue.map((b) => ({ at: b.y, title: small(textOf(sheet.words.filter((w) => inside(b, w) && w.x > b.x + 14))) })).sort((a, b) => a.at - b.at)
  const cells: Cell[] = white.map((box) => ({ box, page: n, sec: bars.filter((b) => b.at <= box.y).at(-1)?.title ?? '', under: '', label: '', words: [] }))
  const form: Word[] = []
  // a full stop by itself is a slip on the form
  const upright = sheet.words.filter((w) => !w.up && w.s.trim() !== '.')
  for (const w of upright) {
    const b = smallest(white, w)
    if (b) cells[white.indexOf(b)].words.push(w)
    else if (!smallest(blue, w)) form.push(w)
  }
  for (const c of cells) {
    const b = c.box
    c.pic = sheet.pics.find((p) => p.w < b.w + 4 && inside(b, { s: '', x: p.x + p.w / 2, y: p.y + p.h / 2, w: 0, size: 0 }))
    const level = (o: Box) => o.y < b.y + b.h - 1 && o.y + o.h > b.y + 1
    const round = cells.find((o) => o !== c && o.box.x <= b.x && o.box.y <= b.y && o.box.x + o.box.w >= b.x + b.w && o.box.y + o.box.h >= b.y + b.h && size(o.box) > size(b))
    // from the box before it on the same line
    const from = Math.max(0, ...white.filter((o) => o !== b && o !== round?.box && level(o) && o.x + o.w <= b.x + 1).map((o) => o.x + o.w))
    const beside = (w: Word) => w.x >= from - 1 && w.x + w.w <= b.x + 4 && mid(w) > b.y - 2 && mid(w) < b.y + b.h + 2
    let by = nextTo(form.filter(beside), 'right')
    if (round) {
      // one box in another has what it is written in the big one, where it is no part of what that says
      by = round.words.filter((w) => beside(w) && /:\s*$/.test(w.s))
      round.words = round.words.filter((w) => !by.includes(w))
    }
    if (!by.length) by = nextTo(form.filter((w) => w.x > b.x - 4 && w.x < b.x + b.w && mid(w) > b.y - 14 && mid(w) < b.y + 1), 'left')
    c.label = small(textOf(by))
    const heads = form.filter((w) => w.size < 7.6 && w.x < b.x + 2 && mid(w) < b.y + 1 && (bars.filter((x) => x.at <= w.y).at(-1)?.title ?? '') === c.sec)
    const low = Math.max(...heads.map((w) => w.y))
    c.under = small(heads.filter((w) => low - w.y < 3).sort((x, y) => y.x - x.x)[0]?.s ?? '')
  }
  return { n, sheet, cells, form, bars }
}

// ───────────────────────── which box is which ─────────────────────────

type Way = 'text' | 'date' | 'yes' | 'tick' | 'unit'
interface Rule {
  sec: RegExp
  label: RegExp
  id: string
  as?: Way
  under?: RegExp
}
const r = (sec: RegExp, label: RegExp, id: string, as: Way = 'text', under?: RegExp): Rule => ({ sec, label, id, as, under })

const CLIENT = /client|person ordering/
const PLACE = /details .*of the installation/
const SUPPLY = /supply characteristics/
const PARTS = /particulars of/
const ROD = /earth electrode/
const RULES: Rule[] = [
  r(CLIENT, /^client|^name/, 'clientName'),
  r(CLIENT, /address/, 'clientAddress'),
  r(CLIENT, /phone/, 'clientPhone'),
  r(CLIENT, /e-?mail/, 'clientEmail'),
  r(PLACE, /installation address/, 'siteAddress'),
  r(PLACE, /occupier/, 'occupier'),
  r(PLACE, /description of premises|type of premises/, 'premises'),
  r(PLACE, /extent of the installation/, 'extent'),
  r(PLACE, /age of wiring/, 'wiringAge', 'unit'),
  r(PLACE, /if yes/, 'alterationsAge', 'unit'),
  r(PLACE, /evidence of additions/, 'alterations', 'yes'),
  r(PLACE, /records available/, 'recordsAvailable', 'yes'),
  r(PLACE, /last inspection/, 'lastInspection', 'date'),
  r(/comments on existing/, /./, 'existingComments'),
  r(/^next inspection/, /./, 'nextInspection'),
  r(/reason for producing/, /^reason/, 'reason'),
  r(/reason for producing/, /date/, 'inspDateFrom', 'date'),
  r(/extent and limitations/, /^extent/, 'extent'),
  r(/extent and limitations/, /^agreed limitations/, 'agreedLimitations'),
  r(/extent and limitations/, /^agreed with/, 'agreedWith'),
  r(/extent and limitations/, /^operational/, 'operationalLimitations'),
  r(/summary of the condition/, /general condition/, 'generalCondition'),
  r(/summary of the condition/, /overall assessment/, 'overall'),
  r(/^recommendations/, /inspected and tested by/, 'nextInspectionDate', 'date'),
  r(/general condition/, /./, 'generalCondition'),
  r(/design/, /departures/, 'departures'),
  r(/design/, /risk assessment/, 'riskAssessment', 'yes'),
  r(/design/, /permitted exceptions/, 'permittedExceptions'),
  r(SUPPLY, /nominal frequency/, 'freq', 'unit'),
  r(SUPPLY, /prospective fault/, 'ipf', 'unit'),
  r(SUPPLY, /loop impedance/, 'ze', 'unit'),
  r(SUPPLY, /supply polarity/, 'polaritySupply', 'yes'),
  r(SUPPLY, /^bs ?\(en\)/, 'supplyBs'),
  r(SUPPLY, /^type/, 'supplyType'),
  r(SUPPLY, /rated current/, 'supplyRating', 'unit'),
  r(PARTS, /^type/, 'electrodeType'),
  r(PARTS, /^location/, 'electrodeLocation', 'text', ROD),
  r(PARTS, /resistance to earth/, 'electrodeRa', 'unit'),
  r(PARTS, /method of measurement/, 'electrodeMethod'),
  r(PARTS, /maximum demand/, 'maxDemand', 'unit'),
  r(PARTS, /^location/, 'mainLocation'),
  r(PARTS, /^bs ?\(en\)/, 'mainBs'),
  r(PARTS, /number of poles/, 'mainPoles'),
  r(PARTS, /^current rating/, 'mainRating', 'unit'),
  r(PARTS, /device rating/, 'mainFuse', 'unit'),
  r(PARTS, /voltage rating/, 'mainVoltage', 'unit'),
  r(PARTS, /rcd type/, 'mainRcdType'),
  r(PARTS, /residual operating/, 'mainIdn', 'unit'),
  r(PARTS, /time delay/, 'mainDelay', 'unit'),
  r(PARTS, /operating time/, 'mainTime', 'unit'),
  r(PARTS, /material/, 'bondMaterial', 'text', /bonding/),
  r(PARTS, /csa/, 'bondCsa', 'unit', /bonding/),
  r(PARTS, /verified/, 'bondVerified', 'yes', /bonding/),
  r(PARTS, /material/, 'earthMaterial'),
  r(PARTS, /csa/, 'earthCsa', 'unit'),
  r(PARTS, /verified/, 'earthVerified', 'yes'),
  r(PARTS, /to water/, 'bondWater', 'tick'),
  r(PARTS, /to gas/, 'bondGas', 'tick'),
  r(PARTS, /to oil/, 'bondOil', 'tick'),
  r(PARTS, /structural/, 'bondSteel', 'tick'),
  r(PARTS, /lightning/, 'bondLightning', 'tick'),
  r(PARTS, /other service/, 'bondOther'),
]
const MAKER = /contractor|declaration/
const COMPANY: [RegExp, keyof Copied['company']][] = [
  [/trading title/, 'name'],
  [/address/, 'address'],
  [/postcode/, 'postcode'],
  [/registration/, 'registration'],
  [/phone/, 'phone'],
]
const BOARD: [RegExp, string, Way][] = [
  [/db reference/, 'name', 'text'],
  [/^location/, 'location', 'text'],
  [/supplied from/, 'suppliedFrom', 'text'],
  [/ocpd.*bs ?\(en\)/, 'ocpdBs', 'text'],
  [/^type$/, 'ocpdType', 'text'],
  [/rating/, 'ocpdRating', 'unit'],
  [/phases/, 'phases', 'text'],
  [/supply polarity/, 'polarity', 'yes'],
  [/phase sequence/, 'phaseSeq', 'yes'],
  [/^zs? ?at db|^zdb/, 'zdb', 'unit'],
  [/^[il]pf at db/, 'ipf', 'unit'],
]
const INSTRUMENTS: [RegExp, string][] = [
  [/multi-?function/, 'instMft'],
  [/insulation/, 'instInsulation'],
  [/continuity/, 'instContinuity'],
  [/electrode/, 'instElectrode'],
  [/loop/, 'instLoop'],
  [/rcd/, 'instRcd'],
]

const UNIT = /^(v|a|amps?|hz|ka|ma|ms|mm|mm2|mm²|[ω\u2126]|years?)\.?$/i
const TICK = '✓'
const NONE = 'N/A'
const isTick = (c: Cell) => c.words.some((w) => w.tick)

/** A day as it is kept here, or what it says instead. */
export function dayOf(s: string): string {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s.trim())
  return m && +m[2] <= 12 && +m[1] <= 31 ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s.trim()
}

/** What is in a box. */
function said(c: Cell, as: Way = 'text'): unknown {
  if (as === 'tick') return isTick(c) ? true : textOf(c.words)
  if (as === 'yes') return isTick(c) ? 'Yes' : textOf(c.words)
  if (as === 'date') return dayOf(textOf(c.words))
  if (as !== 'unit') return flow(c.words, c.box.w)
  // what it is measured in is printed in the box after the figure, and the 2 of mm² after that
  const line = linesOf(c.words.filter((w) => w.s.trim() !== '2' || !c.words.some((m) => /^mm/.test(m.s.trim()) && m.x < w.x))).flat()
  while (line.length > 1 && UNIT.test(line.at(-1)!.s.trim())) line.pop()
  const s = tidy(line.map((w) => w.s).join(' '))
  if (UNIT.test(s)) return ''
  return s.replace(/^([<>]?\s*\d+(?:\.\d+)?)\s*(\S+)$/, (all, n: string, u: string) => (UNIT.test(u) ? n : all))
}

/** What was ticked out of some boxes: N/A where every one says so, and nothing where none says anything. */
function ticked(cells: readonly (Cell | undefined)[], says: (ticks: number[]) => string): string {
  const on = cells.flatMap((c, i) => (c && isTick(c) ? [i] : []))
  const all = cells.filter((c): c is Cell => !!c)
  return on.length ? says(on) : all.length && all.every((c) => textOf(c.words) === NONE) ? NONE : ''
}

// ───────────────────────── the schedules ─────────────────────────

const OUTCOME: Record<string, string> = { pass: '✓', '✓': '✓', fail: '✗', x: '✗', 'n/a': NONE, na: NONE, lim: 'LIM', 'n/v': 'N/V', nv: 'N/V' }
const wordsIn = (s: string) => new Set(s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w.length > 2))
/** Whether two say the same thing, near enough. */
function alike(a: string, b: string): boolean {
  const [x, y] = [wordsIn(a), wordsIn(b)]
  const both = [...x].filter((w) => y.has(w)).length
  return both >= 0.6 * Math.max(1, Math.min(x.size, y.size))
}

interface Line {
  no: string
  text: string
  outcome: string
  box: boolean
  note: boolean
}
/** A schedule of inspections, a line for each item, each heading and each note. */
function inspected(page: Page, cells: readonly Cell[]): Line[] {
  const outcomes = cells.filter((c) => c.box.w < 60 && c.box.x > page.sheet.w * 0.8)
  if (!outcomes.length) return []
  const edge = Math.min(...outcomes.map((c) => c.box.x))
  const top = Math.min(...page.bars.filter((b) => b.title === cells[0].sec).map((b) => b.at)) + 14
  const all = [...page.form, ...cells.flatMap((c) => c.words)].filter((w) => w.y > top)
  const end = Math.min(...all.filter((w) => /^\s*(inspected by|outcomes$|all boxes must)/i.test(w.s)).map((w) => w.y - 3), page.sheet.h)
  const lines = linesOf(all.filter((w) => w.y < end && !/^\s*(item|description|outcome)\s*$/i.test(w.s)))
  const out: (Line & { last: number; size: number; till: number })[] = []
  for (const l of lines) {
    const at = mid(l[0])
    const no = l.find((w) => w.x < 62 && /^\s*\d+(\.\d+)+\s*$/.test(w.s))
    const words = l.filter((w) => w !== no && w.x < edge)
    const result = l.filter((w) => w.x >= edge)
    const row = cells.find((c) => at > c.box.y - 1 && at < c.box.y + c.box.h + 1)
    const was = out.at(-1)
    const [text, size] = [lineText(words), words[0]?.size ?? 9]
    // the rest of the one above: in the same row, or the rest of a heading or of a note
    if (was && !no && !result.length && (row ? at < was.till : !was.box && size === was.size && at - was.last < 13)) {
      was.text = tidy(`${was.text} ${text}`)
      was.last = at
      continue
    }
    out.push({ no: no?.s.trim() ?? '', text, outcome: tidy(result.map((w) => (w.tick ? 'pass' : w.s)).join(' ')), box: !!row, note: !row && !no, last: at, size, till: row ? row.box.y + row.box.h : 0 })
  }
  for (const c of cells) if (c.box.y < end) c.used = true
  return out
}

/** The same as the items of this app's own list, and in full where that has none like it. */
function listOf(lines: readonly Line[], own: readonly CheckItem[], data: Record<string, unknown>): void {
  const list: (string | CheckItem)[] = []
  let more = 0
  for (const l of lines) {
    const known = own.find((x) => (l.note ? !!x.note : !x.note && !!x.head === !l.box && itemLabel(x.no, own) === l.no) && !list.includes(x.no) && (x.typed ? true : alike(x.text, l.text)))
    const no = known?.no ?? `o${++more}`
    const ref = /\s*\(((?:Sections? |Chap(?:ter)? )?\d[^()]*)\)\s*$/.exec(l.text)
    list.push(known ? known.no : { no, as: l.no, text: ref ? l.text.slice(0, ref.index) : l.text, ...(ref ? { ref: ref[1] } : {}), ...(l.box ? {} : { head: true }), ...(l.note ? { note: true } : {}) })
    if (known?.typed) data[sayKey('insp', no)] = l.text
    if (l.box) data[chkKey('insp', no)] = OUTCOME[l.outcome.toLowerCase()] ?? l.outcome
  }
  data[listKey('insp')] = list
}

/** Where the columns of the schedule of circuits begin, as they are ruled, and what is written over some of them. */
const EDGES = [29.8, 58.1, 198.4, 218.3, 238.1, 258, 279.2, 300.5, 320.3, 360, 377, 396.9, 416.7, 439.4, 479.1, 496.1, 515.9, 532.9, 554.2, 575.4, 596.7, 618, 639.2, 660.5, 684.6, 708.7, 729.9, 751.2, 772.4, 792.3, 812.4]
const OVER: [RegExp, string][] = [
  [/^circuit number/i, 'no'],
  [/^type of wiring/i, 'wiring'],
  [/^reference method/i, 'method'],
  [/^points served/i, 'points'],
  [/^max disconnect/i, 'maxT'],
  [/^capacity/i, 'ka'],
  [/^permitted zs/i, 'maxZs'],
  [/^rated operating/i, 'rcdIdn'],
  [/^test voltage/i, 'irV'],
  [/^polarity/i, 'pol'],
  [/^time \(ms\)/i, 'rcdMs'],
  [/^test button/i, 'rcdBtn'],
  [/^manual test/i, 'afdd'],
]
function circuitsIn(page: Page, table: Cell): Row[] {
  const { x, w: wide } = table.box
  const edges = EDGES.map((e) => x + ((e - EDGES[0]) * wide) / (EDGES.at(-1)! - EDGES[0]))
  const colAt = (at: number) => CIRCUIT_COLS[edges.findIndex((e, i) => at >= e && at < (edges[i + 1] ?? 0))]?.id
  // laid out some other way, what is in a column cannot be told
  for (const [re, id] of OVER) {
    const over = page.sheet.words.find((w) => w.up && w.y < table.box.y + 4 && re.test(w.s.trim()))
    if (!over || colAt(over.x) !== id) throw new Error(`The column for ${id} is not where it was looked for.`)
  }
  const placed = table.words.map((w) => ({ w, id: colAt(w.x) === 'desc' ? 'desc' : colAt(w.x + w.w / 2) }))
  const at: number[] = placed.filter((p) => p.id === 'no').map((p) => mid(p.w))
  for (const p of placed) if (!at.some((y) => Math.abs(y - mid(p.w)) < 8)) at.push(mid(p.w))
  return at
    .sort((a, b) => a - b)
    .map((y) => {
      const mine = placed.filter((p) => at.reduce((best, k) => (Math.abs(k - mid(p.w)) < Math.abs(best - mid(p.w)) ? k : best)) === y)
      return Object.fromEntries(CIRCUIT_COLS.flatMap(({ id }) => ((s) => (s ? [[id, s]] : []))(textOf(mine.filter((p) => p.id === id).map((p) => p.w))))) as Row
    })
}

/** The observations on one page, each with its number and its code. */
function observed(table: Cell): { n: string; text: string; code: string }[] {
  const [left, right] = [table.box.x + 38, table.box.x + table.box.w - 56]
  const out: { n: string; code: string; words: Word[] }[] = []
  for (const l of linesOf(table.words)) {
    const [n, code] = [lineText(l.filter((w) => w.x < left)), lineText(l.filter((w) => w.x >= right))]
    if (n || code || !out.length) out.push({ n, code, words: [] })
    out.at(-1)!.words.push(...l.filter((w) => w.x >= left && w.x < right))
  }
  return out.map((o) => ({ n: o.n, code: o.code, text: flow(o.words, right - left - 2) }))
}

// ───────────────────────── the whole of it ─────────────────────────

const COPY: Record<Copied['formId'], { items: readonly CheckItem[]; roles: string[] }> = { eic: { items: EIC_ITEMS, roles: ['design', 'construction', 'inspection'] }, eicr: { items: EICR_ITEMS, roles: ['inspector'] } }
const sentence = (s: string) => (s[0] ?? '').toUpperCase() + s.slice(1).toLowerCase()

export async function copyEasyCert(sheets: readonly Sheet[]): Promise<Copied | undefined> {
  const pages = sheets.map(pageOf)
  const first = pages[0]
  if (!first) return undefined
  const titled = textOf(first.form.filter((w) => w.y < (first.bars[0]?.at ?? 0)))
  const formId = kindOf(titled)
  if (!formId) return undefined
  const { items, roles } = COPY[formId]
  const data: Record<string, unknown> = {}
  const see: string[] = []
  const also: string[] = []
  const company: Copied['company'] = { name: '', address: '', postcode: '', phone: '', registration: '' }
  const pictures = new Map<unknown, Promise<string>>()
  const picture = (c: Cell | undefined) => (c?.pic ? (pictures.get(c.pic) ?? pictures.set(c.pic, c.pic.get().then((p) => p?.data ?? '')).get(c.pic)!) : Promise.resolve(''))
  const cells = pages.flatMap((p) => p.cells)
  const find = (sec: RegExp, label: RegExp, under?: RegExp) => cells.find((c) => !c.used && sec.test(c.sec) && label.test(c.label) && (!under || under.test(c.under)))
  const take = (c: Cell | undefined): Cell | undefined => {
    if (c) c.used = true
    return c
  }

  const number = textOf(take(cells.find((c) => c.page === 0 && !c.sec && /certificate number|report number/.test(c.label)))?.words ?? [])

  // ── who signed: a row of name, position, signature and date, under what they signed for ──
  const signed = async (name: Cell) => {
    const row = cells.filter((c) => c.page === name.page && Math.abs(c.box.y - name.box.y) < 3)
    const of = (re: RegExp) => take(row.find((c) => re.test(c.label)))
    const [who, job, sign, day] = [of(/name$/), of(/^position/), of(/^signature/), of(/^date/)]
    return { name: who ? textOf(who.words) : '', position: job ? textOf(job.words) : '', signature: await picture(sign), date: day ? dayOf(textOf(day.words)) : '' }
  }
  type Signed = Awaited<ReturnType<typeof signed>>
  const put = (role: string, by: Signed) => (['name', 'position', 'signature', 'date'] as const).forEach((k) => (data[sigKey(role, k)] = by[k]))
  const testers: { page: number; by: Signed }[] = []
  let looked: Signed | undefined
  for (const c of cells) {
    if (c.used || !/(^|\W)name$/.test(c.label) || CLIENT.test(c.sec)) continue
    const over = textOf(pages[c.page].form.filter((w) => mid(w) > c.box.y - 14 && mid(w) < c.box.y + 1)).toLowerCase()
    const { page, sec } = c
    const by = await signed(c)
    if (/tested by/.test(sec)) testers.push({ page, by })
    else if (/schedule/.test(sec)) looked = by
    else if (formId === 'eicr') put(/authoris/.test(over) ? 'authoriser' : 'inspector', by)
    else {
      const which = roles.filter((x) => over.includes(x))
      for (const x of which.length ? which : roles) put(x, by)
    }
  }
  const main = roles.at(-1)!
  const same = (by: Signed) => (['name', 'position', 'signature', 'date'] as const).every((k) => by[k] === data[sigKey(main, k)])
  if (looked && !same(looked)) put('insp', looked)

  // ── the circuits, board by board, with what they were tested with ──
  const boards: BoardSched[] = []
  const used = new Map<string, string[]>()
  for (const p of pages) {
    const table = p.cells.find((c) => /circuit details/.test(c.sec) && c.box.w > 500 && c.box.h > 60)
    if (!table) continue
    table.used = true
    const here = p.cells.filter((c) => !c.used && /board details|circuit details/.test(c.sec))
    const f: Row = {}
    for (const [re, id, as] of BOARD) {
      const c = here.find((x) => !x.used && re.test(x.label))
      if (c) f[id] = String(said(take(c)!, as))
    }
    const surge = ['t1$', 't2$', 't3$', '^n/a$'].map((k) => take(here.find((c) => !c.used && c.box.w < 60 && new RegExp(k).test(c.label))))
    if (surge.some(Boolean)) f.spdType = ticked(surge, (on) => (on.includes(3) ? NONE : `T${on.map((i) => i + 1).join('+')}`))
    const status = take(here.find((c) => !c.used && /status indicator/.test(c.label)))
    if (status) f.spdStatus = isTick(status) ? 'Operational' : textOf(status.words)
    const other = take(here.find((c) => !c.used && c.box.y > table.box.y + table.box.h - 2))
    if (other && textOf(other.words) !== NONE) f.other = textOf(other.words)
    const circuits = circuitsIn(p, table)
    // a page that is only more circuits goes on from the board before it
    const last = boards.at(-1)
    if (last && !p.bars.some((b) => /board details/.test(b.title)) && last.f.name === f.name) last.circuits.push(...circuits)
    else boards.push({ id: `b${boards.length + 1}`, f, circuits })
    const board = boards.at(-1)!
    for (const [re, id] of INSTRUMENTS) {
      const c = take(p.cells.find((x) => !x.used && /test instruments/.test(x.sec) && re.test(x.label)))
      const s = c && textOf(c.words)
      if (s !== undefined && !used.get(id)?.includes(s)) used.set(id, [...(used.get(id) ?? []), s])
    }
    const by = testers.find((t) => t.page === p.n)?.by
    if (by && !same(by)) Object.assign(board.f, { byName: by.name, byPosition: by.position, byDate: by.date, bySignature: by.signature })
  }
  if (boards.length) data.boards = boards
  for (const [id, list] of used) data[id] = list.filter((s, _, all) => s || all.length === 1).join(', ')

  // ── what was inspected, and what was found ──
  const lines = pages.flatMap((p) => {
    const mine = p.cells.filter((c) => !c.used && /schedule of inspections|inspection schedule/.test(c.sec))
    return mine.length ? inspected(p, mine) : []
  })
  if (lines.length) listOf(lines, items, data)
  const obs: ObsRow[] = []
  for (const p of pages) {
    const mine = p.cells.filter((c) => /observations and recommendations/.test(c.sec))
    const table = mine.find((c) => c.box.w > 400 && c.box.h > 60)
    if (!table) continue
    table.used = true
    // the boards have a page of these each, with the board over it
    const over = linesOf(p.form.filter((w) => w.y < p.bars[0].at)).map(lineText)
    const board = over.some((s) => /^observations and recommendations/i.test(s)) ? over.filter((s) => !/^observations and/i.test(s)).join(' ') : ''
    const rows = observed(table)
    for (const o of rows) {
      const about = /^(\d+(?:\.\d+)+)\s+(?=\D)/.exec(o.text)
      const item = about && items.find((x) => !x.head && itemLabel(x.no, items) === about[1])
      obs.push({ code: o.code.toUpperCase(), text: item ? o.text.slice(about[0].length) : o.text, where: '', item: item ? item.no : '', n: o.n, ...(board ? { board } : {}) })
    }
    for (const c of mine) {
      if (c.used || c.box.w > 60) continue
      const right = textOf(nextTo(p.form.filter((w) => w.x > c.box.x + c.box.w && Math.abs(mid(w) - (c.box.y + c.box.h / 2)) < 7), 'left'))
      if (/no items adversely/i.test(right) && isTick(c) && rows.length) see.push('It is ticked that nothing affects electrical safety, and there are observations under it.')
      if (/no items adversely|following observations/i.test(right) || /^(c[123]|fi)$/i.test(textOf(c.words))) c.used = true
    }
    // what each code asks for is counted here from the observations, so it is only said where the two are not the same
    for (const [code, asks] of ASKS) {
      const c = take(mine.find((x) => !x.used && x.label.startsWith(asks.toLowerCase())))
      const [has, is] = [c ? textOf(c.words) : '', rows.filter((o) => o.code.toUpperCase() === code).map((o) => o.n)]
      if (c && (has === NONE ? '' : has.replace(/[\s,]+/g, ' ')) !== is.join(' ')) {
        also.push(`${board ? `${board}: ` : ''}${asks}: ${has || 'left empty'}`)
        see.push(`${asks}: it says ${has || 'nothing'}, and the observations with ${code} are ${is.join(', ') || 'none'}.`)
      }
    }
  }
  if (formId === 'eicr') data.obs = obs

  // ── boxes that are ticked out of several ──
  const row = (sec: RegExp, labels: RegExp[], under?: RegExp) => labels.map((l) => take(find(sec, l, under)))
  const EARTHS = ['TN-C-S', 'TN-S', 'TN-C', 'TT', 'IT']
  const earths = row(SUPPLY, EARTHS.map((e) => new RegExp(`(^|\\W)${e.toLowerCase()}$`)))
  if (earths.some(Boolean)) data.earthing = ticked(earths, (on) => on.map((i) => EARTHS[i]).join(' and '))
  const LIVE = ['1-phase, 2-wire', '2-phase, 3-wire', '3-phase, 3-wire', '3-phase, 4-wire']
  const live = row(SUPPLY, LIVE.map((l) => new RegExp(l.replace(/^(\d)-phase, (\d)-wire$/, '$1-phase ?\\($2-wire\\)'))))
  const odd = take(find(SUPPLY, /^other/))
  if (live.some(Boolean)) {
    const more = odd ? (isTick(odd) ? '' : textOf(odd.words)) : ''
    const other = !!odd && (isTick(odd) || (!!more && more !== NONE))
    data.liveConductors = other ? 'Other' : ticked(live, (on) => on.map((i) => LIVE[i]).join(' and '))
    if (other) data.liveOther = [...live.flatMap((c, i) => (c && isTick(c) ? [LIVE[i]] : [])), more].filter(Boolean).join(', ')
  }
  const volts = take(find(SUPPLY, /nominal voltage/))
  if (volts) {
    const [a, b] = String(said(volts, 'unit')).split(/\s*\/\s*(?!A)/)
    // one figure is both of them where there is one phase, and the one it can be where there are three
    if (b) [data.u, data.u0] = [a, b]
    else if (/^3/.test(String(data.liveConductors)) && /\d/.test(a)) data[Number(a) > 300 ? 'u' : 'u0'] = a
    else data.u = data.u0 = a
  }
  const means = row(PARTS, [/distributor's facility/, /earth electrode$/])
  if (means.some(Boolean)) data.meansEarthing = ticked(means, (on) => (on.length > 1 ? "Distributor's facility and installation earth electrode" : on[0] ? 'Installation earth electrode' : "Distributor's facility"))
  const works = row(PLACE, [/new installation$/, /^addition to/, /^alteration to/])
  if (works.some(Boolean))
    data.workType = ticked(works, (on) => (on.join() === '1,2' ? 'Addition and alteration to an existing installation' : on.map((i) => ['New installation', 'Addition to an existing installation', 'Alteration to an existing installation'][i]).join(', ')))

  // ── all the rest, one box at a time ──
  for (const c of cells) {
    if (c.used) continue
    const who = MAKER.test(c.sec) && COMPANY.find(([re]) => re.test(c.label))
    if (who) {
      company[who[1]] = String(said(take(c)!))
      continue
    }
    const rule = RULES.find((x) => x.sec.test(c.sec) && x.label.test(c.label) && (!x.under || x.under.test(c.under)) && data[x.id] === undefined)
    if (rule) data[rule.id] = said(take(c)!, rule.as)
  }
  const span = /^(\S+)\s*(?:-|–|to|and|&)\s*(\S+)$/.exec(String(data.inspDateFrom ?? ''))
  if (span && dayOf(span[1]) !== span[1] && dayOf(span[2]) !== span[2]) [data.inspDateFrom, data.inspDateTo] = [dayOf(span[1]), dayOf(span[2])]

  // ── photos, each with what is written under it: on pages with no headings, so not a logo ──
  const photos: Copied['photos'] = []
  for (const p of pages) {
    if (p.bars.length) continue
    for (const pic of p.sheet.pics.filter((x) => x.w > 60 && x.h > 60)) {
      const got = await pic.get()
      const below = p.cells.filter((c) => !c.used && c.box.y > pic.y + pic.h - 30 && c.box.y < pic.y + pic.h + 40 && c.box.x < pic.x + pic.w && c.box.x + c.box.w > pic.x).sort((a, b) => a.box.y - b.box.y)[0]
      if (got) photos.push({ data: got.data, caption: textOf(take(below)?.words ?? []) })
      else see.push(`A photo on page ${p.n + 1} could not be read. It is still on the original.`)
    }
  }

  // ── anything with no box here ──
  let odds = 0
  for (const c of cells) {
    const s = textOf(c.words)
    if (c.used || !s || s === NONE) continue
    also.push(`${sentence(c.label || c.sec) || `Page ${c.page + 1}`}: ${s === TICK ? 'ticked' : s}`)
    odds++
  }
  for (const p of pages) {
    if (p.bars.length || p.sheet.pics.length || /guidance|notes for recipients/i.test(textOf(p.form))) continue
    const s = linesOf(p.form.filter((w) => !/tysoft|^\s*(ref|page):/i.test(w.s) && !/^\s*this form is based/i.test(w.s))).map(lineText)
    if (s.length) also.push(s.join('\n'))
  }
  // most of it not known: it is some other form, and stays the PDF it is
  if (odds > 15 || !cells.length || !lines.length) return undefined
  if (also.length) data.also = also.join('\n')
  if (odds) see.push(`${odds === 1 ? 'One box has' : `${odds} boxes have`} no place on the form here. What ${odds === 1 ? 'it says is' : 'they say is'} at the end, under “Also on the original”.`)
  if (typeof data.siteAddress === 'string' && !data.siteAddress && data.clientAddress) {
    data.siteAddress = data.clientAddress
    see.push('The installation address was left empty on it, so the client’s is used.')
  }
  if (typeof data.overall === 'string') data.overall = data.overall.toUpperCase()

  const everything = first.form.map((w) => w.s).join(' ').replace(/\s+/g, ' ')
  const standard = /BS 7671:\d{4}(?:\+A\d+:\d{4})*(?:,| \(IET Wiring Regulations\))?(?: as)? amended to \d{4}/.exec(everything)?.[0] ?? /BS 7671:\d{4}(?:\+A\d+:\d{4})*/.exec(everything)?.[0] ?? 'BS 7671'
  const model = pages.map((p) => p.form.find((w) => /^\s*this form is based/i.test(w.s))?.s.trim()).find(Boolean)
  const issued = String(data[sigKey(main, 'date')] ?? '')
  const upTo = /up to \d+ ?a supply/i.exec(titled)?.[0].toLowerCase().replace(/(\d+) ?a/, '$1 A')
  const list = pages.flatMap((p) => p.bars).find((b) => /domestic|premises with/.test(b.title))?.title
  return {
    formId,
    number,
    ...(/^\d{4}-/.test(issued) ? { issued } : {}),
    data,
    company,
    from: {
      app: EASYCERT,
      standard,
      ...(model ? { model } : {}),
      ...(upTo ? { title: `Electrical Installation Condition Report – ${upTo}` } : {}),
      ...(list ? { schedule: sentence(list.replace(/(\d+) ?a\b/, '$1 A')).replace(/(\d+) a\b/, '$1 A') } : {}),
    },
    photos,
    see,
  }
}
