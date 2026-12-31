// Outlines for what is cut out of a board: round, oval, bent and rounded off, and with a hole in the middle, which is how a bath, a sink
// and a picture frame are made. And the ways of laying a board down, of bending a tube, and of turning what has been put together.

import type { LibThing, ModelSpec } from '../library'
import { crossed, mm, type P2, type Shape, type V3 } from '../look3'
import { flip } from './lounge'
import { bar } from './struts'
import { cut } from './write'

type More = Pick<Shape, 'turn' | 'glow' | 'is' | 'again'>
const RAD = Math.PI / 180

/** Round a middle at x and y, `n` points of it, from so many degrees to so many: 0 is to the right, and 90 is up. `b`: how far it goes up and down, where that is not as far as it goes across. */
export const arc = (x: number, y: number, a: number, from: number, to: number, n: number, b = a): P2[] =>
  Array.from({ length: n }, (_, i): P2 => {
    const q = (from + ((to - from) * i) / (n - 1)) * RAD
    return [x + a * Math.cos(q), y + b * Math.sin(q)]
  })
/** All the way round. */
export const oval = (a: number, b: number, n: number, x = 0, y = 0): P2[] => arc(x, y, a, 0, 360 - 360 / n, n, b)
export const square = (w: number, h: number, x = 0, y = 0): P2[] => [[x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2], [x + w / 2, y - h / 2]]
/** A rectangle with its corners rounded off, `n` points to each of them. */
export const soft = (w: number, h: number, r: number, n = 4, x = 0, y = 0): P2[] => square(w - r * 2, h - r * 2, x, y).flatMap(([a, b], q) => arc(a, b, r, q * 90, q * 90 + 90, n))
/** A strip that is bent round a middle, so thick. */
export const bow = (x: number, y: number, r: number, thick: number, from: number, to: number, n: number): P2[] => [...arc(x, y, r + thick / 2, from, to, n), ...arc(x, y, r - thick / 2, to, from, n)]

const away = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** A point so far on the way from `a` to `b`. */
const along = (a: P2, b: P2, far: number): P2 => {
  const k = away(a, b) && far / away(a, b)
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
}
/** One outline with another cut out of the middle of it. An outline goes round once, so the two are joined by a cut a millimetre wide, where they are nearest to one another, or near a place where it will not be seen. Both go round to the left. */
export const holed = (outside: P2[], inside: P2[], by?: P2): P2[] => {
  // to the millimetre first, or the two sides of so narrow a cut could come to the same line
  const [out, hole] = [outside, inside].map((l) => l.map(([a, b]): P2 => [mm(a), mm(b)]))
  const ways = out.flatMap((a, i) => {
    const b = out[(i + 1) % out.length]
    return hole.map((p, j) => {
      const t = Math.max(0, Math.min(away(a, b), ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / away(a, b)))
      const at = along(a, b, t).map(mm) as P2
      return { far: mm(away(p, at) + (by ? away(p, by) : 0)), i, j, at }
    })
  })
  const joined = ({ i, j, at }: (typeof ways)[number]): P2[] => {
    const [o, h] = [[...out.slice(i + 1), ...out.slice(0, i + 1)], [...hole.slice(j), ...hole.slice(0, j)]]
    const near = (q: P2) => away(q, at) < 0.0015
    return [at, ...o.filter((q) => !near(q)), along(at, near(out[i]) ? out[(i || out.length) - 1] : out[i], 0.001), along(h[0], h[h.length - 1], 0.001), ...h.slice(1).reverse(), h[0]].map((q) => q.map(mm) as P2)
  }
  // the nearest one may run along the edge of the hole, and touch it
  return ways.sort((a, b) => a.far - b.far).map(joined).find((l) => !crossed(l)) ?? out
}

/** The frame of a door, a picture or a mirror: so wide and so high outside, so broad, and `d` thick. Two pieces like an L, that meet at two of its corners. */
export const frame = (w: number, h: number, broad: number, d: number, at: V3, tone: string, more?: More): Shape[] => {
  const [x, y] = [w / 2, h / 2]
  const half: P2[] = [[-x, -y], [x, -y], [x, y - broad], [x - broad, y - broad], [x - broad, broad - y], [-x, broad - y]]
  return [cut(half, d, at, tone, more), cut(half.map(([a, b]): P2 => [-a, -b]), d, at, tone, more)]
}

/** Laid flat: its outline is [across, out to the front], and `at` is the middle of how thick it is. */
export const flat = (pts: P2[], thick: number, at: V3, tone: string, more?: More): Shape => cut(pts, thick, at, tone, { ...more, turn: [90, 0, 0] })
/** Seen from the side: its outline is [out to the front, up], and it goes so far across. */
export const side = (pts: P2[], across: number, at: V3, tone: string, more?: More): Shape => cut(pts, across, at, tone, { ...more, turn: [0, -90, 0] })

/** A round tube from place to place. Each length of it goes on a little past a bend, so that two of them meet on the outside of that as well. */
export const tube = (r: number, places: V3[], tone: string, more?: Pick<Shape, 'again'>): Shape[] => {
  const ways = places.slice(1).map((p, i) => {
    const way = p.map((q, k) => q - places[i][k])
    return way.map((q) => q / Math.hypot(...way))
  })
  // nothing at the two ends of it
  const past = places.map((_, i) => (i && ways[i] ? r * Math.tan(Math.acos(Math.min(1, ways[i].reduce((sum, q, k) => sum + q * ways[i - 1][k], 0))) / 2) : 0))
  return ways.map((w, i) => bar(r, places[i].map((q, k) => q - w[k] * past[i]) as V3, places[i + 1].map((q, k) => q + w[k] * past[i + 1]) as V3, tone, more))
}

/** What has been put together facing the front, turned so many degrees about the upright, and then moved to its place. None of it may lean to one side, or go round in a ring. */
export const turned = (deg: number, to: V3, parts: Shape[]): Shape[] => {
  const [s, c] = [Math.sin(deg * RAD), Math.cos(deg * RAD)]
  const go = ([x, y, z]: V3, on: V3 = [0, 0, 0]): V3 => [x * c + z * s + on[0], y + on[1], z * c - x * s + on[2]].map(mm) as V3
  return parts.map(({ turn: [lean, about] = [0, 0, 0], ...p }) => ({
    ...p,
    at: go(p.at, to),
    // what comes to stand straight again has no turn, and says nothing of one
    ...(lean || about + deg ? { turn: [lean, about + deg, 0] as V3 } : {}),
    ...(p.again ? { again: p.again.map((g) => ('by' in g ? { n: g.n, by: go(g.by) } : g)) } : {}),
  }))
}

/** What is drawn of a thing on the plan, where it has a symbol of its own: outlines of [across, down the page], with its front at the foot. */
export const drawn = (...outlines: P2[][]): P2[][] => outlines.map((l) => l.map((p) => p.map(mm) as P2))
/** What is sold for the left and for the right: as it is given, and after it the other way round, with an id and a name of its own. */
export const hands = (t: LibThing, id: string, name: string): LibThing[] => {
  const spec = t.spec as ModelSpec
  return [t, { ...t, id, name, spec: { ...spec, parts: flip(spec.parts), ...(spec.above && { above: spec.above.map((l) => l.map(([x, y]): P2 => [mm(-x), y])) }) } }]
}
