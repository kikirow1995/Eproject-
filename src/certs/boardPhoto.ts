// What Claude read off the photos of a board, made into the lines of a schedule and put on a certificate. Nothing in here asks
// anybody anything: src/account/boardPhoto.ts sends the photos and brings back what was read. What Claude is told, and the shape
// that it answers in, is in supabase/board/agent.mjs.

import type { Crop } from '../platform/pictures'
import { maxZs, maxZsRcd, OCPD_TYPE } from '../elec/bs7671'
import type { Ocpd, OcpdType } from '../model/types'
import { uid } from '../model/ops'
import { CIRCUIT_TEMPLATES } from '../model/catalog'
import { MAIN_BS } from './mainDevice'
import { blank, boards, CIRCUIT_COLS, FIRST_RESULT, isSpare, reading, type BoardSched, type Row } from './schema'
import { clash, slotIn } from './spare'

/** Where on a photo something is: which photo, counting from 0, and each side of it a part of the whole from 0 to 1. */
export interface Spot {
  photo: number
  x: number
  y: number
  w: number
  h: number
}
export interface ReadLine {
  /** Its boxes, by the names they have on a schedule. */
  row: Row
  spare: boolean
  seen: Spot[]
  /** The boxes that could be wrong, or that something is there for and could not be made out, each with why. '' is for the whole line. */
  doubt: Record<string, string>
}
export interface BoardRead {
  /** The boxes at the head of the board's schedule. */
  board: Row
  boardDoubt: Record<string, string>
  /** The main switch, as the certificate has boxes for it. */
  main: Row
  make: string
  lines: ReadLine[]
  /** Anything else that was noticed. */
  say: string
}

/** The boxes that are filled in from a photo: what the circuit is, and nothing that has to be measured. */
export const PHOTO_COLS = CIRCUIT_COLS.slice(0, FIRST_RESULT)

type Raw = Record<string, unknown>
const obj = (x: unknown): Raw => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Raw) : {})
const list = (x: unknown): Raw[] => (Array.isArray(x) ? x.map(obj) : [])
const words = (x: unknown, most = 200): string => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, most) : '')
const figure = (x: unknown): number | undefined => (typeof x === 'number' && isFinite(x) && x > 0 ? x : undefined)
const said = (x: number | undefined): string => (x === undefined ? '' : String(Number(x.toFixed(3))))

/** The standards the app goes by, however long the number on the device is: BS EN 61009-1 is BS EN 61009. */
const STANDARD: [RegExp, OcpdType][] = [
  [/60898/, 'MCB'],
  [/61009/, 'RCBO'],
  [/60947-?2/, 'MCCB'],
  [/\b88-?3\b/, 'BS88-3'],
  [/\b88\b/, 'BS88-2'],
  [/3036/, 'BS3036'],
  [/1362/, 'BS1362'],
  [/3871/, 'BS3871'],
  [/1361/, 'BS1361'],
]
const deviceBy = (bs: string | undefined): OcpdType | undefined => STANDARD.find(([re]) => re.test(bs ?? ''))?.[1]

/** The letter a schedule has for a kind of cable. Undefined: it is not one that there is a letter for. */
export function wiringLetter(x: string): string | undefined {
  if (/^[A-HO]$/i.test(x)) return x.toUpperCase()
  if (/swa|armou?r/i.test(x)) return /xlpe|thermoset|lsf|90/i.test(x) ? 'G' : 'F'
  if (/mineral|\bmi(cc|ms)?\b|pyro/i.test(x)) return 'H'
  if (/trunking/i.test(x)) return /steel|metal/i.test(x) ? 'D' : 'E'
  if (/conduit/i.test(x)) return /steel|metal/i.test(x) ? 'B' : 'C'
  if (/twin|t\s*(&|and|\+)\s*e|\bflat\b|624\d|sheath|pvc/i.test(x)) return 'A'
  return undefined
}

/** Which box each thing that can be in doubt goes in. What there is no box for is said of the whole line. */
const BOX: Record<string, string> = { no: 'no', use: 'desc', name: 'desc', device: 'bs', standard: 'bs', curve: 'type', rating: 'rating', ka: 'ka', rcd: 'rcdType', live: 'live', cpc: 'cpc', wiring: 'wiring', method: 'method', points: 'points' }
const BOARD_BOX: Record<string, string> = { name: 'name', location: 'location', fed_from: 'suppliedFrom', phases: 'phases', main: 'main', surge: 'spdType' }

function doubts(raw: unknown, box: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const d of list(raw)) {
    const why = words(d.why, 160)
    const at = box[words(d.what)] ?? ''
    if (why && out[at] !== why) out[at] = out[at] ? `${out[at]}; ${why}` : why
  }
  return out
}

function spots(raw: unknown, photos: readonly { w: number; h: number }[]): Spot[] {
  const within = (x: number) => Math.min(1, Math.max(0, x))
  return list(raw).flatMap((s) => {
    const photo = Number(s.photo) - 1
    const of = photos[photo]
    if (!of) return []
    const [l, t, r, b] = [Number(s.left) / of.w, Number(s.top) / of.h, Number(s.right) / of.w, Number(s.bottom) / of.h].map(within)
    return r - l > 0.002 && b - t > 0.002 ? [{ photo, x: l, y: t, w: r - l, h: b - t }] : []
  })
}

function lineOf(c: Raw, photos: readonly { w: number; h: number }[]): ReadLine {
  const no = words(c.no, 12).replace(/^(\d+)[\s/.-]*L([123])$/i, '$1 L$2')
  const seen = spots(c.seen, photos)
  const doubt = doubts(c.unsure, BOX)
  if (c.use === 'spare') return { row: { no, desc: 'Spare' }, spare: true, seen, doubt }
  const row: Row = Object.fromEntries(PHOTO_COLS.map((x) => [x.id, '']))
  const type = (words(c.device) in OCPD_TYPE ? words(c.device) : deviceBy(words(c.standard))) as OcpdType | undefined
  const dev = type && OCPD_TYPE[type]
  Object.assign(row, {
    no,
    desc: words(c.name),
    bs: dev?.bs ?? words(c.standard, 40),
    type: dev ? (dev.curves ? words(c.curve, 2).toUpperCase() : type.startsWith('BS88') ? 'gG' : '') : words(c.curve, 6),
    rating: said(figure(c.rating)),
    ka: said(figure(c.ka)),
    live: said(figure(c.live)),
    cpc: said(figure(c.cpc)),
    points: said(figure(c.points)),
    method: words(c.method, 6),
  })
  const cable = words(c.wiring, 60)
  const letter = cable && wiringLetter(cable)
  if (letter) row.wiring = letter
  else if (cable) doubt.wiring ??= `it says “${cable}”`

  const rcd = c.rcd ? obj(c.rcd) : undefined
  if (rcd?.where === 'none') Object.assign(row, { rcdBs: 'N/A', rcdType: 'N/A', rcdIdn: 'N/A', rcdRating: 'N/A', rcdMs: 'N/A', rcdBtn: 'N/A' })
  else if (rcd) {
    const own = rcd.where === 'device'
    const bs = words(rcd.standard, 40)
    Object.assign(row, {
      rcdBs: own && type === 'RCBO' ? OCPD_TYPE.RCBO.bs : /61008/.test(bs) || !bs ? 'BS EN 61008' : /61009/.test(bs) ? 'BS EN 61009' : bs,
      rcdType: words(rcd.type, 4).toUpperCase(),
      rcdIdn: said(figure(rcd.ma)),
      rcdRating: said(figure(rcd.rating) ?? (own && type === 'RCBO' ? figure(c.rating) : undefined)),
    })
  }
  // what does not apply to it is marked as that, as it is on a circuit that has been drawn. Rings are on 30 and 32 A
  const amps = figure(c.rating)
  if (c.ring === false || (c.ring !== true && amps !== undefined && amps !== 30 && amps !== 32)) Object.assign(row, { r1: 'N/A', rn: 'N/A', r2: 'N/A' })
  if (c.afdd === false) row.afdd = 'N/A'
  return { row, spare: false, seen, doubt }
}

/** What was read, with anything that makes no sense left out. Undefined: there is nothing in it that can be used. */
export function tidyRead(raw: unknown, photos: readonly { w: number; h: number }[]): BoardRead | undefined {
  const x = obj(raw)
  const lines = list(x.circuits).map((c) => lineOf(c, photos)).filter((l) => l.row.no)
  if (!lines.length) return undefined
  const b = obj(x.board)
  const main = b.main ? obj(b.main) : undefined
  const surge = b.surge ? obj(b.surge) : undefined
  const isRcd = main?.kind === 'rcd'
  const bs = main && (MAIN_BS[main.kind as keyof typeof MAIN_BS] ?? words(main.standard, 40))
  const rcd = isRcd ? { bs, type: words(main?.rcd_type, 4), idn: said(figure(main?.ma)), rating: said(figure(main?.rating)) } : undefined
  const board: Row = {
    name: words(b.name, 80),
    location: words(b.location, 120),
    suppliedFrom: words(b.fed_from, 120),
    phases: b.phases === 1 || b.phases === 3 ? String(b.phases) : '',
    // an RCD that is the main switch is the board's. With a plain one there, any others are on the circuits' own lines
    ...(rcd ? { rcdBs: rcd.bs ?? '', rcdType: rcd.type, rcdRating: rcd.rating, rcdIdn: rcd.idn } : main?.kind ? { rcdBs: 'N/A', rcdType: 'N/A', rcdRating: 'N/A', rcdIdn: 'N/A' } : {}),
    ...(surge ? (surge.fitted === false ? { spdType: 'N/A', spdStatus: 'N/A' } : { spdType: words(surge.type, 8) }) : {}),
  }
  return {
    board: full(board),
    boardDoubt: doubts(b.unsure, BOARD_BOX),
    main: full(main ? { mainBs: bs ?? '', mainPoles: said(figure(main.poles)), mainRating: said(figure(main.rating)), ...(rcd ? { mainRcdType: rcd.type, mainIdn: rcd.idn } : main.kind ? { mainRcdType: 'N/A', mainIdn: 'N/A', mainDelay: 'N/A' } : {}) } : {}),
    make: words(b.make, 80),
    lines,
    say: words(x.say, 600),
  }
}
/** Without the boxes that there is nothing for. */
const full = (r: Row): Row => Object.fromEntries(Object.entries(r).filter(([, v]) => !blank(v)))

// ───────── What follows from what was read ─────────

function deviceOf(r: Row): Ocpd | undefined {
  const type = deviceBy(r.bs)
  const rating = reading(r.rating)
  if (!type || !rating) return undefined
  const { curves } = OCPD_TYPE[type]
  const curve = (r.type ?? '').trim().toUpperCase() as Ocpd['curve']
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

const KIND: [RegExp, string][] = [
  [/shower/i, 'shower'],
  [/cooker|oven|\bhob\b|range/i, 'cooker'],
  [/immersion|hot water|cylinder|water heater/i, 'immersion'],
  [/boiler|heating|\bch\b/i, 'heating'],
  [/smoke|fire|alarm|detect/i, 'smoke'],
  [/\bev\b|car charg|charge ?point|vehicle/i, 'ev'],
  [/light|lamp|\bltg\b/i, 'lights'],
  [/ring/i, 'ring'],
]
/** The cable that a circuit like this one usually has, for one that nothing on the board says it of. Nothing where there is no saying. */
export function usualCable(r: Row): Row {
  const amps = reading(r.rating)
  const name = r.desc ?? ''
  if (!amps || blank(name)) return {}
  const id = KIND.find(([re]) => re.test(name))?.[1] ?? (/socket|power/i.test(name) ? (amps > 25 ? 'ring' : 'radial20') : undefined)
  const t = CIRCUIT_TEMPLATES.find((x) => x.id === id)
  // a bigger device than usual has a bigger cable than usual, and which is not for guessing
  if (!t || amps > t.ocpd.rating * 1.3) return {}
  return { wiring: t.cable === 'te' ? 'A' : 'G', method: t.method, live: String(t.csa), cpc: String(t.cpc) }
}

// ───────── On to the certificate ─────────

export interface Putting {
  /** Which board on the certificate. Nothing: a new one. */
  to?: string
  /** What it is called when it is a new one and nothing was read. */
  called: string
  lines: readonly Row[]
  board: Row
  /** What was read takes the place of what is there. Otherwise only the empty boxes are filled in. */
  over: boolean
}

/** The boxes of `was` with these in: all of them, or only the ones that were empty. */
function withIn(was: Row, x: Row, over: boolean): Row {
  const next = { ...was }
  for (const [k, v] of Object.entries(x)) if (!blank(v) && (over || blank(next[k]))) next[k] = v
  return next
}

/** The boards of a certificate with what was read on one of them. Readings, circuits that were not in the photos and which circuit of the job each is all stay as they were. */
export function putOn(data: Record<string, unknown>, x: Putting): { boards: BoardSched[]; id: string; lines: number } {
  const now = boards(data)
  const was = now.find((b) => b.id === x.to) ?? { id: uid(), f: { name: x.called }, circuits: [] }
  let circuits = [...was.circuits]
  for (const line of x.lines) {
    const at = circuits.findIndex((r) => clash(r.no, line.no))
    const had = circuits[at]
    const { no, ...rest } = line
    if (!had) circuits = slotIn(circuits, line)
    else if (isSpare(line)) {
      // a way with something on it here is not made spare because a photo says so, unless what is read is to win, and nothing is known of it
      if (x.over && !had.cid && !Object.entries(had).some(([k, v]) => k !== 'no' && k !== 'desc' && !blank(v))) circuits[at] = { no: had.no, desc: 'Spare' }
    } else {
      // with a number only for the way, it is that way here, whatever phase it is on; a line that was spare has this circuit on it now
      const { desc, ...bare } = had
      circuits[at] = withIn(isSpare(had) ? bare : { ...bare, desc }, rest, x.over)
      if (blank(circuits[at].no)) circuits[at].no = no
    }
  }
  const board = { ...was, f: withIn(x.to ? was.f : { ...was.f, ...(x.board.name ? { name: x.board.name } : {}) }, x.board, x.over), circuits }
  return { boards: now.some((b) => b.id === board.id) ? now.map((b) => (b.id === board.id ? board : b)) : [...now, board], id: board.id, lines: x.lines.length }
}

/** How much of a schedule there already is to be careful of: whether any of these ways has something on it. */
export const alreadyOn = (was: BoardSched | undefined, lines: readonly ReadLine[]): boolean => !!was?.circuits.some((r) => !isSpare(r) && lines.some((l) => clash(l.row.no, r.no)) && Object.entries(r).some(([k, v]) => k !== 'no' && k !== 'cid' && k !== 'tested' && !blank(v)))

// ───────── The photos ─────────

/** The most that Claude sees of a picture: this many pixels along it, and this many squares of 28 pixels. Any bigger is made smaller before it is looked at. */
const LONG = 2576
const SQUARES = 4784
export function asSeen(w: number, h: number): { w: number; h: number } {
  let k = Math.min(1, LONG / Math.max(w, h), Math.sqrt((SQUARES * 784) / (w * h)))
  while (Math.ceil((w * k) / 28) * Math.ceil((h * k) / 28) > SQUARES) k *= 0.998
  return { w: Math.round(w * k), h: Math.round(h * k) }
}
/** How far each closer look goes over into the next, so that nothing is cut in half in all of them. */
const OVER = 0.08
/** The parts of a photo to look closer at, where it has more in it than is seen of the whole. */
export function closerLooks(w: number, h: number): Crop[] {
  const s = asSeen(w, h)
  if (Math.max(w, h) < Math.max(s.w, s.h) * 1.3) return []
  const [across, down] = w > h * 1.8 ? [3, 1] : h > w * 1.8 ? [1, 3] : [2, 2]
  const cut = (n: number) => Array.from({ length: n }, (_, i) => (n === 1 ? { at: 0, is: 1 } : { at: (i / n) * (1 - OVER), is: 1 / n + OVER * (1 - 1 / n) }))
  return cut(down).flatMap((y) => cut(across).map((x) => ({ x: x.at, y: y.at, w: x.is, h: y.is })))
}
