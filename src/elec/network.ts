// Circuit topology as a resistor network.
//
// Every cable is an edge whose resistance is proportional to its length, so
// the "effective length" between two nodes (parallel paths included) can be
// multiplied by a conductor's mΩ/m to give the expected reading between those
// two points. This handles radials, rings, spurs and any mix of them.

import type { Cable, ID, NodeRef, Project } from '../model/types'
import { cableLength, nodeKey } from './routes'

export interface GEdge {
  cable: Cable
  a: number
  b: number
  length: number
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
}

export function buildGraph(p: Project, circuitId: ID): CircuitGraph {
  const circuit = p.circuits.find((c) => c.id === circuitId)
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
  if (circuit) board = node({ t: 'b', id: circuit.boardId })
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
  const mine = p.cables.filter((c) => c.circuitId === circuitId)
  for (const cable of [...mine.filter((c) => c.role !== 'strap'), ...mine.filter((c) => c.role === 'strap')]) {
    const a = node(cable.a)
    const b = node(cable.b)
    if (a === b) continue
    const ra = root(a)
    const rb = root(b)
    if (cable.role === 'strap' && ra === rb) continue
    set[ra] = rb
    set[rb] = rb
    const length = Math.max(0.01, cableLength(p, cable, circuit))
    edges.push({ cable, a, b, length })
    total += length
  }
  for (const pt of p.points) if (pt.circuitId === circuitId) node({ t: 'p', id: pt.id })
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
