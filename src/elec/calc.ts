// Circuit design checks and expected test values.

import { roomForItem } from '../geom/geom'
import { whileStill } from '../geom/still'
import { isAway } from '../model/away'
import { hasBath, isLuminaire, kindName, pointKind } from '../model/catalog'
import { saidOf } from '../model/supply'
import type { Away, Board, Cable, Circuit, ID, NodeRef, Point, Project, RcdType } from '../model/types'
import {
  CABLE_TYPE,
  CC_BURIED,
  CF_BS3036,
  CMIN,
  MEASURED_ZS_FACTOR,
  MIN_POWER,
  MIN_RING,
  OCPD_TYPE,
  R20,
  VD_LIMIT,
  adiabaticCsa,
  breakerCpc,
  close,
  factorCa,
  factorCg,
  factorCi,
  high,
  isOpen,
  low,
  maxZs,
  maxZsRcd,
  mvPerAm,
  table547,
  tabulatedIt,
  tempFactor,
} from './bs7671'
import { cableSize, ownSize, usualCpc } from './cables'
import { cookerAmps, forSockets, givesBack, isSocket, onlyGives, plateLoad } from './load'
import { behindPanel, buildGraph, effectiveLength, lengthsFrom, pathEdges, pathsFrom, ringInfo, weighted, type CircuitGraph, type RingInfo } from './network'
import { ringChecks, ringLoad, ringSum, spurDraw, SPUR_A, type RingCheck } from './ring'
import { cableLength, findLevel, nodeKey, nodeName, routeOf } from './routes'
import { lampRuns, type LampRun } from './switched'
import { COOKER_SOCKET, faultAlong, shareOf } from './tools'

export interface Issue {
  level: 'fail' | 'warn' | 'info'
  text: string
  reg?: string
  /** What kind of thing it is, whatever its figures come to: what it is known by once it has been put away. */
  code: string
  /** Which of several of that kind. */
  sub?: string
  /** It follows from the lengths drawn. */
  measured?: boolean
  /** What it went by, where that is not simply the figures in its words: once one of these is new, it is another thing to look at. */
  mark?: { of?: string[]; n?: number[] }
}

/** What a check on a circuit is put away under. */
export const issueKey = (c: ID, i: Pick<Issue, 'code' | 'sub'>) => `d:${c}:${i.code}${i.sub ? `:${i.sub}` : ''}`
export const issueKind = (i: Pick<Issue, 'code'>) => `d:${i.code}`

export interface CircuitResult {
  circuit: Circuit
  board?: Board
  graph: CircuitGraph
  /** What of it is only fed by way of a fire alarm panel, by its place in the network: it is no part of what this circuit is worked out for, and nothing is expected to be read there. */
  behind?: ReadonlySet<number>
  phases: 1 | 3
  In: number
  Ib: number
  It?: number
  Ca: number
  Cg: number
  Ci: number
  /** For a rewireable fuse, and for a cable in the ground. */
  Cf: number
  Cc: number
  Iz?: number
  /** Total installed cable, metres. */
  totalLength: number
  /** Electrical length to the most onerous point, metres. */
  designLength: number
  /** The same as it counts for volt drop: odd-sized legs and switch drops allowed for. */
  dropLength: number
  lengthSource: 'model' | 'manual' | 'none'
  /** How much longer the circuit is than it was drawn, where its length has been typed in. 1: as drawn. */
  stretch: number
  mv?: number
  /** Volts lost in this circuit alone. */
  vd?: number
  /** Percent lost from the origin to the furthest point, the sub-mains on the way included. */
  vdPct?: number
  /** How much of that is lost before the board this circuit starts from. */
  vdUpPct: number
  vdLimit: number
  /** Conductor resistances at 20 °C, mΩ/m. */
  r1m: number
  r2m: number
  /** R1+R2 at the furthest point at 20 °C — what a continuity test should read. */
  r1r2: number
  zdb: number
  /** Zdb with the sub-mains feeding the board at working temperature. */
  zdbHot: number
  zdbSource: 'measured' | 'calculated' | 'origin'
  /** The sub-main to its board has no cable and no length yet: which of these figures leave it out. */
  upMissing?: { z: boolean; drop: boolean }
  /** Prospective fault current at its board, kA. */
  ipf: number
  /** What gives it RCD protection: its own, or the board's main switch. */
  rcd?: RcdOf
  /** Zs at conductor operating temperature (design value). */
  zsDesign: number
  /** Zs expected from a loop test at ambient temperature. */
  zsExpected: number
  /** The disconnection time its limit of Zs is taken for, seconds. */
  time: 0.4 | 5
  /** The longest it may take to disconnect, as it is said and written down: shorter than `time` where an RCD does it on a TT supply (Table 41.1, 411.3.2.4). */
  within: 0.2 | 0.4 | 1 | 5
  zsMax?: number
  zsMaxMeasured?: number
  zsByRcd: boolean
  /**
   * A ring: metres round it, what it reads end to end, and at every socket on it once the ends are joined across. `top`: the
   * highest line to earth of those, which is one on a spur where there is a spur. It is what goes down as the R1+R2 of the ring.
   */
  ring?: { loop: number; r1: number; rn: number; r2: number; crossLN: number; crossLE: number; top: number; spur?: RingSpur }
  /** Set as a radial, but it goes out from the board and back to it, and is worked out as the ring it is. */
  looped?: boolean
  cpcMin?: number
  /** Lighting: what the line goes through on its way to each lamp, by its place in the network. */
  lamps?: Map<number, LampRun>
  /** The three sums, each on its own. 'open': there is no length to go by. */
  checks: { capacity: Verdict; vd: Verdict; zs: Verdict }
  issues: Issue[]
  /** The ones that have been put away. */
  away: Issue[]
  /** The drawing is not to scale, and its length comes from there: nothing measured is to be held against it. */
  loose: boolean
  /** 'open': nothing runs back to the board yet, so there is no telling. */
  status: 'pass' | 'warn' | 'fail' | 'open'
}

/** The spur off a ring that its volt drop depends on: how long it is, what it carries, and what is read at the end of it with the ring joined across. */
export interface RingSpur {
  m: number
  amps: number
  ln: number
  le: number
}

/** 'away': it does not come out, and that has been put away. */
export type Verdict = 'pass' | 'fail' | 'warn' | 'open' | 'away'

export interface RcdOf {
  /** Rated tripping current, mA. Not known where a main switch has not been given one. */
  idn?: number
  type?: RcdType
  /** It is the main switch of the board that does it, not a device of the circuit's own. */
  board: boolean
  /** Time-delayed (type S). */
  delayed: boolean
  /** It is further up the supply: on the circuit that feeds the board, or the main switch of the board before it. */
  up?: { board?: Board; circuit?: Circuit }
}

const ownRcd = (c: Circuit): RcdOf | undefined => (c.rcd ? { idn: c.rcdIdn, type: c.rcdType, board: false, delayed: false } : undefined)
const mainRcd = (b: Board | undefined): RcdOf | undefined => (b?.mainType === 'rcd' ? { idn: b.mainIdn, type: b.mainRcdType, board: true, delayed: !!b.mainDelay } : undefined)

/**
 * The RCD a circuit is protected by, if it is: one of its own, or the main
 * switch of its board. Given the job, it looks on up the supply where there is
 * neither: an RCD in the house covers a board in the garage fed through it.
 */
export function rcdOf(c: Circuit, board: Board | undefined, p?: Pick<Project, 'boards' | 'circuits'>): RcdOf | undefined {
  const here = ownRcd(c) ?? mainRcd(board)
  if (here || !p) return here
  const been = new Set<ID>()
  let at = board
  while (at && at.fedBy !== 'origin' && !been.has(at.id)) {
    been.add(at.id)
    const by = at.fedBy
    const feeder = p.circuits.find((x) => x.id === by)
    const before = feeder && p.boards.find((x) => x.id === feeder.boardId)
    if (!feeder) return undefined
    const own = ownRcd(feeder)
    if (own) return { ...own, up: { circuit: feeder, board: before } }
    const main = mainRcd(before)
    if (main) return { ...main, board: false, up: { board: before } }
    at = before
  }
  return undefined
}

// ───────────────────────── What is on what ─────────────────────────

/** One state of the job, sorted by circuit and by board, with what has been worked out for its boards. */
interface Job {
  cables: Map<ID, Cable[]>
  points: Map<ID, Point[]>
  circuits: Map<ID, Circuit>
  boards: Map<ID, Board>
  onBoard: Map<ID, Circuit[]>
  /** The boards each circuit feeds. */
  fed: Map<ID, Board[]>
  up: Map<ID, Upstream>
  demand: Map<ID, Demand>
  lengths: Map<Cable, number>
}
const jobs = new WeakMap<Project, Job>()
const NONE: never[] = []

function sorted(p: Project): Job {
  const by = <T>(list: readonly T[], key: (x: T) => ID | undefined) => {
    const m = new Map<ID, T[]>()
    for (const x of list) {
      const k = key(x)
      if (k === undefined) continue
      const at = m.get(k)
      if (at) at.push(x)
      else m.set(k, [x])
    }
    return m
  }
  return {
    cables: by(p.cables, (k) => k.circuitId),
    points: by(p.points, (x) => x.circuitId),
    circuits: new Map(p.circuits.map((c) => [c.id, c])),
    boards: new Map(p.boards.map((b) => [b.id, b])),
    onBoard: by(p.circuits, (c) => c.boardId),
    fed: by(p.boards, (b) => (b.fedBy === 'origin' ? undefined : b.fedBy)),
    up: new Map(),
    demand: new Map(),
    lengths: new Map(),
  }
}

/** Saved states of a job never change, so each is sorted once. */
function jobOf(p: Project): Job {
  if (!Object.isFrozen(p)) return sorted(p)
  let j = jobs.get(p)
  if (!j) jobs.set(p, (j = sorted(p)))
  return j
}

/** The points of a circuit. The job is gone through once for all of its circuits. */
export const pointsOf = (p: Project, circuitId: ID): readonly Point[] => jobOf(p).points.get(circuitId) ?? NONE

/** Something that follows from a circuit's result alone, worked out once for as long as the result stands: nothing it goes by has changed until then. */
export function oncePer<T>(work: (p: Project, r: CircuitResult) => T): (p: Project, r: CircuitResult) => T {
  const kept = new WeakMap<CircuitResult, { v: T }>()
  return (p, r) => {
    if (!Object.isFrozen(p)) return work(p, r)
    let was = kept.get(r)
    if (!was) kept.set(r, (was = { v: work(p, r) }))
    return was.v
  }
}

/** Each cable is measured once for each state of the job. */
const measured = (p: Project, j: Job, c: Circuit) => (k: Cable) => {
  let L = j.lengths.get(k)
  if (L === undefined) j.lengths.set(k, (L = cableLength(p, k, c)))
  return L
}

const graphFor = (p: Project, j: Job, c: Circuit) => buildGraph(p, c.id, c, { cables: j.cables.get(c.id) ?? NONE, points: j.points.get(c.id) ?? NONE, lengthOf: measured(p, j, c) })

// ───────────────────────── Boards and what feeds them ─────────────────────────

/** What there is at a board before any of its own circuits. */
interface Upstream {
  /** Loop impedance as it would be measured, and with the sub-mains at working temperature, Ω. */
  z: number
  hot: number
  source: 'measured' | 'calculated' | 'origin'
  /** Percent of the supply voltage already lost on the way. */
  drop: number
  /** A sub-main on the way has neither a cable nor a length yet, so the impedance, or the volt drop, leaves it out. */
  noZ: boolean
  noDrop: boolean
  /** Prospective fault current, kA. */
  ipf: number
}

/**
 * External loop impedance to work from. On a TT supply that is the electrode,
 * unless a Ze has been entered: the figure a job starts with is for a
 * distributor's earth, and says nothing about a rod in the ground.
 */
export function zeOf(p: Project): { z: number; from: 'ze' | 'electrode' | 'none' } {
  const s = p.supply
  if (s.earthing !== 'TT' || saidOf(s, 'ze')) return { z: s.ze, from: 'ze' }
  return s.electrodeRa ? { z: s.electrodeRa, from: 'electrode' } : { z: s.ze, from: 'none' }
}

/** How far it is along a sub-main to the board it feeds, as it counts for each conductor and for volt drop. Undefined: there is nothing to go by yet. */
function runTo(p: Project, j: Job, feeder: Circuit, boardId: ID): { line: number; earth: number; drop: number } | undefined {
  if (feeder.lengthOverride !== undefined && feeder.lengthOverride > 0) return { line: feeder.lengthOverride, earth: feeder.lengthOverride, drop: feeder.lengthOverride }
  const g = graphFor(p, j, feeder)
  const target = g.index.get(nodeKey({ t: 'b', id: boardId }))
  const L = target === undefined || g.board < 0 ? Infinity : effectiveLength(g, g.board, target)
  if (target === undefined || !isFinite(L)) return undefined
  if (!g.mixed) return { line: L, earth: L, drop: L }
  const by = (k: 'line' | 'earth' | 'drop') => effectiveLength(weighted(g, k), g.board, target)
  return { line: by('line'), earth: by('earth'), drop: by('drop') }
}

/** The voltage a percentage is taken of. */
const volts = (p: Project, phases: 1 | 3) => (phases === 3 ? p.supply.u0 * Math.sqrt(3) : p.supply.u0)
const phasesOf = (c: Circuit): 1 | 3 => (c.phase === '3P' ? 3 : 1)

function upstream(p: Project, j: Job, board: Board | undefined, trail: ID[] = []): Upstream {
  const ze = zeOf(p).z
  const origin: Upstream = { z: ze, hot: ze, source: 'origin', drop: 0, noZ: false, noDrop: false, ipf: board?.ipf || p.supply.pfc }
  if (!board) return origin
  const known = j.boards.get(board.id) === board ? j.up.get(board.id) : undefined
  if (known) return known
  const measured = board.zdb !== undefined && board.zdb > 0 ? board.zdb : undefined
  // a board fed, one way or another, from itself is taken as fed from the origin
  const feeder = board.fedBy === 'origin' || trail.includes(board.id) ? undefined : j.circuits.get(board.fedBy)
  let out: Upstream
  if (!feeder) out = measured === undefined ? origin : { ...origin, z: measured, hot: measured, source: 'measured' }
  else {
    const up = upstream(p, j, j.boards.get(feeder.boardId), [...trail, board.id])
    const known = runTo(p, j, feeder, board.id)
    const run = known ?? { line: 0, earth: 0, drop: 0 }
    const warm = tempFactor(CABLE_TYPE[feeder.cable].temp)
    const r = (run.line * (R20[feeder.csa] ?? 0) + run.earth * (R20[feeder.cpc] ?? 0)) / 1000
    const z = measured ?? up.z + r
    const phases = phasesOf(feeder)
    const lost = ((mvPerAm(feeder.cable, feeder.csa, phases) ?? 0) * currentOf(p, j, feeder) * run.drop) / 1000
    out = {
      z,
      // the part of it that is sub-main gets warm; what comes in from the street is measured as it is
      hot: Math.max(z, up.hot + Math.max(0, z - up.z) * warm),
      source: measured === undefined ? 'calculated' : 'measured',
      drop: up.drop + (lost / volts(p, phases)) * 100,
      noZ: measured === undefined && (!known || up.noZ),
      noDrop: !known || up.noDrop,
      ipf: board.ipf || faultAlong(up.ipf, run.line, feeder.csa, phases, p.supply.u0),
    }
  }
  if (j.boards.get(board.id) === board && !trail.length) j.up.set(board.id, out)
  return out
}

/** Loop impedance at a board: measured, or worked out from the circuit feeding it — which `missing` says cannot be done yet, for want of a cable. */
export function boardZdb(p: Project, board: Board | undefined): { z: number; source: 'measured' | 'calculated' | 'origin'; missing: boolean } {
  const { z, source, noZ } = upstream(p, jobOf(p), board)
  return { z, source, missing: noZ }
}

/**
 * The loop impedance at a board to add a measured R1+R2 to: read there, or that
 * of the supply where it comes straight from it and has been entered. Never one
 * that was worked out from cable lengths.
 */
export function measuredZdb(p: Project, board: Board | undefined): number | undefined {
  if (!board) return undefined
  if (board.zdb) return board.zdb
  if (p.circuits.some((c) => c.id === board.fedBy)) return undefined
  const { z, from } = zeOf(p)
  if (from === 'none') return undefined
  return from === 'electrode' || saidOf(p.supply, 'ze') ? z : undefined
}

/** Default design current where none is entered. */
export function designCurrent(p: Project, c: Circuit): number {
  return currentOf(p, jobOf(p), c)
}

const currentOf = (p: Project, j: Job, c: Circuit, trail: ID[] = []): number => loadOf(p, j, c, trail).ib

/** What a circuit draws, how much of it is chargers that turn themselves down, and what the board it is on has to find for it: with all of it on, and as it is used. */
function loadOf(p: Project, j: Job, c: Circuit, trail: ID[] = []): { ib: number; managed: Charger[]; plainEv: boolean; all: number; used: number } {
  const typed = c.ib !== undefined && c.ib > 0 ? c.ib : undefined
  // A sub-main carries the after-diversity demand of what it feeds: on three phases, that of the busiest.
  const fed = (j.fed.get(c.id) ?? NONE).filter((b) => j.onBoard.get(b.id)?.length)
  if (!fed.length || (c.kind === 'ring' && c.ocpd.rating > 20 && !typed)) {
    const pts = j.points.get(c.id) ?? NONE
    const plate = plateLoad(c, pts, p.supply.u0)
    // Ring finals: 20 A at the far point with the balance evenly distributed
    // (IET On-Site Guide convention), i.e. 26 A equivalent for a 32 A device.
    const ib = typed ?? plate?.amps ?? (c.kind === 'ring' ? ringLoad(c.ocpd.rating) : c.ocpd.rating)
    const ev = c.kind === 'ev'
    return {
      ib,
      managed: ev && c.loadManaged ? [{ amps: ib, full: ib, on: c.phase === '3P' ? PHASES : [c.phase] }] : NONE,
      plainEv: ev && !c.loadManaged,
      ...onBoardAs(c, pts, typed, ib, plate?.full),
    }
  }
  const each = { L1: 0, L2: 0, L3: 0 }
  let all = 0
  let plainEv = false
  const managed: Charger[] = []
  for (const b of fed) {
    const d = demandOf(p, j, b.id, trail)
    const sum = d.perPhase.L1 + d.perPhase.L2 + d.perPhase.L3
    all += b.phases === 3 ? sum : d.diversified
    for (const k of PHASES) each[k] += b.phases === 3 ? d.perPhase[k] : d.diversified
    plainEv ||= d.plainEv
    for (const x of d.managed) managed.push({ ...x, on: c.phase !== '3P' ? [c.phase] : b.phases === 3 ? x.on : PHASES })
  }
  const ib = typed ?? Math.min(c.ocpd.rating * 2, Math.max(1, Math.round(c.phase === '3P' ? Math.max(each.L1, each.L2, each.L3) : all)))
  if (!managed.length) return { ib, managed, plainEv, all: ib, used: ib }
  // where the figure for the sub-main is less than what it feeds comes to, the chargers are what gives
  const part = (k: Phase) => managed.reduce((t, x) => t + (x.on.includes(k) ? x.amps : 0), 0)
  const fits = (k: Phase) => {
    const m = part(k)
    return m > 0 ? Math.min(1, Math.max(0, ib - ((c.phase === '3P' ? each[k] : all) - m)) / m) : 1
  }
  return { ib, managed: managed.map((x) => ({ ...x, amps: x.amps * Math.min(...x.on.map(fits)) })), plainEv, all: ib, used: ib }
}

/**
 * What one circuit adds to its board, before its share of the sockets is taken.
 * A ring counts for the whole of its device, which is what can be drawn
 * through it: the 26 A its cable is worked out for is that load shared round it.
 */
function onBoardAs(c: Circuit, pts: readonly Point[], typed: number | undefined, ib: number, full = ib): { all: number; used: number } {
  if (onlyGives(c, pts)) return { all: 0, used: 0 }
  if (c.kind === 'ring') return { all: typed ?? c.ocpd.rating, used: typed ?? c.ocpd.rating }
  if (c.kind === 'cooker') return { all: full + (c.cookerSocket ? COOKER_SOCKET : 0), used: cookerAmps(full, c.cookerSocket) }
  if (c.kind === 'lighting') return { all: ib, used: ib * shareOf('lighting') }
  if (c.kind === 'fire') return { all: ib, used: Math.min(ib, 1) }
  return { all: ib, used: ib }
}

/** Rating of whatever protects the supply into a board: the feeder device, or the supply fuse at the origin. */
export function incomingRating(p: Project, boardId: ID): number | undefined {
  const b = p.boards.find((x) => x.id === boardId)
  if (!b) return undefined
  const feeder = p.circuits.find((c) => c.id === b.fedBy)
  if (feeder) return Math.min(feeder.ocpd.rating, b.mainRating || Infinity)
  return Math.min(p.supply.fuseRating || Infinity, b.mainRating || Infinity)
}

/** Whether a board, followed back along what feeds it, comes round to itself. */
export function feedsItself(p: Project, boardId: ID, fedBy?: string): boolean {
  const seen = new Set<ID>([boardId])
  let by = fedBy ?? p.boards.find((b) => b.id === boardId)?.fedBy
  while (by && by !== 'origin') {
    const c = p.circuits.find((x) => x.id === by)
    if (!c) return false
    if (seen.has(c.boardId)) return true
    seen.add(c.boardId)
    by = p.boards.find((b) => b.id === c.boardId)?.fedBy
  }
  return false
}

export const isBuried = (c: Pick<Circuit, 'method'>) => c.method === 'D1' || c.method === 'D2'

/** The temperature round the cable: of the ground for a buried one (20 °C unless told otherwise), of the air for any other. */
export const aroundTemp = (c: Circuit): number => (isBuried(c) ? c.groundTemp ?? 20 : c.ambient)

export function calcCircuit(p: Project, c: Circuit): CircuitResult {
  return whileStill(() => calc(p, jobOf(p), c))
}

/** Down as three-phase, in a cable that has only two live cores. */
export const shortOfCores = (c: Circuit) => c.phase === '3P' && tabulatedIt(c.cable, c.method, c.csa, 3) === undefined && tabulatedIt(c.cable, c.method, c.csa, 1) !== undefined

export const isCharger = (kind: string) => kind === 'ev' || kind === 'ev-post'
/** Things run by an inverter, whose fault current has d.c. in it. */
export const INVERTERS: ReadonlySet<string> = new Set(['heat-pump', 'air-con', 'inverter', 'battery'])

/** Metres of a cable drawn in the ground, where it has been said that it goes there. */
const inGround = (p: Project, k: Cable, c: Circuit): number => (k.outside === 'buried' || k.outside === 'duct' ? routeOf(p, k, c).outdoor : 0)

/** Circuits that are plainly for power. Alarms, and whatever is put down as "other", may be wired as lighting is. */
const POWER = new Set<Circuit['kind']>(['radial', 'cooker', 'shower', 'immersion', 'heating', 'ev', 'motor', 'solar', 'distribution'])

const putBy = (p: Project, c: Circuit, i: Issue) => isAway(p, issueKey(c.id, i), issueKind(i), i.measured)

/** Each branch off a ring: the places along it, from where it leaves the ring. What is past a place that `stops` it is left out. */
function branches(g: CircuitGraph, ring: RingInfo, stops?: (key: string) => boolean): number[][] {
  const seen = new Set(ring.ringNodes)
  const out: number[][] = []
  for (const from of ring.ringNodes) {
    for (const ei of g.adj[from]) {
      const first = g.edges[ei].a === from ? g.edges[ei].b : g.edges[ei].a
      if (seen.has(first)) continue
      const branch = [first]
      seen.add(first)
      for (let k = 0; k < branch.length; k++) {
        if (stops?.(g.keys[branch[k]])) continue
        for (const ej of g.adj[branch[k]]) {
          const w = g.edges[ej].a === branch[k] ? g.edges[ej].b : g.edges[ej].a
          if (seen.has(w)) continue
          seen.add(w)
          branch.push(w)
        }
      }
      out.push(branch)
    }
  }
  return out
}

/**
 * What each spur off a ring carries, for every point on it: the things on that
 * spur and no more, where the ring itself is worked out with the whole load.
 * With it, how far each point is from the ring as it counts for volt drop.
 */
function spurLoads(g: CircuitGraph, ring: RingInfo, pts: readonly Point[], Ib: number): { amps: number[]; along: number[] } {
  const amps = new Array<number>(g.keys.length).fill(Ib)
  const kinds = new Map(pts.map((pt) => [nodeKey({ t: 'p', id: pt.id }), pt.kind]))
  for (const branch of branches(g, ring)) {
    const draw = branch.reduce((sum, i) => {
      const kind = kinds.get(g.keys[i])
      return kind ? sum + spurDraw(kind) : sum
    }, 0)
    for (const i of branch) amps[i] = Math.min(Ib, draw || Ib)
  }
  // things no cable reaches are left out by whoever asks
  return { amps, along: (g.mixed ? (ringInfo(weighted(g, 'drop')) ?? ring) : ring).spur }
}

/** Has a fuse in it, for whatever comes after it. */
export const isFused = (kind: string) => kind === 'fcu' || kind === 'fcu-unsw'
/** Something is taken from the cable here. A joint, a switch, or the 20 A switch on the way to an appliance only passes it on. */
export const takesLoad = (kind: string) => isSocket(kind) || (!pointKind(kind).control && pointKind(kind).watts > 0 && kind !== 'dp-switch')

/** What is on each spur off a ring before anything that has a fuse in it: one with no fuse is for one thing. */
export function spursOf(g: CircuitGraph, ring: RingInfo, pts: readonly Point[]): Point[][] {
  const at = new Map(pts.map((pt) => [nodeKey({ t: 'p', id: pt.id }), pt]))
  return branches(g, ring, (key) => isFused(at.get(key)?.kind ?? '')).map((branch) => branch.map((i) => at.get(g.keys[i])).filter((pt): pt is Point => !!pt && takesLoad(pt.kind)))
}

/** What some items are called, the same name once, and no more of them than can be taken in: "Freezer and 2 × Double socket". */
export function calledOf(pts: readonly Point[]): string {
  const n = new Map<string, number>()
  for (const x of pts) {
    const name = x.label?.trim() || kindName(x.kind)
    n.set(name, (n.get(name) ?? 0) + 1)
  }
  const all: string[] = []
  let letters = 0
  let left = pts.length
  for (const [name, many] of n) {
    const words = many > 1 ? `${many} × ${name}` : name
    // a line has to be read at a glance, on a phone, whatever things have been called
    if (all.length === 4 || (all.length && letters + words.length > 60)) break
    all.push(words)
    letters += words.length + 2
    left -= many
  }
  if (left) all.push(`${left} more`)
  const last = all.pop() ?? ''
  return all.length ? `${all.join(', ')} and ${last}` : last
}

/** What so many checks come to between them. */
function verdict(p: Project, c: Circuit, issues: Issue[]): Verdict {
  const bad = issues.filter((i) => i.level === 'fail')
  return !bad.length ? 'pass' : bad.every((i) => putBy(p, c, i)) ? 'away' : 'fail'
}

function calc(p: Project, j: Job, c: Circuit): CircuitResult {
  const board = j.boards.get(c.boardId)
  const cable = CABLE_TYPE[c.cable]
  const phases = phasesOf(c)
  const issues: Issue[] = []
  const pts = j.points.get(c.id) ?? NONE
  const g = graphFor(p, j, c)
  const behind = behindPanel(g, pts)
  const In = c.ocpd.rating
  const Ib = currentOf(p, j, c)
  const buried = isBuried(c)
  const around = aroundTemp(c)
  // out from the board and back to it is a ring, whatever it was put in as
  const round = c.kind === 'ring' || c.kind === 'radial' ? ringInfo(g) : null
  const looped = c.kind === 'radial' && !!round
  const asRing = c.kind === 'ring' || looped

  const smallest = asRing ? MIN_RING : POWER.has(c.kind) && c.cable !== 'flex' ? MIN_POWER : 0

  // ── Current-carrying capacity ──
  const It = tabulatedIt(c.cable, c.method, c.csa, phases)
  const Ca = factorCa(cable.temp, around, buried)
  const Cg = factorCg(c.method, c.grouped)
  const Ci = factorCi(c.insulationMm)
  // the 20 A a ring needs of its cable is of the cable alone (433.1.204): the rewireable fuse factor sizes a cable against its own fuse
  const Cf = c.ocpd.type === 'BS3036' && !asRing ? CF_BS3036 : 1
  const Cc = buried && !asRing ? CC_BURIED : 1
  const Iz = It === undefined ? undefined : It * Ca * Cg * Ci * Cf * Cc
  if (It === undefined) {
    issues.push({
      code: 'method', level: 'fail',
      text:
        shortOfCores(c)
          ? `This circuit is three-phase, and ${cable.short} has only two live cores. Use a cable with enough of them, or put the circuit on one phase.`
          : `${cable.short} ${c.csa} mm² has no tabulated rating for Reference Method ${c.method}. Choose a method that applies to this cable.`,
      reg: `Table ${cable.table}`,
    })
  } else if (Iz !== undefined) {
    if (asRing) {
      if (Iz < 20) issues.push({ code: 'ring-20', level: 'fail', text: `Ring final cable capacity Iz ${Iz.toFixed(1)} A is below the 20 A minimum.`, reg: '433.1.204' })
      if (In > 32) issues.push({ code: 'ring-32', level: 'fail', text: 'A ring final circuit must be protected by a 30 A or 32 A device.', reg: '433.1.204' })
    } else if (Iz < In) {
      issues.push({ code: 'capacity', level: 'fail', text: `Cable capacity Iz ${Iz.toFixed(1)} A is less than the device rating In ${In} A.`, reg: '433.1.1' })
    }
    // any cable that is not the circuit's own size
    const least = new Map<string, number>()
    const thin = new Set<string>()
    for (const e of g.edges) {
      if (!e.cable.spec || !ownSize(c, e.cable) || behind.has(e.a) || behind.has(e.b)) continue
      const z = cableSize(c, e.cable)
      const t = CABLE_TYPE[z.type]
      if (z.csa < smallest && z.type !== 'flex' && c.csa >= smallest) thin.add(`${t.short} ${z.csa} mm²`)
      const it = tabulatedIt(z.type, t.methods.includes(c.method) ? c.method : t.methods[0], z.csa, phases)
      if (it === undefined) continue
      const iz = it * factorCa(t.temp, around, buried) * Cg * Ci * Cf * Cc
      if (iz < (asRing ? 20 : In)) least.set(`${t.short} ${z.csa} mm²`, iz)
    }
    for (const [what, iz] of least) issues.push({ code: 'leg-capacity', sub: what, level: 'warn', text: `The ${what} cable on this circuit carries ${iz.toFixed(1)} A, less than the ${asRing ? '20 A a ring needs' : `device rating of ${In} A`}.`, reg: '433.1.1' })
    for (const what of thin) issues.push({ code: 'leg-size', sub: what, level: 'warn', text: `The ${what} cable on this circuit is smaller than the ${smallest} mm² ${asRing ? 'a ring final needs' : 'a power circuit needs'}.`, reg: asRing ? '433.1.204' : 'Table 52.3' })
    // the circuit goes by one way of running it: what is drawn in the ground carries less there than on a wall, even with nothing beside it
    if (!buried && !asRing && Iz >= In) {
      let metres = 0
      let least = Infinity
      for (const k of j.cables.get(c.id) ?? NONE) {
        const m = inGround(p, k, c)
        const z = cableSize(c, k)
        const it = m ? tabulatedIt(z.type, k.outside === 'duct' ? 'D1' : 'D2', z.csa, phases) : undefined
        if (it === undefined) continue
        const iz = it * factorCa(CABLE_TYPE[z.type].temp, c.groundTemp ?? 20, true) * Cf * CC_BURIED
        // the figures for one laid straight in the soil are those of a duct, where it carries up to an eighth less
        if (iz * (k.outside === 'duct' ? 1 : 1.12) >= In) continue
        metres += m
        least = Math.min(least, iz)
      }
      if (metres > 1) issues.push({ code: 'ground', measured: true, level: 'warn', text: `About ${Math.round(metres)} m of this is drawn in the ground, where it carries about ${least.toFixed(0)} A: less than its ${In} A device. The sums here are for method ${c.method}.`, reg: '433.1.1' })
    }
    if (Ib > In) issues.push({ code: 'design-current', level: 'fail', text: `Design current Ib ${Ib.toFixed(1)} A exceeds the device rating In ${In} A.`, reg: '433.1.1' })
  }

  if (c.csa < smallest) {
    issues.push(
      asRing
        ? { code: 'size', level: 'fail', text: `A ring final needs at least ${MIN_RING} mm² live conductors in this cable; this one is ${c.csa} mm².`, reg: '433.1.204' }
        : { code: 'size', level: 'fail', text: `A power circuit needs at least ${MIN_POWER} mm² live conductors; ${c.csa} mm² is for lighting.`, reg: 'Table 52.3' },
    )
  }
  const capacity = verdict(p, c, issues)

  // ── Lengths ──
  const r1m = R20[c.csa] ?? 0
  const r2m = R20[c.cpc] ?? 0
  const ring = round
  const spurs = ring && spurLoads(g, ring, pts, Ib)
  // lighting: the line goes down to the switch and back before it gets to the lamp
  const lamps = c.kind === 'lighting' ? lampRuns(p, g, j.cables.get(c.id) ?? NONE, c, measured(p, j, c)) : undefined
  let designLength = 0
  // the same length as it counts for volt drop, and R1+R2 at the furthest point in terms of it
  let dropLength = 0
  let far = 0
  let spur: { m: number; amps: number } | undefined
  let lengthSource: CircuitResult['lengthSource'] = 'none'
  let totalLength = g.total
  let stretch = 1
  const reach = g.board >= 0 && g.edges.length ? lengthsFrom(g, g.board) : NONE
  const line = g.mixed && reach.length ? lengthsFrom(weighted(g, 'line'), g.board) : reach
  const earth = g.mixed && reach.length ? lengthsFrom(weighted(g, 'earth'), g.board) : reach
  const drop = g.mixed && reach.length ? lengthsFrom(weighted(g, 'drop'), g.board) : reach
  for (let i = 0; i < reach.length; i++) {
    if (i === g.board || behind.has(i) || !isFinite(reach[i])) continue
    lengthSource = 'model'
    const lamp = lamps?.get(i)
    if (reach[i] > designLength) designLength = reach[i]
    // what is on a spur is all that its own length carries
    const lost = drop[i] + (lamp?.drop ?? 0) - (spurs ? spurs.along[i] * (1 - spurs.amps[i] / Ib) : 0)
    if (lost > dropLength) {
      dropLength = lost
      spur = ring && ring.spur[i] > 0.05 ? { m: ring.spur[i], amps: spurs!.amps[i] } : undefined
    }
    far = Math.max(far, ((line[i] + (lamp?.extra ?? 0)) * r1m + earth[i] * r2m) / 1000)
  }
  if (c.lengthOverride !== undefined && c.lengthOverride > 0) {
    const was = { designLength, dropLength, far, spur }
    lengthSource = 'manual'
    // round a ring and back, with its longest spur on its own; to the furthest point of anything else
    const off = c.kind === 'ring' ? (c.spurLength ?? 0) : 0
    totalLength = c.lengthOverride + off
    designLength = c.kind === 'ring' ? c.lengthOverride / 4 + off : c.lengthOverride
    dropLength = designLength
    far = (designLength * (r1m + r2m)) / 1000
    spur = undefined
    // what is expected at each point along the way is stretched to match
    if (c.kind === 'ring') {
      stretch = ring ? c.lengthOverride / ring.loop : g.total > 0 ? c.lengthOverride / g.total : 1
      if (off > 0) {
        spur = { m: off, amps: Math.min(Ib, SPUR_A) }
        dropLength -= off * (1 - spur.amps / Ib)
      } else if (ring) {
        // the spurs that are drawn are as much longer as the ring is
        designLength = Math.max(designLength, was.designLength * stretch)
        far = Math.max(far, was.far * stretch)
        if (was.dropLength * stretch > dropLength) {
          dropLength = was.dropLength * stretch
          spur = was.spur && { ...was.spur, m: was.spur.m * stretch }
        }
      }
    } else if (was.far > 0) stretch = far / was.far
  }
  if (lengthSource === 'none') {
    issues.push({
      code: 'no-length', level: 'info',
      text: pts.length || g.edges.length ? 'No cable back to the board yet, so voltage drop and Zs cannot be checked. Run one, or enter a length.' : 'Nothing on this circuit yet — place points on it, or enter a length, to check voltage drop and Zs.',
    })
  }
  if (c.kind === 'ring' && lengthSource === 'model' && !ring) {
    const legs = g.adj[g.board]?.length ?? 0
    issues.push({ code: 'ring-open', level: 'warn', text: legs > 1 ? 'The ring is broken part-way round: both its legs are at the board, but they do not meet.' : 'Ring is not closed: the last point is not connected back to the board.' })
  }
  if (ring) {
    for (const on of spursOf(g, ring, pts)) {
      if (on.length > 1) issues.push({ code: 'spur', sub: on[0].id, level: 'warn', text: `${on.length} things are on one spur off this ring: ${calledOf(on)}. A spur with no fuse in it is for one: a single socket, a double one, or one fixed appliance.`, reg: 'Appendix 15', mark: { of: on.map((x) => x.id) } })
    }
  }
  if (looped) {
    issues.push({ code: 'looped', level: 'warn', text: 'This goes out from the board and comes back to it, so it is worked out as a ring. Its type is still set to radial: make it a ring final, and the ring tests go with it.' })
  }
  if (g.edges.length && lengthSource !== 'none') {
    const off = pts.filter((pt) => !isFinite(reach[g.index.get(`p:${pt.id}`) ?? -1] ?? Infinity)).length
    if (off) issues.push({ code: 'unreached', level: 'warn', text: `${off} point${off === 1 ? ' on this circuit has' : 's on this circuit have'} no cable back to the board.` })
  }

  // ── What it feeds ──
  if (board && feedsItself(p, board.id)) issues.push({ code: 'feeds-itself', level: 'fail', text: `${board.name} is set as supplied from a circuit that it feeds itself. Choose where it is really supplied from.` })
  if (phases === 1) for (const b of j.fed.get(c.id) ?? NONE) if (b.phases === 3) issues.push({ code: 'phases', sub: b.id, level: 'warn', text: `${b.name} is a three-phase board, but this circuit is single-phase. Set its phase to 3P.` })

  // ── Voltage drop ──
  const byDrawing = lengthSource === 'model'
  const mv = mvPerAm(c.cable, c.csa, phases)
  // a circuit with nothing but lights on it is a lighting circuit, whatever it was put in as
  const lit = c.kind === 'lighting' || (pts.some((x) => isLuminaire(x.kind)) && pts.every((x) => isLuminaire(x.kind) || pointKind(x.kind).watts === 0))
  const vdLimit = c.maxVd ?? (lit ? VD_LIMIT.lighting : VD_LIMIT.other)
  const zb = upstream(p, j, board)
  if (lengthSource !== 'none' && (zb.noZ || zb.noDrop)) {
    issues.push({ code: 'sub-main', level: 'warn', text: `The sub-main to ${board?.name || 'this board'} has no cable or length yet, so ${zb.noZ ? 'the volt drop and Zs here leave' : 'the volt drop here leaves'} it out. Draw its cable, or type in its length.` })
  }
  let vd: number | undefined
  let vdPct: number | undefined
  if (mv !== undefined && designLength > 0) {
    vd = (mv * Ib * dropLength) / 1000
    // the limit is from the origin, so what is lost along the sub-mains counts too
    vdPct = zb.drop + (vd / volts(p, phases)) * 100
    if (vdPct > vdLimit) {
      issues.push({
        code: 'volt-drop', measured: byDrawing, level: 'fail',
        text: `Voltage drop ${vdPct.toFixed(2)} % exceeds the ${vdLimit} % limit: ${vd.toFixed(2)} V in this circuit${zb.drop > 0.005 ? `, and ${zb.drop.toFixed(2)} % before it gets to ${board?.name?.trim() || 'the board'}` : ''}.`,
        reg: '525 / Appendix 4',
      })
    }
  }

  // ── Loop impedance ──
  const r1r2 = far
  const zsExpected = zb.z + r1r2
  const zsDesign = zb.hot + r1r2 * tempFactor(cable.temp)
  const tt = p.supply.earthing === 'TT'
  // only what is fixed to it: a radial with nothing on it yet is taken to be for sockets
  const socketCircuit = c.kind === 'ring' || (c.kind === 'radial' && !pts.length) || pts.some((pt) => isSocket(pt.kind) || pt.kind === 'hook-up')
  const time: 0.4 | 5 = c.kind === 'distribution' || In > 63 || (In > 32 && !socketCircuit) ? 5 : 0.4
  const rcd = rcdOf(c, board, p)
  // a fuse or breaker that disconnects by itself on a TT supply is held to the ordinary times, given the bonding is in place (note to Table 41.1)
  const within = !tt || !rcd ? time : time === 5 ? 1 : 0.2
  const rcdZs = rcd?.idn ? maxZsRcd(rcd.idn) : undefined
  let zsMax = maxZs(c.ocpd, time, p.supply.u0)
  let zsByRcd = false
  if (tt) {
    if (rcdZs !== undefined) {
      zsMax = rcdZs
      zsByRcd = true
    } else {
      issues.push({ code: 'tt-rcd', level: 'warn', text: rcd ? `TT system: ${(rcd.up ? rcd.up.board : board)?.name || 'the board'} has an RCD main switch with no rating set. Enter its IΔn on the board, to check Zs against it.` : 'TT system: fault protection is normally provided by an RCD. Confirm disconnection can be achieved by the overcurrent device.', reg: '411.5.2' })
    }
    const from = zeOf(p)
    if (from.from === 'none') issues.push({ code: 'tt-ra', level: 'warn', text: 'TT system: no electrode resistance has been entered, so Zs here is not to be relied on. Enter RA, or a measured Ze, under Supply.', reg: '411.5.3' })
    else if (from.from === 'electrode' && from.z > 200) issues.push({ code: 'tt-high', level: 'info', text: `The earth electrode is ${from.z} Ω. Over 200 Ω may not stay steady as the ground dries: check it again, or add to it.`, reg: '411.5.3' })
  }
  if (zsMax === undefined && rcdZs !== undefined) {
    zsMax = rcdZs
    zsByRcd = true
  }
  if (zsMax === undefined) {
    issues.push({ code: 'zs-none', level: 'warn', text: 'Zs is not checked: the standard tables have no maximum for this device. Type in the maker’s figure under the device.', reg: '411.4.4' })
  } else if (lengthSource !== 'none' && zsDesign > zsMax) {
    if (rcdZs !== undefined && !zsByRcd) {
      // it is the RCD that disconnects, so it is the RCD's limit that applies from here on
      zsByRcd = true
      const rz = rcdZs
      issues.push({
        code: zsDesign > rz ? 'zs' : 'zs-rcd',
        measured: byDrawing,
        level: zsDesign > rz ? 'fail' : 'warn',
        text: `Zs ${zsDesign.toFixed(2)} Ω exceeds the ${zsMax.toFixed(2)} Ω limit for the overcurrent device; disconnection relies on the RCD (max ${rz} Ω).`,
        reg: '411.4.204',
      })
      zsMax = rz
    } else {
      issues.push({ code: 'zs', measured: byDrawing, level: 'fail', text: `Zs ${zsDesign.toFixed(2)} Ω exceeds the maximum ${zsMax.toFixed(2)} Ω for ${within} s disconnection.`, reg: '411.4.4' })
    }
  }
  // to the two places it is read and shown to: a reading that is the limit is within it
  const zsMaxMeasured = zsMax === undefined ? undefined : zsByRcd ? zsMax : Math.round(zsMax * MEASURED_ZS_FACTOR * 100) / 100

  // ── Protective conductor ──
  let cpcMin: number | undefined
  if (c.cpc < table547(c.csa)) {
    // with no Ze there is no saying what the fault current is
    if ((c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO') && zb.z > 0) {
      // a fault close to the board is the worst of them
      const ia = p.supply.u0 / zb.z
      cpcMin = breakerCpc(c.ocpd, ia, cable.k)
      if (c.cpc < cpcMin - 0.005) {
        issues.push({ code: 'earth-size', level: 'warn', text: `The ${c.cpc} mm² earth may be too small for this breaker: about ${cpcMin.toFixed(1)} mm² is wanted for an earth fault of ${Math.round(ia)} A at the board. Check it against the maker’s let-through energy (I²t).`, reg: '543.1.3' })
      }
    } else if (c.ocpd.type !== 'MCB' && c.ocpd.type !== 'RCBO' && zsMax !== undefined && !zsByRcd) {
      const ia = (p.supply.u0 * CMIN) / zsMax
      // a breaker is held to its instantaneous trip: how much of a bigger fault gets through these two is for their makers to say
      const t = OCPD_TYPE[c.ocpd.type].fuse ? time : 0.1
      cpcMin = adiabaticCsa(ia, t, cable.k)
      if (c.cpc < cpcMin) {
        issues.push({ code: 'earth-size', level: 'warn', text: `cpc ${c.cpc} mm² is below the ${cpcMin.toFixed(1)} mm² adiabatic minimum at ${Math.round(ia)} A for ${t} s.`, reg: '543.1.3' })
      }
    }
  }

  // ── Breaking capacity ──
  if (c.ocpd.ka > 0 && zb.ipf > c.ocpd.ka + 0.005) {
    const cu = board?.kind === 'consumer-unit' && zb.ipf <= 16
    issues.push({
      code: 'breaking',
      level: cu ? 'info' : 'warn',
      text: `The fault current at ${board?.name || 'the board'} is about ${zb.ipf.toFixed(1)} kA, more than the ${c.ocpd.ka} kA this device is marked with. ${cu ? 'Check the maker’s rating for the whole consumer unit: many are good for 16 kA as assembled.' : 'Use a higher-rated device, or check the maker’s figures for it behind the one before it.'}`,
      reg: '434.5.1',
    })
  }

  // ── Additional protection ──
  if (!rcd?.idn || rcd.idn > 30) {
    if (pts.some((pt) => isSocket(pt.kind)) && In <= 32) {
      issues.push({ code: 'rcd-sockets', level: 'warn', text: 'Socket-outlets rated up to 32 A need additional protection by a 30 mA RCD.', reg: '411.3.3' })
    }
    if (c.kind === 'lighting' && p.premises === 'domestic') {
      issues.push({ code: 'rcd-lights', level: 'warn', text: 'Lighting circuits in domestic premises need additional protection by a 30 mA RCD.', reg: '411.3.4' })
    }
    const inBath = pts.some((pt) => {
      const loc = findLevel(p, pt.buildingId, pt.levelId)
      return hasBath(roomForItem(loc?.l, pt)?.type)
    })
    if (inBath) issues.push({ code: 'rcd-bath', level: 'warn', text: 'Circuits serving a location containing a bath or shower need 30 mA RCD protection.', reg: '701.411.3.3' })
  }
  const charger = c.kind === 'ev' || pts.some((pt) => isCharger(pt.kind))
  if (charger && p.supply.earthing === 'TN-C-S (PME)') {
    issues.push({ code: 'ev-pme', level: 'info', text: 'This supply is PME. A charge point for a car outdoors must not be left with a live earth if the supply neutral breaks: check that the charger has open-PEN protection built in, or fit a device for it, or give it an earth electrode of its own.', reg: '722.411.4.1' })
  }
  if (charger) {
    const reg = '722.531.3.101'
    if (rcd?.type === 'AC') issues.push({ code: 'ev-rcd', level: 'warn', text: 'A type AC RCD will not do for a charge point. It needs type B, or type A or F where the charger has its own 6 mA d.c. protection.', reg })
    if (!rcd?.idn || rcd.idn > 30) issues.push({ code: 'ev-none', level: 'warn', text: 'No 30 mA RCD is down for this charge point. It needs one of its own: type B, or type A or F where the charger has 6 mA d.c. protection. Some chargers have it built in.', reg })
    else if (rcd.type === 'A' || rcd.type === 'F') issues.push({ code: 'ev-dc', level: 'info', text: `Type ${rcd.type} is right only if the charge point has its own 6 mA d.c. protection. Check its instructions.`, reg })
  }
  if (givesBack(c, pts)) {
    // a fuse does not mind which way it goes
    const breaker = OCPD_TYPE[c.ocpd.type].fuse ? '' : c.ocpd.type === 'RCBO' ? 'the RCBO' : 'the breaker'
    const both = [breaker, rcd && c.ocpd.type !== 'RCBO' ? 'the RCD' : ''].filter(Boolean).join(' and ')
    if (both) {
      issues.push({ code: 'both-ways', level: 'info', text: `Power comes back to the board along this circuit, so ${both} must be made for it to flow either way. One marked “in” and “out”, or “line” and “load”, is not.${rcd ? ' The maker of the inverter says which type of RCD it needs.' : ''}`, reg: '530.3.201' })
    }
  }
  if (rcd?.type === 'AC' && !charger) {
    const drives = pts.filter((pt) => INVERTERS.has(pt.kind))
    issues.push(
      drives.length
        ? { code: 'type-ac', level: 'warn', text: `With ${calledOf(drives)} on it, a fault here can have d.c. in it, and that can stop a type AC RCD from tripping. The maker says which type it needs: type A is the least.`, reg: '531.3.3' }
        : { code: 'type-ac', level: 'info', text: 'Type AC RCDs suit only loads with no DC components; Type A is the usual minimum.', reg: '531.3.3' },
    )
  }

  // ── Ring expected values ──
  let ringOut: CircuitResult['ring']
  if (asRing) {
    const loop = ring ? ring.loop : c.lengthOverride ?? 0
    if (loop > 0) {
      const mixed = ring && g.mixed
      const k = ring ? stretch : 1
      const r1 = ((mixed ? ringInfo(weighted(g, 'line'))!.loop : loop) * k * r1m) / 1000
      const r2 = ((mixed ? ringInfo(weighted(g, 'earth'))!.loop : loop) * k * r2m) / 1000
      const all = ringSum({ r1, rn: r1, r2 }, spur && { m: spur.m, r1m, r2m })
      let top = all.spurLe
      // a spur typed in with the length is the longest there is; otherwise it is whichever of those drawn reads the most
      if (ring && !(lengthSource === 'manual' && c.spurLength)) {
        const [sl, se] = mixed ? [ringInfo(weighted(g, 'line'))!.spur, ringInfo(weighted(g, 'earth'))!.spur] : [ring.spur, ring.spur]
        sl.forEach((m, i) => isFinite(m) && (top = Math.max(top, all.le + (k * (m * r1m + se[i] * r2m)) / 1000)))
      }
      ringOut = { loop: loop * k, r1, rn: r1, r2, crossLN: all.ln, crossLE: all.le, top, ...(spur ? { spur: { ...spur, ln: all.spurLn, le: all.spurLe } } : {}) }
    }
  }

  const none = lengthSource === 'none'
  const checks: CircuitResult['checks'] = {
    capacity,
    vd: vdPct === undefined ? 'open' : vdPct > vdLimit ? 'fail' : zb.noDrop ? 'warn' : 'pass',
    zs: none ? 'open' : zsMax === undefined ? 'warn' : zsDesign > zsMax ? 'fail' : zb.noZ || (tt && zeOf(p).from === 'none') ? 'warn' : 'pass',
  }
  const gone = (code: string) => isAway(p, issueKey(c.id, { code }), issueKind({ code }), byDrawing)
  if (checks.vd === 'fail' && gone('volt-drop')) checks.vd = 'away'
  if (checks.zs === 'fail' && gone('zs')) checks.zs = 'away'
  const away = issues.filter((i) => putBy(p, c, i))
  const left = away.length ? issues.filter((i) => !away.includes(i)) : issues
  const status: CircuitResult['status'] = left.some((i) => i.level === 'fail') ? 'fail' : lengthSource === 'none' ? 'open' : left.some((i) => i.level === 'warn') ? 'warn' : 'pass'
  return {
    circuit: c,
    board,
    graph: g,
    ...(behind.size ? { behind } : {}),
    phases,
    In,
    Ib,
    It,
    Ca,
    Cg,
    Ci,
    Cf,
    Cc,
    Iz,
    totalLength,
    designLength,
    dropLength,
    lengthSource,
    stretch,
    mv,
    vd,
    vdPct,
    vdUpPct: zb.drop,
    vdLimit,
    r1m,
    r2m,
    r1r2,
    zdb: zb.z,
    zdbHot: zb.hot,
    zdbSource: zb.source,
    upMissing: zb.noZ || zb.noDrop ? { z: zb.noZ, drop: zb.noDrop } : undefined,
    ipf: zb.ipf,
    rcd,
    zsDesign,
    zsExpected,
    time,
    within,
    zsMax,
    zsMaxMeasured,
    zsByRcd,
    ring: ringOut,
    ...(looped ? { looped } : {}),
    cpcMin,
    lamps,
    checks,
    issues: left,
    away,
    loose: byDrawing && !!p.away?.loose,
    status,
  }
}

let memoProject: Project | null = null
let memo = new Map<ID, CircuitResult>()
/** The same job as it was before that: what follows a change holds the job as it was against the job as it is, turn and turn about. Nothing of another job is kept here. */
let before: { p: Project | null; m: Map<ID, CircuitResult> } = { p: null, m: memo }
/** Each circuit's last result, with everything it was worked out from. */
let kept = new Map<ID, { from: unknown[]; result: CircuitResult }>()

const putAways = new WeakMap<Away, { all: string; of: Map<ID, string> }>()
/** What has been put away of the checks: what goes for every circuit, and what is of this one alone. Anything else that is put away has no circuit worked out again. */
function awayFrom({ away }: Project, c: Circuit): [string, string?] {
  if (!away) return ['']
  let x = putAways.get(away)
  if (!x) {
    const checks = (of: object | undefined) => Object.keys(of ?? {}).filter((k) => k.startsWith('d:')).sort()
    x = { all: [away.loose ? 'loose' : '', ...checks(away.kinds)].join(' '), of: new Map() }
    for (const key of checks(away.one)) {
      const id = key.split(':')[1]
      x.of.set(id, `${x.of.get(id) ?? ''} ${key}`)
    }
    putAways.set(away, x)
  }
  return [x.all, x.of.get(c.id)]
}

/**
 * Everything one circuit's result follows from. While none of it changes the
 * result stands, whatever is done to the rest of the job.
 */
function worksFrom(p: Project, j: Job, c: Circuit): unknown[] {
  const board = j.boards.get(c.boardId)
  const up = upstream(p, j, board)
  const pts = j.points.get(c.id) ?? NONE
  const cables = j.cables.get(c.id) ?? NONE
  const [every, own] = awayFrom(p, c)
  const from: unknown[] = [c, board, p.supply, p.premises, every, own, up.z, up.hot, up.source, up.drop, up.noZ, up.noDrop, up.ipf, currentOf(p, j, c), board && feedsItself(p, board.id), pts.length, cables.length]
  if (c.kind === 'lighting') from.push(p.switching)
  for (const b of j.fed.get(c.id) ?? NONE) from.push(b)
  for (const pt of pts) from.push(pt)
  for (const k of cables) from.push(k, measured(p, j, c)(k), inGround(p, k, c))
  // an RCD further up the supply is no part of its own board
  const further = c.rcd ? undefined : rcdOf(c, board, p)?.up
  from.push(further?.circuit, further?.board)
  // whether it serves a bathroom comes from the rooms its points are in
  if (!c.rcd || c.rcdIdn > 30) for (const pt of pts) from.push(findLevel(p, pt.buildingId, pt.levelId)?.l)
  return from
}
const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]))

/** Results for every circuit, cached against the (immutable) project object. A circuit nothing has happened to keeps the result it had. */
export function calcAll(p: Project): Map<ID, CircuitResult> {
  const still = Object.isFrozen(p)
  if (still && memoProject === p) return memo
  if (still && before.p === p) {
    const back = before
    before = { p: memoProject, m: memo }
    memoProject = back.p
    memo = back.m
    return memo
  }
  const m = new Map<ID, CircuitResult>()
  const j = jobOf(p)
  if (still) {
    const next: typeof kept = new Map()
    for (const c of p.circuits) {
      const from = worksFrom(p, j, c)
      const was = kept.get(c.id)
      const now = was && same(was.from, from) ? was : { from, result: calc(p, j, c) }
      next.set(c.id, now)
      m.set(c.id, now.result)
    }
    kept = next
    before = memoProject?.id === p.id ? { p: memoProject, m: memo } : { p: null, m }
    memoProject = p
    memo = m
  } else whileStill(() => p.circuits.forEach((c) => m.set(c.id, calc(p, j, c))))
  return m
}

/** The result for one circuit: from the ones already worked out, where the job is a saved one. */
export const resultFor = (p: Project, c: Circuit): CircuitResult => (Object.isFrozen(p) ? calcAll(p).get(c.id) : undefined) ?? calcCircuit(p, c)

export interface PointExpectation {
  ref: NodeRef
  /** Route length from the board by the shortest path, metres. */
  routeLength: number
  /** Effective (parallel-path) length from the board, metres. */
  effLength: number
  r1: number
  r2: number
  r1r2: number
  zs: number
  /** Metres of line conductor beyond the supply run: to the switch and back, and on through any others that work the lamp. */
  viaSwitch?: number
  /** Ring cross-connected readings expected at this point, Ω. */
  ringLN?: number
  ringLE?: number
  onSpur?: boolean
  connected: boolean
}

/** Whether a point is only fed by way of a fire alarm panel on the circuit: it is wired, and nothing of the circuit's own is expected to be read at it. */
export const isBehindPanel = (r: Pick<CircuitResult, 'behind' | 'graph'>, id: ID): boolean => !!r.behind?.has(r.graph.index.get(`p:${id}`) ?? -1)

// asked for by several screens at once: worked out once for each result
const expected = new WeakMap<CircuitResult, Map<string, PointExpectation>>()

/** Expected readings at every node of a circuit (20 °C). */
export function pointExpectations(_p: Project, res: CircuitResult): Map<string, PointExpectation> {
  const known = expected.get(res)
  if (known) return known
  const g = res.graph
  const gl = weighted(g, 'line')
  const ge = weighted(g, 'earth')
  const out = new Map<string, PointExpectation>()
  const ring = res.ring ? ringInfo(g) : null
  const ringL = ring && g.mixed ? ringInfo(gl) : ring
  const ringE = ring && g.mixed ? ringInfo(ge) : ring
  const effs = lengthsFrom(g, g.board)
  const lines = g.mixed ? lengthsFrom(gl, g.board) : effs
  const earths = g.mixed ? lengthsFrom(ge, g.board) : effs
  const routes = pathsFrom(g, g.board).dist
  const k = res.stretch
  for (let i = 0; i < g.keys.length; i++) {
    if (i === g.board || res.behind?.has(i)) continue
    const eff = effs[i]
    const connected = isFinite(eff)
    const via = res.lamps?.get(i)?.extra ?? 0
    const r1 = connected ? ((lines[i] + via) * k * res.r1m) / 1000 : Infinity
    const r2 = connected ? (earths[i] * k * res.r2m) / 1000 : Infinity
    const ex: PointExpectation = {
      ref: g.refs[i],
      routeLength: routes[i] * k,
      effLength: eff * k,
      r1,
      r2,
      r1r2: r1 + r2,
      zs: res.zdb + r1 + r2,
      connected,
    }
    if (via > 0.05) ex.viaSwitch = via * k
    if (ring && res.ring) {
      const s = ring.spur[i]
      if (isFinite(s)) {
        ex.onSpur = s > 0.001
        const sl = ringL!.spur[i]
        const se = ringE!.spur[i]
        ex.ringLN = res.ring.crossLN + (sl * k * (res.r1m + res.r1m)) / 1000
        ex.ringLE = res.ring.crossLE + (k * (sl * res.r1m + se * res.r2m)) / 1000
      }
    }
    out.set(g.keys[i], ex)
  }
  expected.set(res, out)
  return out
}

/**
 * What the R1+R2 of a circuit ought to be read as: at its furthest point, or the highest at the sockets of a ring with the ends
 * joined across. One on a spur near the board reads more like that than anything does with the ring closed.
 */
export const r1r2Read = (r: CircuitResult): number => r.ring?.top ?? r.r1r2

/** What to make of a measured Zs: nothing where it is within the limit. Above it, an RCD may still do the disconnecting. */
export function judgeZs(r: CircuitResult, zs: number | undefined): { code: string; level: 'fail' | 'warn'; text: string } | undefined {
  if (zs === undefined || r.zsMaxMeasured === undefined || zs <= r.zsMaxMeasured) return undefined
  if (isOpen(zs)) return { code: 'zs-open', level: 'fail', text: 'Zs reads open circuit: there is no earth here, or no path back for a fault.' }
  const n = (x: number) => x.toFixed(2)
  const idn = r.rcd?.idn
  if (!r.zsByRcd && idn && zs <= maxZsRcd(idn))
    return { code: 'zs-rcd', level: 'warn', text: `Zs ${n(zs)} Ω is above the ${n(r.zsMaxMeasured)} Ω limit for a measured value with this device, so disconnection relies on the ${idn} mA RCD.` }
  return { code: 'zs', level: 'fail', text: `Zs ${n(zs)} Ω exceeds the ${n(r.zsMaxMeasured)} Ω limit for a measured value.` }
}

export interface P2P {
  connected: boolean
  routeLength: number
  effLength: number
  /** Expected readings between the two points at 20 °C, Ω. */
  line: number
  neutral: number
  cpc: number
  loopLE: number
  loopLN: number
  edges: number[]
}

/** Expected conductor readings between any two nodes of a circuit. */
export function pointToPoint(res: CircuitResult, a: NodeRef, b: NodeRef): P2P {
  const g = res.graph
  const ia = g.index.get(nodeKey(a))
  const ib = g.index.get(nodeKey(b))
  const none: P2P = { connected: false, routeLength: Infinity, effLength: Infinity, line: Infinity, neutral: Infinity, cpc: Infinity, loopLE: Infinity, loopLN: Infinity, edges: [] }
  if (ia === undefined || ib === undefined) return none
  const eff = effectiveLength(g, ia, ib)
  if (!isFinite(eff)) return none
  const tree = pathsFrom(g, ia)
  const k = res.stretch / 1000
  const line = (g.mixed ? effectiveLength(weighted(g, 'line'), ia, ib) : eff) * k * res.r1m
  const cpc = (g.mixed ? effectiveLength(weighted(g, 'earth'), ia, ib) : eff) * k * res.r2m
  return {
    connected: true,
    routeLength: tree.dist[ib] * res.stretch,
    effLength: eff * res.stretch,
    line,
    neutral: line,
    cpc,
    loopLE: line + cpc,
    loopLN: line * 2,
    edges: pathEdges(g, tree, ib),
  }
}

export interface FaultFinding {
  kind: 'ok' | 'open' | 'high' | 'low' | 'nodata'
  text: string
  /** Cable ids the fault most likely lies in. */
  cableIds: ID[]
  /** Point ids either side of the suspected fault. */
  pointIds: ID[]
  /** It was told from the other readings, not from the lengths drawn. */
  apart?: boolean
}

interface Reading {
  node: number
  exp: number
  meas: number
  route: Cable[]
}

/**
 * Where a ring is open or has a bad joint. A break does not show as a dead
 * socket: everything is still fed the other way round, only further. So each leg
 * is tried in turn, broken and then with a bad joint in it, to see which would
 * give the readings there are. Undefined where it is not the ring that is at
 * fault but something hanging off it.
 */
function ringFault(p: Project, res: CircuitResult, rows: Reading[], badRows: Reading[]): FaultFinding | undefined {
  const g = res.graph
  const ring = ringInfo(g)
  // a dead reading, or good readings all round the ring itself, is a spur or a joint at one socket
  if (!ring || badRows.some((r) => isOpen(r.meas)) || !badRows.some((r) => ring.ringNodes.has(r.node))) return undefined
  const lines = weighted(g, 'line')
  const earths = weighted(g, 'earth')
  const k = res.stretch / 1000
  const [kl, ke] = [res.r1m * k, res.r2m * k]
  if (!kl || !ke) return undefined
  const whole = { line: lengthsFrom(lines, g.board), earth: lengthsFrom(earths, g.board) }
  /** The network with so many metres' worth of bad joint in one leg. */
  const worse = (of: CircuitGraph, ei: number, by: number) => lengthsFrom({ ...of, edges: of.edges.map((e, i) => (i === ei ? { ...e, length: e.length + by } : e)) }, g.board)

  type Try = { ei: number; what: 'both' | 'line' | 'earth' | 'joint'; err: number; fits: boolean; ohms?: number }
  const tries: Try[] = []
  const score = (ei: number, what: Try['what'], line: number[], earth: number[], ohms?: number) => {
    let err = 0
    let fits = true
    for (const r of rows) {
      const would = line[r.node] * kl + earth[r.node] * ke
      err += (r.meas - would) ** 2
      if (!close(r.meas, would)) fits = false
    }
    tries.push({ ei, what, err: Math.sqrt(err / rows.length), fits, ohms })
  }
  for (const ei of ring.ringEdges) {
    const skip = new Set([ei])
    const line = lengthsFrom(lines, g.board, skip)
    const earth = lengthsFrom(earths, g.board, skip)
    score(ei, 'both', line, earth)
    score(ei, 'line', line, whole.earth)
    score(ei, 'earth', whole.line, earth)
    for (const ohms of [0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 5]) {
      score(ei, 'joint', worse(lines, ei, ohms / kl), whole.earth, ohms)
      score(ei, 'joint', whole.line, worse(earths, ei, ohms / ke), ohms)
    }
  }
  const fit = tries.filter((t) => t.fits)
  const best = (what?: Try['what']) => fit.filter((t) => !what || t.what === what).reduce<Try | undefined>((m, t) => (!m || t.err < m.err ? t : m), undefined)
  // the plainest answer that the readings bear out: a clean break, before one in a single conductor, before a bad joint
  const least = best()
  let found = least
  for (const what of ['both', 'line', 'earth', 'joint'] as const) {
    const t = best(what)
    if (t && least && t.err <= least.err + 0.02) {
      found = t
      break
    }
  }
  if (!found) {
    const worst = badRows.reduce((m, r) => (r.meas - r.exp > m.meas - m.exp ? r : m), badRows[0])
    const cables = [...ring.ringEdges].filter((ei) => g.edges[ei].a === worst.node || g.edges[ei].b === worst.node).map((ei) => g.edges[ei].cable.id)
    return { kind: 'high', text: 'Readings round this ring are higher than they should be, but no one break or joint accounts for them all. Start with the highest, and check the joints either side of it.', cableIds: cables, pointIds: g.refs[worst.node].t === 'p' ? [g.refs[worst.node].id] : [] }
  }
  // legs that would give the same readings, as near as can be read, cannot be told apart
  const legs = [...new Set(fit.filter((t) => t.what === found.what && t.err <= found.err + 0.01).map((t) => t.ei))]
  const what = { both: 'The ring looks open', line: 'The line of the ring looks open', earth: 'The earth (cpc) of the ring looks open', joint: 'There looks to be a loose or corroded joint in the ring' }[found.what]
  const cables = legs.map((ei) => g.edges[ei].cable)
  // the two ends of the stretch: what only one of those legs goes to
  const at = new Map<number, number>()
  for (const ei of legs) for (const n of [g.edges[ei].a, g.edges[ei].b]) at.set(n, (at.get(n) ?? 0) + 1)
  const ends = [...at].filter(([, n]) => n === 1).map(([i]) => nodeName(p, g.refs[i]))
  const where = ends.length === 2 ? ` between ${ends[0]} and ${ends[1]}` : ''
  return {
    kind: found.what === 'joint' ? 'high' : 'open',
    text: legs.length === 1 ? `${what}${where}. Check the terminations at both.` : `${what}${where ? ` somewhere${where}` : ''}: any of ${legs.length} cables would give these readings. Read R1+R2 at the sockets along there to tell which.`,
    cableIds: cables.map((k) => k.id),
    pointIds: [...new Set(cables.flatMap((k) => [k.a, k.b]).filter((n) => n.t === 'p').map((n) => n.id))],
  }
}

/**
 * With the ends of a ring joined across, every socket on it reads much the same, and one on a spur that much more. So a reading
 * that stands out from the rest is at fault where it was taken. They are held against each other: a ring that is longer than it
 * was drawn reads higher all the way round, and that says nothing about any one socket.
 */
function oddSocket(p: Project, res: CircuitResult, exp: Map<string, PointExpectation>): FaultFinding | undefined {
  const g = res.graph
  let worst: { id: ID; what: string; v: number; rest: number } | undefined
  let read = 0
  for (const [key, cross, what] of [
    ['ringLE', res.ring?.crossLE, 'Line to cpc'],
    ['ringLN', res.ring?.crossLN, 'Line to neutral'],
  ] as const) {
    const rows = pointsOf(p, res.circuit.id).flatMap((pt) => {
      const v = pt.test[key]
      if (v === undefined) return []
      const e = exp.get(`p:${pt.id}`)?.[key]
      return [{ id: pt.id, v, spur: e === undefined || cross === undefined ? 0 : Math.max(0, e - cross) }]
    })
    read += rows.length
    const sound = rows.filter((r) => !isOpen(r.v)).map((r) => r.v - r.spur).sort((a, b) => a - b)
    if (!sound.length) {
      if (rows.length > 1) return { kind: 'open', apart: true, text: `${what} reads open circuit at every socket: see that the ends of the ring are joined across at the board.`, cableIds: [], pointIds: [] }
      if (!rows.length) continue
    }
    // the middle one of them; one on its own has only the length to go by
    const rest = sound.length > 1 || rows.length > 1 ? sound[(sound.length - 1) >> 1] : res.loose ? undefined : cross
    for (const r of rows) {
      if (!isOpen(r.v) && (rest === undefined || !high(r.v, rest + r.spur))) continue
      if (!worst || (isOpen(r.v) ? !isOpen(worst.v) : !isOpen(worst.v) && r.v > worst.v)) worst = { id: r.id, what, v: r.v, rest: (rest ?? 0) + r.spur }
    }
  }
  if (worst) {
    const ref = { t: 'p', id: worst.id } as const
    const i = g.index.get(nodeKey(ref))
    const open = isOpen(worst.v)
    const text = open
      ? `${worst.what} reads open circuit at ${nodeName(p, ref)}, with the ends of the ring joined across: a conductor is out of its terminal there, or it is not on the ring.`
      : `${worst.what} reads ${worst.v.toFixed(2)} Ω at ${nodeName(p, ref)}, where about ${worst.rest.toFixed(2)} Ω is what the rest of the ring gives: a loose connection there, or a spur that is not drawn.`
    return { kind: open ? 'open' : 'high', apart: true, text, cableIds: g.edges.filter((e) => e.a === i || e.b === i).map((e) => e.cable.id), pointIds: [worst.id] }
  }
  return read ? { kind: 'ok', text: read === 1 ? 'The one ring reading recorded is about what it should be.' : `The ${read} readings round the ring agree with each other.`, cableIds: [], pointIds: [] } : undefined
}

/**
 * Compare measured R1+R2 values recorded at points against the model and
 * point at the stretch of cable where the readings first depart from it.
 * On a ring with nothing wrong there, what was read with its ends joined
 * across is gone through too.
 */
export const locateFault = oncePer((p: Project, res: CircuitResult): FaultFinding => {
  const exp = pointExpectations(p, res)
  const f = alongRuns(p, res, exp)
  const odd = res.circuit.kind === 'ring' && f.kind !== 'open' && f.kind !== 'high' ? oddSocket(p, res, exp) : undefined
  return odd && (odd.kind !== 'ok' || f.kind === 'nodata') ? odd : f
})

function alongRuns(p: Project, res: CircuitResult, exp: Map<string, PointExpectation>): FaultFinding {
  const g = res.graph
  /** The cables a reading goes through, nearest the board first. */
  const rows: Reading[] = []
  let tree: ReturnType<typeof pathsFrom> | undefined
  for (const pt of pointsOf(p, res.circuit.id)) {
    // an expected figure carried over says nothing about the wiring
    if (pt.test.r1r2 === undefined || pt.test.expected?.includes('r1r2')) continue
    const i = g.index.get(`p:${pt.id}`)
    const e = exp.get(`p:${pt.id}`)
    if (i === undefined || !e || !e.connected) continue
    tree ??= pathsFrom(g, g.board)
    // a lamp is read by way of its switch, so the drop to it is on the way too
    rows.push({ node: i, exp: e.r1r2, meas: pt.test.r1r2, route: res.lamps?.get(i)?.cables ?? pathEdges(g, tree, i).map((x) => g.edges[x].cable) })
  }
  if (rows.length === 0) return { kind: 'nodata', text: 'Record R1+R2 readings at points on this circuit to locate a fault.', cableIds: [], pointIds: [] }
  // where nothing was drawn to scale there is no telling high from low: only a break shows
  const bad = (r: Reading) => isOpen(r.meas) || (!res.loose && high(r.meas, r.exp))
  const under = res.loose ? [] : rows.filter((r) => low(r.meas, r.exp))
  const badRows = rows.filter(bad)
  if (badRows.length === 0) {
    if (under.length) {
      const ids = under.map((r) => g.refs[r.node].id)
      return {
        kind: 'low',
        text: `${under.length === 1 ? 'One reading is' : `${under.length} readings are`} lower than the drawn route gives — check for an interconnection, or a shorter route than was drawn.`,
        cableIds: [],
        pointIds: ids,
      }
    }
    if (res.loose) return { kind: 'ok', text: 'No breaks found. This drawing is not to scale, so the readings are not compared with its lengths.', cableIds: [], pointIds: [] }
    return { kind: 'ok', text: rows.length === 1 ? 'The one reading recorded agrees with the cable lengths.' : `All ${rows.length} readings recorded agree with the cable lengths.`, cableIds: [], pointIds: [] }
  }
  const ringed = res.ring ? ringFault(p, res, rows, badRows) : undefined
  if (ringed) return ringed
  // Edges proven good: every edge on the route to a good reading.
  const good = new Set<Cable>()
  for (const r of rows) if (!bad(r)) for (const e of r.route) good.add(e)
  // Suspect edges: on the route to a bad reading and not proven good.
  const count = new Map<Cable, number>()
  for (const r of badRows) for (const e of r.route) if (!good.has(e)) count.set(e, (count.get(e) ?? 0) + 1)
  const max = Math.max(0, ...count.values())
  let suspects = [...count.entries()].filter(([, n]) => n === max).map(([e]) => e)
  if (suspects.length === 0) suspects = badRows[0].route.slice(-1)
  // Narrow to the suspect edge(s) nearest the board along the first bad route.
  const first = badRows.sort((a, b) => a.exp - b.exp)[0]
  const ordered = first.route.filter((e) => suspects.includes(e))
  const pick = ordered.length ? ordered : suspects
  const open = badRows.some((r) => isOpen(r.meas))
  const cableIds = pick.map((k) => k.id)
  const pointIds = Array.from(new Set(pick.flatMap((k) => [k.a, k.b]).filter((r) => r.t === 'p').map((r) => r.id)))
  const worst = badRows.reduce((m, r) => (r.meas - r.exp > m.meas - m.exp ? r : m), badRows[0])
  const extra = !isOpen(worst.meas) ? ` Excess resistance about ${(worst.meas - worst.exp).toFixed(2)} Ω.` : ''
  return {
    kind: open ? 'open' : 'high',
    text: open
      ? `Open circuit: readings are good up to the highlighted section. Check terminations at each end of ${pick.length > 1 ? 'these cables' : 'this cable'}.`
      : `High resistance: readings are higher than expected beyond the highlighted section — suspect a loose or corroded termination.${extra}`,
    cableIds,
    pointIds,
  }
}

export type { RingCheck }

/** Interpret ring end-to-end readings (r1, rn, r2). */
export function checkRing(res: CircuitResult): RingCheck[] {
  const t = res.circuit.test
  const out = ringChecks(t, res.circuit.csa, res.circuit.cpc)
  if (t.r1 === undefined || !out.length || out.some((x) => x.level === 'fail')) return out
  if (res.ring && !res.loose) {
    const d = t.r1 - res.ring.r1
    if (Math.abs(d) > Math.max(0.05, res.ring.r1 * 0.25)) out.push({ code: 'ring-length', level: 'warn', text: `Measured r1 is ${d > 0 ? 'higher' : 'lower'} than for the ring as drawn (${res.ring.r1.toFixed(2)} Ω for ${res.ring.loop.toFixed(0)} m) — it may not run the way it is drawn.` })
  }
  return out
}

/** Smallest standard size that satisfies capacity, voltage drop and Zs, with the earth it was checked with. */
export function suggestSize(p: Project, c: Circuit): { csa: number; cpc: number } | undefined {
  for (const csa of CABLE_TYPE[c.cable].sizes) {
    const usual = usualCpc(c.cable, csa)
    // the size it is now is tried with the earth it has now first
    for (const cpc of csa === c.csa && c.cpc !== usual ? [c.cpc, usual] : [usual]) {
      if (!calcCircuit(p, { ...c, csa, cpc }).issues.some((i) => i.level === 'fail')) return { csa, cpc }
    }
  }
  return undefined
}

const PHASES = ['L1', 'L2', 'L3'] as const
type Phase = (typeof PHASES)[number]

/** A car charger with load management: what it draws now, of what it can, and on which phases. */
interface Charger {
  amps: number
  full: number
  on: readonly Phase[]
}

export interface Demand {
  /** Amperes with everything on, and after diversity: on a three-phase board, on its busiest phase. */
  connected: number
  diversified: number
  perPhase: Record<Phase, number>
  /** Chargers on this board, or on one it feeds, that turn themselves down, and how far they have to. */
  managed: Charger[]
  /** There is a charger among them that does not. */
  plainEv: boolean
}

/** Simple after-diversity demand estimate for a board, amperes per phase. */
export function boardDemand(p: Project, boardId: ID): Demand {
  return demandOf(p, jobOf(p), boardId)
}

/** What each circuit of a board adds to it, amperes: with all of it on, and as it is used, before the sockets take their share. */
export function boardLoads(p: Project, boardId: ID): { c: Circuit; all: number; used: number }[] {
  const j = jobOf(p)
  return (j.onBoard.get(boardId) ?? NONE).map((c) => {
    const { all, used } = loadOf(p, j, c, [boardId])
    return { c, all, used }
  })
}

/** What the chargers with load management are down to when everything else is on, of what they can draw. Undefined: there are none, or they need not turn down. */
export function turnedDown(d: Demand): { to: number; of: number; count: number } | undefined {
  const to = d.managed.reduce((s, x) => s + x.amps, 0)
  const of = d.managed.reduce((s, x) => s + x.full, 0)
  return of - to > 0.5 ? { to, of, count: d.managed.length } : undefined
}

function demandOf(p: Project, j: Job, boardId: ID, trail: ID[] = []): Demand {
  const known = j.demand.get(boardId)
  if (known) return known
  const out: Demand = { connected: 0, diversified: 0, perPhase: { L1: 0, L2: 0, L3: 0 }, managed: [], plainEv: false }
  // fed from itself: what it feeds of itself is not counted again
  if (trail.includes(boardId)) return out
  const three = j.boards.get(boardId)?.phases === 3
  const list = (j.onBoard.get(boardId) ?? NONE).map((c) => ({ c, ...loadOf(p, j, c, [...trail, boardId]) }))
  const sockets = (c: Circuit) => forSockets(c, j.points.get(c.id) ?? NONE)
  // of the socket circuits the largest counts in full and the rest for their share, phase by phase
  const largest = new Map<string, Circuit>()
  for (const x of [...list].sort((a, b) => b.used - a.used)) {
    if (!sockets(x.c)) continue
    const on = three ? x.c.phase : ''
    if (!largest.has(on)) largest.set(on, x.c)
  }
  const top = new Set(largest.values())
  const full = { L1: 0, L2: 0, L3: 0 }
  let connected = 0
  let diversified = 0
  for (const { c, ib, all, used, managed, plainEv } of list) {
    const d = sockets(c) && !top.has(c) ? used * shareOf('sockets', 1) : used
    connected += all
    // chargers that turn themselves down come last, below
    const later = managed.map((x) => ({ ...x, amps: ib > 0 ? (x.amps * d) / ib : 0 }))
    out.managed.push(...later)
    out.plainEv ||= plainEv
    diversified += later.reduce((t, x) => t - x.amps, d)
    for (const k of PHASES)
      if (c.phase === '3P' || c.phase === k) {
        out.perPhase[k] += later.reduce((t, x) => t - (x.on.includes(k) ? x.amps : 0), d)
        full[k] += all
      }
  }
  if (out.managed.length) {
    // up to what is left of the supply once everything else is on, and no further
    const limit = incomingRating(p, boardId) ?? Infinity
    const add = (sofar: number, amps: number) => (sofar + amps > limit - 1e-6 && sofar <= limit ? limit : sofar + amps)
    out.managed = out.managed.map((x) => {
      const sofar = three ? Math.max(...x.on.map((k) => out.perPhase[k])) : diversified
      const amps = Math.min(x.amps, Math.max(0, limit - sofar))
      diversified = add(diversified, amps)
      for (const k of x.on) out.perPhase[k] = add(out.perPhase[k], amps)
      return { ...x, amps }
    })
  }
  out.connected = three ? Math.max(full.L1, full.L2, full.L3) : connected
  out.diversified = three ? Math.max(out.perPhase.L1, out.perPhase.L2, out.perPhase.L3) : diversified
  if (!trail.length) j.demand.set(boardId, out)
  return out
}
