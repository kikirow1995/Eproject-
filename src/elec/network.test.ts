import { describe, expect, it } from 'vitest'
import type { Cable } from '../model/types'
import { effectiveLength, graphOf, lengthsFrom, pathEdges, pathsFrom, type CircuitGraph } from './network'

/** A network straight from a list of legs: node 0 is the board. */
function net(legs: [number, number, number][], points: number, straps: number[] = []): CircuitGraph {
  const ref = (i: number) => (i === 0 ? { t: 'b' as const, id: 'B' } : { t: 'p' as const, id: `p${i}` })
  const len = new Map<Cable, number>()
  const cables = legs.map(([a, b, L], i) => {
    const c: Cable = { id: `c${i}`, circuitId: 'x', a: ref(a), b: ref(b), route: 'auto', via: [], role: straps.includes(i) ? 'strap' : 'feed' }
    len.set(c, L)
    return c
  })
  return graphOf('x', 'B', cables, (c) => len.get(c)!, Array.from({ length: points }, (_, i) => `p${i + 1}`))
}

// the same numbers every run
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const close = (a: number, b: number) => (isFinite(a) || isFinite(b) ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) : a === b)

describe('effective length to every point at once', () => {
  it('adds up along a radial with a branch, exactly', () => {
    const g = net(
      [
        [0, 1, 4.1],
        [1, 2, 3.3],
        [2, 3, 2.7],
        [1, 4, 5.9],
      ],
      5,
    )
    const L = lengthsFrom(g, g.board)
    expect(L[g.index.get('p:p3')!]).toBe(4.1 + 3.3 + 2.7)
    expect(L[g.index.get('p:p4')!]).toBe(4.1 + 5.9)
    // a point with no cable to it is not reached
    expect(L[g.index.get('p:p5')!]).toBe(Infinity)
    // and on a radial it is simply the route length
    const t = pathsFrom(g, g.board)
    expect(L).toEqual(t.dist)
  })

  it('treats the two ways round a ring as in parallel, and a spur as that much further on', () => {
    // 10 + 20 + 30 m round the ring, and a 5 m spur off the second socket
    const g = net(
      [
        [0, 1, 10],
        [1, 2, 20],
        [2, 0, 30],
        [2, 3, 5],
      ],
      3,
    )
    const L = lengthsFrom(g, g.board)
    expect(L[g.index.get('p:p1')!]).toBeCloseTo((10 * 50) / 60, 12)
    expect(L[g.index.get('p:p2')!]).toBeCloseTo((30 * 30) / 60, 12)
    expect(L[g.index.get('p:p3')!]).toBeCloseTo((30 * 30) / 60 + 5, 12)
  })

  it('takes two legs between the same two things as one loop', () => {
    const g = net(
      [
        [0, 1, 6],
        [0, 1, 12],
      ],
      1,
    )
    expect(lengthsFrom(g, g.board)[1]).toBeCloseTo(4, 12)
  })

  it('agrees with the one-at-a-time solution on any tangle of cables, whole or with a leg broken', () => {
    const rand = rng(7)
    for (let round = 0; round < 60; round++) {
      const n = 2 + Math.floor(rand() * 14)
      const legs: [number, number, number][] = []
      const m = Math.floor(rand() * (n + 6))
      for (let i = 0; i < m; i++) {
        const a = Math.floor(rand() * (n + 1))
        const b = Math.floor(rand() * (n + 1))
        if (a !== b) legs.push([a, b, 0.5 + rand() * 30])
      }
      const g = net(legs, n)
      const check = (skip?: Set<number>) => {
        const all = lengthsFrom(g, g.board, skip)
        for (let i = 0; i < g.keys.length; i++) {
          const one = effectiveLength(g, g.board, i, skip)
          if (!close(all[i], one)) throw new Error(`round ${round}, node ${i}: ${all[i]} against ${one}`)
        }
      }
      check()
      if (g.edges.length) check(new Set([Math.floor(rand() * g.edges.length)]))
    }
  })

  it('finds the shortest route to everything, and the cables it goes by', () => {
    const rand = rng(11)
    for (let round = 0; round < 40; round++) {
      const n = 2 + Math.floor(rand() * 12)
      const legs: [number, number, number][] = []
      for (let i = 0; i < n + 4; i++) {
        const a = Math.floor(rand() * (n + 1))
        const b = Math.floor(rand() * (n + 1))
        // whole metres, so that there are ties to break the same way
        if (a !== b) legs.push([a, b, 1 + Math.floor(rand() * 4)])
      }
      const g = net(legs, n)
      const t = pathsFrom(g, g.board)
      expect(t.dist[g.board]).toBe(0)
      // no cable gives a short cut
      for (const e of g.edges) if (isFinite(t.dist[e.a]) || isFinite(t.dist[e.b])) expect(Math.abs(t.dist[e.a] - t.dist[e.b])).toBeLessThanOrEqual(e.length)
      for (let i = 0; i < g.keys.length; i++) {
        // and each route is an unbroken run of cables from the board that comes to its length
        const run = pathEdges(g, t, i)
        let at = g.board
        for (const ei of run) at = g.edges[ei].a === at ? g.edges[ei].b : g.edges[ei].a
        if (isFinite(t.dist[i])) {
          expect(at).toBe(i)
          expect(run.reduce((s, ei) => s + g.edges[ei].length, 0)).toBe(t.dist[i])
        } else expect(run).toEqual([])
      }
    }
  })
})
