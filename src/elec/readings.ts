// Readings leg by leg, what is still to be read, and what the readings of a
// circuit say of it. Everything on the job that wants looking at is gathered in
// faults.ts.

import { today as todayHere } from '../model/ops'
import { boardSaid, saidOf, ticked } from '../model/supply'
import type { Board, Cable, Circuit, CircuitTest, ID, NodeRef, Point, PointTest, Project, ReadingKey, ReadingMark } from '../model/types'
import { IR_MIN_MOHM, RCD_MAX_MS, RCD_S_MAX_MS, high, isOpen, readingText, type ReadingKind } from './bs7671'
import { checkRing, judgeZs, locateFault, measuredZdb, oncePer, pointExpectations, pointsOf, r1r2Read, zeOf, type CircuitResult, type PointExpectation } from './calc'
import { lengthsFrom, orderedNodes, weighted } from './network'
import { ringApart, ringR1R2 } from './ring'
import { nodeName } from './routes'

export { high }
/** Well over what its cable should read. Never where the drawing is not to scale: there is nothing to compare it with. */
export const over = (r: Pick<CircuitResult, 'loose'>, meas: number | undefined, exp: number) => meas !== undefined && !r.loose && high(meas, exp)
export const expectations = pointExpectations

// ───────────────────────── Leg by leg ─────────────────────────

export interface LegRow {
  cable: Cable
  /** The end nearer the board, and the end further from it. */
  from: NodeRef
  to: NodeRef
  depth: number
  /** A leg that closes a loop — the return of a ring — rather than carrying on outwards. */
  closing: boolean
  length: number
  /** Expected end to end at 20 °C, Ω: line, neutral, cpc, and line and cpc together. */
  r1: number
  rn: number
  r2: number
  r1r2: number
  /** R1+R2 expected at the far end, from the board. */
  far?: number
  status: 'none' | 'ok' | 'high' | 'open' | 'low-ir'
  /** How far above the expected value the worst reading is, Ω. */
  excess?: number
}

/** Every cable of a circuit in the order it is wired, with what each should read on its own. */
export const legRows = oncePer((p: Project, res: CircuitResult): LegRow[] => {
  const g = res.graph
  const { order, closing } = orderedNodes(g)
  const exp = expectations(p, res)
  const k = res.stretch
  const rows: LegRow[] = []
  const add = (ei: number, from: number, to: number, depth: number, loop: boolean) => {
    const e = g.edges[ei]
    const r1 = (e.length * k * (e.k?.line ?? 1) * res.r1m) / 1000
    const r2 = (e.length * k * (e.k?.earth ?? 1) * res.r2m) / 1000
    const t = e.cable.test
    const pairs: [number | undefined, number][] = [
      [e.cable.measured, r1 + r2],
      [t?.r1, r1],
      [t?.rn, r1],
      [t?.r2, r2],
    ]
    const any = pairs.some(([m]) => m !== undefined) || t?.ir !== undefined
    let status: LegRow['status'] = any ? 'ok' : 'none'
    let excess: number | undefined
    for (const [m, x] of pairs) {
      if (m === undefined) continue
      if (isOpen(m)) status = 'open'
      else if (!res.loose && high(m, x)) {
        if (status !== 'open') status = 'high'
        excess = Math.max(excess ?? 0, m - x)
      }
    }
    if (status === 'ok' && t?.ir !== undefined && t.ir < IR_MIN_MOHM) status = 'low-ir'
    rows.push({ cable: e.cable, from: g.refs[from], to: g.refs[to], depth, closing: loop, length: e.length * k, r1, rn: r1, r2, r1r2: r1 + r2, far: exp.get(g.keys[to])?.r1r2, status, excess })
  }
  for (const o of order) if (o.viaEdge >= 0) add(o.viaEdge, o.parent, o.node, o.depth, false)
  for (const ei of closing) add(ei, g.edges[ei].a, g.edges[ei].b, 0, true)
  return rows
})

export interface BreakRow {
  ref: NodeRef
  name: string
  /** R1+R2 from the board as it is now, and as it would be with the leg broken. Infinity: dead. */
  before: number
  after: number
}

/** What every point of the circuit would read if one leg were broken — to compare with what is being read. */
export function ifBroken(p: Project, res: CircuitResult, cableId: ID): BreakRow[] {
  const g = res.graph
  const ei = g.edges.findIndex((e) => e.cable.id === cableId)
  if (ei < 0 || g.board < 0) return []
  const skip = new Set([ei])
  const exp = expectations(p, res)
  const out: BreakRow[] = []
  const lines = lengthsFrom(weighted(g, 'line'), g.board, skip)
  const earths = g.mixed ? lengthsFrom(weighted(g, 'earth'), g.board, skip) : lines
  for (let i = 0; i < g.keys.length; i++) {
    if (i === g.board || g.refs[i].t !== 'p' || res.behind?.has(i)) continue
    const before = exp.get(g.keys[i])?.r1r2 ?? Infinity
    // a lamp is dead with its switch drop broken, though its own supply is sound
    const lamp = res.lamps?.get(i)
    const cut = lamp?.cables.some((k) => k.id === cableId) && lamp.extra > 0.05
    const after = isFinite(lines[i]) && !cut ? (res.stretch * ((lines[i] + (lamp?.extra ?? 0)) * res.r1m + earths[i] * res.r2m)) / 1000 : Infinity
    if (Math.abs(after - before) > 0.005 || (!isFinite(after) && isFinite(before))) out.push({ ref: g.refs[i], name: nodeName(p, g.refs[i]), before, after })
  }
  return out
}

// ───────────────────────── Writing readings down ─────────────────────────

type Results = Partial<Record<ReadingKey, number>> & { marks?: Partial<Record<ReadingKey, ReadingMark>>; expected?: ReadingKey[] }

/** Put a reading, or what is written in place of one, against a circuit or a point. Whatever was there, this is what was measured. */
export function putReading(t: Results, key: ReadingKey, v: number | ReadingMark | undefined) {
  if (t.expected?.includes(key)) dropExpected(t, [key])
  if (typeof v === 'number') t[key] = v
  else delete t[key]
  if (typeof v === 'string') (t.marks ??= {})[key] = v
  else if (t.marks) {
    delete t.marks[key]
    if (!Object.keys(t.marks).length) delete t.marks
  }
}

// ── Expected figures carried into the results ──

/** Whether a reading is only the expected figure carried over: nobody has said that it was measured. */
export const isExpected = (t: { expected?: ReadingKey[] }, key: string): boolean => !!t.expected?.includes(key as ReadingKey)

/** The results with the expected figures left out: what somebody has measured, which is all there is to find a fault in. */
export function onlyMeasured<T extends { expected?: ReadingKey[] }>(t: T): T {
  if (!t.expected?.length) return t
  const out = { ...t } as Record<string, unknown>
  for (const k of [...t.expected, 'expected']) delete out[k]
  return out as T
}

function dropExpected(t: { expected?: ReadingKey[] }, keys: readonly ReadingKey[]) {
  const left = (t.expected ?? []).filter((k) => !keys.includes(k))
  if (left.length) t.expected = left
  else delete t.expected
}

/** Put an expected figure where a reading goes, marked as that. */
export function putExpected(t: Results, key: ReadingKey, v: number) {
  putReading(t, key, v)
  t.expected = [...(t.expected ?? []), key]
}

/** The figures of a circuit that can be worked out from its cable, to two places as they would be written down. Nothing where its length is not known. */
export function expectedReadings(r: CircuitResult): Partial<Record<ReadingKey, number>> {
  if (r.lengthSource === 'none') return {}
  const two = (n: number | undefined) => (n === undefined || !isFinite(n) ? undefined : Math.round(n * 100) / 100)
  const out: Partial<Record<ReadingKey, number>> = {}
  const put = (k: ReadingKey, v: number | undefined) => {
    const n = two(v)
    if (n !== undefined) out[k] = n
  }
  if (r.circuit.kind === 'ring' && r.ring) {
    put('r1', r.ring.r1)
    put('rn', r.ring.rn)
    put('r2', r.ring.r2)
  }
  if (r.r1m + r.r2m > 0) put('r1r2', r1r2Read(r))
  // with a sub-main on the way that has no length yet, Zs would leave it out
  if (!r.upMissing?.z) put('zs', r.zsExpected)
  return out
}

/** How long a circuit would have to be to read this R1+R2, metres: what makes the expected figures agree with a measured one. */
export function lengthFor(r: CircuitResult, r1r2: number): number | undefined {
  const perM = r.r1m + r.r2m
  if (!(perM > 0) || !(r1r2 > 0) || isOpen(r1r2)) return undefined
  const m = (r1r2 * 1000) / perM
  if (r.circuit.kind !== 'ring') return Math.round(m * 10) / 10
  const spur = r.circuit.spurLength ?? 0
  // the spurs that are drawn are as much longer as the ring is
  if (r.ring && !spur) return Math.round(((r.ring.loop * r1r2) / r.ring.top) * 10) / 10
  // round a ring and back: the reading is a quarter of the way, and then along the spur that was typed in
  return m > spur ? Math.round((m - spur) * 4 * 10) / 10 : undefined
}

/** The expected figures on a circuit, or at a point, are what was measured after all. */
export function confirmExpected(t: CircuitTest | PointTest, circuit = true) {
  if (!t.expected) return
  delete t.expected
  if (circuit) dateTest(t as CircuitTest)
}

/** How many figures in the build's results are only expected, on these circuits and at their points. */
export function expectedCount(p: Project, circuits: readonly Circuit[]): number {
  const ids = new Set(circuits.map((c) => c.id))
  return circuits.reduce((n, c) => n + (c.test.expected?.length ?? 0), 0) + p.points.reduce((n, x) => n + (x.circuitId && ids.has(x.circuitId) ? (x.test.expected?.length ?? 0) : 0), 0)
}

export function confirmCircuits(d: Project, ids: readonly ID[]): void {
  for (const c of d.circuits) if (ids.includes(c.id)) confirmExpected(c.test)
  for (const x of d.points) if (x.circuitId && ids.includes(x.circuitId)) confirmExpected(x.test, false)
}

const CALC_NOTE = 'Zs calculated (Zdb + R1+R2)'
const RING_NOTE = 'R1+R2 calculated from the ring, (r1 + r2) ÷ 4'
const withNote = (t: CircuitTest, note: string) => {
  if (!t.remarks?.includes(note)) t.remarks = [t.remarks?.trim(), note].filter(Boolean).join('; ')
}
const withoutNote = (t: CircuitTest, note: string) => {
  const rest = t.remarks?.replace(note, '').replace(/^[;\s]+|[;\s]+$/g, '').replace(/;\s*;/g, ';')
  if (rest) t.remarks = rest
  else delete t.remarks
}

/** R1+R2 at the sockets of a ring from r1 and r2 as they were read, where there are both. */
export const calcR1R2 = (c: Circuit): number | undefined => (c.kind === 'ring' ? ringR1R2(c.test.r1, c.test.r2) : undefined)

/** The same as `putExpected` for a circuit, where a figure that was worked out may have been there before it. */
export function expectReading(t: CircuitTest, key: ReadingKey, v: number) {
  if (key === 'r1r2') ringRead(t)
  if (key === 'zs') noLongerCalc(t)
  putExpected(t, key, v)
}

/** Put it in the circuit's results, marked as that there and in its remarks. A Zs that was worked out follows it. */
export function takeCalcR1R2(p: Project, c: Circuit): boolean {
  const rr = calcR1R2(c)
  if (rr === undefined) return false
  // worked out from expected figures, it is no more than expected itself
  if (isExpected(c.test, 'r1') || isExpected(c.test, 'r2')) putExpected(c.test, 'r1r2', rr)
  else putReading(c.test, 'r1r2', rr)
  c.test.rrCalc = true
  withNote(c.test, RING_NOTE)
  if (c.test.zsCalc) takeCalcZs(p, c)
  dateTest(c.test)
  return true
}

function ringRead(t: CircuitTest) {
  if (!t.rrCalc) return
  delete t.rrCalc
  withoutNote(t, RING_NOTE)
}

/** Zs from the measured Zdb and the measured R1+R2, where there are both. */
export function calcZs(p: Project, c: Circuit): number | undefined {
  const zdb = measuredZdb(p, p.boards.find((b) => b.id === c.boardId))
  const rr = c.test.r1r2
  return zdb === undefined || rr === undefined || isOpen(rr) ? undefined : Math.round((zdb + rr) * 100) / 100
}

/** Put the calculated Zs in the circuit's results, marked as that there and in its remarks. */
export function takeCalcZs(p: Project, c: Circuit): boolean {
  const zs = calcZs(p, c)
  if (zs === undefined) return false
  // worked out from an expected R1+R2, it is no more than expected itself
  if (isExpected(c.test, 'r1r2')) putExpected(c.test, 'zs', zs)
  else putReading(c.test, 'zs', zs)
  c.test.zsCalc = true
  withNote(c.test, CALC_NOTE)
  return true
}

/** Work every Zs that was worked out, out again: the Ze or a Zdb has changed. Only those on one board, where one is given. */
export function reworkZs(p: Project, boardId?: ID) {
  for (const c of p.circuits) if (c.test.zsCalc && (!boardId || c.boardId === boardId)) takeCalcZs(p, c)
}

/** A Zs that was worked out, and would come to something else now. */
export function zsStale(p: Project, c: Circuit): boolean {
  if (!c.test.zsCalc || c.test.zs === undefined) return false
  const now = calcZs(p, c)
  return now === undefined || Math.abs(now - c.test.zs) > 0.015
}

function noLongerCalc(t: CircuitTest) {
  if (!t.zsCalc) return
  delete t.zsCalc
  withoutNote(t, CALC_NOTE)
}

const WORDS = new Set(['remarks', 'date', 'irVolts', 'zsCalc', 'rrCalc', 'expected'])

/** Put today's date against a circuit that has just been tested, so that a certificate can tell a reading of today from an old one. */
export function dateTest(t: CircuitTest) {
  if (Object.entries(t).some(([k, v]) => v !== undefined && !WORDS.has(k) && !isExpected(t, k))) t.date = todayHere()
  else delete t.date
}

/** Give a circuit the reading another has, where the two are the same device: a main switch RCD is tested once, for everything behind it. */
export function sameReading(from: CircuitTest, to: CircuitTest, key: TestKey) {
  const v = from[key]
  if (key === 'polarity' || key === 'rcdButton' || key === 'afddButton') {
    if (typeof v === 'boolean') to[key] = v
  } else if (from.marks?.[key]) putReading(to, key, from.marks[key])
  else if (typeof v === 'number' && !isExpected(from, key)) putReading(to, key, v)
  dateTest(to)
}

/** Record a reading for a circuit. A Zs that was worked out follows the R1+R2 it came from, until one is measured. */
export function recordReading(p: Project, circuitId: ID, key: ReadingKey, v: number | ReadingMark | undefined) {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return
  putReading(c.test, key, v)
  if (key === 'zs') noLongerCalc(c.test)
  if (key === 'r1r2') ringRead(c.test)
  // an R1+R2 that was worked out goes with the readings it came from
  const follow = (key === 'r1' || key === 'r2') && c.test.rrCalc
  if (follow && !takeCalcR1R2(p, c)) {
    putReading(c.test, 'r1r2', undefined)
    ringRead(c.test)
  }
  if ((key === 'r1r2' || follow) && c.test.zsCalc && !takeCalcZs(p, c)) {
    delete c.test.zs
    noLongerCalc(c.test)
  }
  dateTest(c.test)
}

// ── At one stop of a circuit ──

/** What is read at a point, in the order it is taken. The last two only round a ring, with its ends joined across. */
export const AT_POINT = [
  { key: 'r1r2', label: 'R1+R2', short: 'R1+R2' },
  { key: 'zs', label: 'Zs', short: 'Zs' },
  { key: 'ringLN', label: 'Ring L–N', short: 'L–N' },
  { key: 'ringLE', label: 'Ring L–cpc', short: 'L–cpc' },
] as const
export type AtPoint = (typeof AT_POINT)[number]['key']

/** Whether what was read at a point is more than its cable, or for Zs its device, ought to give. */
export function pointBad(r: CircuitResult, key: AtPoint, v: number | undefined, e: PointExpectation | undefined): boolean {
  if (key === 'zs') return judgeZs(r, v)?.level === 'fail'
  const x = e?.connected ? e[key] : undefined
  return isOpen(v) || (x !== undefined && over(r, v, x))
}

export interface ReadBack {
  label: string
  /** The figure, or what was written down in place of one. */
  text: string
  bad: boolean
  /** What it should have been, for one that is said nowhere else. */
  expect?: number
}

/**
 * What has been read at a stop of a circuit: at a point, at the board a ring goes out from and comes back to, or at the board
 * that a sub-main ends at. An expected figure carried over is not a reading, so it is not here.
 */
export function readBack(p: Project, r: CircuitResult, ref: NodeRef, e?: PointExpectation): ReadBack[] {
  const say = (t: Pick<CircuitTest, 'marks' | 'expected'>, key: ReadingKey, v: number | undefined, label: string, bad: boolean, expect?: number): ReadBack[] => {
    const text = isExpected(t, key) ? undefined : v === undefined ? t.marks?.[key] : readingText('ohm', v)
    return text ? [{ label, text, bad, ...(bad && expect !== undefined ? { expect } : {}) }] : []
  }
  if (ref.t === 'p') {
    const t = p.points.find((x) => x.id === ref.id)?.test
    return t ? AT_POINT.flatMap(({ key, short }) => say(t, key, t[key], short, pointBad(r, key, t[key], e), key === 'ringLN' || key === 'ringLE' ? e?.[key] : undefined)) : []
  }
  const t = r.circuit.test
  const here: readonly TestKey[] = ref.id === r.circuit.boardId ? ['r1', 'rn', 'r2'] : ['r1r2', 'zs']
  return testSteps(r).flatMap((s) => (here.includes(s.key) ? say(t, s.key as 'r1', t[s.key as 'r1'], s.short.replace(' Ω', ''), s.bad) : []))
}

// ── From the points to the circuit's own line on the schedule ──

/** The highest reading of its kind at the points of a circuit, and the point it was read at. */
export interface Highest {
  v: number
  at: ID
}

/** What has been read at the points of a circuit, and is not in its own boxes yet. */
export interface FromPoints {
  r1r2?: Highest
  zs?: Highest
  /** It is right at every one. */
  polarity?: true
}

/**
 * The highest R1+R2 or Zs there is at these points, the points of one circuit. On a ring R1+R2 is what is read at its sockets
 * with the ends joined across, wherever that has been read.
 */
export function highestAt(pts: readonly Point[], c: Pick<Circuit, 'kind'>, key: 'r1r2' | 'zs'): (Highest & { expected?: boolean }) | undefined {
  const top = (k: 'r1r2' | 'zs' | 'ringLE') => {
    let best: Point | undefined
    for (const pt of pts) if (pt.test[k] !== undefined && (!best || pt.test[k]! > best.test[k]!)) best = pt
    return best && { v: best.test[k]!, at: best.id, ...(isExpected(best.test, k) ? { expected: true } : {}) }
  }
  return (key === 'r1r2' && c.kind === 'ring' ? top('ringLE') : undefined) ?? top(key)
}

/** What the points of a circuit have to give it. Nothing for a box that somebody has filled in: only one that is empty, or has a figure in it that was worked out or is only expected. */
export function fromPoints(p: Project, c: Circuit): FromPoints {
  const t = c.test
  const pts = pointsOf(p, c.id)
  const out: FromPoints = {}
  for (const k of ['r1r2', 'zs'] as const) {
    const free = (t[k] === undefined && !t.marks?.[k]) || isExpected(t, k) || (k === 'zs' ? t.zsCalc : t.rrCalc)
    // R2 on its own is instead of R1+R2
    if (!free || (k === 'r1r2' && t.r2only !== undefined && !isExpected(t, 'r2only'))) continue
    const top = highestAt(pts, c, k)
    if (top && !top.expected && !isOpen(top.v)) out[k] = { v: top.v, at: top.at }
  }
  if (t.polarity === undefined && pts.length && pts.every((x) => x.test.polarity)) out.polarity = true
  return out
}

/** Put it in the circuit's own boxes. It was read when the points were: a day that is there already stays. */
export function takeFromPoints(p: Project, circuitId: ID, got: FromPoints): void {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return
  const day = c.test.date
  if (got.r1r2) recordReading(p, circuitId, 'r1r2', got.r1r2.v)
  if (got.zs) recordReading(p, circuitId, 'zs', got.zs.v)
  if (got.polarity) c.test.polarity = true
  dateTest(c.test)
  if (day) c.test.date = day
}

export type TestKey = Exclude<ReadingKey, 'ringLN' | 'ringLE'> | 'polarity' | 'rcdButton' | 'afddButton'

export interface TestStep {
  key: TestKey
  kind: ReadingKind | 'tick'
  label: string
  short: string
  /** Done with the supply on. */
  live: boolean
  /** Taken only where it is wanted: it does not count as missing. */
  extra?: boolean
  /** What the cable lengths give, Ω. */
  expected?: number
  /** The most it may be, or for insulation the least. */
  limit?: number
  done: boolean
  bad: boolean
  /** What is written down is the expected figure carried over: it is still to be measured. */
  carried?: boolean
}

/** What is still to be read or looked at where a board is, in a few words each. For the board the supply goes to, that is the supply's own readings too. */
export function boardLeft(p: Project, b: Board): string[] {
  const s = p.supply
  const further = p.circuits.some((c) => c.id === b.fedBy)
  const list: [string, boolean][] = further
    ? [
        ['Zdb', b.zdb !== undefined],
        ['Ipf', b.ipf !== undefined],
        ['polarity', !!b.polarity],
      ]
    : [
        ['Ze', saidOf(s, 'ze') || zeOf(p).from === 'electrode'],
        ['Ipf', saidOf(s, 'pfc')],
        ['polarity of the supply', ticked(s, 'polarityConfirmed')],
        ['the earthing conductor', ticked(s, 'earthChecked')],
        ['the main bonding', ticked(s, 'bondChecked')],
      ]
  if (b.phases === 3) list.push(['phase sequence', !!b.phaseSeq])
  if (b.spd && boardSaid(b)) list.push(['the surge device', !!b.spdOk])
  return list.filter(([, had]) => !had).map(([what]) => what)
}

const stepsOf = new WeakMap<CircuitResult, TestStep[]>()

/** Every test that applies to a circuit, in the order they are done, with what has been recorded and what is looked for. */
export function testSteps(r: CircuitResult): TestStep[] {
  // a saved circuit is never written to, so its list is made once
  const known = stepsOf.get(r)
  if (known) return known
  const steps = listSteps(r)
  if (Object.isFrozen(r.circuit)) stepsOf.set(r, steps)
  return steps
}

function listSteps(r: CircuitResult): TestStep[] {
  const c = r.circuit
  const t = c.test
  const wired = r.lengthSource !== 'none'
  const out: TestStep[] = []
  const add = (key: TestKey, kind: TestStep['kind'], label: string, short: string, more: Partial<TestStep> = {}) => {
    const v = t[key]
    const carried = isExpected(t, key)
    out.push({ key, kind, label, short, live: false, done: (v !== undefined && !carried) || (kind !== 'tick' && t.marks?.[key as ReadingKey] !== undefined), bad: v === false, ...more, ...(carried ? { carried, bad: false } : {}) })
  }
  const far = (key: ReadingKey, expected: number | undefined) => ({ expected, bad: isOpen(t[key as 'r1']) || (!r.loose && expected !== undefined && high(t[key as 'r1'], expected)) })
  if (c.kind === 'ring') {
    add('r1', 'ohm', 'Ring r1 (line)', 'r1', far('r1', r.ring?.r1))
    const rn = far('rn', r.ring?.rn)
    add('rn', 'ohm', 'Ring rn (neutral)', 'rn', { ...rn, bad: rn.bad || (t.r1 !== undefined && t.rn !== undefined && ringApart(t.r1, t.rn)) })
    add('r2', 'ohm', 'Ring r2 (cpc)', 'r2', far('r2', r.ring?.r2))
  }
  const read = r1r2Read(r)
  add('r1r2', 'ohm', 'R1+R2', 'R1+R2 Ω', far('r1r2', wired ? read : undefined))
  add('r2only', 'ohm', 'R2 on its own', 'R2 Ω', { extra: true, ...far('r2only', wired && r.r1m + r.r2m > 0 ? (read * r.r2m) / (r.r1m + r.r2m) : undefined) })
  add('irLL', 'ir', 'Insulation L–L', 'IR L–L MΩ', { limit: IR_MIN_MOHM, bad: t.irLL !== undefined && t.irLL < IR_MIN_MOHM })
  add('irLE', 'ir', 'Insulation L–E', 'IR L–E MΩ', { limit: IR_MIN_MOHM, bad: t.irLE !== undefined && t.irLE < IR_MIN_MOHM })
  add('polarity', 'tick', 'Polarity', 'Pol.')
  add('zs', 'ohm', 'Zs', 'Zs Ω', { live: true, expected: wired ? r.zsExpected : undefined, limit: r.zsMaxMeasured, bad: isOpen(t.zs) || judgeZs(r, t.zs)?.level === 'fail' })
  if (r.rcd) {
    const limit = rcdMaxMs(r)
    // one further up the supply is tested where it is: a reading here is welcome, and never missing
    const extra = !!r.rcd.up
    add('rcdMs', 'ms', 'RCD time', 'RCD ms', { live: true, extra, limit, bad: t.rcdMs !== undefined && t.rcdMs > limit })
    add('rcdButton', 'tick', 'RCD test button', 'Btn', { live: true, extra })
  }
  if (c.afdd) add('afddButton', 'tick', 'AFDD test button', 'AFDD', { live: true })
  // R2 on its own is instead of R1+R2, so either will do
  const rr = out.find((x) => x.key === 'r1r2')!
  if (!rr.done && ((t.r2only !== undefined && !isExpected(t, 'r2only')) || t.marks?.r2only)) rr.done = true
  return out
}

// ───────────────────────── What the readings say about one circuit ─────────────────────────

export interface Finding {
  /** What kind of thing it is: what it is known by once it has been put away. */
  code: string
  level: 'fail' | 'warn' | 'pass'
  text: string
}

/** How long the RCD protecting a circuit may take at its rated current, ms. */
export const rcdMaxMs = (r: CircuitResult) => (r.rcd?.delayed ? RCD_S_MAX_MS : RCD_MAX_MS)

/** Plain-language findings for one circuit from everything recorded so far. */
export const findings = oncePer((p: Project, r: CircuitResult): Finding[] => {
  const out: Finding[] = []
  const t = onlyMeasured(r.circuit.test)
  for (const x of checkRing(t === r.circuit.test ? r : { ...r, circuit: { ...r.circuit, test: t } })) if (x.level !== 'pass') out.push(x)
  if (isOpen(t.r1r2)) out.push({ code: 'r1r2-open', level: 'fail', text: 'R1+R2 reads open circuit: the line or the cpc is broken, or was not joined at the board for the test.' })
  else if (t.r1r2 !== undefined && r.lengthSource !== 'none' && !r.loose && high(t.r1r2, r1r2Read(r))) out.push({ code: 'r1r2-high', level: 'warn', text: `R1+R2 ${fmt(t.r1r2)} Ω is above the ${fmt(r1r2Read(r))} Ω expected from the cable lengths.` })
  if (isOpen(t.r2only)) out.push({ code: 'r2-open', level: 'fail', text: 'R2 reads open circuit: the cpc is broken somewhere.' })
  const zs = judgeZs(r, t.zs)
  if (zs) out.push(zs)
  if (t.zs !== undefined && zsStale(p, r.circuit)) out.push({ code: 'zs-old', level: 'warn', text: `Zs was worked out as ${fmt(t.zs)} Ω, but the Zdb it came from has changed since. Work it out again.` })
  for (const [k, lbl] of [
    ['irLL', 'live–live'],
    ['irLE', 'live–earth'],
  ] as const) {
    const v = t[k]
    if (v !== undefined && v < IR_MIN_MOHM) out.push({ code: k, level: 'fail', text: `Insulation resistance ${lbl} ${v} MΩ is below the ${IR_MIN_MOHM} MΩ minimum.` })
    else if (v !== undefined && v < 2) out.push({ code: k, level: 'warn', text: `Insulation resistance ${lbl} ${v} MΩ is low — investigate.` })
  }
  const ms = rcdMaxMs(r)
  if (t.rcdMs !== undefined && t.rcdMs > ms) out.push({ code: 'rcd-ms', level: 'fail', text: isOpen(t.rcdMs) ? 'The RCD did not trip.' : `RCD took ${t.rcdMs} ms — the limit is ${ms} ms at IΔn.` })
  if (t.polarity === false) out.push({ code: 'polarity', level: 'fail', text: 'Polarity is recorded as incorrect.' })
  if (r.rcd && t.rcdButton === false) out.push({ code: 'rcd-btn', level: 'fail', text: 'The test button of the RCD is down as not working.' })
  if (r.circuit.afdd && t.afddButton === false) out.push({ code: 'afdd-btn', level: 'fail', text: 'The test button of the AFDD is down as not working.' })
  const f = locateFault(p, r)
  if (f.kind === 'open' || f.kind === 'high') out.push({ code: 'finder', level: 'fail', text: f.text })
  return out
})

const fmt = (n: number | undefined, dp = 2) => (n === undefined ? '—' : readingText('ohm', n, dp))

/** What a finding about a circuit's readings is put away under. */
export const findingKey = (c: ID, x: Pick<Finding, 'code'>) => `t:${c}:${x.code}`
