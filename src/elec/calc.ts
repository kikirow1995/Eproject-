// Circuit design checks and expected test values.

import { roomForItem } from '../geom/geom'
import { pointKind } from '../model/catalog'
import type { Board, Circuit, ID, NodeRef, Project } from '../model/types'
import {
  CABLE_TYPE,
  CF_BS3036,
  CMIN,
  MEASURED_ZS_FACTOR,
  R20,
  VD_LIMIT,
  adiabaticCsa,
  factorCa,
  factorCg,
  factorCi,
  maxZs,
  maxZsRcd,
  mvPerAm,
  table547,
  tabulatedIt,
  tempFactor,
} from './bs7671'
import { cableSize, ownSize } from './cables'
import { buildGraph, effectiveLength, ringInfo, shortestPath, weighted, type CircuitGraph } from './network'
import { findLevel, nodeKey } from './routes'

export interface Issue {
  level: 'fail' | 'warn' | 'info'
  text: string
  reg?: string
}

export interface CircuitResult {
  circuit: Circuit
  board?: Board
  graph: CircuitGraph
  phases: 1 | 3
  In: number
  Ib: number
  It?: number
  Ca: number
  Cg: number
  Ci: number
  Cf: number
  Iz?: number
  /** Total installed cable, metres. */
  totalLength: number
  /** Electrical length to the most onerous point, metres. */
  designLength: number
  lengthSource: 'model' | 'manual' | 'none'
  mv?: number
  vd?: number
  vdPct?: number
  vdLimit: number
  /** Conductor resistances at 20 °C, mΩ/m. */
  r1m: number
  r2m: number
  /** R1+R2 at the furthest point at 20 °C — what a continuity test should read. */
  r1r2: number
  zdb: number
  zdbSource: 'measured' | 'calculated' | 'origin'
  /** Zs at conductor operating temperature (design value). */
  zsDesign: number
  /** Zs expected from a loop test at ambient temperature. */
  zsExpected: number
  time: 0.4 | 5
  zsMax?: number
  zsMaxMeasured?: number
  zsByRcd: boolean
  ring?: { loop: number; r1: number; rn: number; r2: number; crossLN: number; crossLE: number }
  cpcMin?: number
  issues: Issue[]
  status: 'pass' | 'warn' | 'fail'
}

const isSocket = (kind: string) => kind.startsWith('socket') || kind === 'commando'

/** Loop impedance at a board: measured, or derived from the circuit feeding it. */
export function boardZdb(p: Project, board: Board | undefined, seen = new Set<ID>()): { z: number; source: 'measured' | 'calculated' | 'origin' } {
  if (!board) return { z: p.supply.ze, source: 'origin' }
  if (board.zdb !== undefined && board.zdb > 0) return { z: board.zdb, source: 'measured' }
  if (board.fedBy === 'origin' || seen.has(board.id)) return { z: p.supply.ze, source: 'origin' }
  const feeder = p.circuits.find((c) => c.id === board.fedBy)
  if (!feeder) return { z: p.supply.ze, source: 'origin' }
  seen.add(board.id)
  const up = boardZdb(p, p.boards.find((b) => b.id === feeder.boardId), seen)
  const g = buildGraph(p, feeder.id)
  const target = g.index.get(nodeKey({ t: 'b', id: board.id }))
  let L = feeder.lengthOverride ?? 0
  let LE = L
  if (target !== undefined && g.board >= 0) {
    const e = effectiveLength(weighted(g, 'line'), g.board, target)
    if (isFinite(e)) {
      L = e
      LE = g.mixed ? effectiveLength(weighted(g, 'earth'), g.board, target) : e
    }
  }
  return { z: up.z + (L * (R20[feeder.csa] ?? 0) + LE * (R20[feeder.cpc] ?? 0)) / 1000, source: 'calculated' }
}

/** Default design current where none is entered. */
export function designCurrent(p: Project, c: Circuit): number {
  if (c.ib !== undefined && c.ib > 0) return c.ib
  // Ring finals: 20 A at the far point with the balance evenly distributed
  // (IET On-Site Guide convention), i.e. 26 A equivalent for a 32 A device.
  if (c.kind === 'ring' && c.ocpd.rating > 20) return 20 + (c.ocpd.rating - 20) / 2
  // A sub-main carries the after-diversity demand of the board it feeds.
  const fed = p.boards.find((b) => b.fedBy === c.id)
  if (fed && p.circuits.some((x) => x.boardId === fed.id)) return Math.min(c.ocpd.rating * 2, Math.max(1, Math.round(boardDemand(p, fed.id).diversified)))
  return c.ocpd.rating
}

/** Rating of whatever protects the supply into a board: the feeder device, or the supply fuse at the origin. */
export function incomingRating(p: Project, boardId: ID): number | undefined {
  const b = p.boards.find((x) => x.id === boardId)
  if (!b) return undefined
  const feeder = p.circuits.find((c) => c.id === b.fedBy)
  if (feeder) return Math.min(feeder.ocpd.rating, b.mainRating || Infinity)
  return Math.min(p.supply.fuseRating || Infinity, b.mainRating || Infinity)
}

export function connectedLoadW(p: Project, c: Circuit): number {
  let w = 0
  for (const pt of p.points) if (pt.circuitId === c.id) w += pointKind(pt.kind).watts
  return w
}

export function calcCircuit(p: Project, c: Circuit): CircuitResult {
  const board = p.boards.find((b) => b.id === c.boardId)
  const cable = CABLE_TYPE[c.cable]
  const phases: 1 | 3 = c.phase === '3P' ? 3 : 1
  const issues: Issue[] = []
  const g = buildGraph(p, c.id, c)
  const In = c.ocpd.rating
  const Ib = designCurrent(p, c)
  const buried = c.method === 'D1' || c.method === 'D2'

  // ── Current-carrying capacity ──
  const It = tabulatedIt(c.cable, c.method, c.csa, phases)
  const Ca = factorCa(cable.temp, c.ambient, buried)
  const Cg = factorCg(c.method, c.grouped)
  const Ci = factorCi(c.insulationMm)
  const Cf = c.ocpd.type === 'BS3036' ? CF_BS3036 : 1
  const Iz = It === undefined ? undefined : It * Ca * Cg * Ci * Cf
  if (It === undefined) {
    issues.push({
      level: 'fail',
      text: `${cable.short} ${c.csa} mm² has no tabulated rating for Reference Method ${c.method}. Choose a method that applies to this cable.`,
      reg: `Table ${cable.table}`,
    })
  } else if (Iz !== undefined) {
    if (c.kind === 'ring') {
      if (Iz < 20) issues.push({ level: 'fail', text: `Ring final cable capacity Iz ${Iz.toFixed(1)} A is below the 20 A minimum.`, reg: '433.1.204' })
      if (In > 32) issues.push({ level: 'fail', text: 'A ring final circuit must be protected by a 30 A or 32 A device.', reg: '433.1.204' })
    } else if (Iz < In) {
      issues.push({ level: 'fail', text: `Cable capacity Iz ${Iz.toFixed(1)} A is less than the device rating In ${In} A.`, reg: '433.1.1' })
    }
    // any cable that is not the circuit's own size
    const least = new Map<string, number>()
    for (const e of g.edges) {
      if (!e.cable.spec || !ownSize(c, e.cable)) continue
      const z = cableSize(c, e.cable)
      const t = CABLE_TYPE[z.type]
      const it = tabulatedIt(z.type, t.methods.includes(c.method) ? c.method : t.methods[0], z.csa, phases)
      if (it === undefined) continue
      const iz = it * factorCa(t.temp, c.ambient, buried) * Cg * Ci * Cf
      if (iz < (c.kind === 'ring' ? 20 : In)) least.set(`${t.short} ${z.csa} mm²`, iz)
    }
    for (const [what, iz] of least) issues.push({ level: 'warn', text: `The ${what} cable on this circuit carries ${iz.toFixed(1)} A, less than the ${c.kind === 'ring' ? '20 A a ring needs' : `device rating of ${In} A`}.`, reg: '433.1.1' })
    if (Ib > In) issues.push({ level: 'fail', text: `Design current Ib ${Ib.toFixed(1)} A exceeds the device rating In ${In} A.`, reg: '433.1.1' })
  }

  // ── Lengths ──
  const ring = c.kind === 'ring' ? ringInfo(g) : null
  let designLength = 0
  // the same length as it counts for volt drop, and R1+R2 at the furthest point in terms of it
  let dropLength = 0
  let far: number | undefined
  let lengthSource: CircuitResult['lengthSource'] = 'none'
  let totalLength = g.total
  if (c.lengthOverride !== undefined && c.lengthOverride > 0) {
    lengthSource = 'manual'
    totalLength = c.lengthOverride
    designLength = c.kind === 'ring' ? c.lengthOverride / 4 : c.lengthOverride
  } else if (g.edges.length > 0 && g.board >= 0) {
    lengthSource = 'model'
    const by = g.mixed ? { drop: weighted(g, 'drop'), line: weighted(g, 'line'), earth: weighted(g, 'earth') } : undefined
    for (let i = 0; i < g.keys.length; i++) {
      if (i === g.board) continue
      const e = effectiveLength(g, g.board, i)
      if (isFinite(e) && e > designLength) designLength = e
      if (by && isFinite(e)) {
        dropLength = Math.max(dropLength, effectiveLength(by.drop, g.board, i))
        far = Math.max(far ?? 0, (effectiveLength(by.line, g.board, i) * (R20[c.csa] ?? 0) + effectiveLength(by.earth, g.board, i) * (R20[c.cpc] ?? 0)) / 1000)
      }
    }
  }
  if (far === undefined) dropLength = designLength
  if (lengthSource === 'none') {
    issues.push({ level: 'info', text: 'No cable route modelled yet — place points on this circuit or enter a length to check voltage drop and Zs.' })
  }
  if (c.kind === 'ring' && lengthSource === 'model' && !ring) {
    issues.push({ level: 'warn', text: 'Ring is not closed: the last point is not connected back to the board.' })
  }
  const unconnected = p.points.filter((pt) => pt.circuitId === c.id && !g.adj[g.index.get(`p:${pt.id}`) ?? -1]?.length)
  if (unconnected.length && g.edges.length) {
    issues.push({ level: 'warn', text: `${unconnected.length} point(s) on this circuit have no cable connected.` })
  }

  // ── Voltage drop ──
  const mv = mvPerAm(c.cable, c.csa, phases)
  const vdLimit = c.maxVd ?? (c.kind === 'lighting' ? VD_LIMIT.lighting : VD_LIMIT.other)
  let vd: number | undefined
  let vdPct: number | undefined
  if (mv !== undefined && designLength > 0) {
    vd = (mv * Ib * dropLength) / 1000
    vdPct = (vd / (phases === 3 ? p.supply.u0 * Math.sqrt(3) : p.supply.u0)) * 100
    if (vdPct > vdLimit) {
      issues.push({ level: 'fail', text: `Voltage drop ${vdPct.toFixed(2)} % (${vd.toFixed(2)} V) exceeds the ${vdLimit} % limit.`, reg: '525 / Appendix 4' })
    }
  }

  // ── Loop impedance ──
  const r1m = R20[c.csa] ?? 0
  const r2m = R20[c.cpc] ?? 0
  const r1r2 = far ?? (designLength * (r1m + r2m)) / 1000
  const zb = boardZdb(p, board)
  const zsExpected = zb.z + r1r2
  const zsDesign = zb.z + r1r2 * tempFactor(cable.temp)
  const tt = p.supply.earthing === 'TT'
  const socketCircuit = c.kind === 'ring' || c.kind === 'radial' || p.points.some((pt) => pt.circuitId === c.id && isSocket(pt.kind))
  const time: 0.4 | 5 = c.kind === 'distribution' || In > 63 || (In > 32 && !socketCircuit) ? 5 : 0.4
  let zsMax = maxZs(c.ocpd, time, p.supply.u0)
  let zsByRcd = false
  if (tt) {
    if (c.rcd) {
      zsMax = maxZsRcd(c.rcdIdn)
      zsByRcd = true
    } else {
      issues.push({ level: 'warn', text: 'TT system: fault protection is normally provided by an RCD. Confirm disconnection can be achieved by the overcurrent device.', reg: '411.5.2' })
    }
  }
  if (zsMax === undefined) {
    issues.push({ level: 'info', text: 'Maximum Zs for this device comes from the manufacturer’s data — enter it against the test results.' })
  } else if (lengthSource !== 'none' && zsDesign > zsMax) {
    if (c.rcd && !zsByRcd) {
      zsByRcd = true
      const rz = maxZsRcd(c.rcdIdn)
      issues.push({
        level: zsDesign > rz ? 'fail' : 'warn',
        text: `Zs ${zsDesign.toFixed(2)} Ω exceeds the ${zsMax.toFixed(2)} Ω limit for the overcurrent device; disconnection relies on the RCD (max ${rz} Ω).`,
        reg: '411.4.204',
      })
    } else {
      issues.push({ level: 'fail', text: `Zs ${zsDesign.toFixed(2)} Ω exceeds the maximum ${zsMax.toFixed(2)} Ω for ${time} s disconnection.`, reg: '411.4.4' })
    }
  }
  const zsMaxMeasured = zsMax === undefined ? undefined : zsByRcd ? zsMax : zsMax * MEASURED_ZS_FACTOR

  // ── Protective conductor ──
  let cpcMin: number | undefined
  if (c.cpc < table547(c.csa)) {
    if (c.ocpd.type === 'MCB' || c.ocpd.type === 'RCBO') {
      issues.push({
        level: 'info',
        text: `Reduced cpc (${c.cpc} mm²): confirm k²S² is not less than the device’s let-through energy.`,
        reg: '543.1.3',
      })
    } else if (zsMax !== undefined && !zsByRcd) {
      const ia = (p.supply.u0 * CMIN) / zsMax
      cpcMin = adiabaticCsa(ia, time, cable.k)
      if (c.cpc < cpcMin) {
        issues.push({ level: 'warn', text: `cpc ${c.cpc} mm² is below the ${cpcMin.toFixed(1)} mm² adiabatic minimum at ${Math.round(ia)} A for ${time} s.`, reg: '543.1.3' })
      }
    }
  }

  // ── Additional protection ──
  const pts = p.points.filter((pt) => pt.circuitId === c.id)
  if (!c.rcd || c.rcdIdn > 30) {
    if (pts.some((pt) => isSocket(pt.kind)) && In <= 32) {
      issues.push({ level: 'warn', text: 'Socket-outlets rated up to 32 A need additional protection by a 30 mA RCD.', reg: '411.3.3' })
    }
    if (c.kind === 'lighting' && p.premises === 'domestic') {
      issues.push({ level: 'warn', text: 'Lighting circuits in domestic premises need additional protection by a 30 mA RCD.', reg: '411.3.4' })
    }
    const inBath = pts.some((pt) => {
      const loc = findLevel(p, pt.buildingId, pt.levelId)
      const room = roomForItem(loc?.l, pt)
      return room?.type === 'bathroom'
    })
    if (inBath) issues.push({ level: 'warn', text: 'Circuits serving a location containing a bath or shower need 30 mA RCD protection.', reg: '701.411.3.3' })
  }
  if (c.kind === 'ev' && c.rcd && c.rcdType === 'AC') {
    issues.push({ level: 'warn', text: 'EV charging needs a Type A RCD with DC fault protection, or a Type B RCD.', reg: '722.531.3.101' })
  }
  if (c.rcd && c.rcdType === 'AC') {
    issues.push({ level: 'info', text: 'Type AC RCDs suit only loads with no DC components; Type A is the usual minimum.', reg: '531.3.3' })
  }

  // ── Ring expected values ──
  let ringOut: CircuitResult['ring']
  if (c.kind === 'ring') {
    const loop = ring ? ring.loop : c.lengthOverride ?? 0
    if (loop > 0) {
      const mixed = ring && g.mixed
      const r1 = ((mixed ? ringInfo(weighted(g, 'line'))!.loop : loop) * r1m) / 1000
      const r2 = ((mixed ? ringInfo(weighted(g, 'earth'))!.loop : loop) * r2m) / 1000
      ringOut = { loop, r1, rn: r1, r2, crossLN: (r1 + r1) / 4, crossLE: (r1 + r2) / 4 }
    }
  }

  const status: CircuitResult['status'] = issues.some((i) => i.level === 'fail') ? 'fail' : issues.some((i) => i.level === 'warn') ? 'warn' : 'pass'
  return {
    circuit: c,
    board,
    graph: g,
    phases,
    In,
    Ib,
    It,
    Ca,
    Cg,
    Ci,
    Cf,
    Iz,
    totalLength,
    designLength,
    lengthSource,
    mv,
    vd,
    vdPct,
    vdLimit,
    r1m,
    r2m,
    r1r2,
    zdb: zb.z,
    zdbSource: zb.source,
    zsDesign,
    zsExpected,
    time,
    zsMax,
    zsMaxMeasured,
    zsByRcd,
    ring: ringOut,
    cpcMin,
    issues,
    status,
  }
}

let memoProject: Project | null = null
let memo = new Map<ID, CircuitResult>()

/** Results for every circuit, cached against the (immutable) project object. */
export function calcAll(p: Project): Map<ID, CircuitResult> {
  if (memoProject === p) return memo
  const m = new Map<ID, CircuitResult>()
  for (const c of p.circuits) m.set(c.id, calcCircuit(p, c))
  memoProject = p
  memo = m
  return m
}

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
  /** Ring cross-connected readings expected at this point, Ω. */
  ringLN?: number
  ringLE?: number
  onSpur?: boolean
  connected: boolean
}

/** Expected readings at every node of a circuit (20 °C). */
export function pointExpectations(p: Project, res: CircuitResult): Map<string, PointExpectation> {
  const g = res.graph
  const gl = weighted(g, 'line')
  const ge = weighted(g, 'earth')
  const out = new Map<string, PointExpectation>()
  const ring = res.circuit.kind === 'ring' ? ringInfo(g) : null
  const ringL = ring && g.mixed ? ringInfo(gl) : ring
  const ringE = ring && g.mixed ? ringInfo(ge) : ring
  for (let i = 0; i < g.keys.length; i++) {
    if (i === g.board) continue
    const eff = g.board >= 0 ? effectiveLength(g, g.board, i) : Infinity
    const sp = g.board >= 0 ? shortestPath(g, g.board, i) : null
    const connected = isFinite(eff)
    const r1 = connected ? ((g.mixed ? effectiveLength(gl, g.board, i) : eff) * res.r1m) / 1000 : Infinity
    const r2 = connected ? ((g.mixed ? effectiveLength(ge, g.board, i) : eff) * res.r2m) / 1000 : Infinity
    const ex: PointExpectation = {
      ref: g.refs[i],
      routeLength: sp?.length ?? Infinity,
      effLength: eff,
      r1,
      r2,
      r1r2: r1 + r2,
      zs: res.zdb + r1 + r2,
      connected,
    }
    if (ring && res.ring) {
      const s = ring.spur[i]
      if (isFinite(s)) {
        ex.onSpur = s > 0.001
        const sl = ringL!.spur[i]
        const se = ringE!.spur[i]
        ex.ringLN = res.ring.crossLN + (sl * (res.r1m + res.r1m)) / 1000
        ex.ringLE = res.ring.crossLE + (sl * res.r1m + se * res.r2m) / 1000
      }
    }
    out.set(g.keys[i], ex)
  }
  return out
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
  const sp = shortestPath(g, ia, ib)
  const line = ((g.mixed ? effectiveLength(weighted(g, 'line'), ia, ib) : eff) * res.r1m) / 1000
  const cpc = ((g.mixed ? effectiveLength(weighted(g, 'earth'), ia, ib) : eff) * res.r2m) / 1000
  return {
    connected: true,
    routeLength: sp?.length ?? eff,
    effLength: eff,
    line,
    neutral: line,
    cpc,
    loopLE: line + cpc,
    loopLN: line * 2,
    edges: sp?.edges ?? [],
  }
}

export interface FaultFinding {
  kind: 'ok' | 'open' | 'high' | 'low' | 'nodata'
  text: string
  /** Cable ids the fault most likely lies in. */
  cableIds: ID[]
  /** Point ids either side of the suspected fault. */
  pointIds: ID[]
}

/**
 * Compare measured R1+R2 values recorded at points against the model and
 * point at the stretch of cable where the readings first depart from it.
 */
export function locateFault(p: Project, res: CircuitResult, tolerance = 0.25): FaultFinding {
  const g = res.graph
  const exp = pointExpectations(p, res)
  const rows: { node: number; exp: number; meas: number; route: number[] }[] = []
  for (const pt of p.points) {
    if (pt.circuitId !== res.circuit.id || pt.test.r1r2 === undefined) continue
    const i = g.index.get(`p:${pt.id}`)
    const e = exp.get(`p:${pt.id}`)
    if (i === undefined || !e || !e.connected) continue
    const sp = shortestPath(g, g.board, i)
    rows.push({ node: i, exp: e.r1r2, meas: pt.test.r1r2, route: sp?.edges ?? [] })
  }
  if (rows.length === 0) return { kind: 'nodata', text: 'Record R1+R2 readings at points on this circuit to locate a fault.', cableIds: [], pointIds: [] }
  const bad = (r: (typeof rows)[number]) => !isFinite(r.meas) || r.meas > 1999 || r.meas - r.exp > Math.max(0.05, r.exp * tolerance)
  const low = rows.filter((r) => isFinite(r.meas) && r.exp - r.meas > Math.max(0.05, r.exp * tolerance))
  const badRows = rows.filter(bad)
  if (badRows.length === 0) {
    if (low.length) {
      const ids = low.map((r) => g.refs[r.node].id)
      return {
        kind: 'low',
        text: `${low.length} reading(s) are lower than the modelled route predicts — check for an interconnection or a shorter route than modelled.`,
        cableIds: [],
        pointIds: ids,
      }
    }
    return { kind: 'ok', text: `All ${rows.length} recorded reading(s) agree with the modelled circuit.`, cableIds: [], pointIds: [] }
  }
  // Edges proven good: every edge on the route to a good reading.
  const good = new Set<number>()
  for (const r of rows) if (!bad(r)) for (const e of r.route) good.add(e)
  // Suspect edges: on the route to a bad reading and not proven good.
  const count = new Map<number, number>()
  for (const r of badRows) for (const e of r.route) if (!good.has(e)) count.set(e, (count.get(e) ?? 0) + 1)
  // With rings a single break does not show as open circuit, so fall back to
  // all unproven edges on the shortest bad route.
  const max = Math.max(0, ...count.values())
  let suspects = [...count.entries()].filter(([, n]) => n === max).map(([e]) => e)
  if (suspects.length === 0) suspects = badRows[0].route.slice(-1)
  // Narrow to the suspect edge(s) nearest the board along the first bad route.
  const first = badRows.sort((a, b) => a.exp - b.exp)[0]
  const ordered = first.route.filter((e) => suspects.includes(e))
  const pick = ordered.length ? ordered : suspects
  const open = badRows.some((r) => !isFinite(r.meas) || r.meas > 1999)
  const cableIds = pick.map((e) => g.edges[e].cable.id)
  const pointIds = Array.from(new Set(pick.flatMap((e) => [g.refs[g.edges[e].a], g.refs[g.edges[e].b]]).filter((r) => r.t === 'p').map((r) => r.id)))
  const worst = badRows.reduce((m, r) => (r.meas - r.exp > m.meas - m.exp ? r : m), badRows[0])
  const extra = isFinite(worst.meas) ? ` Excess resistance about ${(worst.meas - worst.exp).toFixed(2)} Ω.` : ''
  return {
    kind: open ? 'open' : 'high',
    text: open
      ? `Open circuit: readings are good up to the highlighted section. Check terminations at each end of ${pick.length > 1 ? 'these cables' : 'this cable'}.`
      : `High resistance: readings rise above the model beyond the highlighted section — suspect a loose or corroded termination.${extra}`,
    cableIds,
    pointIds,
  }
}

export interface RingCheck {
  level: 'pass' | 'warn' | 'fail'
  text: string
}

/** Interpret ring end-to-end readings (r1, rn, r2). */
export function checkRing(res: CircuitResult): RingCheck[] {
  const t = res.circuit.test
  const out: RingCheck[] = []
  if (t.r1 === undefined || t.rn === undefined) return out
  if (!isFinite(t.r1) || t.r1 > 1999) out.push({ level: 'fail', text: 'Line conductor ring is open circuit.' })
  if (!isFinite(t.rn) || t.rn > 1999) out.push({ level: 'fail', text: 'Neutral conductor ring is open circuit.' })
  if (t.r2 !== undefined && (!isFinite(t.r2) || t.r2 > 1999)) out.push({ level: 'fail', text: 'Protective conductor ring is open circuit.' })
  if (out.length) return out
  if (Math.abs(t.r1 - t.rn) > 0.05) out.push({ level: 'warn', text: `r1 and rn differ by ${Math.abs(t.r1 - t.rn).toFixed(2)} Ω (should be within 0.05 Ω) — check for a loose connection or interconnection.` })
  else out.push({ level: 'pass', text: 'r1 and rn agree within 0.05 Ω.' })
  if (t.r2 !== undefined && res.r1m > 0) {
    const ratio = res.r2m / res.r1m
    const expR2 = t.r1 * ratio
    if (Math.abs(t.r2 - expR2) > Math.max(0.05, expR2 * 0.15)) out.push({ level: 'warn', text: `r2 ${t.r2.toFixed(2)} Ω is not ${ratio.toFixed(2)} × r1 (expected about ${expR2.toFixed(2)} Ω for ${res.circuit.csa}/${res.circuit.cpc} mm²).` })
    else out.push({ level: 'pass', text: `r2 is in proportion to r1 for ${res.circuit.csa}/${res.circuit.cpc} mm² cable (× ${ratio.toFixed(2)}).` })
    out.push({ level: 'pass', text: `Expect about ${((t.r1 + t.rn) / 4).toFixed(2)} Ω L–N and ${((t.r1 + t.r2) / 4).toFixed(2)} Ω L–cpc at every socket with the ends cross-connected.` })
  }
  if (res.ring) {
    const d = t.r1 - res.ring.r1
    if (Math.abs(d) > Math.max(0.05, res.ring.r1 * 0.25)) out.push({ level: 'warn', text: `Measured r1 is ${d > 0 ? 'higher' : 'lower'} than the modelled ring (${res.ring.r1.toFixed(2)} Ω for ${res.ring.loop.toFixed(0)} m) — the route may differ from the model.` })
  }
  return out
}

/** Smallest standard size that satisfies capacity, voltage drop and Zs. */
export function suggestCsa(p: Project, c: Circuit): number | undefined {
  const cable = CABLE_TYPE[c.cable]
  for (const csa of cable.sizes) {
    const cpc = cable.cpc ? cable.cpc[csa] ?? csa : Math.min(csa, Math.max(c.cpc, table547(csa)))
    const r = calcCircuit(p, { ...c, csa, cpc })
    if (!r.issues.some((i) => i.level === 'fail')) return csa
  }
  return undefined
}

/** Simple after-diversity demand estimate for a board, amperes per phase. */
export function boardDemand(p: Project, boardId: ID): { connected: number; diversified: number; perPhase: Record<string, number> } {
  const circuits = p.circuits.filter((c) => c.boardId === boardId)
  let connected = 0
  let diversified = 0
  const perPhase: Record<string, number> = { L1: 0, L2: 0, L3: 0 }
  let firstRing = true
  for (const c of circuits) {
    const ib = designCurrent(p, c)
    connected += ib
    let d = ib
    if (c.kind === 'lighting') d = ib * 0.66
    else if (c.kind === 'ring' || c.kind === 'radial') {
      d = firstRing ? ib : ib * 0.4
      firstRing = false
    } else if (c.kind === 'cooker') d = 10 + Math.max(0, ib - 10) * 0.3
    else if (c.kind === 'heating' || c.kind === 'immersion' || c.kind === 'shower' || c.kind === 'ev') d = ib
    else if (c.kind === 'fire') d = Math.min(ib, 1)
    diversified += d
    if (c.phase === '3P') for (const k of ['L1', 'L2', 'L3']) perPhase[k] += d
    else perPhase[c.phase] += d
  }
  return { connected, diversified, perPhase }
}
