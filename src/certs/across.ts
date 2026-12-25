// Carrying readings across, in either direction: what the cable lengths say
// should be read, the test results kept with the build, and the results on a
// certificate. Nothing is written until it has been listed. An expected figure
// goes with a mark that says so, wherever it is put, until somebody says that
// it is what they measured.

import { parseReading } from '../elec/bs7671'
import { calcAll, pointsOf } from '../elec/calc'
import { dateTest, expectations, expectedReadings, expectReading, highestAt, lengthFor, putExpected, recordReading, reworkZs } from '../elec/readings'
import { circuitRef } from '../model/ops'
import { saidOf, say } from '../model/supply'
import type { Certificate, Circuit, ID, Project, ReadingKey, Settings } from '../model/types'
import { circuitRow, MW_BOX } from './autofill'
import { readingsMark, takesCircuits } from './covers'
import { FORM } from './forms'
import { leftToSay, planPull } from './merge'
import { blank, boards, isExpectedIn, markExpected, str, type Row } from './schema'

/** Where readings come from, or go to. `points`: the highest reading taken at any point of the circuit. */
export type Side = { t: 'expected' } | { t: 'tests' } | { t: 'points' } | { t: 'cert'; id: ID }

/** The result columns, in the order they are tested. */
const COLS = ['r1', 'rn', 'r2', 'r1r2', 'r2only', 'irV', 'irLL', 'irLE', 'pol', 'zs', 'rcdMs', 'rcdBtn', 'afdd', 'remarks'] as const
type Col = (typeof COLS)[number]

export const COL_NAME: Record<Col | 'length' | 'zdb' | 'ipf' | 'ze' | 'pfc', string> = {
  r1: 'Ring r1',
  rn: 'Ring rn',
  r2: 'Ring r2',
  r1r2: 'R1+R2',
  r2only: 'R2',
  irV: 'IR at',
  irLL: 'IR L–L',
  irLE: 'IR L–E',
  pol: 'Polarity',
  zs: 'Zs',
  rcdMs: 'RCD time',
  rcdBtn: 'RCD button',
  afdd: 'AFDD button',
  remarks: 'Remarks',
  length: 'Circuit length',
  zdb: 'Zdb',
  ipf: 'Ipf',
  ze: 'Ze',
  pfc: 'Ipf at the origin',
}
const UNIT: Partial<Record<keyof typeof COL_NAME, string>> = { r1: 'Ω', rn: 'Ω', r2: 'Ω', r1r2: 'Ω', r2only: 'Ω', zs: 'Ω', zdb: 'Ω', ze: 'Ω', irV: 'V', irLL: 'MΩ', irLE: 'MΩ', rcdMs: 'ms', ipf: 'kA', pfc: 'kA', length: 'm' }
/** A figure as it is said in a list: with its unit, where it is a figure. */
export const sayFigure = (key: keyof typeof COL_NAME, v: string): string => (/\d/.test(v) && UNIT[key] ? `${v} ${UNIT[key]}` : v)

export interface Move {
  /** What it is about: a circuit, a point of one, a board, or the supply. */
  of: { t: 'circuit' | 'point' | 'board' | 'supply'; id: ID }
  key: keyof typeof COL_NAME
  /** What is there now, and what goes in. */
  from: string
  to: string
  /** Only expected, not measured. */
  expected?: boolean
  /** The figure is there already, as an expected one, and has since been measured. */
  measured?: boolean
}

export interface MovePlan {
  /** Boxes with nothing in them. */
  blanks: Move[]
  /** Boxes that say something else now. */
  others: Move[]
  /** Circuits the certificate being written to does not have. */
  absent: Circuit[]
}

export interface MoveOpts {
  /** Only these circuits. Left out: all of them. */
  circuits?: readonly ID[]
  /** Expected figures at every point, as well as for each circuit. */
  points?: boolean
}

type Read = { vals: Partial<Record<Col, string>>; expected: Set<string>; tested?: string }

const isReading = (k: string): k is ReadingKey => ['r1', 'rn', 'r2', 'r1r2', 'r2only', 'irLL', 'irLE', 'zs', 'rcdMs'].includes(k)
const kindOf = (k: ReadingKey) => (k === 'irLL' || k === 'irLE' ? 'ir' : k === 'rcdMs' ? 'ms' : 'ohm')
const fig = (n: number) => String(Number(n.toFixed(2)))
const ticked = (v: string): boolean | undefined => (v === '✓' || v === 'Yes' ? true : v === '✗' || v === 'No' ? false : undefined)

/** The line of a certificate's schedules that is for a circuit: by the circuit it was filled from, or for one typed by hand by its number and its board. */
function rowFor(p: Project, cert: Certificate, c: Circuit): Row | undefined {
  const all = boards(cert.data)
  for (const b of all) {
    const r = b.circuits.find((x) => x.cid === c.id)
    if (r) return r
  }
  const mine = p.boards.find((b) => b.id === c.boardId)
  const b = all.find((x) => x.id === c.boardId) ?? all.find((x) => (x.f.name ?? '').trim().toLowerCase() === mine?.name.trim().toLowerCase())
  const no = circuitRef(p, c)
  return b?.circuits.find((x) => !x.cid && (x.no ?? '').trim() === no)
}

const onCert = (p: Project, cert: Certificate, c: Circuit): { row?: Row; box?: Record<string, unknown> } =>
  cert.formId === 'meiwc' ? (cert.covers?.[0] === c.id ? { box: cert.data } : {}) : { row: rowFor(p, cert, c) }

/** What one side has to say about a circuit. Undefined: it does not have the circuit. */
function readSide(p: Project, side: Side, c: Circuit): Read | undefined {
  const out: Read = { vals: {}, expected: new Set() }
  if (side.t === 'expected') {
    const r = calcAll(p).get(c.id)
    for (const [k, v] of Object.entries(r ? expectedReadings(r) : {})) {
      out.vals[k as Col] = fig(v)
      out.expected.add(k)
    }
    return out
  }
  if (side.t === 'points') {
    const pts = pointsOf(p, c.id)
    for (const k of ['r1r2', 'zs'] as const) {
      const top = highestAt(pts, c, k)
      if (!top) continue
      out.vals[k] = fig(top.v)
      if (top.expected) out.expected.add(k)
    }
    if (pts.length && pts.every((x) => x.test.polarity)) out.vals.pol = '✓'
    return out
  }
  if (side.t === 'tests') {
    const row = circuitRow(p, c)
    for (const k of COLS) if (!blank(row[k])) out.vals[k] = row[k]
    for (const k of c.test.expected ?? []) out.expected.add(k)
    out.tested = c.test.date
    return out
  }
  const cert = p.certificates.find((x) => x.id === side.id)
  const at = cert && onCert(p, cert, c)
  const from = at?.row ?? at?.box
  if (!at || !from) return undefined
  for (const k of COLS) {
    const id = at.box ? MW_BOX[k] : k
    const v = str(from[id]).trim()
    if (v) out.vals[k] = v
    if (isExpectedIn(from, id)) out.expected.add(k)
  }
  return out
}

/** The same thing said two ways: "0.40" and "0.4", "✓" and "Yes". */
function alike(k: string, a: string, b: string): boolean {
  const x = a.trim()
  const y = b.trim()
  if (x === y) return true
  if (!x || !y) return false
  if (ticked(x) !== undefined && ticked(x) === ticked(y)) return true
  if (!isReading(k)) return false
  const m = parseReading(kindOf(k), x)
  return m !== null && m !== undefined && m === parseReading(kindOf(k), y)
}

/** Can the other end take this at all? */
function fits(p: Project, c: Circuit, to: Side, k: Col, v: string, here: string): boolean {
  if (to.t !== 'tests') return true
  // what a circuit does not have is worked out, not written down
  if (v === 'N/A' && here === 'N/A') return false
  if (k === 'remarks') return true
  if (k === 'irV') return Number(v) > 0
  if (k === 'pol' || k === 'rcdBtn' || k === 'afdd') return ticked(v) !== undefined && !(k === 'afdd' && !c.afdd) && !(k === 'rcdBtn' && here === 'N/A')
  if (c.kind !== 'ring' && (k === 'r1' || k === 'rn' || k === 'r2')) return false
  if (k === 'rcdMs' && here === 'N/A') return false
  const n = parseReading(kindOf(k), v)
  return n !== null && n !== undefined
}

/** What carrying readings from one place to another would do. */
export function planMove(p: Project, from: Side, to: Side, opts: MoveOpts = {}): MovePlan {
  const plan: MovePlan = { blanks: [], others: [], absent: [] }
  const add = (m: Move) => {
    if (alike(m.key, m.from, m.to)) return
    ;(blank(m.from) ? plan.blanks : plan.others).push(m)
  }
  const only = opts.circuits ? new Set(opts.circuits) : undefined
  const res = calcAll(p)
  for (const c of p.circuits) {
    if (only && !only.has(c.id)) continue
    const src = readSide(p, from, c)
    if (!src) continue
    if (to.t === 'expected') {
      // the length that would give what was measured; an expected figure only says what is there already
      const r = res.get(c.id)
      const was = (k: Col) => (src.expected.has(k) || !src.vals[k] ? undefined : parseReading('ohm', src.vals[k]!))
      const num = (v: ReturnType<typeof was>) => (typeof v === 'number' ? v : undefined)
      const zs = num(was('zs'))
      const rr = num(was('r1r2')) ?? (zs !== undefined && r && zs > r.zdb ? zs - r.zdb : undefined)
      const len = r && rr !== undefined ? lengthFor(r, rr) : undefined
      const now = r && r.lengthSource !== 'none' ? fig(c.kind === 'ring' ? Math.round((r.ring?.loop ?? 0) * 10) / 10 : r.designLength) : ''
      if (len !== undefined && (blank(now) || Math.abs(Number(now) - len) >= 0.1)) plan[blank(now) ? 'blanks' : 'others'].push({ of: { t: 'circuit', id: c.id }, key: 'length', from: now, to: String(len) })
      continue
    }
    const dst = readSide(p, to, c)
    if (!dst) {
      plan.absent.push(c)
      continue
    }
    for (const k of COLS) {
      const v = src.vals[k]
      const here = dst.vals[k] ?? ''
      if (!v || !fits(p, c, to, k, v, here)) continue
      if (dst.expected.has(k) && !src.expected.has(k) && alike(k, here, v)) plan.blanks.push({ of: { t: 'circuit', id: c.id }, key: k, from: here, to: v, measured: true })
      else add({ of: { t: 'circuit', id: c.id }, key: k, from: here, to: v, ...(src.expected.has(k) ? { expected: true } : {}) })
    }
    if (opts.points && from.t === 'expected' && to.t === 'tests') {
      const r = res.get(c.id)
      const exp = r && expectations(p, r)
      for (const pt of p.points) {
        const e = pt.circuitId === c.id ? exp?.get(`p:${pt.id}`) : undefined
        if (!e?.connected) continue
        for (const k of ['r1r2', 'zs'] as const) if (isFinite(e[k])) add({ of: { t: 'point', id: pt.id }, key: k, from: pt.test[k] === undefined ? (pt.test.marks?.[k] ?? '') : fig(pt.test[k]!), to: fig(e[k]), expected: true })
      }
    }
  }
  // the readings taken at the boards and at the origin go back to the build with the rest
  const cert = from.t === 'cert' && to.t === 'tests' && !only ? p.certificates.find((x) => x.id === from.id) : undefined
  if (cert) {
    for (const b of p.boards) {
      const f = boards(cert.data).find((x) => x.id === b.id)?.f
      for (const [k, here] of [['zdb', b.zdb], ['ipf', b.ipf]] as const) {
        const v = str(f?.[k]).trim()
        // the first board's is the supply's, which is given below
        if (Number(v) > 0 && !(b.fedBy === 'origin' && here === undefined)) add({ of: { t: 'board', id: b.id }, key: k, from: here === undefined ? '' : fig(here), to: v })
      }
    }
    if (cert.formId !== 'meiwc')
      for (const [k, id, here] of [['ze', 'ze', p.supply.ze], ['pfc', 'ipf', p.supply.pfc]] as const) {
        const v = str(cert.data[id]).trim()
        // what the sums start with is nobody's reading: the box is as good as empty
        if (Number(v) > 0) add({ of: { t: 'supply', id: '' }, key: k, from: saidOf(p.supply, k) ? fig(here) : '', to: v })
      }
  }
  return plan
}

/** Write them down where they go (inside a store change). */
export function applyMove(d: Project, from: Side, to: Side, moves: readonly Move[], s: Settings): void {
  const cert = to.t === 'cert' ? d.certificates.find((x) => x.id === to.id) : undefined
  if (to.t === 'cert' && (!cert || cert.status === 'issued')) return
  const dated = new Set<Circuit>()
  for (const m of moves) {
    const n = Number(m.to)
    if (m.of.t === 'supply') {
      if (m.key === 'ze') d.supply.ze = n
      else d.supply.pfc = n
      say(d.supply, m.key as 'ze' | 'pfc')
      continue
    }
    if (m.of.t === 'board') {
      const b = d.boards.find((x) => x.id === m.of.id)
      if (b) b[m.key as 'zdb' | 'ipf'] = n
      continue
    }
    if (m.of.t === 'point') {
      const pt = d.points.find((x) => x.id === m.of.id)
      if (pt) putExpected(pt.test, m.key as ReadingKey, n)
      continue
    }
    const c = d.circuits.find((x) => x.id === m.of.id)
    if (!c) continue
    if (m.key === 'length') c.lengthOverride = n
    else if (cert) {
      const { row, box } = onCert(d, cert, c)
      const at = row ?? box
      if (!at) continue
      const id = box ? MW_BOX[m.key] : m.key
      const yes = ticked(m.to)
      const tick = m.key === 'pol' || m.key === 'rcdBtn' || m.key === 'afdd'
      at[id] = !tick || yes === undefined ? m.to : box ? (yes ? 'Yes' : 'No') : yes ? '✓' : '✗'
      markExpected(at, id, !!m.expected)
      // what it was given, so that a change in the build after this one can be told from one made here
      const had = cert.pulled?.got
      const old = row ? boards(had ?? {}).flatMap((b) => b.circuits).find((x) => x.cid === c.id) : had
      if (from.t === 'tests' && old) old[id] = at[id] as string
    } else if (m.key === 'remarks') c.test.remarks = m.to
    else if (m.key === 'irV') c.test.irVolts = n
    else if (m.key === 'pol' || m.key === 'rcdBtn' || m.key === 'afdd') {
      c.test[m.key === 'pol' ? 'polarity' : m.key === 'rcdBtn' ? 'rcdButton' : 'afddButton'] = ticked(m.to)
      dated.add(c)
    } else if (isReading(m.key)) {
      const v = parseReading(kindOf(m.key), m.to)
      if (v === null || v === undefined) continue
      if (m.expected && typeof v === 'number') expectReading(c.test, m.key, v)
      else {
        const day = c.test.date
        recordReading(d, c.id, m.key, v)
        // they were taken when the certificate says, not today
        const when = from.t === 'cert' ? takenOn(d, from.id, c) : undefined
        if (when) c.test.date = when
        else if (from.t === 'points' && day) c.test.date = day
      }
    }
  }
  if (moves.some((m) => m.key === 'ze' || m.key === 'zdb')) reworkZs(d)
  for (const c of dated) if (!c.test.date) dateTest(c.test)
  if (cert) {
    if (from.t === 'tests')
      for (const id of new Set(moves.map((m) => m.of.id))) {
        const c = d.circuits.find((x) => x.id === id)
        const row = c && onCert(d, cert, c).row
        if (row && c.test.date) row.tested = c.test.date
      }
    cert.updated = new Date().toISOString()
  }
  // a certificate that now says what the build says is up to date with it
  const both = cert ?? (from.t === 'cert' ? d.certificates.find((x) => x.id === from.id) : undefined)
  if (both?.pulled && both.status !== 'issued') {
    // worked out on a copy: what is remembered about this job goes by the job as it was before
    const now = { ...d }
    if (!leftToSay(planPull(FORM[both.formId], both, now, s))) both.pulled = { ...both.pulled, mark: takesCircuits(both.formId) ? readingsMark(now, both.covers, both.formId) : '' }
  }
}

/** The day the readings on a certificate were taken, where it says. */
function takenOn(p: Project, id: ID, c: Circuit): string | undefined {
  const cert = p.certificates.find((x) => x.id === id)
  if (!cert) return undefined
  const day = [rowFor(p, cert, c)?.tested, cert.data.inspDateTo, cert.data.inspDateFrom, cert.data.dateCompleted, cert.issued].find((x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x))
  return day as string | undefined
}
