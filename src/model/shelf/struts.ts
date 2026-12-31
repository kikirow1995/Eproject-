// What is put together from bars, boards and flat pieces that go from one place to another: ladders, frames, roofs that slope, trees, and
// the bodies of vans. Each is said by where its ends or its corners are, and how it has to be turned to lie there is worked out here.

import type { LibThing } from '../library'
import { mm, type P2, type Shape, type V3 } from '../look3'
import { box, cut, rod } from './write'

type More = Pick<Shape, 'glow' | 'is' | 'again'>
const DEG = 180 / Math.PI
const turned = (t: V3): { turn?: V3 } => (t.some((q) => mm(q)) ? { turn: t.map(mm) as V3 } : {})

/** What stands up, laid from `a` to `b`: how long it is, where its middle goes, and how it is turned. */
function lay(a: V3, b: V3): { long: number; at: V3; turn: { turn?: V3 } } {
  const [x, y, z] = b.map((q, i) => q - a[i])
  const long = Math.hypot(x, y, z)
  return { long, at: a.map((q, i) => (q + b[i]) / 2) as V3, turn: turned([Math.acos(y / long) * DEG, Math.atan2(x, z) * DEG, 0]) }
}
/** A bar or a tube from one place to another. `top`: how thick it is at the far end, where that is not the same. */
export function bar(r: number, a: V3, b: V3, tone: string, more?: More & { top?: number }): Shape {
  const { long, at, turn } = lay(a, b)
  return rod(mm(r), long, at, tone, { ...turn, ...more })
}
/** A board from one place to another: how broad it is from side to side, which is always level, and how thick. */
export function board([broad, thick]: P2, a: V3, b: V3, tone: string, more?: More & { r?: number }): Shape {
  const { long, at, turn } = lay(a, b)
  return box([broad, long, thick], at, tone, { ...turn, ...more })
}
/** A wire from one place to another, so thick. It has three sides, which nobody can tell in a thing so thin, and a cage of them is a quarter lighter for it. */
export function wire(thick: number, a: V3, b: V3, tone: string, more?: More): Shape {
  const r = thick / 2
  const [x, y, z] = b.map((q, i) => q - a[i])
  const long = Math.hypot(x, y, z)
  return cut([[-r, -r], [r, -r], [0, r]], long, a.map((q, i) => (q + b[i]) / 2) as V3, tone, { ...turned([Math.asin(-y / long) * DEG, Math.atan2(x, z) * DEG, 0]), ...more })
}
/** A flat piece with its corners at these places, going round it, all of them in one plane: half of how thick it is lies to either side of that. */
export function facet(ps: V3[], thick: number, tone: string, more?: More): Shape {
  // which way it looks: what goes round it counts, so that three corners nearly in a line do no harm
  const n = ps.reduce<V3>(([x, y, z], [a, b, c], i) => {
    const [p, q, r] = ps[(i + 1) % ps.length]
    return [x + (b - q) * (c + r), y + (c - r) * (a + p), z + (a - p) * (b + q)]
  }, [0, 0, 0])
  const long = Math.hypot(...n)
  const [nx, ny, nz] = n.map((q) => q / long)
  // its own across is level, and its own up goes as straight up as it can
  const flat = Math.hypot(nx, nz)
  const [ex, ez] = flat > 1e-6 ? [nz / flat, -nx / flat] : [1, 0]
  const up: V3 = [ny * ez, nz * ex - nx * ez, -ny * ex]
  const at = [0, 1, 2].map((i) => mm(ps.reduce((s, p) => s + p[i], 0) / ps.length)) as V3
  const pts = ps.map((p): P2 => {
    const [x, y, z] = p.map((q, i) => q - at[i])
    return [x * ex + z * ez, x * up[0] + y * up[1] + z * up[2]]
  })
  return cut(pts, thick, at, tone, { ...turned([Math.atan2(-ny, up[1]) * DEG, Math.atan2(-ez, ex) * DEG, 0]), ...more })
}
/** All of it, moved so far across, up and out: what is not the same on both sides has to be, for its middle to be in the middle. */
export const moved = (by: V3, parts: Shape[]): Shape[] => parts.map((p) => ({ ...p, at: p.at.map((q, i) => mm(q + by[i])) as V3 }))

const round = (x: unknown): unknown => {
  if (typeof x === 'number') return mm(x)
  if (Array.isArray(x)) return x.map(round)
  if (!x || typeof x !== 'object') return x
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => k !== 'turn' || (Array.isArray(v) && v.some(mm))).map(([k, v]) => [k, round(v)]))
}
/** What is worked out from slopes and circles has no end of figures. Here all of it is brought to the millimetre and to the thousandth of a degree, as it is when it is read back, and a turn that is none is left out. */
export const rounded = (list: LibThing[]): LibThing[] => round(list) as LibThing[]
