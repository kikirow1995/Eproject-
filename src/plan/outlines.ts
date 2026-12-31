// The lines that a thing out of the library is drawn with, on the plan and on the view of a wall: its own shapes as they are from above
// or from its front, worked out once for each. The paper has the same ones.

import type { ModelSpec } from '../model/library'
import { above, front, type P2 } from '../model/look3'

export type From = 'above' | 'front'

/** What is less of the whole than this is only a dot on a drawing: a button, a castor. On a wall there are only a few things, near to, and one without its feet is off the floor. */
const DOT: Record<From, number> = { above: 0.004, front: 0.001 }
/** Of a rug, its edge and its border: what is woven in it is no help to anybody. */
export const EDGES = 2

const areaOf = (ring: readonly P2[]): number => Math.abs(ring.reduce((a, q, i) => ((r) => a + q[0] * r[1] - r[0] * q[1])(ring[(i + 1) % ring.length]), 0)) / 2

const rings = new WeakMap<ModelSpec, Partial<Record<From, P2[][]>>>()
/** The outlines of a thing in its own metres, [across, down the page] from above and [across, up from its foot] from its front. The furthest off is first: each is filled as it is drawn, and hides what is behind it. */
export function outlines(spec: ModelSpec, from: From): P2[][] {
  const had = rings.get(spec) ?? {}
  rings.set(spec, had)
  return (had[from] ??= (() => {
    const all = from === 'above' ? above(spec) : front(spec)
    const least = DOT[from] * spec.w * (from === 'above' ? spec.d : spec.ht)
    const seen = all.filter((r) => areaOf(r) > least)
    return seen.length ? seen : all
  })())
}

/** Whether they have been worked out already, which takes a moment for each. */
export const hasLines = (spec: ModelSpec, from: From): boolean => !!rings.get(spec)?.[from]

/** The outlines in as few lots as they can be drawn in: none of a lot is over another, and each lot is over those before it. Six legs, or the keys of a till, are one lot. */
export function lotsOf(all: readonly P2[][]): P2[][][] {
  const out: P2[][][] = []
  const put: { x0: number; x1: number; y0: number; y1: number; lot: number }[] = []
  for (const r of all) {
    const [x, y] = [r.map((q) => q[0]), r.map((q) => q[1])]
    const b = { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y), lot: 0 }
    for (const o of put) if (o.lot >= b.lot && o.x0 < b.x1 && o.x1 > b.x0 && o.y0 < b.y1 && o.y1 > b.y0) b.lot = o.lot + 1
    put.push(b)
    ;(out[b.lot] ??= []).push(r)
  }
  return out
}

const paths = new WeakMap<P2[][], { all?: string[]; edges?: string[] }>()
/** The same as the paths of a drawing on the screen, where up is less: there may be a thousand things on it, and each has as few of them as will do. */
export function pathsOf(spec: ModelSpec, from: From, only?: 'edges'): string[] {
  const all = outlines(spec, from)
  let d = paths.get(all)
  if (!d) paths.set(all, (d = {}))
  const up = from === 'front' ? -1 : 1
  const line = (r: P2[]) => `M${r.map(([x, y]) => `${x} ${y * up + 0}`).join('L')}Z`
  return (d[only ?? 'all'] ??= lotsOf(only ? all.slice(0, EDGES) : all).map((lot) => lot.map(line).join('')))
}
