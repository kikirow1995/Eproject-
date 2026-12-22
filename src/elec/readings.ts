// Readings leg by leg, and everything on the job that is wrong or wants looking
// at — gathered from the design checks, the test results, the fault finder, the
// lighting wiring, the observations and the asset register, each with the place
// to go to.

import { roomForItem } from '../geom/geom'
import { ASSET_CATEGORY, kindName } from '../model/catalog'
import { lightingIssues } from '../model/lighting'
import { placeWords } from '../model/notes'
import { circuitRef } from '../model/ops'
import type { Target } from '../model/store'
import type { Cable, ID, NodeRef, Project } from '../model/types'
import { IR_MIN_MOHM, RCD_MAX_MS } from './bs7671'
import { calcAll, checkRing, locateFault, pointExpectations, type CircuitResult, type PointExpectation } from './calc'
import { effectiveLength, orderedNodes, weighted } from './network'
import { nodeKey, nodeName } from './routes'

const OPEN = 1999

/** A reading well above what the cable lengths predict. */
export const high = (meas: number | undefined, exp: number) => meas !== undefined && (!isFinite(meas) || meas - exp > Math.max(0.05, exp * 0.25))
const isOpen = (m: number | undefined) => m !== undefined && (!isFinite(m) || m > OPEN)

// Expected readings at every point are asked for by several screens at once: worked out once for each result.
const expCache = new WeakMap<CircuitResult, Map<string, PointExpectation>>()
export function expectations(p: Project, res: CircuitResult): Map<string, PointExpectation> {
  let m = expCache.get(res)
  if (!m) {
    m = pointExpectations(p, res)
    expCache.set(res, m)
  }
  return m
}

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
export function legRows(p: Project, res: CircuitResult): LegRow[] {
  const g = res.graph
  const { order, closing } = orderedNodes(g)
  const exp = expectations(p, res)
  const rows: LegRow[] = []
  const add = (ei: number, from: number, to: number, depth: number, loop: boolean) => {
    const e = g.edges[ei]
    const r1 = (e.length * (e.k?.line ?? 1) * res.r1m) / 1000
    const r2 = (e.length * (e.k?.earth ?? 1) * res.r2m) / 1000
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
      else if (high(m, x)) {
        if (status !== 'open') status = 'high'
        excess = Math.max(excess ?? 0, m - x)
      }
    }
    if (status === 'ok' && t?.ir !== undefined && t.ir < IR_MIN_MOHM) status = 'low-ir'
    rows.push({ cable: e.cable, from: g.refs[from], to: g.refs[to], depth, closing: loop, length: e.length, r1, rn: r1, r2, r1r2: r1 + r2, far: exp.get(g.keys[to])?.r1r2, status, excess })
  }
  for (const o of order) if (o.viaEdge >= 0) add(o.viaEdge, o.parent, o.node, o.depth, false)
  for (const ei of closing) add(ei, g.edges[ei].a, g.edges[ei].b, 0, true)
  return rows
}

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
  for (let i = 0; i < g.keys.length; i++) {
    if (i === g.board || g.refs[i].t !== 'p') continue
    const before = exp.get(g.keys[i])?.r1r2 ?? Infinity
    const L = effectiveLength(weighted(g, 'line'), g.board, i, skip)
    const LE = g.mixed ? effectiveLength(weighted(g, 'earth'), g.board, i, skip) : L
    const after = isFinite(L) ? (L * res.r1m + LE * res.r2m) / 1000 : Infinity
    if (Math.abs(after - before) > 0.005 || (!isFinite(after) && isFinite(before))) out.push({ ref: g.refs[i], name: nodeName(p, g.refs[i]), before, after })
  }
  return out
}

// ───────────────────────── What the readings say about one circuit ─────────────────────────

export interface Finding {
  level: 'fail' | 'warn' | 'pass'
  text: string
}

/** Plain-language findings for one circuit from everything recorded so far. */
export function findings(p: Project, r: CircuitResult): Finding[] {
  const out: Finding[] = []
  const t = r.circuit.test
  for (const x of checkRing(r)) if (x.level !== 'pass') out.push(x)
  if (t.r1r2 !== undefined && high(t.r1r2, r.r1r2)) out.push({ level: 'warn', text: `R1+R2 ${fmt(t.r1r2)} Ω is above the ${fmt(r.r1r2)} Ω expected from the cable lengths.` })
  if (t.zs !== undefined && r.zsMaxMeasured !== undefined && t.zs > r.zsMaxMeasured) out.push({ level: 'fail', text: `Zs ${fmt(t.zs)} Ω exceeds the ${fmt(r.zsMaxMeasured)} Ω limit for a measured value.` })
  for (const [k, lbl] of [
    ['irLL', 'live–live'],
    ['irLE', 'live–earth'],
  ] as const) {
    const v = t[k]
    if (v !== undefined && v < IR_MIN_MOHM) out.push({ level: 'fail', text: `Insulation resistance ${lbl} ${v} MΩ is below the ${IR_MIN_MOHM} MΩ minimum.` })
    else if (v !== undefined && v < 2) out.push({ level: 'warn', text: `Insulation resistance ${lbl} ${v} MΩ is low — investigate.` })
  }
  if (t.rcdMs !== undefined && t.rcdMs > RCD_MAX_MS) out.push({ level: 'fail', text: `RCD took ${t.rcdMs} ms — the limit is ${RCD_MAX_MS} ms at IΔn.` })
  if (t.polarity === false) out.push({ level: 'fail', text: 'Polarity is recorded as incorrect.' })
  const f = locateFault(p, r)
  if (f.kind === 'open' || f.kind === 'high') out.push({ level: 'fail', text: f.text })
  return out
}

const fmt = (n: number | undefined, dp = 2) => (n === undefined ? '—' : !isFinite(n) ? '∞' : n.toFixed(dp))

// ───────────────────────── Everything that wants looking at, anywhere on the job ─────────────────────────

export type FaultGroup = 'test' | 'design' | 'wiring' | 'observation' | 'asset' | 'unfinished'

export const FAULT_GROUP: Record<FaultGroup, string> = {
  test: 'Found by testing',
  design: 'Design checks',
  wiring: 'Wiring',
  observation: 'Observations',
  asset: 'Equipment',
  unfinished: 'Not finished',
}

export interface Fault {
  key: string
  level: 'fail' | 'warn' | 'info'
  group: FaultGroup
  /** What it is about. */
  title: string
  text: string
  where: string
  circuitId?: ID
  color?: string
  /** Cables to light up when it is shown. */
  cableIds?: ID[]
  target?: Target
  reg?: string
  code?: string
}

const caches = { plain: new WeakMap<Project, Fault[]>(), hints: new WeakMap<Project, Fault[]>() }

/**
 * Every fault, failed check and loose end on the job, worst first. Worked out
 * once for each state of the job. What the app makes of the way the lighting is
 * wired is left out unless `hints` are wanted: the wiring is taken as drawn.
 */
export function siteFaults(p: Project, hints = false): Fault[] {
  const cache = hints ? caches.hints : caches.plain
  const hit = cache.get(p)
  if (hit) return hit
  const out: Fault[] = []
  const res = calcAll(p)
  const whereOf = (it: { buildingId: ID; levelId: ID; x: number; y: number; angle?: number } | undefined) => {
    if (!it) return ''
    const b = p.buildings.find((x) => x.id === it.buildingId)
    const l = b?.levels.find((x) => x.id === it.levelId)
    return placeWords(p, b, l, roomForItem(l, { x: it.x, y: it.y, angle: it.angle ?? 0 })?.name)
  }
  const item = (n: NodeRef) => (n.t === 'b' ? p.boards.find((x) => x.id === n.id) : p.points.find((x) => x.id === n.id))

  for (const c of p.circuits) {
    const r = res.get(c.id)
    if (!r) continue
    const title = `${circuitRef(p, c)}. ${c.name}`
    const board = p.boards.find((b) => b.id === c.boardId)
    const base = { title, circuitId: c.id, color: c.color, where: board?.name ?? '', target: { t: 'circuit', id: c.id } as Target }

    r.issues.forEach((x, i) => {
      if (x.level === 'info') return
      out.push({ ...base, key: `d:${c.id}:${i}`, level: x.level, group: 'design', text: x.text, reg: x.reg })
    })

    // what the fault finder makes of the readings along the run
    const f = locateFault(p, r)
    if (f.kind === 'open' || f.kind === 'high') {
      const pt = p.points.find((x) => x.id === f.pointIds[0])
      out.push({ ...base, key: `f:${c.id}`, level: 'fail', group: 'test', text: f.text, cableIds: f.cableIds, where: whereOf(pt) || base.where, target: pt ? { t: 'point', id: pt.id } : f.cableIds[0] ? { t: 'cable', id: f.cableIds[0] } : base.target })
    } else if (f.kind === 'low') {
      const pt = p.points.find((x) => x.id === f.pointIds[0])
      out.push({ ...base, key: `f:${c.id}`, level: 'warn', group: 'test', text: f.text, where: whereOf(pt) || base.where, target: pt ? { t: 'point', id: pt.id } : base.target })
    }
    findings(p, r).forEach((x, i) => {
      // the fault finder's own line is given above, with the place to go to
      if (x.level === 'pass' || x.text === f.text) return
      out.push({ ...base, key: `t:${c.id}:${i}`, level: x.level, group: 'test', text: x.text })
    })

    for (const row of legRows(p, r)) {
      if (row.status === 'none' || row.status === 'ok') continue
      const name = `${nodeName(p, row.from)} to ${nodeName(p, row.to)}`
      out.push({
        ...base,
        key: `l:${row.cable.id}`,
        level: 'fail',
        group: 'test',
        title: `${title} — ${name}`,
        text: row.status === 'open' ? 'This leg reads open circuit end to end.' : row.status === 'low-ir' ? `Insulation resistance on this leg is ${row.cable.test?.ir} MΩ — below the ${IR_MIN_MOHM} MΩ minimum.` : `This leg reads ${fmt(row.excess)} Ω above what its ${row.length.toFixed(1)} m should — suspect a joint or damage along it.`,
        cableIds: [row.cable.id],
        where: whereOf(item(row.to)) || base.where,
        target: { t: 'cable', id: row.cable.id },
      })
    }

    const exp = expectations(p, r)
    for (const pt of p.points) {
      if (pt.circuitId !== c.id) continue
      const e = exp.get(nodeKey({ t: 'p', id: pt.id }))
      const name = pt.label || kindName(pt.kind)
      const at = { ...base, title: `${name} — ${title}`, where: whereOf(pt), target: { t: 'point', id: pt.id } as Target }
      if (pt.test.zs !== undefined && r.zsMaxMeasured !== undefined && pt.test.zs > r.zsMaxMeasured) out.push({ ...at, key: `pz:${pt.id}`, level: 'fail', group: 'test', text: `Zs here reads ${fmt(pt.test.zs)} Ω — above the ${fmt(r.zsMaxMeasured)} Ω limit for a measured value.` })
      if (pt.test.polarity === false) out.push({ ...at, key: `pp:${pt.id}`, level: 'fail', group: 'test', text: 'Polarity is recorded as incorrect here.' })
      if (!e || !e.connected) out.push({ ...at, key: `pu:${pt.id}`, level: 'warn', group: 'unfinished', text: 'On this circuit, but no cable reaches it from the board.' })
    }

    for (const [i, x] of hints ? lightingIssues(p, c.id).entries() : []) {
      if (x.level === 'info') continue
      const pt = x.pointId ? p.points.find((q) => q.id === x.pointId) : undefined
      out.push({ ...base, key: `w:${c.id}:${i}`, level: x.level, group: 'wiring', text: x.text, where: whereOf(pt) || base.where, target: pt ? { t: 'point', id: pt.id } : x.cableId ? { t: 'cable', id: x.cableId } : base.target, cableIds: x.cableId ? [x.cableId] : undefined })
    }
  }

  for (const pt of p.points) {
    if (pt.circuitId) continue
    out.push({ key: `nw:${pt.id}`, level: 'info', group: 'unfinished', title: pt.label || kindName(pt.kind), text: 'Not wired to a circuit yet.', where: whereOf(pt), target: { t: 'point', id: pt.id } })
  }

  for (const o of p.observations) {
    if (o.resolved || o.code === 'NOTE') continue
    const c = o.circuitId ? p.circuits.find((x) => x.id === o.circuitId) : undefined
    const b = p.buildings.find((x) => x.id === o.buildingId)
    const l = b?.levels.find((x) => x.id === o.levelId)
    out.push({
      key: `o:${o.id}`,
      level: o.code === 'C3' ? 'warn' : 'fail',
      group: 'observation',
      title: o.where || (c ? c.name : 'Observation'),
      text: o.text || 'No description yet.',
      where: placeWords(p, b, l, l && o.x !== undefined && o.y !== undefined ? roomForItem(l, { x: o.x, y: o.y, angle: 0 })?.name : undefined),
      code: o.code,
      circuitId: o.circuitId,
      color: c?.color,
      target: o.x !== undefined && o.buildingId ? { t: 'obs', id: o.id } : undefined,
    })
  }

  const today = new Date().toISOString().slice(0, 10)
  for (const a of p.assets) {
    const target: Target = a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id: a.id }
    const base = { title: [a.tag, a.name].filter(Boolean).join(' '), where: whereOf(a), target, color: ASSET_CATEGORY[a.category]?.color }
    if (a.condition === 'defective') out.push({ ...base, key: `ac:${a.id}`, level: 'fail', group: 'asset', text: 'Recorded as defective.' })
    else if (a.condition === 'poor') out.push({ ...base, key: `ac:${a.id}`, level: 'warn', group: 'asset', text: 'Recorded as in poor condition.' })
    if (a.nextDue && a.nextDue < today) out.push({ ...base, key: `ad:${a.id}`, level: 'warn', group: 'asset', text: `Service or inspection was due on ${a.nextDue}.` })
    const last = a.pat[a.pat.length - 1]
    if (last && last.result === 'fail') out.push({ ...base, key: `ap:${a.id}`, level: 'fail', group: 'asset', text: 'Failed its last appliance test.' })
  }

  const rank = { fail: 0, warn: 1, info: 2 }
  out.sort((a, b) => rank[a.level] - rank[b.level])
  cache.set(p, out)
  return out
}

/** How many faults there are at each level. */
export function faultCounts(list: Fault[]) {
  return { fail: list.filter((x) => x.level === 'fail').length, warn: list.filter((x) => x.level === 'warn').length, info: list.filter((x) => x.level === 'info').length }
}
