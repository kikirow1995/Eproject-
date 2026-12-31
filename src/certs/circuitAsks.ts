// What there is to read on one circuit of a schedule, what does not apply to it, and what can be put down for all of them at
// one press: only ever in boxes with nothing in them, never on a spare way, and never without the press, as all of it is a
// finding. No screen code, so that it can be tested.

import { IR_MIN_MOHM, RCD_MAX_MS } from '../elec/bs7671'
import { rcdOf } from '../elec/calc'
import { oddReadings } from '../elec/odd'
import type { Circuit, OcpdType, Project } from '../model/types'
import { zsVerdict } from './check'
import { breakerBy, deviceBy, limits } from './device'
import { lineOf } from './looks'
import { workedOut, type Worked } from './quick'
import { blank, CIRCUIT_COLS, FIRST_RESULT, isSpare, notHere, reading, str, typed, WIRING_KEY, type BoardSched, type ColumnDef, type Row } from './schema'
import { USUAL, usualRows } from './usual'

const RING = ['r1', 'rn', 'r2'] as const
export const COL = new Map<string, ColumnDef>(CIRCUIT_COLS.map((c) => [c.id, c]))
const ORDER = CIRCUIT_COLS.slice(FIRST_RESULT).map((c) => c.id)
/** What each is called where there is little room, and its unit. */
export const READ_AS: Record<string, [name: string, unit: string]> = {
  r1: ['r1, line', 'Ω'], rn: ['rn, neutral', 'Ω'], r2: ['r2, cpc', 'Ω'], r1r2: ['R1+R2', 'Ω'], r2only: ['R2', 'Ω'], irV: ['Test voltage', 'V'], irLL: ['Insulation L–L', 'MΩ'], irLE: ['Insulation L–E', 'MΩ'], pol: ['Polarity', ''], zs: ['Zs', 'Ω'], rcdMs: ['RCD time', 'ms'], rcdBtn: ['RCD button', ''], afdd: ['AFDD button', ''], remarks: ['Remarks', ''],
  // counted, not read, so that nothing waits for it
  points: ['Points served', ''],
}

/** The circuit of the job that a line came from, where the job is the one open. */
const drawn = (r: Row, p?: Pick<Project, 'circuits'>): Circuit | undefined => (r.cid ? p?.circuits.find((c) => c.id === r.cid) : undefined)
const said = (v: unknown) => !blank(v) && !notHere(v)

/** Whether it is a ring: as it is drawn, or as its readings, its name or its cable say. 32 A on 2.5 mm² is nothing else. */
export function isRing(r: Row, p?: Pick<Project, 'circuits'>): boolean {
  const c = drawn(r, p)
  if (c) return c.kind === 'ring'
  if (RING.some((k) => said(r[k]))) return true
  if (RING.every((k) => notHere(r[k]))) return false
  return /\bring\b/i.test(r.desc ?? '') || ((reading(r.rating) ?? 0) >= 30 && reading(r.live) === 2.5)
}
/** Whether an RCD trips it: its own, the board's, or one further back. Undefined: nobody has said. */
export function hasRcd(r: Row, b?: Pick<BoardSched, 'f'>, p?: Project): boolean | undefined {
  if (breakerBy(r.bs) === 'RCBO' || ['rcdIdn', 'rcdBs', 'rcdType', 'rcdMs'].some((k) => said(r[k]))) return true
  if (said(b?.f.rcdIdn) || said(b?.f.rcdBs)) return true
  const c = drawn(r, p)
  if (c && p) return !!rcdOf(c, p.boards.find((x) => x.id === c.boardId), p)
  return ['rcdIdn', 'rcdBs', 'rcdType'].some((k) => notHere(r[k])) ? false : undefined
}
export const hasAfdd = (r: Row, p?: Pick<Project, 'circuits'>): boolean => drawn(r, p)?.afdd || /62606/.test(r.bs ?? '') || said(r.afdd)

/** The boxes of a circuit that it has nothing for, whether or not they say so yet. */
export const notOn = (r: Row, b?: Pick<BoardSched, 'f'>, p?: Project): string[] => [...(isRing(r, p) ? [] : RING), ...(hasRcd(r, b, p) === false ? ['rcdMs', 'rcdBtn'] : []), ...(hasAfdd(r, p) ? [] : ['afdd'])]
/** What is to be read on it, in the order it is tested: R1+R2 or R2, whichever of them there is. `alone`: it was R2 that was read, and there is nothing in it yet. */
export function readFor(r: Row, b?: Pick<BoardSched, 'f'>, p?: Project, alone?: boolean): string[] {
  const no = new Set<string>(notOn(r, b, p))
  const r2 = said(r.r2only) || !!alone
  return ORDER.filter((k) => k !== 'remarks' && !(no.has(k) && !said(r[k])) && (k === 'r2only' ? r2 : k === 'r1r2' ? !(r2 && blank(r.r1r2)) : true))
}
/** The boxes with nothing in them that are waiting for a reading, and the ones that only want an N/A. */
export const toRead = (r: Row, b?: Pick<BoardSched, 'f'>, p?: Project): string[] => (isSpare(r) ? [] : readFor(r, b, p).filter((k) => blank(r[k])))
export const toNa = (r: Row, b?: Pick<BoardSched, 'f'>, p?: Project): string[] => (isSpare(r) ? [] : notOn(r, b, p).filter((k) => blank(r[k])))

/** The most that Zs may be: what the schedule says, or what goes with the device. */
export const mostZs = (r: Row, tt: boolean): string => (said(r.maxZs) ? r.maxZs : limits(r, tt).maxZs)

/** What there is to say about a reading as it is typed: whether it is within what it may be, and whether it can be right. */
export function tell(col: string, r: Row, b: Pick<BoardSched, 'f'>, tt: boolean): { tone?: 'ok' | 'warn' | 'bad'; say?: string } {
  const v = reading(r[col])
  if (col === 'zs') {
    const most = mostZs(r, tt)
    const x = zsVerdict(r.zs, most, r.rcdIdn)
    if (x) return { tone: x.bad ? 'bad' : 'warn', say: x.text }
    if (most) return v === undefined ? { say: `No more than ${most} Ω` } : { tone: 'ok', say: `Within ${most} Ω` }
  }
  if (v === undefined) return {}
  if ((col === 'irLL' || col === 'irLE') && v < IR_MIN_MOHM && !str(r[col]).trim().startsWith('>')) return { tone: 'bad', say: `Below the ${IR_MIN_MOHM} MΩ minimum` }
  if (col === 'rcdMs' && v > RCD_MAX_MS) return { tone: 'bad', say: `Above ${RCD_MAX_MS} ms` }
  const odd = oddReadings(lineOf(r, { zdb: reading(b.f.zdb), ipf: reading(b.f.ipf), tt })).find((x) => x.col === col && x.level !== 'info')
  return odd ? { tone: odd.level === 'fail' ? 'bad' : 'warn', say: odd.text } : {}
}

/** What is said beside a figure that was worked out, once. */
export const withRemark = (was: string, remark: string): string => (was.includes(remark) ? was : [was.trim(), remark].filter(Boolean).join('; '))
/** A figure worked out from the others on the line, with the remark that says so. */
export function putWorked(r: Row, col: string, w: Worked): Row {
  return typed({ ...r, remarks: withRemark(r.remarks ?? '', w.remark) }, col, w.v)
}

/** What there can be to put down for all of them, in the order it is offered. */
export const FOR_ALL = ['rcdType', 'ka', 'na', 'ir', 'irV', 'pol', 'btn', 'afdd', 'worked'] as const
/** Something to put down for all of them in one press. */
export interface ForAll {
  id: (typeof FOR_ALL)[number]
  says: string
  /** How many circuits it is for. */
  n: number
  /** What it can be, where there is more than one, and what it is in. */
  of?: string[]
  unit?: string
}
/** Whether there is an RCD of its own on its line, whose type goes beside it. */
const ownRcd = (r: Row): boolean => breakerBy(r.bs) === 'RCBO' || said(r.rcdIdn) || said(r.rcdBs)

const NOTHING: Row = {}
/** What one of them changes on a line. */
function change(id: ForAll['id'], r: Row, b: BoardSched, p: Project | undefined, v?: string): Row {
  const fill = (cols: readonly string[], to: string): Row => {
    const open = cols.filter((k) => blank(r[k]))
    return open.length ? open.reduce((x, k) => typed(x, k, to), r) : NOTHING
  }
  switch (id) {
    case 'rcdType':
      return v && ownRcd(r) ? fill(['rcdType'], v) : NOTHING
    case 'ka':
      return v && breakerBy(r.bs) ? fill(['ka'], v) : NOTHING
    case 'na':
      return fill(toNa(r, b, p), 'N/A')
    case 'ir':
      return fill(['irLL', 'irLE'], '>999')
    case 'irV':
      return fill(['irV'], v ?? '500')
    case 'pol':
      return fill(['pol'], '✓')
    case 'btn':
      return hasRcd(r, b, p) ? fill(['rcdBtn'], '✓') : NOTHING
    case 'afdd':
      return hasAfdd(r, p) ? fill(['afdd'], '✓') : NOTHING
    case 'worked': {
      let x = r
      for (const col of ['r1r2', 'zs']) {
        const w = blank(x[col]) && !(col === 'r1r2' && said(x.r2only)) ? workedOut(x, col, b.f) : undefined
        if (w) x = putWorked(x, col, w)
      }
      return x === r ? NOTHING : x
    }
  }
}

const words = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}`)

/** What there is to put down for all of them as they stand: each says exactly what it does. */
export function forAll(list: readonly BoardSched[], p?: Project): ForAll[] {
  const rows = list.flatMap((b) => b.circuits.filter((r) => !isSpare(r)).map((r) => ({ r, b })))
  // how many it would be for, whatever is said
  const n = (id: ForAll['id']) => rows.filter(({ r, b }) => change(id, r, b, p, '?') !== NOTHING).length
  const none = new Set(rows.flatMap(({ r, b }) => toNa(r, b, p)))
  const kinds = [...(RING.some((k) => none.has(k)) ? ['ring'] : []), ...(none.has('rcdMs') || none.has('rcdBtn') ? ['RCD'] : []), ...(none.has('afdd') ? ['AFDD'] : [])]
  const out: ForAll[] = [
    { id: 'rcdType', says: 'RCD type', n: n('rcdType'), of: ['A', 'AC', 'F', 'B'] },
    { id: 'ka', says: 'Breaking capacity', n: n('ka'), of: ['6', '10', '16'], unit: 'kA' },
    { id: 'na', says: `N/A where there is no ${words(kinds)}`, n: n('na') },
    { id: 'ir', says: 'Insulation >999 MΩ', n: n('ir') },
    { id: 'irV', says: 'Insulation tested at', n: n('irV'), of: ['250', '500', '1000'], unit: 'V' },
    { id: 'pol', says: 'Polarity ✓', n: n('pol') },
    { id: 'btn', says: 'RCD test button ✓', n: n('btn') },
    { id: 'afdd', says: 'AFDD test button ✓', n: n('afdd') },
    { id: 'worked', says: 'Work out R1+R2 of the rings, and Zs from Zdb', n: n('worked') },
  ]
  return out.filter((x) => x.n)
}
export const putForAll = (list: readonly BoardSched[], id: ForAll['id'], p?: Project, v?: string): BoardSched[] =>
  list.map((b) => ({ ...b, circuits: b.circuits.map((r) => (isSpare(r) ? r : ((x) => (x === NOTHING ? r : x))(change(id, r, b, p, v)))) }))

/** Where one is on the way through them: a board and a line of it, or the board itself. */
export interface Spot {
  b: number
  /** -1: what is read at the board. */
  r: number
}
export const sameSpot = (a: Spot, b: Spot): boolean => a.b === b.b && a.r === b.r
/** Everywhere there is something to be read, in the order one goes round. */
export const roundOf = (list: readonly BoardSched[]): Spot[] => list.flatMap((b, i) => (b.circuits.some((r) => !isSpare(r)) ? [{ b: i, r: -1 }, ...b.circuits.flatMap((r, k) => (isSpare(r) ? [] : [{ b: i, r: k }]))] : []))

/** The common devices, in the order they are met with. */
export const DEVICES: [bs: string, says: string][] = [
  ['BS EN 60898', 'MCB'],
  ['BS EN 61009', 'RCBO'],
  ['BS 88-3', 'Cartridge fuse'],
  ['BS 3036', 'Rewirable fuse'],
  ['BS 1361', 'BS 1361 fuse'],
  ['BS 3871', 'Old MCB'],
]
/** What a letter for the type of wiring stands for, or, before there is one, which of them are the common ones. */
export const wiringSays = (letter: string): string => WIRING_KEY.find(([k]) => k === letter.trim().toUpperCase())?.[1] ?? (letter.trim() ? '' : 'A is twin and earth, F and G are armoured, H is mineral insulated')
/** The sizes of a cable as they are typed in one box, live and then earth: 2.5/1.5, or with a space or a plus between them. */
export function cableOf(v: string): [live: string, cpc: string] {
  const [live = '', cpc = ''] = v.trim().split(/\s*[/+&×x]\s*|\s+/)
  return [live, cpc]
}
/** The sizes twin and earth is made in, with the earth that goes in each. */
export const CABLES: [live: string, cpc: string][] = [['1', '1'], ['1.5', '1'], ['2.5', '1.5'], ['4', '1.5'], ['6', '2.5'], ['10', '4'], ['16', '6']]

const FUSES: ReadonlySet<string | undefined> = new Set<OcpdType>(['BS88-2', 'BS88-3', 'BS3036', 'BS1362', 'BS1361'])
/** Something changed about what a circuit is made of, with what follows from it: the most its Zs may be, unless somebody has written another. */
export function remade(r: Row, to: Row, tt: boolean): Row {
  let next = { ...r, ...to }
  // a fuse has none of the letters of a breaker, nor a breaker the marks of a fuse. The household fuse to BS 88-3 is of a system C
  const kind = to.bs !== undefined && to.type === undefined ? deviceBy(next.bs) : undefined
  if (kind && (!FUSES.has(kind) ? /^(g[gm]|am|n\/a)$/i : kind === 'BS88-3' ? /^[bd]$/i : /^[bcd]$/i).test((next.type ?? '').trim())) next = { ...next, type: '' }
  // the fuses that are wired have sizes of their own: where there would be a breaker of 6 A there is a fuse of 5 A
  if (to.bs !== undefined && to.rating === undefined && !blank(r.rating) && r.rating === madeOf(r.desc, r.bs)?.rating) next = { ...next, rating: madeOf(r.desc, next.bs)!.rating }
  // an RCBO is its own RCD, of the rating it has as a breaker. That there is none is not so any longer
  if (to.bs !== undefined || to.rating !== undefined) {
    const [before, after] = [breakerBy(r.bs) === 'RCBO', breakerBy(next.bs) === 'RCBO']
    if (after && !before) for (const k of ['rcdType', 'rcdIdn', 'rcdMs', 'rcdBtn']) if (notHere(next[k])) next = { ...next, [k]: '' }
    if (after) next = { ...next, rcdBs: blank(next.rcdBs) || notHere(next.rcdBs) ? next.bs : next.rcdBs, ...(blank(next.rcdRating) || notHere(next.rcdRating) || next.rcdRating === r.rating ? { rcdRating: next.rating ?? '' } : {}) }
    else if (before && next.rcdBs === r.bs) next = { ...next, rcdBs: '', rcdRating: '' }
  }
  // it goes by what the circuit has come to, so this is last: what a breaker with the letter of a fuse may be is a figure that nobody would take off again
  const [was, now] = [limits(r, tt), limits(next, tt)]
  for (const k of ['maxZs', 'maxT'] as const) if (to[k] === undefined && (blank(r[k]) || r[k] === was[k])) next[k] = now[k]
  return next
}

let usual: Record<'mcb' | 'fuse', Map<string, Row>> | undefined
/** What a circuit of that name is nearly always made of, on a breaker or on a fuse of the old sizes. */
function madeOf(name: string | undefined, bs: string | undefined): Row | undefined {
  const by = (kind: 'mcb' | 'fuse') => new Map(usualRows(USUAL, kind, 0, true).map((r, i) => [USUAL[i].name, r]))
  usual ??= { mcb: by('mcb'), fuse: by('fuse') }
  return usual[/\b(3036|1361)\b/.test(bs ?? '') ? 'fuse' : 'mcb'].get((name ?? '').trim())
}
/**
 * What goes on a circuit with its name, where that is pressed: what one of those is nearly always made of, in the boxes with
 * nothing in them and in those that only have what the name before it brought. `like`: the circuit as it began, where it was
 * put there like another. The size of that one says nothing of this, unless somebody has said so since. With no name, what
 * came with the one it had goes with it.
 */
export function namedAs(r: Row, name: string, like?: Row): Row {
  const to: Row = { desc: name }
  const was = madeOf(r.desc, r.bs)
  const brought = (k: string) => !blank(r[k]) && (r[k] === was?.[k] || r[k] === like?.[k])
  const off = (keys: string[], back?: Row) => {
    for (const k of keys) if (k !== 'no' && k !== 'desc' && brought(k)) to[k] = back?.[k] ?? ''
    if (to.rating === '' && r.rcdRating === r.rating) to.rcdRating = ''
    return to
  }
  if (isSpare(to)) return off([...Object.keys(like ?? {}), ...SIZE, 'type'])
  // it was said to be spare, and that took off what it began with. What goes by its size comes with that
  if (isSpare(r)) for (const [k, v] of Object.entries(like ?? {})) if (!['no', 'desc', 'maxZs', 'maxT'].includes(k) && !(k === 'rcdRating' && v === like?.rating) && blank(r[k]) && !blank(v)) to[k] = v
  if (!name) return isSpare(r) ? to : off([...SIZE, 'type', ...(like ? ['wiring', 'method'] : [])], like)
  const now = madeOf(name, to.bs ?? r.bs)
  if (!now) return to
  for (const k of SIZE) if (to[k] !== undefined || blank(r[k]) || brought(k)) to[k] = now[k] ?? ''
  // the letter goes by what is in the rest of the board, and how it is wired is not guessed at where nobody has said
  if (blank(to.type ?? r.type) && !blank(now.type)) to.type = now.type
  for (const k of ['wiring', 'method']) if (to[k] !== undefined || brought(k)) to[k] = now[k] ?? ''
  return to
}
const SIZE = ['rating', 'live', 'cpc', 'points']
/** Said once, where a name has just brought more than itself. */
export const USUAL_IN = 'The usual rating and cable are in. Check them against what is there.'
/** A circuit in a line of words: what protects it, and its cable. */
export function deviceWords(r: Row): string {
  const kind = DEVICES.find(([bs]) => bs === (r.bs ?? '').trim())?.[1]
  const dev = [kind ?? r.bs, [r.type && !notHere(r.type) ? r.type : '', r.rating].filter(Boolean).join('')].filter((x) => !blank(x)).join(' ')
  const cable = said(r.live) ? `${r.live}${said(r.cpc) ? `/${r.cpc}` : ''} mm²` : ''
  return [dev && !blank(r.rating) ? `${dev} A` : dev, cable].filter(Boolean).join(' · ')
}
