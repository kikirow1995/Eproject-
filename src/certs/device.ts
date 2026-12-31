// What a protective device is, going by the standard written beside it, and what follows from that. The letter for how fast a
// breaker trips (B, C or D) and the letter for the kind of RCD that is in it (AC, A, F or B) are two boxes on a schedule, side
// by side and both headed "Type", so one is easily put in the other: an RCBO to BS EN 61009 with "A" for its first letter is
// not a thing that can be bought, and a good many certificates made in other apps say it all the same.

import { maxZs, maxZsRcd, OCPD_TYPE } from '../elec/bs7671'
import type { Certificate, Ocpd, OcpdType } from '../model/types'
import { blank, boards, reading, rows, str, tblKey, type BoardSched, type Row } from './schema'

/** The standards the app goes by, however long or short the number is written: BS EN 61009-1, and 61009, are BS EN 61009, and BS88.2 is BS 88-2. Some write what it is in the box instead: "RCBO". */
const STANDARD: [RegExp, OcpdType][] = [
  [/60898|\bMCB\b/i, 'MCB'],
  [/61009|\bRCBO\b/i, 'RCBO'],
  [/60947-?2|\bMCCB\b/i, 'MCCB'],
  [/(?:^|\D)88[-.\s]*3(?!\d)/, 'BS88-3'],
  [/(?:^|\D)88(?!\d)|60269/, 'BS88-2'],
  [/3036/, 'BS3036'],
  [/1362/, 'BS1362'],
  [/3871/, 'BS3871'],
  [/1361/, 'BS1361'],
]
export const deviceBy = (bs: string | undefined): OcpdType | undefined => STANDARD.find(([re]) => re.test(bs ?? ''))?.[1]
/** Whether it trips by a letter, B, C or D. An arc fault detection device (BS EN 62606) has a breaker in it, and that goes by its letter as well. */
export const breakerBy = (bs: string | undefined): 'MCB' | 'RCBO' | undefined => {
  const kind = deviceBy(bs)
  return kind === 'MCB' || kind === 'RCBO' ? kind : !kind && /62606/.test(bs ?? '') ? 'RCBO' : undefined
}

const up = (s: string | undefined) => (s ?? '').trim().toUpperCase()
/** The letter by itself, however it is written: "a", and "Type A". */
export const letterOf = (s: string | undefined): string => up(s).replace(/^(TYPE|CURVE)\s*/, '')
/** "A, AC and F". */
const listed = (x: readonly string[]) => (x.length <= 1 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`)

/** The device of a circuit, where enough is written down to know it. */
export function deviceOf(r: Row): Ocpd | undefined {
  const type = deviceBy(r.bs)
  const rating = reading(r.rating)
  if (!type || !rating) return undefined
  const { curves } = OCPD_TYPE[type]
  const curve = up(r.type) as Ocpd['curve']
  return curves && !curves.includes(curve) ? undefined : { type, rating, curve: curves ? curve : 'B', ka: 0 }
}

/** The longest that a circuit may take to disconnect, and the highest Zs that goes with it: worked out as they are for one that is drawn. Nothing where its device is not known. */
export function limits(r: Row, tt: boolean): { maxT: string; maxZs: string } {
  const o = deviceOf(r)
  if (!o) return { maxT: '', maxZs: '' }
  const name = r.desc ?? ''
  const feeds = /\bsub-?\s?main\b|\bdistribution\b|\bDB\s?\d|\bconsumer unit\b|\bboard\b/i.test(name)
  const time = feeds || o.rating > 63 || (o.rating > 32 && !/socket|ring/i.test(name)) ? 5 : 0.4
  const rcd = !blank(r.rcdBs) && r.rcdBs !== 'N/A'
  const idn = rcd ? reading(r.rcdIdn) : undefined
  const z = tt && idn ? maxZsRcd(idn) : (maxZs(o, time) ?? (idn ? maxZsRcd(idn) : undefined))
  return { maxT: String(!tt || !rcd ? time : time === 5 ? 1 : 0.2), maxZs: z === undefined ? '' : String(Number(z.toFixed(2))) }
}

// ───────── A letter in the wrong box ─────────

export interface Mended {
  /** The boxes as they should be. */
  to: { type: string; rcdType?: string }
  /** How it is known: the two were the wrong way round, only one letter goes with the maximum Zs beside it, or it is the usual one. */
  by: 'swapped' | 'zs' | 'usual'
}

/** Nothing is said in it. */
const unsaid = (s: string | undefined) => /^(?:N\/?A|NONE|[-–—]+)?$/.test(up(s))
/** Whether it goes by a letter, B, C or D. One whose own box says nothing is an RCBO where its RCD is to the standard for those. */
const kindBy = (x: { bs?: string; rcdBs?: string }) => breakerBy(x.bs) ?? (unsaid(x.bs) && deviceBy(x.rcdBs) === 'RCBO' ? 'RCBO' : undefined)

/**
 * The letter that a maximum Zs goes with. For a type B it has been anything from four fifths of what it is now, which is what a cold circuit
 * should come to, to a tenth more than it is now, in the tables before 2015 and those for 240 V. A type C has half of that and a type D
 * half of that again, so the figure of one is never that of another. (A type D that has 5 s has that of a type C, which is the commoner.)
 */
function letterBy(kind: 'MCB' | 'RCBO', rating: number, most: number): Ocpd['curve'] | undefined {
  const off = (curve: Ocpd['curve']) => {
    const z = maxZs({ type: kind, curve, rating, ka: 0 }, 0.4) ?? NaN
    return Math.max(z * 0.8 - most, most - z * 1.1, 0)
  }
  const [near] = [...OCPD_TYPE[kind].curves!].sort((a, b) => off(a) - off(b))
  // one that is written to one place, "0.7", is no nearer than that to what it stands for
  const about = Math.max(0.011 + most * 0.005, 0.5 / 10 ** (String(most).split('.')[1]?.length ?? 0))
  return off(near) <= about ? near : undefined
}

/** What the boxes for the two letters should say, where the first has a letter in it that only an RCD can have. Undefined: there is nothing wrong with it, or it is empty, and nothing is made up for that. */
export function lettersOf(x: { bs?: string; type?: string; rcdBs?: string; rcdType?: string; rating?: number; maxZs?: number }): Mended | undefined {
  const kind = kindBy(x)
  if (!kind) return undefined
  const [curve, rcd] = [letterOf(x.type), letterOf(x.rcdType)]
  if (!/^(A|AC|F)$/.test(curve)) return undefined
  if (/^[BCD]$/.test(rcd)) return { to: { type: rcd, rcdType: curve }, by: 'swapped' }
  const fit = x.rating && x.maxZs ? letterBy(kind, x.rating, x.maxZs) : undefined
  return { to: { type: fit ?? 'B', ...(unsaid(x.rcdType) && kind === 'RCBO' ? { rcdType: curve } : {}) }, by: fit ? 'zs' : 'usual' }
}
/** The figure in a box, whatever is written round it: "32A", ".68 Ω". Good enough to tell which of a few it goes with. */
const figureIn = (s: string | undefined): number | undefined => {
  const n = Number.parseFloat((s ?? '').replace(/([1-9]\d{0,2}),(?=\d{3}(?!\d))/, '$1').replace(',', '.').replace(/^[^\d.]+/, ''))
  return n > 0 ? n : undefined
}
/** The same for a line of a schedule. */
export const lettersRight = (r: Row): Mended | undefined => lettersOf({ bs: r.bs, type: r.type, rcdBs: r.rcdBs, rcdType: r.rcdType, rating: figureIn(r.rating), maxZs: figureIn(r.maxZs) })

/** One box that was put right: which, as the editor marks it ("b0:r3:type"), and what it said before and after. */
export interface Fixed {
  at: string
  was: string
  now: string
}
/** One device with a letter in the wrong box. */
export interface Slip extends Mended {
  /** The board it is on, and the line of it. No line: it is the device that feeds the board. Neither: the form has boxes for the one circuit. */
  board?: number
  row?: number
  kind: 'RCBO' | 'MCB'
  /** The letter that cannot be. */
  was: string
  boxes: Fixed[]
}

/** Every device on a certificate, or on one board of it, with a letter in the wrong box. */
export function slips(data: Record<string, unknown>, only?: number): Slip[] {
  const out: Slip[] = []
  const look = (x: Row, box: { type: string; rcdType: string }, at: (id: string) => string, where: Pick<Slip, 'board' | 'row'>, own = true) => {
    const m = lettersRight(x)
    if (!m) return
    // the RCD at the head of a board is not in the breaker that feeds it: only where the two are plainly the wrong way round is it touched
    const to = own || m.by === 'swapped' ? m.to : { type: m.to.type }
    const boxes = (['type', 'rcdType'] as const).flatMap((k) => (to[k] === undefined || to[k] === (x[k] ?? '') ? [] : [{ at: at(box[k]), was: x[k] ?? '', now: to[k] }]))
    out.push({ ...m, to, ...where, kind: kindBy(x)!, was: letterOf(x.type), boxes })
  }
  boards(data).forEach((b, i) => {
    if (only !== undefined && i !== only) return
    look({ bs: b.f.ocpdBs ?? '', type: b.f.ocpdType ?? '', rcdType: b.f.rcdType ?? '', rating: b.f.ocpdRating ?? '' }, { type: 'ocpdType', rcdType: 'rcdType' }, (id) => `b${i}:${id}`, { board: i }, false)
    // a spare way too, where there is something on it: that is on the certificate as well
    b.circuits.forEach((r, k) => look(r, { type: 'type', rcdType: 'rcdType' }, (id) => `b${i}:r${k}:${id}`, { board: i, row: k }))
  })
  if (only === undefined) look({ bs: str(data.devBs), type: str(data.devType), rcdBs: str(data.rcdBs), rcdType: str(data.rcdType), rating: str(data.devRating), maxZs: str(data.maxZs) }, { type: 'devType', rcdType: 'rcdType' }, (id) => id, {})
  return out
}

const CELL = /^b(\d+):(?:r(\d+):)?(.+)$/
const LINE = /^t-(.+?):r(\d+):(.+)$/
/** What a box says, by what the editor marks it with. Undefined: there is no such line any more. */
export function boxAt(data: Record<string, unknown>, at: string): string | undefined {
  const t = LINE.exec(at)
  if (t) return rows(data, t[1])[Number(t[2])] && (rows(data, t[1])[Number(t[2])][t[3]] ?? '')
  const m = CELL.exec(at)
  if (!m) return str(data[at])
  const b = boards(data)[Number(m[1])]
  const r = m[2] === undefined ? b?.f : b?.circuits[Number(m[2])]
  return r && (r[m[3]] ?? '')
}
/** The boxes of a certificate with these written in: what a press fills in, for what holds the data to be given. */
export function withBoxes(data: Record<string, unknown>, put: readonly { at: string; now: string }[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  let list: BoardSched[] | undefined
  for (const x of put) {
    const t = LINE.exec(x.at)
    if (t) {
      const k = tblKey(t[1])
      out[k] = ((out[k] as Row[] | undefined) ?? rows(data, t[1])).map((r, i) => (i === Number(t[2]) ? { ...r, [t[3]]: x.now } : r))
      continue
    }
    const m = CELL.exec(x.at)
    if (!m) {
      out[x.at] = x.now
      continue
    }
    const [b, r] = [Number(m[1]), m[2] === undefined ? -1 : Number(m[2])]
    list = (list ?? boards(data)).map((s, i) => (i !== b ? s : r < 0 ? { ...s, f: { ...s.f, [m[3]]: x.now } } : { ...s, circuits: s.circuits.map((c, k) => (k === r ? { ...c, [m[3]]: x.now } : c)) }))
  }
  return { ...out, ...(list ? { boards: list } : {}) }
}
/** Which boxes would say something else with these written in, and what each says now: a list, or a schedule, is gone through box by box. */
export function boxesIn(data: Record<string, unknown>, values: Record<string, unknown>): Fixed[] {
  const line = (at: string, was: Row | undefined, now: Row) => (was ? Object.keys(now).flatMap((k) => ((was[k] ?? '') === now[k] ? [] : [{ at: `${at}:${k}`, was: was[k] ?? '', now: now[k] }])) : [])
  return Object.entries(values).flatMap(([id, v]): Fixed[] => {
    if (id === 'boards') {
      const old = boards(data)
      return boards(values).flatMap((b, i) => [...line(`b${i}`, old[i]?.f, b.f), ...b.circuits.flatMap((r, k) => line(`b${i}:r${k}`, old[i]?.circuits[k], r))])
    }
    if (id.startsWith('tbl:')) return rows(values, id.slice(4)).flatMap((r, i) => line(`t-${id.slice(4)}:r${i}`, rows(data, id.slice(4))[i], r))
    return typeof v === 'string' && str(data[id]) !== v ? [{ at: id, was: str(data[id]), now: v }] : []
  })
}
/** Writes these in. On one that was copied from another app, what stood there is kept, so that it can be said, and had back. `code`: which rule of the check it is for. */
export function writeIn(c: Certificate, values: Record<string, unknown>, code?: string): void {
  if (c.from) {
    const had = new Map((c.from.fixed ?? []).map((x) => [x.at, x]))
    // one that is put right for the second time still goes back to what the original says
    for (const x of boxesIn(c.data, values)) had.set(x.at, { ...x, was: had.get(x.at)?.was ?? x.was })
    if (had.size) c.from.fixed = [...had.values()]
  }
  Object.assign(c.data, values)
  // what the job has more of now was given by the job, and not written by somebody: it is said again where there are more still
  if (code === 'moved' && c.pulled) c.pulled = { ...c.pulled, got: { ...c.pulled.got, ...values } }
}
/** What has been put right on a copy, for as long as it still says so. */
export const stillFixed = (data: Record<string, unknown>, fixed: readonly Fixed[] | undefined): Fixed[] => (fixed ?? []).filter((x) => x.was !== x.now && boxAt(data, x.at) === x.now)
/** That, in words: which letters, on how many of what, and what the original has. */
export function fixedWords(data: Record<string, unknown>, fixed: readonly Fixed[] | undefined): string {
  const all = stillFixed(data, fixed)
  const letters = all.filter((x) => /(^|:)(type|ocpdType|devType)$/.test(x.at) && /^[BCD]$/.test(x.now))
  const kind = (x: Fixed) => breakerBy(boxAt(data, x.at.replace(/type$/, 'bs').replace(/Type$/, 'Bs')))
  const what = new Set(letters.map(kind)).size === 1 && kind(letters[0]) === 'RCBO' ? 'RCBO' : 'breaker'
  const [was, now] = [[...new Set(letters.map((x) => letterOf(x.was)))].sort(), [...new Set(letters.map((x) => x.now))].sort()]
  // the letter of its RCD goes with it, and is not counted by itself
  const rest = all.filter((x) => !letters.includes(x) && !/(^|:)rcdType$/.test(x.at))
  const more = letters.length ? 'more ' : ''
  return [
    letters.length ? `${letters.length === 1 ? `One ${what} is` : `${letters.length} ${what}s are`} down as type ${listed(now)} here. The original has ${listed(was)}, which ${was.length === 1 ? 'is a type' : 'are types'} of RCD.` : '',
    rest.length > 1 ? `${rest.length} ${more}boxes were put right here.` : rest.length ? `One ${more}box was put right here${rest[0].was ? `, from “${rest[0].was}” to “${rest[0].now}”` : ''}.` : '',
  ].filter(Boolean).join(' ')
}
/** What puts all of these right in one press. */
export const putRight = (data: Record<string, unknown>, list: readonly Slip[]): Record<string, unknown> => withBoxes(data, list.flatMap((s) => s.boxes))
/** And what has it as it was: only the boxes that still say what was put in them. */
export const asItWas = (data: Record<string, unknown>, fixed: readonly Fixed[]): Record<string, unknown> => withBoxes(data, fixed.filter((x) => boxAt(data, x.at) === x.now).map((x) => ({ at: x.at, now: x.was })))

/** The way that comes after another: 7 after 6 and, on a board with three phases, 5 L2 after 5 L1 and 6 L1 after 5 L3. */
const wayAfter = (no: string): string | undefined => {
  const m = /^(\d+)(?:(\W*L)([123]))?$/i.exec(no.trim())
  if (!m) return undefined
  const [n, last] = [Number(m[1]), !m[3] || m[3] === '3']
  return `${last ? n + 1 : n}${m[3] ? `${m[2]}${last ? 1 : Number(m[3]) + 1}` : ''}`
}
/** Numbers of ways as they are said: "1 to 6, 8 and 10", "1 L1 to 4 L3". */
export function wayWords(nos: readonly string[]): string {
  const parts: string[] = []
  for (let i = 0; i < nos.length; i++) {
    let j = i
    while (j + 1 < nos.length && nos[j + 1].trim() === wayAfter(nos[j])) j++
    if (j - i >= 2) {
      parts.push(`${nos[i]} to ${nos[j]}`)
      i = j
    } else parts.push(nos[i])
  }
  return listed(parts)
}

/** What there is to say about them: the letters that cannot be, on how many of what, and how it is known what they should be. */
export function slipWords(list: readonly Slip[], no: (s: Slip) => string): { text: string; press: string; sure: boolean } {
  const lines = list.filter((s) => s.row !== undefined || s.board === undefined)
  const n = lines.length
  const kinds = new Set(lines.map((s) => s.kind))
  const what = kinds.size > 1 ? 'device' : kinds.has('RCBO') ? 'RCBO' : 'breaker'
  const each = kinds.size > 1 ? 'a breaker or an RCBO' : kinds.has('RCBO') ? 'an RCBO' : 'a breaker'
  const letters = [...new Set(list.map((s) => s.was))]
  const ways = lines.flatMap((s) => (s.row === undefined ? [] : [no(s)]))
  const who = !n ? 'The breaker that feeds it is' : n === 1 ? (ways.length ? `The ${what} of circuit ${ways[0]} is` : `The ${what} is`) : `${n} ${what}s are`
  const right = [...new Set(list.map((s) => s.to.type))]
  const all = new Set(list.map((s) => s.by))
  const them = list.length > 1
  // where something beside them says what they are, the letters there could be are not gone through as well
  const why =
    all.size > 1 ? `: ${each} is type B, C or D.`
    : all.has('swapped') ? `. The RCD beside ${them ? 'them' : 'it'} is down as type ${listed(right)}, so the two look swapped.`
    : all.has('zs') ? `. By ${them ? 'their maximum Zs they are' : 'its maximum Zs it is'} type ${listed(right)}.`
    : `: ${each} is type B, C or D, most often B. It is on the front, before the amps.`
  return {
    text: `${who} down as type ${listed(letters)}${n > 1 && ways.length ? ` (circuits ${wayWords(ways)})` : ''}. ${letters.length > 1 ? 'Those are types' : 'That is a type'} of RCD${why}`,
    press: right.length === 1 ? `Make ${them ? 'them' : 'it'} type ${right[0]}` : 'Put the letters right',
    sure: !all.has('usual'),
  }
}
