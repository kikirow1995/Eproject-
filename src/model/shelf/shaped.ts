// What things that plug in are written with beside write.ts: boards cut to the shape that a thing has from the side or from above, rods
// from one place to another, what lies on a face that is tipped back, and words on a sign.

import { mm, type P2, type Shape, type V3 } from '../look3'
import { box, cut, rod, row } from './write'

type More = Pick<Shape, 'glow' | 'again'>
const DEG = Math.PI / 180

/** Of the shape that it has from the side, [forward, up], and so wide, with its middle at `x`. */
export const side = (pts: P2[], wide: number, x: number, tone: string, more?: More): Shape => cut(pts, wide, [x, 0, 0], tone, { turn: [0, -90, 0], ...more })
/**
 * A body of the shape that it has from the side, in boards on top of one another that meet at these heights. On the drawing of a wall a
 * shape hides all that is further back than the most forward place of it, and so a body with a ledge in the middle would hide its own screen.
 */
export const stacked = (pts: P2[], heights: number[], wide: number, tone: string): Shape[] => {
  /** What is on one side of a height, up from it or down from it. */
  const from = (ps: P2[], y: number, way: 1 | -1): P2[] =>
    ps.flatMap((a, i) => {
      const b = ps[(i + 1) % ps.length]
      const [p, q] = [(a[1] - y) * way, (b[1] - y) * way]
      return [...(p >= 0 ? [a] : []), ...(p * q < 0 ? [[a[0] + ((b[0] - a[0]) * p) / (p - q), y] as P2] : [])]
    })
  return [...heights, Infinity].map((top, i) => side(from(from(pts, heights[i - 1] ?? -Infinity, 1), top, -1), wide, 0, tone))
}
/** Of the shape that it has from above, [across, forward], and so thick, with its middle at `y`. */
export const slab = (pts: P2[], thick: number, y: number, tone: string, more?: More): Shape => cut(pts, thick, [0, y, 0], tone, { turn: [90, 0, 0], ...more })
/** A rod from one place to another. `top`: how thick it is where it gets to. */
export const bar = (r: number, [a, b, c]: V3, [x, y, z]: V3, tone: string, more?: More & { top?: number }): Shape => {
  const long = Math.hypot(x - a, y - b, z - c)
  const lean = mm(Math.acos((y - b) / long) / DEG)
  return rod(r, long, [(a + x) / 2, (b + y) / 2, (c + z) / 2], tone, { ...(lean ? { turn: [lean, mm(Math.atan2(x - a, z - c) / DEG), 0] } : {}), ...more })
}
/** Part of a circle round the middle, from one angle to another in so many steps: nought is to the right, and ninety straight up. */
export const arc = (r: number, from: number, to: number, n: number, [x, y]: P2 = [0, 0]): P2[] => Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos((from + ((to - from) * i) / n) * DEG), y + r * Math.sin((from + ((to - from) * i) / n) * DEG)])

/** Something square as it is from above, for a plan that is drawn by hand, [across, down the page]: so wide and so deep, with its middle at a place. */
export const patch = (w: number, d: number, x: number, y: number): P2[] => [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]].map((p) => p.map(mm) as P2)
/** Such a plan, with all of it so much further down the page, for what was drawn about some other place than its middle. */
export const drawn = (by: number, rings: P2[][]): P2[][] => rings.map((ring) => ring.map(([x, y]): P2 => [x, mm(y + by)]))

/** A face that is tipped back so many degrees from upright, 90 being flat on its back, with its foot so far up and so far forward. What is put on it is measured across it, up it and out from it. */
export const face = (tip: number, y: number, z: number) => {
  const [s, c] = [Math.sin(tip * DEG), Math.cos(tip * DEG)]
  const at = ([x, up, out]: V3): V3 => [x, y + up * c + out * s, z - up * s + out * c]
  const turned = (by: number): { turn?: V3 } => (by ? { turn: [mm(by), 0, 0] } : {})
  return {
    at,
    box: (size: V3, where: V3, tone: string, more?: More & { r?: number }) => box(size, at(where), tone, { ...turned(-tip), ...more }),
    /** Something round that stands out of it. */
    knob: (r: number, long: number, where: V3, tone: string, more?: More & { top?: number }) => rod(mm(r), long, at(where), tone, { ...turned(90 - tip), ...more }),
    cut: (pts: P2[], d: number, where: V3, tone: string, more?: More) => cut(pts, d, at(where), tone, { ...turned(-tip), ...more }),
    row: (n: number, x: number, up = 0) => row(n, x, up * c, -up * s),
    /** What a board that lies on it is from above, so wide and so long: on a plan that is not drawn by hand a slope hides all that is on it. */
    above: (w: number, long: number, x: number, up: number) => patch(w, long * s, x, z - up * s),
    /** Keys that lie on it, from above: so many across and so far apart, and so many up it. The first is the one at the foot on the left. */
    keys: (w: number, long: number, x: number, up: number, [across, by]: P2, [n, far]: P2) => Array.from({ length: across * n }, (_, i) => patch(w, long * s, x + (i % across) * by, z - (up + Math.floor(i / across) * far) * s)),
  }
}
/** All of it so much further across, up and forward: for what was drawn about some other place than its middle, and for two things that are sold as one. */
export const moved = ([x, y, z]: V3, parts: Shape[]): Shape[] => parts.map((p) => ({ ...p, at: [mm(p.at[0] + x), mm(p.at[1] + y), mm(p.at[2] + z)] }))
/** Three legs from one place down to the floor, one of them to the back, so far out. */
export const tripod = (r: number, out: number, high: number, tone: string): Shape[] => [90, 210, 330].map((a) => bar(r, [0, high, 0], [out * Math.cos(a * DEG), (r * out) / Math.hypot(out, high), -out * Math.sin(a * DEG)], tone))

/**
 * A flat television, so wide and so high, with its foot so far up and its glass so far forward: a thin case with the works in a box low
 * down on its back, and the light of a window across the glass, without which it is no more than a dark board. It is 5 cm deep in all.
 */
export const telly = (w: number, h: number, up: number, z: number): Shape[] => {
  const [a, b] = [w - 0.022, h - 0.032]
  /** Light across the glass from its foot to its top, leaning to the right. */
  const band = (from: number, wide: number): P2[] => [[from, 0], [from + wide, 0], [from + wide + b * 0.55, b], [from + b * 0.55, b]].map(([x, y]) => [mm(x - b * 0.275), mm(y)])
  return [
    box([w, h, 0.022], [0, up + h / 2, z - 0.015], '#141416', { r: 0.006 }),
    box([w * 0.64, h * 0.56, 0.026], [0, up + h * 0.35, z - 0.037], '#26282c', { r: 0.01 }),
    box([a, b, 0.004], [0, up + 0.019 + b / 2, z - 0.004], '#10202c', { glow: 0.5 }),
    ...[band(a * 0.02, a * 0.17), band(a * 0.22, a * 0.05)].map((pts) => cut(pts, 0.002, [0, up + 0.019, z - 0.001], '#1b303f', { glow: 0.5 })),
    box([0.05, 0.005, 0.004], [0, up + 0.009, z - 0.004], '#5d6268'),
  ]
}
/** A television on two legs with a foot each way, so wide, so high and so deep from toe to toe, and 6 cm up. */
export const onLegs = (w: number, h: number, deep: number): Shape[] => {
  const half = deep / 2
  return [
    side([[half, 0], [half, 0.007], [0.016, 0.066], [-0.016, 0.066], [-half, 0.007], [-half, 0], [0.03 - half, 0], [0, 0.048], [half - 0.03, 0]], 0.022, w * -0.36, '#1c1c1f', row(2, w * 0.72)),
    ...telly(w, h, 0.06, 0.024),
    vents(w, h, 0.06, 0.024),
  ]
}
/** So many of something, one over another, or the one. */
export const times = (n: number, by: number) => (n > 1 ? row(n, 0, by) : undefined)
/** What stands out at the back of a monitor, with so many slots to let its heat out: so wide and so high, with its foot so far up and its back at `z`. */
export const works = (w: number, h: number, up: number, z: number, n = 3): Shape[] => [
  box([w * 0.52, h * 0.44, 0.022], [0, up + h * 0.44, z - 0.009], '#2b2d31', { r: 0.008 }),
  box([w * 0.32, 0.005, 0.004], [0, up + h * 0.58, z - 0.0205], '#0b0b0c', times(n, -0.014)),
]
/** So many things to plug a wire into, in a dark strip so wide across the back of something, with its middle at a place. */
export const plugged = (w: number, [x, y, z]: V3, n: number, tone = '#a9b4bb'): Shape[] => [
  box([w, 0.02, 0.004], [x, y, z], '#0c0d0e'),
  box([(w * 0.64) / n, 0.012, 0.004], [x + w * (0.5 / n - 0.5), y, z - 0.002], tone, row(n, w / n)),
]
/** The slots that a television lets its heat out by, for one whose back is seen: over the works of it, for a `telly` that is put there in the same way. */
export const vents = (w: number, h: number, up: number, z: number): Shape => box([w * 0.44, 0.006, 0.004], [0, up + h * 0.52, z - 0.05], '#0b0b0c', row(4, 0, -0.018))

/** Letters and figures three across and five up. */
const SIGNS: Record<string, P2[]> = {
  '0': [[0, 0], [3, 0], [3, 1], [1, 1], [1, 5], [0, 5]],
  '1': [[1, 0], [2, 0], [2, 5], [1, 5]],
  '2': [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [3, 2], [3, 5], [0, 5], [0, 4], [2, 4], [2, 3], [0, 3]],
  '3': [[0, 0], [3, 0], [3, 5], [0, 5], [0, 4], [2, 4], [2, 3], [0, 3], [0, 2], [2, 2], [2, 1], [0, 1]],
  '4': [[2, 0], [3, 0], [3, 5], [2, 5], [2, 3], [1, 3], [1, 5], [0, 5], [0, 2], [2, 2]],
  '5': [[0, 0], [3, 0], [3, 3], [1, 3], [1, 4], [3, 4], [3, 5], [0, 5], [0, 2], [2, 2], [2, 1], [0, 1]],
  '7': [[2, 0], [3, 0], [3, 5], [0, 5], [0, 4], [2, 4]],
  '+': [[1, 0.8], [2, 0.8], [2, 2], [3.2, 2], [3.2, 3], [2, 3], [2, 4.2], [1, 4.2], [1, 3], [-0.2, 3], [-0.2, 2], [1, 2]],
  '.': [[1, 0], [2, 0], [2, 1], [1, 1]],
  // the lower of its two dots
  ':': [[1, 1], [2, 1], [2, 2], [1, 2]],
  A: [[0, 0], [1, 0], [1, 5], [0, 5]],
  C: [[0, 0], [3, 0], [3, 1], [1, 1], [1, 4], [3, 4], [3, 5], [0, 5]],
  E: [[0, 0], [3, 0], [3, 1], [1, 1], [1, 2], [2.6, 2], [2.6, 3], [1, 3], [1, 4], [3, 4], [3, 5], [0, 5]],
  H: [[0, 0], [1, 0], [1, 2], [2, 2], [2, 0], [3, 0], [3, 5], [2, 5], [2, 3], [1, 3], [1, 5], [0, 5]],
  M: [[0, 0], [0.8, 0], [0.8, 3.2], [1.5, 1.8], [2.2, 3.2], [2.2, 0], [3, 0], [3, 5], [2.2, 5], [1.5, 3.6], [0.8, 5], [0, 5]],
  N: [[0, 0], [0.9, 0], [0.9, 3], [2.1, 0], [3, 0], [3, 5], [2.1, 5], [2.1, 2], [0.9, 5], [0, 5]],
}
/** The rest of those that have a hole in them. A board cannot have one, so they are two that meet, and nothing is left open to it. */
const REST: Record<string, P2[]> = {
  '0': [[2, 1], [3, 1], [3, 5], [1, 5], [1, 4], [2, 4]],
  A: [[1, 2], [2, 2], [2, 0], [3, 0], [3, 5], [1, 5], [1, 4], [2, 4], [2, 3], [1, 3]],
}
for (const [same, as] of [['O', '0'], ['I', '1'], ['S', '5']]) [SIGNS[same], REST[same]] = [SIGNS[as], REST[as]]
/** Words or figures so high, with the middle of their foot at a place: boards cut out for each of them, `d` thick, that look forward. */
export const wrote = (said: string, high: number, [x, y, z]: V3, tone: string, more?: More & { d?: number; turn?: V3 }): Shape[] => {
  const { d = 0.004, ...rest } = more ?? {}
  const k = high / 5
  const tip = (rest.turn?.[0] ?? 0) * DEG
  const dots = [...(rest.again ?? []), ...(row(2, 0, 2.2 * k * Math.cos(tip), 2.2 * k * Math.sin(tip)).again ?? [])]
  return [...said].flatMap((ch, i) =>
    [SIGNS[ch], REST[ch]].filter(Boolean).map((half) => cut(half.map(([a, b]): P2 => [(a - 1.5) * k, b * k]), d, [x + (i - (said.length - 1) / 2) * 4 * k, y, z], tone, ch === ':' ? { ...rest, again: dots } : rest)),
  )
}
