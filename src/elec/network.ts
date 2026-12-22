// Circuit topology as a resistor network.
//
// Every cable is an edge whose resistance is proportional to its length, so
// the "effective length" between two nodes (parallel paths included) can be
// multiplied by a conductor's mΩ/m to give the expected reading between those
// two points. This handles radials, rings, spurs and any mix of them.

import type { Cable, Circuit, ID, NodeRef, Point, Project } from '../model/types'
import { R20, mvPerAm } from './bs7671'
import { cableSize, ownSize } from './cables'
import { cableLength, nodeKey } from './routes'

export interface GEdge {
  cable: Cable
  a: number
  b: number
  length: number
  /**
   * Resistance of a cable that is not the circuit's own size, against one that
   * is: of its live conductors, its earth, and its volt drop. Undefined: 1.
   */
  k?: { line: number; earth: number; drop: number }
}

export interface CircuitGraph {
  circuitId: ID
  keys: string[]
  refs: NodeRef[]
  index: Map<string, number>
  edges: GEdge[]
  adj: number[][]
  board: number
  total: number
  /** Some of the cables are a different size from the rest. */
  mixed?: boolean
}

/** `as` is the circuit to go by where it is being tried at another size; `own` its cables and points where they are already picked out. */
export function buildGraph(p: Project, circuitId: ID, as?: Circuit, own?: { cables: readonly Cable[]; points: readonly Point[]; lengthOf: (k: Cable) => number }): CircuitGraph {
  const circuit = as ?? p.circuits.find((c) => c.id === circuitId)
  const g = graphOf(
    circuitId,
    circuit?.boardId,
    own?.cables ?? p.cables.filter((c) => c.circuitId === circuitId),
    own?.lengthOf ?? ((cable) => cableLength(p, cable, circuit)),
    (own?.points ?? p.points.filter((pt) => pt.circuitId === circuitId)).map((pt) => pt.id),
  )
  if (!circuit) return g
  const phases = circuit.phase === '3P' ? 3 : 1
  for (const e of g.edges) {
    if (!e.cable.spec || !ownSize(circuit, e.cable)) continue
    const z = cableSize(circuit, e.cable)
    const over = (a: number | undefined, b: number | undefined) => (a && b ? a / b : 1)
    const line = over(R20[z.csa], R20[circuit.csa])
    const mv = mvPerAm(z.type, z.csa, phases)
    const own = mvPerAm(circuit.cable, circuit.csa, phases)
    e.k = { line, earth: over(R20[z.cpc], R20[circuit.cpc]), drop: mv && own ? mv / own : line }
    g.mixed = true
  }
  return g
}

/**
 * The same network with each length as it counts for one conductor: a leg in a
 * smaller size than the rest is as good as a longer one. Lengths taken from
 * this can be multiplied by the circuit's own mΩ/m, or mV/A/m.
 */
export function weighted(g: CircuitGraph, by: 'line' | 'earth' | 'drop'): CircuitGraph {
  if (!g.mixed) return g
  const edges = g.edges.map((e) => (e.k ? { ...e, length: e.length * e.k[by] } : e))
  return { ...g, edges, total: edges.reduce((s, e) => s + e.length, 0) }
}

/**
 * The network of one circuit from its own cables and points, already picked
 * out: `boardId` is the board it leaves from (none for a circuit that is not
 * there), `lengthOf` the installed length of a cable, `pointIds` every point on
 * the circuit, wired or not.
 */
export function graphOf(circuitId: ID, boardId: ID | undefined, mine: readonly Cable[], lengthOf: (cable: Cable) => number, pointIds: readonly ID[]): CircuitGraph {
  const keys: string[] = []
  const refs: NodeRef[] = []
  const index = new Map<string, number>()
  const node = (n: NodeRef) => {
    const k = nodeKey(n)
    let i = index.get(k)
    if (i === undefined) {
      i = keys.length
      keys.push(k)
      refs.push(n)
      index.set(k, i)
    }
    return i
  }
  let board = -1
  if (boardId !== undefined) board = node({ t: 'b', id: boardId })
  const edges: GEdge[] = []
  let total = 0
  // Strappers between two-way switches carry no fault current of their own
  // when the switch at the far end is fed another way, so they only count
  // where they are the one connection to it — never as a loop.
  const set: number[] = []
  const root = (i: number): number => {
    while (set[i] !== undefined && set[i] !== i) i = set[i]
    return i
  }
  for (const cable of [...mine.filter((c) => c.role !== 'strap'), ...mine.filter((c) => c.role === 'strap')]) {
    const a = node(cable.a)
    const b = node(cable.b)
    if (a === b) continue
    const ra = root(a)
    const rb = root(b)
    if (cable.role === 'strap' && ra === rb) continue
    set[ra] = rb
    set[rb] = rb
    const length = Math.max(0.01, lengthOf(cable))
    edges.push({ cable, a, b, length })
    total += length
  }
  for (const id of pointIds) node({ t: 'p', id })
  const adj: number[][] = keys.map(() => [])
  edges.forEach((e, i) => {
    adj[e.a].push(i)
    adj[e.b].push(i)
  })
  return { circuitId, keys, refs, index, edges, adj, board, total }
}

/** Shortest route length between two nodes (Dijkstra), with the edges used. */
export function shortestPath(g: CircuitGraph, from: number, to: number): { length: number; edges: number[]; nodes: number[] } | null {
  const n = g.keys.length
  const d = new Array<number>(n).fill(Infinity)
  const prevE = new Array<number>(n).fill(-1)
  const done = new Array<boolean>(n).fill(false)
  d[from] = 0
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i
    if (u < 0 || u === to) break
    done[u] = true
    for (const ei of g.adj[u]) {
      const e = g.edges[ei]
      const w = e.a === u ? e.b : e.a
      if (d[u] + e.length < d[w]) {
        d[w] = d[u] + e.length
        prevE[w] = ei
      }
    }
  }
  if (!isFinite(d[to])) return null
  const edges: number[] = []
  const nodes: number[] = [to]
  let cur = to
  while (cur !== from) {
    const ei = prevE[cur]
    if (ei < 0) return null
    edges.unshift(ei)
    const e = g.edges[ei]
    cur = e.a === cur ? e.b : e.a
    nodes.unshift(cur)
  }
  return { length: d[to], edges, nodes }
}

/**
 * Effective length between two nodes with every edge treated as a resistor of
 * value = length. Solves the grounded Laplacian by Gaussian elimination.
 */
export function effectiveLength(g: CircuitGraph, from: number, to: number, skipEdges?: Set<number>): number {
  if (from === to) return 0
  // Restrict to the connected component containing `from`.
  const comp = new Map<number, number>()
  const stack = [from]
  comp.set(from, 0)
  while (stack.length) {
    const u = stack.pop()!
    for (const ei of g.adj[u]) {
      if (skipEdges?.has(ei)) continue
      const e = g.edges[ei]
      const w = e.a === u ? e.b : e.a
      if (!comp.has(w)) {
        comp.set(w, comp.size)
        stack.push(w)
      }
    }
  }
  if (!comp.has(to)) return Infinity
  const n = comp.size
  const ground = comp.get(to)!
  // Build reduced system (ground node removed).
  const map = (i: number) => (i < ground ? i : i - 1)
  const m = n - 1
  const A: number[][] = Array.from({ length: m }, () => new Array<number>(m + 1).fill(0))
  g.edges.forEach((e, ei) => {
    if (skipEdges?.has(ei)) return
    const ia = comp.get(e.a)
    const ib = comp.get(e.b)
    if (ia === undefined || ib === undefined) return
    const c = 1 / e.length
    if (ia !== ground) A[map(ia)][map(ia)] += c
    if (ib !== ground) A[map(ib)][map(ib)] += c
    if (ia !== ground && ib !== ground) {
      A[map(ia)][map(ib)] -= c
      A[map(ib)][map(ia)] -= c
    }
  })
  const src = map(comp.get(from)!)
  A[src][m] = 1
  for (let col = 0; col < m; col++) {
    let piv = col
    for (let r = col + 1; r < m; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r
    if (Math.abs(A[piv][col]) < 1e-12) continue
    ;[A[col], A[piv]] = [A[piv], A[col]]
    const d = A[col][col]
    for (let c = col; c <= m; c++) A[col][c] /= d
    for (let r = 0; r < m; r++) {
      if (r === col) continue
      const f = A[r][col]
      if (f === 0) continue
      for (let c = col; c <= m; c++) A[r][c] -= f * A[col][c]
    }
  }
  return A[src][m]
}

export interface PathTree {
  /** Shortest route length to each node, metres. Infinity where no cable reaches it. */
  dist: number[]
  /** The edge each node is reached by on that route. -1 at the start, and where nothing reaches. */
  via: number[]
}

/** The shortest route from one node to every other, worked out in one pass: the routes `shortestPath` finds one at a time. */
export function pathsFrom(g: CircuitGraph, from: number): PathTree {
  const n = g.keys.length
  const d = new Array<number>(n).fill(Infinity)
  const via = new Array<number>(n).fill(-1)
  if (from < 0 || from >= n) return { dist: d, via }
  const done = new Array<boolean>(n).fill(false)
  d[from] = 0
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u])) u = i
    if (u < 0) break
    done[u] = true
    for (const ei of g.adj[u]) {
      const e = g.edges[ei]
      const w = e.a === u ? e.b : e.a
      if (d[u] + e.length < d[w]) {
        d[w] = d[u] + e.length
        via[w] = ei
      }
    }
  }
  return { dist: d, via }
}

/** The edges of the shortest route to a node, nearest the start first. Empty where nothing reaches it. */
export function pathEdges(g: CircuitGraph, t: PathTree, to: number): number[] {
  const edges: number[] = []
  if (to < 0 || !isFinite(t.dist[to] ?? Infinity)) return edges
  let cur = to
  for (let guard = g.keys.length; guard > 0 && t.via[cur] >= 0; guard--) {
    const ei = t.via[cur]
    edges.push(ei)
    const e = g.edges[ei]
    cur = e.a === cur ? e.b : e.a
  }
  return edges.reverse()
}

/**
 * Effective length from one node to every other at once — what `effectiveLength`
 * gives for each, without solving the whole network again for every point.
 *
 * A spur is simply that much further on from where it leaves, so the spurs are
 * stripped first. What is left is loops: a run of cable between two junctions
 * behaves as one resistor, so only the junctions where three or more cables
 * meet have to be solved together, and a point part-way along a run follows
 * from the two ends of it. A radial has no loops and a ring has one, with no
 * junctions to solve at all.
 */
export function lengthsFrom(g: CircuitGraph, from: number, skipEdges?: ReadonlySet<number>): number[] {
  const n = g.keys.length
  const out = new Array<number>(n).fill(Infinity)
  if (from < 0 || from >= n) return out
  const live = (ei: number) => !skipEdges?.has(ei)
  const other = (ei: number, u: number) => (g.edges[ei].a === u ? g.edges[ei].b : g.edges[ei].a)

  // everything a cable reaches from the start
  const alive = new Array<boolean>(n).fill(false)
  const deg = new Array<number>(n).fill(0)
  const nodes = [from]
  alive[from] = true
  for (let k = 0; k < nodes.length; k++) {
    const u = nodes[k]
    for (const ei of g.adj[u]) {
      if (!live(ei)) continue
      deg[u]++
      const w = other(ei, u)
      if (!alive[w]) {
        alive[w] = true
        nodes.push(w)
      }
    }
  }

  // strip the spurs, outermost first
  const hung: { node: number; on: number; len: number }[] = []
  const ends = nodes.filter((i) => i !== from && deg[i] === 1)
  while (ends.length) {
    const u = ends.pop()!
    if (!alive[u]) continue
    alive[u] = false
    for (const ei of g.adj[u]) {
      if (!live(ei)) continue
      const w = other(ei, u)
      if (!alive[w]) continue
      hung.push({ node: u, on: w, len: g.edges[ei].length })
      deg[w]--
      if (w !== from && deg[w] === 1) ends.push(w)
      break
    }
  }

  // the junctions of what is left, and the runs between them
  const junction = new Array<number>(n).fill(-2)
  junction[from] = -1
  let k = 0
  for (const i of nodes) if (alive[i] && i !== from && deg[i] >= 3) junction[i] = k++
  interface Run {
    u: number
    v: number
    length: number
    /** Points along the run, with how far each is from `u`. */
    mid: { node: number; at: number }[]
  }
  const runs: Run[] = []
  const walked = new Set<number>()
  for (const start of nodes) {
    if (!alive[start] || junction[start] === -2) continue
    for (const first of g.adj[start]) {
      if (!live(first) || walked.has(first) || !alive[other(first, start)]) continue
      const run: Run = { u: start, v: start, length: 0, mid: [] }
      let ei = first
      let cur = start
      for (;;) {
        walked.add(ei)
        run.length += g.edges[ei].length
        cur = other(ei, cur)
        if (junction[cur] !== -2) break
        run.mid.push({ node: cur, at: run.length })
        // a point along a run has just the one other cable to carry on by
        const next = g.adj[cur].find((x) => x !== ei && live(x) && !walked.has(x) && alive[other(x, cur)])
        if (next === undefined) break
        ei = next
      }
      run.v = cur
      runs.push(run)
    }
  }

  // solve the junctions together: the inverse of the network's matrix with the start held at zero
  const G: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0))
  if (k > 0) {
    const A: number[][] = Array.from({ length: k }, (_, r) => {
      const row = new Array<number>(2 * k).fill(0)
      row[k + r] = 1
      return row
    })
    for (const r of runs) {
      const ju = junction[r.u]
      const jv = junction[r.v]
      if (ju === jv) continue
      const c = 1 / r.length
      if (ju >= 0) A[ju][ju] += c
      if (jv >= 0) A[jv][jv] += c
      if (ju >= 0 && jv >= 0) {
        A[ju][jv] -= c
        A[jv][ju] -= c
      }
    }
    for (let col = 0; col < k; col++) {
      let piv = col
      for (let r = col + 1; r < k; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r
      if (Math.abs(A[piv][col]) < 1e-12) continue
      ;[A[col], A[piv]] = [A[piv], A[col]]
      const d = A[col][col]
      for (let c = col; c < 2 * k; c++) A[col][c] /= d
      for (let r = 0; r < k; r++) {
        if (r === col) continue
        const f = A[r][col]
        if (f === 0) continue
        for (let c = col; c < 2 * k; c++) A[r][c] -= f * A[col][c]
      }
    }
    for (let r = 0; r < k; r++) for (let c = 0; c < k; c++) G[r][c] = A[r][k + c]
  }
  /** Effective length from the start to a junction, and between two junctions. */
  const fromStart = (j: number) => (j < 0 ? 0 : G[j][j])
  const between = (a: number, b: number) => (a === b ? 0 : a < 0 ? G[b][b] : b < 0 ? G[a][a] : G[a][a] + G[b][b] - 2 * G[a][b])

  out[from] = 0
  for (const i of nodes) if (junction[i] >= 0) out[i] = fromStart(junction[i])
  for (const r of runs) {
    if (!r.mid.length) continue
    const ju = junction[r.u]
    const jv = junction[r.v]
    const L = r.length
    const ru = fromStart(ju)
    const rv = fromStart(jv)
    const ruv = between(ju, jv)
    for (const m of r.mid) {
      const a = m.at
      const b = L - a
      out[m.node] = (b * ru + a * rv) / L + (a * b) / L - ((a * b) / (L * L)) * ruv
    }
  }
  // and each spur back on, from where it leaves outwards
  for (let i = hung.length - 1; i >= 0; i--) out[hung[i].node] = out[hung[i].on] + hung[i].len
  return out
}

/** Edges that lie on a closed loop (i.e. are not bridges). */
export function loopEdges(g: CircuitGraph): Set<number> {
  const n = g.keys.length
  const disc = new Array<number>(n).fill(-1)
  const low = new Array<number>(n).fill(0)
  const bridges = new Set<number>()
  let time = 0
  const dfs = (u: number, parentEdge: number) => {
    disc[u] = low[u] = time++
    for (const ei of g.adj[u]) {
      if (ei === parentEdge) continue
      const e = g.edges[ei]
      const w = e.a === u ? e.b : e.a
      if (disc[w] === -1) {
        dfs(w, ei)
        low[u] = Math.min(low[u], low[w])
        if (low[w] > disc[u]) bridges.add(ei)
      } else low[u] = Math.min(low[u], disc[w])
    }
  }
  for (let i = 0; i < n; i++) if (disc[i] === -1) dfs(i, -1)
  const loops = new Set<number>()
  g.edges.forEach((_, i) => {
    if (!bridges.has(i)) loops.add(i)
  })
  return loops
}

export interface RingInfo {
  /** Total length round the ring that passes through the board. */
  loop: number
  ringNodes: Set<number>
  ringEdges: Set<number>
  /** Distance from each node to the ring along its spur (0 for ring nodes). */
  spur: number[]
}

/** Identify the ring through the board, if the circuit forms one. */
export function ringInfo(g: CircuitGraph): RingInfo | null {
  if (g.board < 0) return null
  const loops = loopEdges(g)
  if (loops.size === 0) return null
  // Keep only loop edges connected to the board through loop edges.
  const ringEdges = new Set<number>()
  const ringNodes = new Set<number>()
  const stack = [g.board]
  const seen = new Set<number>([g.board])
  while (stack.length) {
    const u = stack.pop()!
    for (const ei of g.adj[u]) {
      if (!loops.has(ei)) continue
      ringEdges.add(ei)
      const e = g.edges[ei]
      const w = e.a === u ? e.b : e.a
      if (!seen.has(w)) {
        seen.add(w)
        stack.push(w)
      }
    }
  }
  if (ringEdges.size < 2) return null
  for (const ei of ringEdges) {
    ringNodes.add(g.edges[ei].a)
    ringNodes.add(g.edges[ei].b)
  }
  let loop = 0
  for (const ei of ringEdges) loop += g.edges[ei].length
  // Spur distances: multi-source Dijkstra from ring nodes over non-ring edges.
  const n = g.keys.length
  const spur = new Array<number>(n).fill(Infinity)
  const done = new Array<boolean>(n).fill(false)
  for (const i of ringNodes) spur[i] = 0
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++) if (!done[i] && spur[i] < Infinity && (u < 0 || spur[i] < spur[u])) u = i
    if (u < 0) break
    done[u] = true
    for (const ei of g.adj[u]) {
      const e = g.edges[ei]
      const w = e.a === u ? e.b : e.a
      if (spur[u] + e.length < spur[w]) spur[w] = spur[u] + e.length
    }
  }
  return { loop, ringNodes, ringEdges, spur }
}

export interface OrderedNode {
  node: number
  /** Route length from the board along the wiring tree, metres. */
  dist: number
  parent: number
  viaEdge: number
  /** Indent level: spurs and switch drops sit one level in from the run they leave. */
  depth: number
}

/**
 * Nodes in wiring order. A spanning tree is taken from the board; at each
 * node short branches (spurs, switch drops) are listed first, indented, and
 * the main run continues at the same level.
 */
export function orderedNodes(g: CircuitGraph): { order: OrderedNode[]; closing: number[] } {
  const n = g.keys.length
  const order: OrderedNode[] = []
  if (g.board < 0) return { order, closing: [] }
  const seen = new Array<boolean>(n).fill(false)
  const kids: { w: number; ei: number }[][] = g.keys.map(() => [])
  const treeEdges = new Set<number>()
  const build = (u: number) => {
    seen[u] = true
    for (const ei of g.adj[u]) {
      const e = g.edges[ei]
      const w = e.a === u ? e.b : e.a
      if (seen[w]) continue
      treeEdges.add(ei)
      kids[u].push({ w, ei })
      build(w)
    }
  }
  build(g.board)
  const size = new Array<number>(n).fill(1)
  const measure = (u: number): number => {
    let s = 1
    for (const k of kids[u]) s += measure(k.w)
    size[u] = s
    return s
  }
  measure(g.board)
  const walk = (u: number, parent: number, viaEdge: number, d: number, depth: number) => {
    order.push({ node: u, dist: d, parent, viaEdge, depth })
    const ks = kids[u].slice().sort((a, b) => size[a.w] - size[b.w])
    ks.forEach((k, i) => walk(k.w, u, k.ei, d + g.edges[k.ei].length, i === ks.length - 1 ? depth : depth + 1))
  }
  walk(g.board, -1, -1, 0, 0)
  for (let i = 0; i < n; i++) if (!seen[i]) order.push({ node: i, dist: Infinity, parent: -1, viaEdge: -1, depth: 0 })
  const closing: number[] = []
  g.edges.forEach((_, ei) => {
    if (!treeEdges.has(ei)) closing.push(ei)
  })
  return { order, closing }
}
