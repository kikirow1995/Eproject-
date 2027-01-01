// What looks out of place on a certificate that has been filled in: figures that cannot both be so, a letter in the box beside
// its own, a pass next to a reading that fails, a date the wrong way round. What is only missing is for the check to say. It all
// goes by the ids of the boxes and columns, so that any form that has them is looked at, and one copied from another app too.
// None of it is taken for a fact: whoever was there knows, and can say that it is right as it is.

import { dateOdd, oddBoard, oddReadings, slack, supplyOdd, supplyOnJob, usualMost, type Line, type Lined, type Odd } from '../elec/odd'
import { rcdOf } from '../elec/calc'
import { IR_MIN_MOHM, plainIr, R20, RCD_MAX_MS, THOUSANDS } from '../elec/bs7671'
import { saidOf } from '../model/supply'
import type { Basis, Certificate, Circuit, Project } from '../model/types'
import { mayBeAbsent, saidNone } from './absent'
import type { CheckRow } from './check'
import { breakerBy, putRight, slips, slipWords, wayWords, withBoxes } from './device'
import { addMonths, dueFrom, intervalMonths } from './due'
import { devicesListed } from './equipment'
import { verdictOf } from './front'
import { isCrossed, itemsOf, type List } from './lists'
import { areaOf, operatorOf } from './operators'
import { askedFor, blank, boards, chkKey, expectedIn, isSpare, itemLabel, observations, partsOn, reading, remKey, rolesOn, rows, rowsOf, sigKey, str, tblKey, type BoardSched, type CheckItem, type FieldDef, type FormDef, type Row, type SectionDef } from './schema'

type Data = Record<string, unknown>
type Table = Extract<SectionDef, { kind: 'table' }>
export type Boxes = Map<string, { section: string; def: FieldDef }>

/** Every box that is on it, with the part it is in: some are only there where another says so. */
export function boxesOn(parts: readonly SectionDef[], data: Data): Boxes {
  const where: Boxes = new Map()
  for (const sec of parts) if (sec.kind === 'fields') for (const f of askedFor(sec.fields, data)) if (!where.has(f.id)) where.set(f.id, { section: sec.id, def: f })
  return where
}

/** What a row of the check goes by: the certificate, where on it, and which rule it is. Never its words, nor where on a list it stands. */
export const boxKey = (cert: Pick<Certificate, 'id'>, at: string, code: string): string => `q:${cert.id}:${at}:${code}`
/** What a board goes by: its own id, so that what was said of it stays with it when another one is taken off or put before it, or its place where that is no help. */
export const boardIs = (all: readonly BoardSched[], i: number): string => {
  const { id } = all[i]
  return id && !id.includes(':') && all.every((b, k) => k === i || b.id !== id) ? id : `#${i}`
}
export const boardKey = (cert: Pick<Certificate, 'id'>, all: readonly BoardSched[], i: number, code: string): string => `b:${cert.id}:${boardIs(all, i)}:${code}`
/** The number or the tag of a line, where no other line has the same, or else its place. */
const nameIn = (list: readonly Row[], i: number, ids: readonly string[]): string => {
  const id = ids.map((k) => (list[i][k] ?? '').trim()).find(Boolean)
  return id && ids.every((k) => list.every((r, j) => j === i || (r[k] ?? '').trim() !== id)) ? id : `r${i}`
}
export const lineKey = (cert: Pick<Certificate, 'id'>, all: readonly BoardSched[], board: number, i: number, code: string): string => `t:${cert.id}:${boardIs(all, board)}:${nameIn(all[board].circuits, i, ['no'])}:${code}`
/** Where a line has nothing but its place to be known by, what is on it is part of what was looked at: another one that comes to stand there is asked about afresh. */
export const placed = (key: string, mark: Basis, what: string | undefined): Basis => (/:r\d+:[^:]+$/.test(key) && what?.trim() ? { ...mark, of: [...(mark.of ?? []), what.trim()] } : mark)
/** The same finding about a circuit of the job: the job's own name for it, so that it is looked at once, there or here. */
export const jobKey = (circuit: string, code: string): string => `t:${circuit}:${code}`

/** The lines that speak for a circuit of the job. Where two of them came from the one circuit it is the first: the other goes by a name of its own, or what is said of one would be taken as said of both. */
export function linesOfJob(list: readonly BoardSched[]): ReadonlySet<Row> {
  const had = new Set<string>()
  return new Set(list.flatMap((b) => b.circuits.filter((r) => !!r.cid && !had.has(r.cid) && !!had.add(r.cid))))
}

/** As much of it as there is room for in a line, to the end of a word. */
export const short = (words: string): string => {
  const t = words.trim()
  return t.length > 64 ? `${t.slice(0, 63).replace(/[\s,;:(–—-]+\S*$/, '')}…` : t
}

/** An item of a list as it is spoken of: by its number, or by what it says where it is shown without one. */
export const itemSaid = (no: string, items: readonly CheckItem[]): string => {
  const it = items.find((x) => x.no === no)
  const [label, text] = [itemLabel(no, items), it?.text.trim() ?? '']
  return label || !text ? `item ${label || no}` : `“${short(text)}”`
}
/** So many of them, with what they do: "items 4.1 to 4.3 are". Of those that go by what they say, two are named where that is not too much to read. */
const itemsAre = (nos: readonly string[], items: readonly CheckItem[]): string => {
  const said = nos.map((no) => itemSaid(no, items))
  if (nos.length === 1) return `${said[0]} is`
  const numbered = said.every((x) => x.startsWith('item '))
  if (nos.length > 6 || (!numbered && (nos.length > 2 || said.join('').length > 80))) return `${nos.length} items are`
  return numbered ? `items ${wayWords(said.map((x) => x.slice(5)))} are` : `${said.join(' and ')} are`
}

/** As after a colon: small, unless it is a name or letters that stand for something. */
export const small = (s: string): string => (/^(Z[a-z]|R\d|Ipf|IΔn|[A-Z]{2})/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
const list = (words: readonly string[]) => (words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)
const n = (v: number) => String(Number(v.toFixed(2)))
const N = String.raw`\s*[<>≥≤]?\s*\d+(?:[.,]\d+)?\s*`
const SEVERAL = new RegExp(`^${N}(?:(?:[/&;–-]|and|to)${N})+$`, 'i')
/** A unit as it is written at its shortest: "Mohms" and "meg" are MΩ, "secs" is s, "mm2" is mm². A small m is a thousandth, and a big one a million. */
const unitIs = (u: string): string => {
  const t = u.normalize().replace(/[\s.]/g, '').replace(/^K/, 'k').replace(/ohms?$/i, 'Ω').replace(/^mega?s?(?=Ω|$)/i, 'M').replace(/sec(ond)?s?$/i, 's').replace(/amps?$/i, 'A').replace(/volts?$/i, 'V')
  if (/^[kMG]$/.test(t)) return `${t}Ω`
  const [, is] = ([[/^R$/i, 'Ω'], [/^min(ute)?s?$/i, 'min'], [/^(h|hrs?|hours?)$/i, 'h'], [/^mm2?$/i, 'mm²'], [/^db\(?a?\)?$/i, 'dB(A)'], [/^kwp$/i, 'kW']] as const).find(([re]) => re.test(t)) ?? []
  return is ?? t
}
const KNOWN = /^([mkMG]?Ω|ms|s|min|h|[mk]?[AV]|k?W|mm²|dB\(A\)|Hz)$/
/** What else a figure is given in, by the unit of its box, and how much of that each one is. */
const OTHERS: Record<string, Record<string, number>> = { Ω: { mΩ: 0.001, kΩ: 1000 }, MΩ: { kΩ: 0.001, GΩ: 1000 }, ms: { s: 1000 }, kA: { A: 0.001 }, mA: { A: 1000 }, V: { kV: 1000 }, h: { min: 1 / 60 }, min: { h: 60 }, kW: { W: 0.001 } }
/** A reading of insulation: "1,000" is a thousand here, and not one and nothing over. */
const megohms = (v: unknown): number | undefined => reading(plainIr(str(v)))
interface Unread {
  /** What it would be put right. */
  to?: string
  /** It is only that its unit was typed after it. */
  unit?: boolean
  /** It has one after it that is not the unit of its box. */
  other?: boolean
}
/**
 * Something that was meant for a figure and is not one ("1..2", "O.35", "0.35 Ω", "500 kΩ" where it goes in MΩ), so that
 * nothing which goes by figures sees it. Two readings in one box, and what is said in place of one or beside it, are left alone.
 */
export function unread(v: string | undefined, unit: string): Unread | undefined {
  const t = (v ?? '').trim()
  if (!/\d/.test(t) || reading(t) !== undefined || SEVERAL.test(t)) return undefined
  const m = /^([<>≥≤+]?)\s*((?:[Oo](?=\s*[.,]))?[\d.,]+(?:\s+[.,]\d+)?)\s*(\+?)\s*(.*)$/.exec(t)
  if (!m) return /[a-z]{2}|n\s*\/\s*[av]\b/i.test(t) ? undefined : {}
  const [, sign, typed, plus, after] = m
  const [own, is] = [unitIs(unit), unitIs(after)]
  const mine = !after || is.toLowerCase() === own.toLowerCase()
  if (!mine && !KNOWN.test(is) && /\d|[a-z]{2}/i.test(after)) return undefined
  const over = plus || sign === '+'
  // "about 30+ years" is how it is known, and ">999" is how the end of a scale is written
  if (over && !/^(M?Ω|ms)$/.test(own)) return undefined
  const bad: Unread = !after ? {} : mine ? { unit: true } : KNOWN.test(is) ? { other: true } : {}
  const times = mine ? 1 : OTHERS[own]?.[is]
  const plain = typed.replace(/\s/g, '').replace(/^[Oo]/, '0').replace(/[.,]{2,}/, '.').replace(/^(?=[.,])/, '0').replace(/[.,]$/, '')
  // nobody has a loop of a thousand ohms and more: what was meant by the comma is for them to say
  const figure = own === 'Ω' && THOUSANDS.test(plain) ? undefined : megohms(plain)
  return figure === undefined || times === undefined ? bad : { ...bad, to: `${over ? '>' : sign}${Number((figure * times).toPrecision(6))}` }
}
const unreadWords = (v: string, under: string, unit: string, bad: Unread) =>
  `“${v.trim()}” under ${under} ${bad.unit ? 'has its unit in the box with it, so it is not checked' : bad.other ? `is not in ${unit}, so it is not checked` : 'is not a figure that can be checked'}.`
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
/** Nothing of the kind: not filled in, or said not to apply. */
const none = (v: unknown) => /^\s*(n\/?a|none|nil|no|-+|—)?\.?\s*$/i.test(str(v))
const ticked = (v: unknown): boolean | undefined => (v === '✓' || v === 'Yes' || v === 'Pass' ? true : isCrossed(v) ? false : undefined)

// ───────── The circuits ─────────

/** The sizes twin and earth is made in, with the earth that goes in each: a circuit in one of these pairs, in plain sheathed cable, is taken to be wired in it. */
const TWIN: Record<string, number> = { 1: 1, 1.5: 1, 2.5: 1.5, 4: 1.5, 6: 2.5, 10: 4, 16: 6 }
/** What can put a direct current back into the wiring, and so may need a type B RCD. */
const DC = /charg|\be\.?v\.?\b|\bcar\b|solar|\bpv\b|batter|inverter|heat ?pump|\blift\b|\bdrive|motor|\bups\b|laser|x-?ray/i

export interface On {
  /** The circuit of the job that it came from. */
  c?: Circuit
  p?: Project
  zdb?: number
  ipf?: number
  home?: boolean
  tt?: boolean
  /** The RCD that is looked at with its board: how much it trips at. A time on a line that has none of its own is the time of that one. */
  boardIdn?: number
}

/** The figures of one line of a schedule as plain numbers. What is not known, said not to apply or only expected is left out. */
export function lineOf(r: Row, on: On = {}): Line {
  const expected = new Set(expectedIn(r))
  const num = (k: string) => (expected.has(k) ? undefined : reading(r[k]))
  /** ">20" is only as far as the tester goes: with so little to go by, it says nothing. */
  const megs = (k: string) => {
    const v = expected.has(k) ? undefined : megohms(r[k])
    return /^\s*[>≥]/.test(r[k] ?? '') && (v ?? 0) < 200 ? undefined : v
  }
  const { c, p } = on
  const [live, cpc, idn] = [num('live'), num('cpc'), num('rcdIdn')]
  const name = `${r.desc ?? ''}`.trim()
  const made = breakerBy(r.bs) === 'RCBO'
  const from = c && p ? rcdOf(c, p.boards.find((b) => b.id === c.boardId), p) : undefined
  const has = made || idn !== undefined || !none(r.rcdBs) || (!none(r.rcdType) && !/^(lim|n\/?v)$/i.test(r.rcdType.trim()))
  const behind = !has && on.boardIdn !== undefined && num('rcdMs') !== undefined
  const ends = ['r1', 'rn', 'r2']
  return {
    ring: c ? c.kind === 'ring' : ends.some((k) => reading(r[k]) !== undefined) ? true : ends.every((k) => /^\s*n\/?a\s*$/i.test(r[k] ?? '')) ? false : undefined,
    live,
    cpc,
    te: c ? c.cable === 'te' : /^\s*a\s*$/i.test(r.wiring ?? '') && live !== undefined && TWIN[live] === cpc,
    dev: none(r.bs) ? undefined : { bs: r.bs, type: r.type ?? '', rating: num('rating'), ka: num('ka') },
    rcd: has || behind ? { type: r.rcdType ?? '', idn: behind ? on.boardIdn : idn, rating: num('rcdRating'), delayed: !!from?.delayed, shared: behind || (from ? from.board || !!from.up : !made && on.boardIdn !== undefined && on.boardIdn === idn) } : undefined,
    rcdBtn: ticked(r.rcdBtn),
    afddBtn: ticked(r.afdd),
    r1: num('r1'),
    rn: num('rn'),
    r2: num('r2'),
    r1r2: num('r1r2'),
    r2only: num('r2only'),
    irV: num('irV'),
    irLL: megs('irLL'),
    irLE: megs('irLE'),
    zs: num('zs'),
    maxZs: num('maxZs'),
    maxT: num('maxT'),
    rcdMs: num('rcdMs'),
    zdb: on.zdb,
    ipf: on.ipf,
    home: on.home,
    tt: on.tt,
    dc: c && (c.kind === 'ev' || c.kind === 'solar' || c.kind === 'motor') ? true : name ? DC.test(name) : undefined,
  }
}

/** The one circuit of a Minor Works, whose figures are in boxes of their own, as a line of a schedule. The names on the left are those of a line. */
export const MINOR: Record<string, string> = {
  live: 'liveCsa', cpc: 'cpcCsa', bs: 'devBs', type: 'devType', rating: 'devRating', ka: 'devKa', maxZs: 'maxZs', rcdBs: 'rcdBs', rcdType: 'rcdType', rcdIdn: 'rcdIdn', rcdRating: 'rcdRating',
  r1: 'ringR1', rn: 'ringRn', r2: 'ringR2', r1r2: 'r1r2', r2only: 'r2', irV: 'irV', irLL: 'irLL', irLE: 'irLE', zs: 'zs', rcdMs: 'rcdMs', rcdBtn: 'rcdBtn', afdd: 'afddBtn', wiring: 'wiringType', desc: 'circuitRef',
}
export function minorLine(data: Data): Row {
  const r: Row = Object.fromEntries(Object.entries(MINOR).map(([k, id]) => [k, str(data[id])]))
  const exp = new Set(expectedIn(data))
  if (exp.size) r.exp = Object.entries(MINOR).flatMap(([k, id]) => (exp.has(id) ? [k] : [])).join(',')
  return r
}

/** The readings of a schedule, by what each is called. */
const READ_OFF: [col: string, name: string, unit: string][] = [['r1', 'r1', 'Ω'], ['rn', 'rn', 'Ω'], ['r2', 'r2', 'Ω'], ['r1r2', 'R1+R2', 'Ω'], ['r2only', 'R2', 'Ω'], ['irLL', 'insulation, live to live', 'MΩ'], ['irLE', 'insulation, live to earth', 'MΩ'], ['zs', 'Zs', 'Ω'], ['maxZs', 'the maximum Zs', 'Ω'], ['rcdMs', 'the RCD’s time', 'ms']]
const name1 = (b: BoardSched, i: number) => b.f.name || `Schedule ${i + 1}`

// ───────── The lines of a table ─────────

/** What a line of each is called: one of them, and several. */
const CALLED: Record<string, [string, string]> = { items: ['Item', 'Items'], extinguishers: ['Extinguisher', 'Extinguishers'], luminaires: ['Luminaire', 'Luminaires'], fittings: ['Fitting', 'Fittings'], alarms: ['Alarm', 'Alarms'], strings: ['String', 'Strings'], devices: ['Device', 'Devices'], cables: ['Cable', 'Cables'] }
const NUMBERS = ['tag', 'no', 'ref', 'item', 'string', 'circuit']
/** What would say why something is not as it should be: on the line, and on the certificate as a whole. */
const NOTES = ['notes', 'comments', 'remarks', 'action', 'rectify', 'fault', 'defects']
const EXPLAINS = /defect|outstanding|variation|deviation|departure|compliances|action|remarks|comments|notes|controls|workdone|further/i

/** What is said over the signature of a record that somebody's safety hangs on: a cross on its list says that it is not so, whatever is written beside it. */
const DECLARED: Record<string, string> = { isolation: 'whoever signs says that it was isolated, secured and proved dead', risk: 'whoever signs says that the controls are in place' }
/** What each of these may be without and still comply, by what whoever signs it says: they are written in a place of their own, and a note beside a line that is crossed is not that place. */
const BUT_FOR: Record<string, string> = { 'fire-install': 'variation', 'fire-modify': 'variation', 'fire-domestic': 'variation', 'el-completion': 'deviation', 'el-small': 'deviation', 'el-existing': 'deviation' }

/** The columns of the tables that a figure goes in, and nothing else but what is said in place of one. */
const FIGURES = new Set(['earth', 'ir', 'leak', 'rcdMs', 'voc', 'isc', 'irr', 'vocStc', 'iscStc', 'irPos', 'irNeg', 'minutes', 'cont', 'kw1', 'kw2', 'kw3'])

/** What an item is held to on a portable appliance test: insulation, MΩ, and what may leak, mA. */
const LEAST: Record<string, number> = { I: 1, II: 2, 'II FE': 2, III: 0.25 }
/** What there is on the line of an item to set against a pass, and which box each of them is in, with what it should have been. */
function against(r: Row): { says: string[]; in: { col: string; why: string }[]; mark: { n: number[]; of: string[] } } {
  const [cls, ir, earth, leak, trip, fuse, needs] = [(r.cls ?? '').trim(), megohms(r.ir), reading(r.earth), reading(r.leak), reading(r.rcdMs), reading(r.fuse), reading(r.fuseNeeded)]
  const says: string[] = []
  const boxes: { col: string; why: string }[] = []
  const mark = { n: [] as number[], of: [] as string[] }
  const say = (col: string, what: string, why = '', figure?: number) => {
    const text = why ? `${what} (${why})` : what
    says.push(text)
    boxes.push({ col, why })
    if (figure === undefined) mark.of.push(text)
    else mark.n.push(figure)
  }
  const least = LEAST[cls] ?? 1
  // 0.1 Ω and the earth wire of its own lead, where that is written down as its length and size
  const lead = /(\d+(?:\.\d+)?)\s*m?\s*[×x*]\s*(\d+(?:\.\d+)?)/i.exec(r.lead ?? '')
  const wire = lead && R20[Number(lead[2])] ? (Number(lead[1]) * R20[Number(lead[2])]) / 1000 : undefined
  if (ir !== undefined && ir < least && !/^\s*[>≥]/.test(r.ir)) say('ir', `insulation of ${n(ir)} MΩ`, `the least is ${n(least)} MΩ${cls === 'I' && ir >= 0.3 ? ', but for a heater of 3 kW or more' : ''}`, ir)
  if (earth !== undefined && earth > (wire === undefined ? 0.5 : (0.1 + wire) * 1.1 + 0.02) && (cls === 'I' || !cls)) say('earth', `an earth of ${n(earth)} Ω`, `the most is 0.1 Ω and its lead${wire === undefined ? '' : `, ${n(wire)} Ω`}`, earth)
  // the fifth edition has one figure, for what flows in the earth and for what whoever touches it could feel, where there was one for each class
  if (leak !== undefined && leak > 5) say('leak', `${n(leak)} mA of leakage`, 'the most is 5 mA', leak)
  if (trip !== undefined && /^\s*[>≥]/.test(r.rcdMs)) say('rcdMs', 'an RCD that did not trip', `the most is ${RCD_MAX_MS} ms`)
  else if (trip !== undefined && trip > RCD_MAX_MS) say('rcdMs', `an RCD that took ${n(trip)} ms`, `the most is ${RCD_MAX_MS} ms`, trip)
  if (fuse !== undefined && needs !== undefined && fuse > needs) say('fuse', `a ${n(fuse)} A fuse`, `it needs ${n(needs)} A`, fuse)
  for (const [k, text] of [['visual', 'a visual inspection that it failed'], ['polarity', 'its polarity crossed'], ['works', 'a cross for how it works']]) if (isCrossed(r[k])) say(k, text)
  return { says, in: boxes, mark }
}
/** The boxes of a line that speak against a pass, each with what it should have been: what was read on an appliance or crossed on it, and an extinguisher that was condemned. */
export function againstPass(t: Pick<Table, 'columns'>, r: Row): { col: string; why: string }[] {
  const has = (...ids: string[]) => ids.every((id) => t.columns.some((c) => c.id === id))
  if (has('cls', 'ir', 'result')) return against(r).in
  return has('codes', 'result') && NOT_SERVICED.test(r.codes ?? '') ? [{ col: 'codes', why: '' }] : []
}
const NOT_SERVICED = /^(Condemned|Not serviced)$/
/** What is done with an appliance that has not passed. */
const NOT_PASSED = /^(taken out of use|sent for repair|scrapped|not found|in use|no access)$/i
/** What a string of panels has to be tested at, and the least its insulation may read, by its voltage with a quarter more for a cold bright day. */
const pvTest = (v: number): { at: number; least: number } => (v * 1.25 < 120 ? { at: 250, least: 0.5 } : { at: v * 1.25 <= 500 ? 500 : 1000, least: 1 })

/** The longest there usually is to the next one, in years, by what is being looked after. */
const LONGEST: Record<string, number> = { 'fire-service': 0.5, 'fire-domestic': 1, 'fire-domestic-service': 1, extinguishers: 1, 'el-completion': 1, 'el-small': 1, 'el-existing': 1, 'el-periodic': 1, 'el-monthly': 1, pat: 5 }
const CALLS: Record<string, 'service' | 'test' | 'visit'> = { 'fire-service': 'service', extinguishers: 'service', 'fire-domestic-service': 'visit', 'fire-domestic': 'test', 'el-completion': 'test', 'el-small': 'test', 'el-existing': 'test', 'el-periodic': 'test', 'el-monthly': 'test', pat: 'test' }

/** What a row says before it is put together: `alike` is what several with the same words are called when they are said once. */
export type Alike = { many: string; no: string }
/** `boxes`: what its press writes, box by box, so that one press can do it for several at once. */
export type Look = CheckRow & { alike?: Alike; boxes?: { at: string; now: string }[] }

/** Everything on it that looks out of place, whatever has been said about it before. Which of two that are about the same box is said, and what has been answered for, is for the check. */
export function looks(form: FormDef, cert: Certificate, p: Project, today: string): Look[] {
  const out: Look[] = []
  const { data } = cert
  const parts = partsOn(form, data)
  const where = boxesOn(parts, data)
  const num = (id: string) => (where.has(id) && !expectedIn(data).includes(id) ? reading(data[id]) : undefined)
  const word = (id: string) => (where.has(id) ? str(data[id]).trim() : '')
  // new work is certified as complying; a report says what was found, failures included
  const certifies = form.id === 'eic' || form.id === 'meiwc' || form.id === 'meiwc-many'
  // on a Minor Works that box is for what was read at the board
  const atOrigin = form.id === 'meiwc' || form.id === 'meiwc-many' ? undefined : num('ze')
  const levelOf = (l: Odd['level']): CheckRow['level'] => (l === 'fail' ? (certifies ? 'error' : 'warn') : l)
  const add = (code: string, level: CheckRow['level'], text: string, section: string, field: string | undefined, more: Partial<Look> = {}) =>
    out.push({ code, level, text: more.about ? `${more.about}: ${small(text)}` : text, section, field, key: boxKey(cert, field ?? section, code), can: true, ...more })
  /** One about a box, by its name. */
  const box = (code: string, level: CheckRow['level'], field: string, text: string, more: Partial<Look> = {}) => where.has(field) && add(code, level, text, where.get(field)!.section, field, more)

  const premises = word('premises')
  const rented = form.variant === 'rented'
  // one that is here by itself starts as a home, and that is nobody's word for it
  const home = rented || (premises ? premises === 'Domestic' : p.premises !== 'domestic' ? false : p.only ? undefined : true)
  const tt = word('earthing') === 'TT'

  // ── figures that nothing which goes by figures can see ──
  for (const [id, { def }] of where) {
    const bad = def.unit && !def.many && def.type !== 'choice' ? unread(str(data[id]), def.unit) : undefined
    // a size or a rating can be put in many ways, and is only spoken of where its unit would be printed twice, or is another one
    if (bad && (bad.unit || bad.other || /^(Ω|MΩ|ms|kA|dB\(A\)|h)$/.test(def.unit!))) box('unread', 'warn', id, unreadWords(str(data[id]), `“${def.label}”`, def.unit!, bad), { mark: { of: [str(data[id]).trim()] }, ...(bad.to ? { fix: { label: `Make it ${bad.to}`, values: { [id]: bad.to }, alone: !bad.unit, says: `${def.label}: ${bad.to}` } } : {}) })
  }

  // ── the schedules of circuits ──
  const sched = parts.find((s) => s.kind === 'boards')
  if (sched)
    boards(data).forEach((b, i, all) => {
      const name = name1(b, i)
      const theirs = linesOfJob(all)
      const at = (col: string) => `b${i}:${col}`
      const [zdb, ipf] = [reading(b.f.zdb), reading(b.f.ipf)]
      const lines = b.circuits.map((r) => {
        const c = r.cid ? p.circuits.find((x) => x.id === r.cid) : undefined
        return { r, c, x: lineOf(r, { c, p, zdb, ipf, home, tt, boardIdn: reading(b.f.rcdIdn) }), spare: isSpare(r) }
      })
      const no = (k: number) => lines[k]?.r.no || String(k + 1)
      // letters in the wrong box: once for the board, with one press for all of them
      const mixed = slips(data, i)
      const said = mixed.length ? slipWords(mixed, (s) => no(s.row!)) : undefined
      if (said) add('dev-type', 'warn', said.text, sched.id, mixed[0].boxes[0]?.at ?? at('ocpdType'), { about: name, key: boardKey(cert, all, i, 'dev-type'), mark: { of: mixed.map((s) => (s.row === undefined ? 'head' : (lines[s.row].r.cid ?? nameIn(b.circuits, s.row, ['no'])))) }, fix: { label: said.press, values: putRight(data, mixed), alone: !said.sure, says: `${name}: ${said.press.replace(/^Make (it|them)/, 'breakers made')}` } })
      const slipped = new Set(mixed.map((s) => s.row))

      // what only shows with the lines side by side
      const side = oddBoard(lines.map((l, k): Lined => ({ no: l.r.no ?? '', x: l.x, spare: l.spare, id: l.r.cid ?? nameIn(b.circuits, k, ['no']) })), zdb)
      const mine = p.boards.some((x) => x.id === b.id)
      for (const o of side.odd) add(o.code, levelOf(o.level), o.text, sched.id, o.col === 'zdb' ? at('zdb') : at(`r${o.lines[0]}:${o.col}`), { about: name, key: `${mine ? `b:${b.id}` : `b:${cert.id}:${boardIs(all, i)}`}:${o.code}${o.code === 'twice' ? `:${no(o.lines[0])}` : ''}`, ...(mine ? { job: true } : {}), mark: o.mark })

      lines.forEach(({ r, c, x, spare }, k) => {
        if (spare) return
        for (const [col, name, unit] of READ_OFF) {
          const bad = unread(r[col], unit)
          if (!bad) continue
          const key = lineKey(cert, all, i, k, `unread-${col}`)
          add(`unread-${col}`, 'warn', unreadWords(r[col], name, unit, bad), sched.id, at(`r${k}:${col}`), { about: `${name1(b, i)}, circuit ${no(k)}${r.desc ? ` ${r.desc}` : ''}`, key, mark: placed(key, { of: [r[col].trim()] }, r.desc), ...(bad.to ? { fix: { label: `Make it ${bad.to}`, values: withBoxes(data, [{ at: at(`r${k}:${col}`), now: bad.to }]), alone: !bad.unit, says: `Circuit ${no(k)}, ${name}: ${bad.to}` } } : {}) })
        }
        for (const o of oddReadings(x)) {
          if (side.better.get(k)?.has(o.code) || (o.code === 'dev-type' && slipped.has(k)) || (o.code === 'rcd-btn' && o.level === 'info')) continue
          const about = `${name}, circuit ${no(k)}${r.desc ? ` ${r.desc}` : ''}`
          const job = c && theirs.has(r)
          const key = job ? jobKey(c.id, o.code) : lineKey(cert, all, i, k, o.code)
          add(o.code, levelOf(o.level), o.text, sched.id, at(`r${k}:${o.col}`), {
            about,
            alike: { many: `${name}, circuits`, no: no(k) },
            key,
            ...(job ? { job: true, ...(o.level === 'fail' && !certifies ? { over: true } : {}) } : {}),
            mark: placed(key, o.mark, r.desc),
            ...(o.reg ? { reg: o.reg } : {}),
            ...(o.fix ? { boxes: Object.entries(o.fix.to).map(([col, now]) => ({ at: at(`r${k}:${col}`), now })), fix: { label: o.fix.label, values: withBoxes(data, Object.entries(o.fix.to).map(([col, now]) => ({ at: at(`r${k}:${col}`), now }))), alone: true } } : {}),
          })
        }
      })

      // the RCD at the head of it, unless it is the main switch that is looked at with the supply
      if (!none(b.f.rcdBs) || reading(b.f.rcdIdn) !== undefined)
        if (reading(b.f.rcdIdn) === undefined || reading(b.f.rcdIdn) !== num('mainIdn'))
          for (const o of oddReadings({ rcd: { type: b.f.rcdType ?? '', idn: reading(b.f.rcdIdn) } })) add(o.code, o.level === 'fail' ? 'warn' : o.level, o.text, sched.id, at(o.col), { about: name, key: boardKey(cert, all, i, o.code), mark: o.mark, ...(o.reg ? { reg: o.reg } : {}) })
      if (b.f.spdStatus === 'Not operational') add('spd', 'warn', 'The surge protection is down as not working. Its cartridge or the whole of it has to be changed, or it has to be reported.', sched.id, at('spdStatus'), { about: name, key: boardKey(cert, all, i, 'spd'), mark: {} })
      const [ze, most] = [atOrigin, num('ipf')]
      if (zdb !== undefined && ze !== undefined && zdb > 0 && zdb < ze - slack(ze, tt)) add('zdb-under', 'warn', `Zdb ${n(zdb)} Ω is less than the ${n(ze)} Ω of Ze. It can only be more, further from the supply, unless there is another way to earth.`, sched.id, at('zdb'), { about: name, key: boardKey(cert, all, i, 'zdb-under'), mark: { n: [zdb, ze] } })
      if (ipf !== undefined && most !== undefined && ipf > most * 1.15 + 0.1) add('ipf-over', 'warn', `Ipf ${n(ipf)} kA is more than the ${n(most)} kA at the supply. It can only be less, further on.`, sched.id, at('ipf'), { about: name, key: boardKey(cert, all, i, 'ipf-over'), mark: { n: [ipf, most] } })
    })

  // ── the one circuit of a Minor Works ──
  if (where.has('devBs') && where.has('zs')) {
    const c = p.circuits.find((x) => x.id === cert.covers?.[0])
    const mixed = slips(data).filter((s) => s.board === undefined)
    const said = mixed.length ? slipWords(mixed, () => '') : undefined
    if (said) box('dev-type', 'warn', 'devType', said.text, { mark: { of: [mixed[0].was] }, fix: { label: said.press, values: putRight(data, mixed), alone: !said.sure, says: 'The type of the breaker, and of its RCD' } })
    const x = { ...lineOf(minorLine(data), { c, p, zdb: num('ze'), home, tt }), ...(word('ring') ? { ring: word('ring') === 'Yes' } : {}) }
    if (x.rcd && (num('rcdDelay') ?? 0) > 0) x.rcd.delayed = true
    for (const o of oddReadings(x)) {
      if ((o.code === 'dev-type' && said) || (o.code === 'rcd-btn' && o.level === 'info')) continue
      box(o.code, levelOf(o.level), MINOR[o.col] ?? 'zs', o.text, { ...(c ? { key: jobKey(c.id, o.code), job: true } : {}), mark: o.mark, ...(o.reg ? { reg: o.reg } : {}), ...(o.fix ? { fix: { label: o.fix.label, values: Object.fromEntries(Object.entries(o.fix.to).map(([k, v]) => [MINOR[k], v])), alone: true } } : {}) })
    }
  }

  // ── the supply, and a main switch that is an RCD ──
  // how thick the tails are is on no form, and the job may have been told
  const tails = !p.only && saidOf(p.supply, 'tailsCsa') ? p.supply.tailsCsa : undefined
  const supply = supplyOdd({ earthing: word('earthing'), ze: atOrigin, ipf: num('ipf'), u0: num('u0'), ra: num('electrodeRa'), tails, earthCsa: num('earthCsa'), bondCsa: num('bondCsa'), fuse: num('supplyRating'), demand: num('maxDemand') })
  // the job has the same to say of the very same figure: it is asked about once, there or here
  const theirs = p.only ? [] : supplyOnJob(p.supply)
  const onJob = (code: string, field: string): Partial<Look> => {
    const x = theirs.find((q) => q.code === code && (q.mark.n?.[0] ?? 0) === num(field))
    return x ? { key: x.key, job: true, mark: x.mark } : {}
  }
  for (const o of supply) box(o.code, o.level, o.field, o.text, { mark: o.mark, ...(o.reg ? { reg: o.reg } : {}), ...onJob(o.code, o.field) })
  const ra = num('electrodeRa')
  if (tt && ra !== undefined && ra > 200 && !supply.some((o) => o.code === 'ze-high')) box('ra-high', 'warn', 'electrodeRa', `The electrode reads ${n(ra)} Ω. Over 200 Ω it may not stay steady as the ground dries.`, { mark: { n: [ra] }, reg: '411.5.3', ...onJob('ra-high', 'electrodeRa') })
  if (/^1/.test(word('liveConductors')) && (num('u') ?? 0) >= 380) box('volts', 'warn', 'u', `The supply is down as single-phase, at ${n(num('u')!)} V. That is the voltage between two phases.`, { mark: { n: [num('u')!] } })
  if (/^3/.test(word('liveConductors')) && num('u') !== undefined && num('u')! < 260 && num('u')! > 100) box('volts', 'warn', 'u', `The supply is down as three-phase, at ${n(num('u')!)} V. Between two phases it is 400 V.`, { mark: { n: [num('u')!] } })
  if (word('earthing') && word('meansEarthing')) {
    const [rod, theirs] = [/electrode/i.test(word('meansEarthing')), /distributor/i.test(word('meansEarthing'))]
    if (tt && !rod) box('means', 'warn', 'meansEarthing', 'A TT supply has no earth of the distributor’s: the means of earthing is an electrode of its own.', { mark: { of: [word('earthing')] } })
    else if (/^TN/.test(word('earthing')) && !theirs) box('means', 'warn', 'meansEarthing', `A ${word('earthing')} supply brings the distributor’s earth with it, and only an electrode is given.`, { mark: { of: [word('earthing')] } })
  }
  const [fuse, main] = [num('supplyRating'), num('mainRating')]
  if (fuse !== undefined && main !== undefined && main > 0 && main < fuse) box('main-small', 'info', 'mainRating', `The main switch is rated at ${n(main)} A, and the main fuse at ${n(fuse)} A. The fuse alone does not keep the switch from being overloaded.`, { mark: { n: [main, fuse] } })
  if (num('freq') !== undefined && num('freq') !== 50 && word('acdc') !== 'DC') box('freq', 'warn', 'freq', `The frequency is down as ${n(num('freq')!)} Hz. A public supply is 50 Hz.`, { mark: { n: [num('freq')!] } })
  if (where.has('mainIdn')) {
    const MAIN: Record<string, string> = { rcdType: 'mainRcdType', rcdIdn: 'mainIdn', rcdMs: 'mainTime' }
    const [idn, ms] = [num('mainIdn'), num('mainTime')]
    for (const o of oddReadings({ rcd: idn === undefined ? undefined : { type: word('mainRcdType'), idn, delayed: (num('mainDelay') ?? 0) > 0 }, rcdMs: ms, rcdBtn: true }))
      box(o.code, levelOf(o.level), MAIN[o.col] ?? 'mainIdn', o.code === 'rcd-none' ? 'There is a time for the RCD of the main switch, but nothing says that it is one.' : `Main switch: ${small(o.text)}`, { mark: o.mark, ...(o.reg ? { reg: o.reg } : {}) })
  }

  // one that is an RCD by its standard, and has none by what is said of its type, or the other way about
  const [byBs, mainType] = [/\b(6100[89])\b/.exec(word('mainBs'))?.[1], word('mainRcdType')]
  if (byBs && /^n\/?a$/i.test(mainType)) box('main-rcd', 'warn', 'mainRcdType', `The main switch is down as BS EN ${byBs}, which is an RCD, and its RCD type as not applying.`, { mark: { of: [byBs, mainType] } })
  else if (/60947-3/.test(word('mainBs')) && /^(AC|A|F|B)$/.test(mainType)) box('main-rcd', 'warn', 'mainBs', `The main switch is down as BS EN 60947-3, which has no RCD in it, and as an RCD of type ${mainType}.`, { mark: { of: [word('mainBs'), mainType] } })

  // ── a socket-outlet without an RCD, and what lets it be ──
  if (where.has('permittedExceptions') && where.has('riskAssessment')) {
    const [left, told] = [!none(data.permittedExceptions), word('riskAssessment')]
    const mark = { of: [word('permittedExceptions'), told] }
    if (left && home) box('exception', 'warn', 'permittedExceptions', 'A socket-outlet is down as one that needs no RCD. In a home there is no exception that lets one be left out.', { mark, reg: '411.3.3' })
    else if (left && told !== 'Yes') box('exception', 'warn', 'riskAssessment', 'A socket-outlet is down as one that needs no RCD, and no risk assessment as attached. That is what lets it be left out.', { mark, reg: '411.3.3' })
    else if (!left && told === 'Yes') box('exception', 'warn', 'permittedExceptions', 'A risk assessment is down as attached for an RCD that was left out, and nothing says where.', { mark, reg: '411.3.3' })
  }

  // ── a charge point ──
  const [car, dev] = [Number(/\((?:3-phase )?(\d+) A\)/.exec(word('evRating'))?.[1]), num('devRating')]
  if (car && dev !== undefined && where.has('evRating') && dev < car) box('ev-dev', 'warn', 'devRating', `The charge point takes ${car} A, and what protects it is ${n(dev)} A. It will trip, unless the charger has been turned down.`, { mark: { n: [dev, car] } })
  if (/PME|PNB/.test(word('earthing')) && /^Not applicable/.test(word('evPen'))) box('ev-pen', 'warn', 'evPen', 'The supply is PME, and protection for a broken neutral is down as not applying. Out of doors it does.', { mark: {} })
  if (/3-phase/.test(word('evRating')) && word('evPhases') === 'Single-phase') box('ev-phases', 'warn', 'evRating', 'It is down as a three-phase charge point, and the supply as single-phase.', { mark: {} })
  if (data[chkKey('checks', '10')] === '✓' && where.has('evCert') && blank(data.evCert)) box('ev-cert', 'warn', 'evCert', 'Item 10 says that a certificate was issued for the circuit, and its number is not given.', { gap: true, mark: {} })
  // told afterwards is soon enough for most, but not for these. Where something holds the load back it is for them to say
  const needs = num('maxDemand')
  const first = word('evLooped') === 'Yes' ? 'the supply is looped' : needs !== undefined && needs > 60 && word('evLoad') !== 'Yes' ? 'the property needs more than 60 A' : ''
  if (first && word('evDno') === 'No') box('ev-dno', 'warn', 'evDno', `The network operator has not been told, and ${first}. Most operators have to agree to that before it is put in.`, { mark: {} })

  // ── before work begins ──
  if (/^High/.test(word('raResidual'))) box('risk-high', 'warn', 'raResidual', 'The risk that is left is down as high, so the work is not to start.', { mark: {} })
  if (word('raLive') === 'Yes' && data[chkKey('hazards', '1')] === '✓') box('risk-live', 'warn', 'raLive', 'There is work on something live, and the first hazard is ticked, which says that there is none.', { mark: {} })

  // ── dates ──
  const [from, to] = [['inspDateFrom', 'inspDateTo'], ['visitDate'], ['dateCompleted'], ['pvCommissioned']].map((ids) => ids.map((id) => [id, word(id)] as const).filter(([, v]) => isDate(v))).find((x) => x.length) ?? []
  const said = (d: readonly [string, string] | undefined) => d?.[1]
  const what = where.has('dateCompleted') || where.has('pvCommissioned') ? 'work' : (CALLS[form.id] ?? 'inspection')
  const signs = parts.find((s) => s.kind === 'signatures')
  // whoever designed or built it may well have signed before it was tested, and so may the customer
  const signed = signs ? rolesOn(signs, data).flatMap((r) => (isDate(data[sigKey(r.id, 'date')]) && !/^(customer|design|design2|construct|install|variations)$/.test(r.id) ? [{ who: `“${r.label}”`, at: data[sigKey(r.id, 'date')] as string, field: `sig:${r.id}` }] : [])) : []
  const nextAt = where.has('nextInspectionDate') ? 'nextInspectionDate' : 'nextVisit'
  const next = isDate(data[nextAt]) && where.has(nextAt) ? (data[nextAt] as string) : undefined
  // the biggest systems in homes, with a panel, are serviced twice a year
  const months = form.id === 'fire-domestic-service' && word('fireGrade') === 'A' ? 0.5 : LONGEST[form.id]
  const day = said(to) ?? said(from)
  for (const o of dateOdd({ from: said(from), to: day, signed, home, what, ...(next ? { next } : {}), ...(months ? { most: months, least: 0 } : rented ? { most: 5 } : {}) })) {
    const field = o.code === 'next' ? nextAt : o.code === 'long' ? 'inspDateTo' : o.field
    // the check has always said this one of a condition report in words of its own
    if (o.code === 'next' && o.level === 'warn' && nextAt === 'nextInspectionDate') continue
    if (o.code === 'signed') add(o.code, o.level, o.text, signs!.id, field, { mark: o.mark })
    else box(o.code, o.level, field, what === 'work' && o.code === 'next' ? o.text.replace('next work', 'next one') : o.text, { mark: o.mark })
  }
  if (next && nextAt === 'nextVisit' && !(day && next <= day) && next <= today) box('next', 'warn', nextAt, `The next ${what === 'work' ? 'one' : what} is down for a day that has already passed.`, { mark: { of: [next] } })
  // an interval in words, beside the day it comes to
  const every = intervalMonths(word('nextInterval'))
  const began = day ?? dueFrom(cert)
  if (every && next && began && next > began) {
    const due = addMonths(began, every)
    if (Math.abs(Date.parse(due) - Date.parse(next)) > Math.max(20, every * 5) * 86400000) box('next-apart', 'info', nextAt, `“${word('nextInterval')}” from ${dayWords(began)} is ${dayWords(due)}, and the day given is ${dayWords(next)}.`, { mark: { of: [next, String(every)] } })
  }
  // a completion certificate has no day of its own to count from, so the words have to do
  if (every && months && !(day && next)) for (const o of dateOdd({ to: began ?? today, next: addMonths(began ?? today, every), what, most: months, least: 0 })) box(o.code, o.level, 'nextInterval', o.text, { mark: { of: [String(every)] } })
  const years = intervalMonths(word('nextInspection'))
  const [usual, why] = usualMost(home)
  if (years && years > usual * 12) box('next', 'info', 'nextInspection', `The next inspection is ${Math.round(years / 12)} years away. ${why}`, { mark: { n: [years] } })
  if (isDate(data.lastInspection) && from && (data.lastInspection as string) >= from[1]) box('last', 'warn', 'lastInspection', 'The last inspection is down as no earlier than this one.', { mark: { of: [data.lastInspection as string] } })
  const [age, altered] = [num('wiringAge'), num('alterationsAge')]
  if (age !== undefined && altered !== undefined && altered > age) box('ages', 'warn', 'alterationsAge', `The alterations are down as older than the wiring: ${n(altered)} years, and ${n(age)}.`, { mark: { n: [altered, age] } })

  // ── what could not be got at, with nothing to say why ──
  const limits = [...where].filter(([id, { def }]) => def.type === 'area' && /limit/i.test(id))
  if (limits.length && limits.every(([id]) => none(data[id]))) {
    const marked: { at: string; v: string }[] = []
    const mark = (v: unknown, at: () => string) => /^\s*(LIM|N\/V)\s*$/i.test(str(v)) && marked.push({ at: at(), v: str(v).trim().toUpperCase() })
    for (const s of parts) if (s.kind === 'checklist') for (const it of itemsOf(s, data)) mark(data[chkKey(s.id, it.no)], () => `${s.id}:${it.no}`)
    if (sched) boards(data).forEach((b, i, all) => [b.f, ...b.circuits].forEach((r, k) => Object.values(r).forEach((v) => mark(v, () => `${boardIs(all, i)}:${k ? nameIn(b.circuits, k - 1, ['no']) : ''}`))))
    const [lim, nv] = ['LIM', 'N/V'].map((v) => marked.filter((x) => x.v === v).length)
    const marks = [lim && 'LIM', nv && 'N/V'].filter(Boolean).join(' or ')
    const at = limits.find(([id]) => (lim ? /agreed/i : /operational/i).test(id))?.[0] ?? limits[0][0]
    if (marks) box('lim', 'warn', at, `${lim + nv === 1 ? 'One box is' : `${lim + nv} boxes are`} marked ${marks}, and ${blank(data[at]) ? 'nothing is written under limitations' : `the limitations say “${str(data[at]).trim()}”`}. Say what could not be done${lim ? ', and who agreed to it' : ' and why'}.`, { mark: { of: [...new Set(marked.map((x) => `${x.at} ${x.v}`))] } })
  }

  // ── hidden cables ticked, by a report that says of itself how far they were looked at, and there it says that nothing was in the way ──
  if (limits.length && limits.every(([id]) => none(data[id])) && limits.some(([id]) => !blank(data[id]))) {
    const items = parts.flatMap((s) => (s.kind === 'checklist' ? itemsOf(s, data).filter((it) => /\(see extent and limitations\)/i.test(it.text) && data[chkKey(s.id, it.no)] === '✓').map((it) => ({ s: s.id, it })) : []))
    const at = limits.find(([id]) => /agreed/i.test(id))?.[0] ?? limits[0][0]
    if (items.length)
      box('hidden', 'info', at, `${itemsAre(items.map((x) => x.it.no), items.map((x) => x.it)).replace(/^i/, 'I')} ticked for cables that are hidden, and the limitations say “${str(data[limits.find(([id]) => !blank(data[id]))![0]]).trim()}”. LIM is usual for what could not be seen.`, {
        mark: { of: items.map((x) => x.it.no) },
        // what was agreed, and with whom, is for whoever was there to say: once they are marked, that is asked for above
        fix: { label: 'Mark them LIM', values: Object.fromEntries(items.map((x) => [chkKey(x.s, x.it.no), 'LIM'])), alone: true },
      })
  }

  // ── something crossed on a list ──
  const verdict = verdictOf(cert)
  const written = (id: string) => rows(data, id).some((r) => Object.values(r).some((v) => !blank(v)))
  // so does whoever built a solar system, and signs that it is in accordance with BS 7671
  const built = form.id === 'pv' && !/^Periodic/.test(word('pvVerify')) ? 'whoever signs says that the work is in accordance with BS 7671' : undefined
  const but = BUT_FOR[form.id] && ['variations', 'deviations', 'defects'].every((id) => none(data[id])) && !written('deviations') ? `no ${BUT_FOR[form.id]} is written down. Whoever signs says that it complies but for those` : undefined
  const declared = DECLARED[form.id] ?? built ?? but
  const explained = [...where.keys()].some((id) => EXPLAINS.test(id) && !none(data[id])) || written('deviations') || written('faults') || observations(data).some((o) => !blank(o.text))
  for (const s of parts) {
    if (s.kind !== 'checklist' || s.pick || s.outcomes.includes('C1')) continue
    const bad = itemsOf(s as List, data).filter((it) => isCrossed(data[chkKey(s.id, it.no)]))
    if (!bad.length) continue
    const which = itemsAre(bad.map((it) => it.no), itemsOf(s as List, data))
    const more = { about: s.title, key: boxKey(cert, s.id, 'crossed'), mark: { of: bad.map((it) => it.no) } }
    const at = chkKey(s.id, bad[0].no)
    if (certifies) add('crossed', 'error', `${which} crossed, and this certificate says that the work is as it should be.`, s.id, at, more)
    // a line that an observation has given its code has been weighed already: a C3 does not stand in the way of a satisfactory result
    else if (verdict?.cls === 'ok' && bad.some((it) => !observations(data).some((o) => str(o.item).trim() === it.no && !blank(o.code)))) add('crossed', 'warn', `${which} crossed, and the result says ${verdict.label}.`, s.id, at, more)
    else if (declared) add('crossed', 'warn', `${which} crossed, and ${declared}.`, s.id, at, more)
    else if (!explained && bad.some((it) => blank(data[remKey(s.id, it.no)]))) add('crossed', 'warn', `${which} crossed, and nothing is written about ${bad.length === 1 ? 'it' : 'them'}.`, s.id, at, more)
  }

  if (verdict?.cls === 'ok') {
    for (const [id, { def }] of where) if (data[id] === 'Unsatisfactory') box('bad-part', 'warn', id, `“${def.label}” is down as unsatisfactory, and the result says ${verdict.label}.`, { mark: {} })
    // the lines that are always there, each with a condition of its own
    for (const s of parts) if (s.kind === 'table' && s.fixed) rowsOf(s, data).forEach((r, i) => /^(urgent|does not comply)/i.test(r.result ?? '') && add('bad-part', 'warn', `${blank(r[s.columns[0].id]) ? `Line ${i + 1}` : `“${r[s.columns[0].id].trim()}”`} is down as “${r.result}”, and the result says ${verdict.label}.`, s.id, `t-${s.id}:r${i}:result`, { key: `r:${cert.id}:${s.id}:r${i}:bad-part`, mark: { of: [r.result] } }))
  }
  if (word('systemOperational') === 'No' && word('overall') === 'SATISFACTORY') box('left-off', 'warn', 'systemOperational', 'The result says SATISFACTORY, and the system is down as not left working.', { mark: {} })
  else if (word('systemOperational') === 'No' && form.sections.some((s) => s.kind === 'observations') && !observations(data).length && none(data.defects)) box('left-why', 'warn', 'systemOperational', 'The system is down as not left working, with no observation to say what is wrong with it.', { mark: {} })
  if (!none(data.defects) && !observations(data).length && form.sections.some((s) => s.kind === 'observations' && s.own)) box('uncoded', 'warn', 'defects', 'Defects are written down, and none of them is an observation with a code. The result goes by the codes.', { mark: {} })
  // a call-out goes through no list, so what was done is all that there is to it
  if (/call-out/i.test(word('visitType')) && blank(data.workDone) && none(data.defects) && !observations(data).length) box('no-work', 'warn', 'workDone', 'Nothing says what was done on this call-out, or what was found.', { gap: true, mark: {} })

  // ── a result that says something is wrong, with nothing anywhere to say what ──
  const wrong = parts.some((s) => (s.kind === 'checklist' && !s.pick && itemsOf(s as List, data).some((it) => isCrossed(data[chkKey(s.id, it.no)]))) || (s.kind === 'table' && rowsOf(s, data).some((r) => r.result === 'Fail' || s.columns.some((c) => c.type === 'tick' && isCrossed(r[c.id])))))
  const toDo = where.get('defects')?.def
  if (verdict?.cls === 'bad' && toDo && !toDo.quiet && !blank(data.defects) && none(data.defects)) box('bad-none', 'warn', 'defects', `The result says ${verdict.label}, and “${toDo.label}” says ${str(data.defects).trim()}.`, { mark: {} })
  else if (verdict?.cls === 'bad' && where.has('overall') && !form.assess && !explained && !wrong) box('bad-bare', 'warn', 'overall', `The result says ${verdict.label}, and nothing says what is wrong.`, { mark: {} })

  // ── nothing left to do, or nothing that does not comply, with something crossed and written about on the same certificate ──
  const lists = parts.flatMap((s) => (s.kind === 'checklist' && !s.pick ? [s as List] : []))
  const crosses = lists.flatMap((s) => itemsOf(s, data).flatMap((it) => (isCrossed(data[chkKey(s.id, it.no)]) ? [{ no: it.no, says: str(data[remKey(s.id, it.no)]).trim() }] : [])))
  const which = itemsAre(crosses.map((x) => x.no), lists.flatMap((s) => itemsOf(s, data))).replace(/^i/, 'I')
  for (const id of ['outstanding', 'nonCompliances']) {
    if (blank(data[id]) || !none(data[id]) || !crosses.length || crosses.some((x) => !x.says)) continue
    box('none-left', 'warn', id, `${which} crossed, and “${where.get(id)?.def.label.split(' with ')[0]}” says ${str(data[id]).trim()}.`, { mark: { of: crosses.map((x) => x.no) }, fix: { label: 'Write it there', values: { [id]: [...new Set(crosses.map((x) => x.says))].join('. ') } } })
  }
  // and that nothing else was needed, with something that is not right on the same visit
  const [more, seen] = [/\.? *nothing else was needed\.?/i, observations(data).filter((o) => !blank(o.text)).length]
  if (more.test(str(data.workDone)) && (wrong || seen)) {
    const what = crosses.length ? `${which} crossed` : seen ? `${seen === 1 ? 'An observation is' : `${seen} observations are`} written down` : 'Something on the list is crossed'
    box('nothing-else', 'warn', 'workDone', `${what}, and the work done says that nothing else was needed.`, { mark: { of: crosses.map((x) => x.no), n: [seen] }, fix: { label: 'Leave that out', values: { workDone: str(data.workDone).replace(more, '').trim() } } })
  }
  if (form.id === 'fire-verify' && data[chkKey('opinion', '1')] === '✓' && !none(data.nonCompliances)) box('complies', 'warn', 'nonCompliances', 'Item 1 says that the system complies, and a non-compliance is written down.', { mark: {} })

  // it is not to be accepted until that is done, whatever has been signed
  if (form.id === 'fire-accept' && !none(data.outstanding) && !blank(data[sigKey('customer', 'signature')])) box('accepted', 'warn', 'outstanding', 'There is work down to be done before the system can be accepted, and it is signed as accepted.', { mark: {} })
  const found = observations(data).filter((o) => !blank(o.text)).length
  if (found && /^n\/?a$/i.test(word('defectsReported'))) box('reported', 'warn', 'defectsReported', `${found === 1 ? 'An observation is' : `${found} observations are`} written down, and “${where.get('defectsReported')!.def.label}” says N/A.`, { mark: { n: [found] } })

  // ── the lines of the tables ──
  for (const s of parts) if (s.kind === 'table') lookAtTable(s)

  function lookAtTable(s: Table) {
    const all = rowsOf(s, data)
    if (s.fixed || !all.length) return
    const has = (id: string) => s.columns.some((c) => c.id === id)
    const [one, many] = CALLED[s.id] ?? ['Line', 'Lines']
    const ids = NUMBERS.filter((k) => k !== s.numbered && has(k))
    const no = (i: number) => (s.numbered ? '' : ids.map((k) => (all[i][k] ?? '').trim()).find(Boolean)) || String(i + 1)
    const called = (i: number) => [`${one} ${no(i)}`, ['desc', 'location', 'type'].map((k) => (has(k) ? (all[i][k] ?? '').trim() : '')).find(Boolean)].filter(Boolean).join(', ')
    const at = (i: number, col: string) => `t-${s.id}:r${i}:${col}`
    /** What a line is known by, whatever moves above it. */
    const own = (i: number) => all[i].rid || nameIn(all, i, [...ids, 'serial'])
    const line = (code: string, level: CheckRow['level'], i: number, col: string, text: string, more: Partial<Look> = {}) => {
      const key = `r:${cert.id}:${s.id}:${own(i)}:${code}`
      add(code, level, text, s.id, at(i, col), { about: called(i), alike: { many, no: no(i) }, key, ...more, mark: placed(key, more.mark ?? {}, ['desc', 'location', 'type', 'make'].map((k) => all[i][k] ?? '').join(' ')) })
    }
    const on = said(to) ?? said(from)

    all.forEach((r, i) => {
      // a test of an appliance against its own result
      if (has('cls') && has('ir') && has('result')) {
        const { says, mark } = against(r)
        if (r.result === 'Pass' && says.length) line('pass-with', 'warn', i, 'result', `It is down as a pass with ${list(says)}.`, { mark })
        else if (r.result === 'Pass' && r.cls === 'I' && blank(r.earth)) line('no-earth', 'info', i, 'earth', 'It is class I and passed, with no reading of its earth.')
        else if (r.result === 'Fail' && r.action === 'Repaired and passed') line('pass-with', 'warn', i, 'result', 'It says “Repaired and passed”, and its result is Fail.', { mark: { of: [r.action] } })
        else if (r.result === 'Pass' && NOT_PASSED.test(r.action ?? '')) line('pass-with', 'warn', i, 'result', `It says “${r.action}”, and its result is Pass.`, { mark: { of: [r.action] } })
        else if (r.result === 'Not tested' && !explained && NOTES.every((k) => blank(r[k]))) line('why-not', 'info', i, 'action', 'It was not tested, and nothing says why.')
      }
      if (NOT_SERVICED.test(r.codes ?? '') && r.result === 'Pass') line('pass-with', 'warn', i, 'result', `It is down as ${r.codes.toLowerCase()}, and as a pass.`, { mark: { of: [r.codes] } })
      // a mist is put to fires of nearly every kind: only a jet or a spray is for wood, paper and cloth
      if (has('fireClass') && ((r.type === 'CO2' && /A/.test(r.fireClass ?? '')) || (/^Water(?! mist)/.test(r.type ?? '') && /[BCDF]/.test(r.fireClass ?? '')))) line('fire-class', 'warn', i, 'fireClass', `${r.type === 'CO2' ? 'CO2 is for burning liquids and electrical equipment' : 'Water is for wood, paper and cloth'}, and this says class ${r.fireClass}.`, { mark: { of: [`${r.type} ${r.fireClass}`] } })
      if (isDate(r.next) && isDate(r.date || on) && r.next <= (r.date || on!)) line('next', 'warn', i, 'next', 'The next one is not after this one.', { mark: { of: [r.next] } })
      if (isDate(r.date) && r.date > today) line('future', 'warn', i, 'date', 'It is down as tested on a day that has not come yet.', { mark: { of: [r.date] } })
      if (isDate(r.failed) && isDate(r.repaired) && r.repaired < r.failed) line('before', 'warn', i, 'repaired', 'It was put right before the day that it failed.', { mark: { of: [r.failed, r.repaired] } })
      // what is dangerous is made safe on the day it is found, and the report is written after that
      const [found, by] = isDate(data.reportInspected) ? [data.reportInspected, 'inspection'] : [data.reportDate, 'report']
      if (form.id === 'remedial' && isDate(r.date) && isDate(found) && r.date < found) line('before', 'warn', i, 'date', `It was put right before the day of the ${by} that found it, ${dayWords(found)}.`, { mark: { of: [`${r.date} ${found}`] } })
      // what is still to be replaced this year has the rest of it to go
      const year = Number(/(?:^|\D)((?:19|20)\d\d)(?!\d)/.exec(r.expiry ?? '')?.[1])
      // the item about that is crossed already
      const known = form.id === 'fire-domestic-service' && isCrossed(data[chkKey('service', '2')])
      if (!known && (isDate(r.expiry) ? r.expiry < (on ?? today) : year && year < Number((on ?? today).slice(0, 4)))) line('expired', 'warn', i, 'expiry', `It was to be replaced by ${dayWords(r.expiry)}.`, { mark: { of: [r.expiry] } })
      if (s.id === 'cables') tooLow(r, i, 'ir', IR_MIN_MOHM)
      // each was left on battery for the time given at the top, unless its own line has another
      const [ran, most] = [reading(r.minutes), num('onBattery')]
      if (ran !== undefined && most !== undefined && ran < most && !isCrossed(r.lamp) && blank(r.notes)) line('ran-short', 'warn', i, 'minutes', `It was on battery for ${n(ran)} minutes, and the others for ${n(most)}. If it went out by itself, it failed.`, { mark: { n: [ran, most] } })
      // what goes by figures cannot see one that is not
      for (const c of s.columns)
        if (FIGURES.has(c.id) && !c.type) {
          const unit = /\(([^()]*\S)\)$/.exec(c.label)?.[1] ?? c.label
          const bad = unread(r[c.id], unit)
          if (bad) line(`unread-${c.id}`, 'warn', i, c.id, unreadWords(r[c.id], `“${c.label}”`, unit, bad), { mark: { of: [r[c.id].trim()] }, ...(bad.to ? { fix: { label: `Make it ${bad.to}`, values: { [tblKey(s.id)]: all.map((x, k) => (k === i ? { ...x, [c.id]: bad.to! } : x)) }, alone: !bad.unit, says: `${called(i)}: ${bad.to}` } } : {}) })
        }
      if (has('voc') && has('modules')) string(r, i)
    })

    function tooLow(r: Row, i: number, k: string, least: number) {
      const v = has(k) ? megohms(r[k]) : undefined
      if (v !== undefined && v < least && !/^\s*[>≥]/.test(r[k])) line(`low-${k}`, 'warn', i, k, `Insulation of ${n(v)} MΩ is below the ${n(least)} MΩ minimum.`, { mark: { n: [v] } })
    }

    /** A string of solar panels: what they come to together, and what its insulation was tested at. */
    function string(r: Row, i: number) {
      const [v, m, stc] = [reading(r.voc), reading(r.modules), reading(r.vocStc)]
      // the data sheet gives it for one of them. Some write down what the whole string comes to
      const one = stc !== undefined && !!m && m > 1 && stc < 110
      const whole = stc === undefined ? undefined : one ? stc * m! : stc
      const could = stc === undefined ? [] : [stc, ...(m ? [stc * m] : [])]
      const within = (low: number, high: number) => could.some((x) => v! >= x * low && v! <= x * high)
      const kind = (x: Row) => `${reading(x.modules)} ${(x.module ?? '').trim().toLowerCase()}`
      const same = m ? all.flatMap((x, k) => (kind(x) === kind(r) && reading(x.voc) ? [{ k, v: reading(x.voc)! }] : [])).sort((a, b) => a.v - b.v) : []
      const mid = same[Math.floor(same.length / 2)]
      const is = `It reads ${n(v ?? 0)} V, and ${one ? `its ${m} modules come to ${n(whole!)} V together` : `should come to ${n(whole ?? 0)} V`}.`
      if (v && whole && !within(0.8, 1.15)) line('voc-modules', 'warn', i, 'voc', `${is} ${v < whole ? 'Look for one that is left out, or wired the wrong way round.' : 'Count them again.'}`, { mark: { n: [v, whole] } })
      else if (v && same.length > 1 && mid.k !== i && Math.abs(v - mid.v) > mid.v * 0.1) line('voc-apart', 'warn', i, 'voc', `It reads ${n(v)} V with ${m} modules, and string ${no(mid.k)} reads ${n(mid.v)} V with as many.`, { mark: { n: [v, mid.v] } })
      else if (v && whole && !within(0.9, 1.1)) line('voc-modules', 'info', i, 'voc', `${is} A hot day takes about a tenth off, and a frosty one adds as much.`, { mark: { n: [v, whole] } })
      const volts = whole ?? v
      const need = volts ? pvTest(volts) : undefined
      const at = reading(r.irV)
      if (need && at !== undefined && at < need.at) line('ir-volts', 'warn', i, 'irV', `Its insulation was tested at ${n(at)} V. For a string of ${n(volts!)} V it is ${need.at} V.`, { mark: { n: [at, volts!] } })
      for (const k of ['irPos', 'irNeg']) tooLow(r, i, k, need?.least ?? IR_MIN_MOHM)
    }

    // something on a line that failed, beside a result that says all is well, or with nothing said about it. What has been put right since is not among them
    const ticks = s.columns.filter((c) => c.type === 'tick')
    const log = rows(data, 'faults').filter((r) => !blank(r.ref))
    /** One that failed once more is not put right by what was done the last time, nor by anything before the day that it was tried. */
    const mended = (x: Row) => {
      const [its, tried] = [log.filter((r) => r.ref.trim() === (x.ref ?? '').trim()), isDate(x.date) ? x.date : day]
      return its.every((r) => !blank(r.repaired)) && its.some((r) => !(tried && isDate(r.repaired) && r.repaired < tried))
    }
    const failed = all.flatMap((r, i) => {
      const col = r.result === 'Fail' ? 'result' : ticks.find((c) => isCrossed(r[c.id]))?.id
      return col && r.result !== 'Pass' && !mended(r) ? [{ r, i, col }] : []
    })
    if (failed.length && verdict?.cls === 'ok') add('row-good', 'warn', `${failed.length === 1 ? `${one.toLowerCase()} ${no(failed[0].i)} is` : `${failed.length} ${many.toLowerCase()} are`} down as failed, and the result says ${verdict.label}.`, s.id, at(failed[0].i, failed[0].col), { about: s.title, key: boxKey(cert, s.id, 'row-good'), mark: { of: failed.map((x) => own(x.i)) } })
    else if (!explained || declared) for (const x of failed) if (NOTES.every((k) => blank(x.r[k]))) line('failed-bare', 'warn', x.i, NOTES.find(has) ?? x.col, x.col === 'result' ? 'It failed, and nothing says what was done about it.' : `“${s.columns.find((c) => c.id === x.col)!.label}” is crossed, and nothing is said about it.`, { mark: { of: [x.col] } })

    // two with one number between them: in a log of what has failed that is only the same one again
    for (const k of ids.slice(0, 1).filter((x) => x !== 'circuit' && s.id !== 'faults' && !(form.id === 'remedial' && x === 'item'))) {
      const by = new Map<string, number[]>()
      all.forEach((r, i) => (r[k] ?? '').trim() && by.set(r[k].trim(), [...(by.get(r[k].trim()) ?? []), i]))
      for (const [v, is] of by) if (is.length > 1) add('twice', 'info', `${is.length} ${many.toLowerCase()} are down as number ${v}.`, s.id, at(is[1], k), { about: s.title, key: boxKey(cert, s.id, `twice:${v}`), mark: { of: [`${v} × ${is.length}`] } })
    }
  }

  // ── fire alarms and emergency lights ──
  const spl = num('spl')
  // an alarm on the landing has to be loud enough at the door of each bedroom to wake whoever is behind it
  const door = /bedroom door/i.test(where.get('spl')?.def.label ?? '')
  if (spl !== undefined && spl < (door ? 85 : 65)) box('sound', 'warn', 'spl', door ? `The lowest sound level at a bedroom door is down as ${n(spl)} dB(A). With the door open it is 85 dB(A) at least, where the bedroom has no alarm of its own.` : `The lowest sound level is down as ${n(spl)} dB(A). It is 65 dB(A) at least as a rule, and 75 dB(A) at the head of a bed.`, { mark: { n: [spl] } })
  const stands = num('standby')
  if (stands !== undefined && stands < 24) box('standby', 'info', 'standby', `The batteries are down as keeping it going for ${n(stands)} hours. Twenty-four is the usual least, and then half an hour of the alarm.`, { mark: { n: [stands] } })
  // so many for every hundred detectors: the first figure of how many there are of each
  const [falses, heads, rate] = [num('falseAlarms'), Number(/^\s*(\d+)/.exec(word('devices'))?.[1]), num('falseAlarmRate')]
  if (falses !== undefined && heads && rate !== undefined) {
    const is = Number(((falses * 100) / heads).toFixed(1))
    if (Math.abs(is - rate) > Math.max(0.6, is * 0.1)) box('rate', 'warn', 'falseAlarmRate', `${n(falses)} false alarm${falses === 1 ? '' : 's'} with ${heads} detectors is ${n(is)} for every 100, and the rate is down as ${n(rate)}.`, { mark: { n: [falses, heads, rate] }, fix: { label: `Make it ${n(is)}`, values: { falseAlarmRate: n(is) }, alone: true } })
  }
  // what the system has is said over the list of it, and may have been brought from another certificate
  const [told, onList] = [/^\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(word('devices'))?.slice(1).join(' / '), form.id === 'fire-devices' ? devicesListed(data) : '']
  if (told && onList && told !== onList) box('count', 'info', 'devices', `Detectors, call points and sounders are down as ${told}, and the list has ${onList}.`, { mark: { of: [told, onList] }, fix: { label: `Make it ${onList}`, values: { devices: onList }, alone: true } })
  // nobody can work the rate out where it is not said how many detectors there are, and it stands empty beside the false alarms
  if (falses && !heads && !cert.from && where.has('falseAlarmRate') && blank(data.falseAlarmRate))
    box('rate-bare', 'warn', 'devices', `${n(falses)} false alarm${falses === 1 ? ' is' : 's are'} down, and the rate for every 100 detectors is empty. It fills itself in once the number of detectors is given.`, { mark: { n: [falses] } })
  // a system of any size is left to run for a week before it is relied on
  const [soak, soaked] = where.has('soakTest') ? ['soakTest', /^Not necessary/.test(word('soakTest'))] : ['soakWeeks', !blank(data.soakWeeks) && none(data.soakWeeks)]
  if (soaked && heads > 50) box('soak', 'warn', soak, `There are ${heads} detectors, and no soak test is down as needed. ${form.standard} recommends one of a week or more where there are more than 50.`, { mark: { n: [heads] } })
  // the cells of vented batteries have a line of their own among what is tested, which says N/A to begin with as most systems have none
  const cells = chkKey('tested', '2.12')
  if (form.id === 'fire-service' && /vented/.test(word('visitCovers')) && parts.some((s) => s.id === 'tested') && !blank(data[cells]) && none(data[cells]))
    add('vented', 'warn', 'This visit covers vented batteries, and item 2.12 says N/A of the specific gravity of their cells.', 'tested', cells, { key: boxKey(cert, 'tested', 'vented'), mark: {} })
  const hours = num('elDuration')
  if (hours !== undefined && hours > 12) box('hours', 'warn', 'elDuration', `The lights are down as lasting ${n(hours)} hours. Check that it was not put in as minutes.`, { mark: { n: [hours] } })
  else if (hours !== undefined && hours < 3) box('hours', 'info', 'elDuration', `The lights are down as lasting ${hours === 1 ? 'an hour' : `${n(hours)} hours`}. Three hours is usual: less will do only where the building is cleared at once, and not used again until they are charged.`, { mark: { n: [hours] } })
  // one that was tested twice has two lines
  const [lights, listed] = [num('elCount'), new Set(parts.flatMap((s) => (s.kind === 'table' && (s.id === 'luminaires' || s.id === 'fittings') ? rows(data, s.id).map((r, i) => r.ref?.trim() || `line ${i}`) : []))).size]
  if (form.id === 'el-small' && ((lights ?? 0) > 25 || /central|mixed/i.test(word('elType')))) box('small', 'warn', (lights ?? 0) > 25 ? 'elCount' : 'elType', 'This certificate is for no more than 25 lights with batteries of their own. There is a full one for anything else.', { mark: { n: [lights ?? 0], of: [word('elType')] } })
  // the lines about a central battery are N/A on nearly every system, and are the ones that matter on one that has it
  if (/central|mixed/i.test(word('elType')))
    for (const s of parts)
      if (s.kind === 'checklist') {
        const off = s.items.filter((i) => !i.head && /\bcentral/i.test(i.text) && data[chkKey(s.id, i.no)] === 'N/A').map((i) => i.no)
        if (off.length) add('central-na', 'warn', `${off.length === 1 ? `Item ${itemLabel(off[0], s.items)} is` : `Items ${wayWords(off.map((i) => itemLabel(i, s.items)))} are`} marked N/A. ${off.length === 1 ? 'It is' : 'They are'} about a central battery or supply, and the system type is down as ${word('elType')}.`, s.id, chkKey(s.id, off[0]), { key: boxKey(cert, s.id, 'central-na'), mark: { of: [word('elType'), ...off] } })
      }
  // the short test every month shows that each of them comes on, and not how long it would stay on
  if (word('testType') === 'Monthly functional') {
    const [all, four] = [rows(data, 'luminaires'), chkKey('checks', '4')]
    const full = all.flatMap((r, i) => (ticked(r.duration) !== undefined && !/full|annual|repair/i.test(`${r.test ?? ''} ${r.which ?? ''}`) ? [i] : []))
    const values = { ...(full.length ? { [tblKey('luminaires')]: all.map((r, i) => (full.includes(i) ? { ...r, duration: 'N/A' } : r)) } : {}), ...(ticked(data[four]) === undefined ? {} : { [four]: 'N/A' }) }
    if (Object.keys(values).length)
      add('not-full', 'warn', `The test is down as ${word('testType')}, and ${full.length ? `“Full duration” is filled in for ${full.length === 1 ? 'one luminaire' : `${full.length} luminaires`}` : 'item 4 of the inspection says how they did for their full duration'}. A short test cannot show that.`, full.length ? 'luminaires' : 'checks', full.length ? `t-luminaires:r${full[0]}:duration` : four, { key: boxKey(cert, 'luminaires', 'not-full'), mark: { of: [word('testType'), String(full.length)] }, fix: { label: 'Make it N/A', values, alone: true } })
  }
  if (lights !== undefined && listed && lights !== listed) box('count', 'info', 'elCount', `${n(lights)} lights are said to be there, and ${listed} ${listed === 1 ? 'is' : 'are'} on the list.`, { mark: { n: [lights, listed] } })

  // ── generation, isolation, and a day on site ──
  // whoever reads it has to be able to find the report that it sends them to
  if (/^In a report/.test(word('stringsIn')) && /^(n\/?a|none|-)?$/i.test(word('refArrayTest'))) box('which-report', 'warn', 'refArrayTest', 'The strings are said to have a report of their own, and its number is not given.', { mark: {} })
  // by the MCS method the energy of a year is worked out from three figures, and they stand beside it
  const kwh = (id: string) => reading(word(id).replace(THOUSANDS, '$1$2'))
  const [kwp, kk, shade, made, used] = [num('pvRated'), num('pvKk'), num('pvShade') ?? 1, kwh('pvYield'), kwh('pvSelf')]
  if (kwp && kk && made && !/software|other/i.test(word('pvYieldBy'))) {
    const is = Math.round(kwp * kk * shade)
    if (Math.abs(is - made) > is * 0.02) box('yield', 'warn', 'pvYield', `${n(kwp)} kWp × ${n(kk)} × ${n(shade)} comes to ${n(is)} kWh in a year, and ${n(made)} is down.`, { mark: { n: [kwp, kk, shade, made] }, fix: { label: `Make it ${n(is)}`, values: { pvYield: n(is) }, alone: true } })
  }
  if (made && used && used > made) box('self', 'warn', 'pvSelf', `The system makes ${n(made)} kWh in a year, and ${n(used)} of it is down as used on site.`, { mark: { n: [made, used] } })
  // a notice that goes to another area's operator has not been given
  const [area, due] = [areaOf(word('mpan')), operatorOf(word('mpan'), where.get('dno')?.def.options ?? [])]
  if (due && word('dno') && word('dno') !== due) box('area', 'warn', 'dno', `The supply number begins with ${area}, which is ${/^Independent/.test(due) ? 'that of an independent network operator' : `${due}’s`}, and this goes to ${word('dno')}.`, { mark: { of: [area, word('dno')] }, fix: { label: `Make it ${due}`, values: { dno: due }, alone: true } })
  if (/^G98/.test(word('gUnder'))) {
    const each = ['kw1', 'kw2', 'kw3'].map((k) => rows(data, 'sources').reduce((sum, r) => sum + (reading(r[k]) ?? 0), 0))
    const most = Math.max(...each)
    if (most > 3.7) box('over-g98', 'warn', 'gUnder', `${word('gUnder')} is for up to 3.68 kW a phase, and there is ${n(most)} kW on phase ${each.indexOf(most) + 1}. That comes under ${word('gUnder').replace('98', '99')}, which has to be agreed first.`, { mark: { n: [most] } })
  }
  if (where.has('gUnder') && isDate(data.pvCommissioned)) {
    // the day that it was switched on is the first of the 28, and in Northern Ireland they are 30 from then
    const [made, signed, ni] = [data.pvCommissioned, data[sigKey('installer', 'date')], word('gUnder') === 'G98/NI']
    const told = isDate(signed) ? signed : cert.status === 'issued' ? made : today
    const day = Math.round((Date.parse(told) - Date.parse(made)) / 86400000) + (ni ? 0 : 1)
    if (day > (ni ? 30 : 28)) box('late', 'info', 'pvCommissioned', `The network operator is to be told within ${ni ? '30 days of commissioning' : '28 days, counting the day of commissioning'}, and ${isDate(signed) ? 'this is signed on' : 'today is'} day ${day}.`, { mark: { of: [made] } })
  }
  // Northern Ireland has recommendations of its own, and nobody else goes by them
  const [under, ofNi] = [word('gUnder'), /\/NI$/.test(word('gUnder'))]
  if (/^G9[89]/.test(under) && word('dno') && ofNi !== /northern ireland|\bNIE\b/i.test(word('dno'))) {
    const to = ofNi ? under.slice(0, 3) : `${under}/NI`
    box('for-ni', 'warn', 'gUnder', ofNi ? `${under} is for Northern Ireland, and this goes to ${word('dno')}.` : `This goes to ${word('dno')}, and there it is ${to}.`, { mark: { of: [under, word('dno')] }, fix: { label: `Make it ${to}`, values: { gUnder: to }, alone: true } })
  }
  if (!blank(word('isoRestoredTime')) && word('isoTested') === 'No') box('back-on', 'warn', 'isoTested', 'The power was put back on, and it is down as not tested and safe.', { mark: {} })
  const clock = (id: string) => /^\s*(\d{1,2})[:.]?(\d\d)\s*$/.exec(word(id))?.slice(1).map(Number)
  const [came, left] = [clock('jobArrive'), clock('jobLeave')]
  if (came && left && left[0] * 60 + left[1] < came[0] * 60 + came[1]) box('times', 'info', 'jobLeave', 'It says that you left before you arrived. Check the times.', { mark: {} })

  // ── the inspection schedule against the job, and where things were found ──
  for (const s of parts)
    if (s.kind === 'checklist')
      for (const x of mayBeAbsent(form, s, {}, p)) {
        const on = x.sure ? x.items.filter((i) => data[chkKey(s.id, i)] === '✓') : []
        const which = on.length ? itemsAre(on, itemsOf(s, data)) : ''
        if (on.length) add('item-none', 'info', `${which.charAt(0).toUpperCase()}${which.slice(1)} ticked, and the build has no ${x.what} on it.`, s.id, chkKey(s.id, on[0]), { key: boxKey(cert, s.id, `item-none:${x.items[0]}`), mark: { of: on }, fix: { label: 'Make it N/A', values: Object.fromEntries(on.map((i) => [chkKey(s.id, i), 'N/A'])), alone: true } })
      }
  for (const s of parts) {
    if (s.kind !== 'checklist') continue
    const says = (nos: readonly string[], more: string) => itemsAre(nos, s.items).replace(/^i/, 'I') + more
    for (const x of saidNone(form, s, data, p))
      add('item-there', 'info', says(x.items, ` down as N/A, and the build has this on it: ${x.what}.`), s.id, chkKey(s.id, x.items[0]), { key: boxKey(cert, s.id, `item-there:${x.items[0]}`), mark: { of: x.items } })
    // what is not right at the intake is for whoever ordered the work to be told of
    const [told, bad] = [data[chkKey(s.id, 'told')], s.items.filter((x) => x.cross && (isCrossed(data[chkKey(s.id, x.no)]) || /^C[12]$/.test(str(data[chkKey(s.id, x.no)])))).map((x) => x.no)]
    if (bad.length && !blank(told) && none(told)) add('told', 'warn', says(bad, ' not right, and telling the person who ordered the work is down as N/A.'), s.id, chkKey(s.id, 'told'), { key: boxKey(cert, s.id, 'told'), mark: { of: bad } })
  }
  const obs = parts.find((s) => s.kind === 'observations')
  const lost = obs ? observations(data).flatMap((o, i) => (!blank(o.text) && blank(o.where) && blank(o.circuit) && blank(o.board) ? [i] : [])) : []
  if (obs && lost.length) add('obs-where', 'info', lost.length === 1 ? 'One observation does not say where it is.' : `${lost.length} observations do not say where they are.`, obs.id, `obs:${lost[0]}`, { key: boxKey(cert, obs.id, 'obs-where'), mark: {} })
  return out
}

/** A day as it is said, 3 March 2027, and anything else as it stands. */
export const dayWords = (iso: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : iso.trim())
