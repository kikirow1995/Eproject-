// The room that there is inside a thing for another: an oven goes into its unit, a microwave into the housing for one, drawers in under a
// desk, a pallet onto the beams of its racking. Nothing says so of either of them. It is worked out from the shapes of the one that holds:
// what is solid over each place of its floor, and how much is free between.

import type { ModelSpec } from './library'
import { bake } from './look3'
import type { Vec2 } from './types'

/** So many places each way. */
const N = 40
/** Two floors as near each other in height as this are the same one. */
const LEVEL = 0.012
/** A place that was made for something is not much bigger than that is, two ways at least of the three. */
const SNUG = 0.62
/** A front may be as much broader than what goes in behind it, on each side: the door of an oven laps over the sides of its unit. */
const LAP = 0.02

/** What is solid over each place, row by row from the back left: from, to, from, to, metres above its foot. */
type Solids = number[][]
const known = new WeakMap<ModelSpec, Solids>()

function solidsOf(spec: ModelSpec): Solids {
  let out = known.get(spec)
  if (out) return out
  // where each side of it is crossed on the way up: into it, or out of it
  const met: { y: number; into: boolean }[][] = Array.from({ length: N * N }, () => [])
  const [kx, kz] = [N / spec.w, N / spec.d]
  for (const { form } of bake(spec)) {
    const { at, ix } = form
    for (let t = 0; t < ix.length; t += 3) {
      const [i, j, l] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3]
      // looked at a hair off the middle of each place, so that no line between two triangles goes right through one
      const [ax, az] = [(at[i] + spec.w / 2) * kx - 0.5137, (at[i + 2] + spec.d / 2) * kz - 0.5071]
      const [bx, bz] = [(at[j] + spec.w / 2) * kx - 0.5137, (at[j + 2] + spec.d / 2) * kz - 0.5071]
      const [cx, cz] = [(at[l] + spec.w / 2) * kx - 0.5137, (at[l + 2] + spec.d / 2) * kz - 0.5071]
      const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
      if (Math.abs(area) < 1e-9) continue
      const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.min(N - 1, Math.floor(Math.max(ax, bx, cx)))]
      const [z0, z1] = [Math.max(0, Math.ceil(Math.min(az, bz, cz))), Math.min(N - 1, Math.floor(Math.max(az, bz, cz)))]
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) {
          const u = ((bx - x) * (cz - z) - (bz - z) * (cx - x)) / area
          const v = ((cx - x) * (az - z) - (cz - z) * (ax - x)) / area
          if (u < 0 || v < 0 || u + v > 1) continue
          met[z * N + x].push({ y: u * at[i + 1] + v * at[j + 1] + (1 - u - v) * at[l + 1], into: area > 0 })
        }
    }
  }
  out = met.map((list) => {
    const solid: number[] = []
    let deep = 0
    for (const { y, into } of list.sort((a, b) => a.y - b.y)) {
      if (into && !deep++) solid.push(y)
      // something with no underside to it, as a cloth has none, is as thin as it is drawn
      else if (!into && !deep) solid.push(y - 0.002, y)
      else if (!into && !--deep) solid.push(y)
    }
    if (deep) solid.push(list.at(-1)!.y)
    return solid
  })
  known.set(spec, out)
  return out
}

/** The room that is free over a place, from the floor up: from, to, and whether anything of the thing is over it. */
function freeAt(solid: readonly number[]): { lo: number; hi: number }[] {
  const out: { lo: number; hi: number }[] = []
  let lo = 0
  for (let i = 0; i < solid.length; i += 2) {
    if (solid[i] - lo > 0.02) out.push({ lo, hi: solid[i] })
    lo = Math.max(lo, solid[i + 1])
  }
  out.push({ lo, hi: Infinity })
  return out
}
const rooms = new WeakMap<ModelSpec, { lo: number; hi: number }[][]>()
const roomsOf = (spec: ModelSpec) => {
  let out = rooms.get(spec)
  if (!out) rooms.set(spec, (out = solidsOf(spec).map(freeAt)))
  return out
}

export interface Size {
  w: number
  d: number
  ht: number
}
/** What is in the thing already, as that has it. */
export interface Held {
  x: number
  y: number
  w: number
  d: number
  lo: number
  hi: number
}
export interface Want {
  taken?: readonly Held[]
  /** How high the thing was tapped, over the foot of it. What was tapped is meant then, however much bigger than what goes in that is. */
  up?: number
  /** Whatever there is room for goes in, and not only what the place was made for: files on shelves, a bin under a desk. */
  any?: boolean
  /** On the shelf that is the handiest to get at, and not the lowest. */
  handy?: boolean
  /** On the top of it as well, once there is no room under that: the highest beams of racking have nothing over them. */
  over?: boolean
  /** Only to one end or the other: somebody has their knees in the middle. */
  ends?: boolean
  /** Only on the floor that the thing is on itself. */
  low?: boolean
  /** Only where the finger was right in the place, or only somewhere that is walked into. */
  only?: 'shown' | 'walked'
  /** How high the ceiling is over the foot of the thing: nothing goes on the top beams with its head through that. */
  head?: number
}

/** Added up from the back left, so that how many there are in any part of it is four of them. */
function summed(of: Uint8Array): (i0: number, i1: number, j0: number, j1: number) => number {
  const s = new Int32Array((N + 1) * (N + 1))
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) s[(j + 1) * (N + 1) + i + 1] = of[j * N + i] + s[j * (N + 1) + i + 1] + s[(j + 1) * (N + 1) + i] - s[j * (N + 1) + i]
  return (i0, i1, j0, j1) => {
    const [a, b] = [Math.max(0, j0), Math.min(N, j1)]
    return b <= a ? 0 : s[b * (N + 1) + i1] - s[a * (N + 1) + i1] - s[b * (N + 1) + i0] + s[a * (N + 1) + i0]
  }
}
/** And all that is between two of them, across it or from its back to its front: a pallet is held by the beam before it and the one behind. */
function between(of: Uint8Array): Uint8Array {
  const out = of.slice()
  for (const [step, next] of [[1, N], [N, 1]])
    for (let k = 0; k < N; k++) {
      let [a, b] = [-1, -1]
      for (let i = 0; i < N; i++)
        if (of[k * next + i * step]) {
          if (a < 0) a = i
          b = i
        }
      if (a >= 0) for (let i = a; i <= b; i++) out[k * next + i * step] = 1
    }
  return out
}

/** One floor of a thing, for something so high to be stood on: how high that floor is and how high its roof, and where there is room. */
interface Storey {
  /** As the thing came, and as big as it is now. */
  level: number
  y: number
  roof: number
  clear: ReturnType<typeof summed>
  /** What there is at that height to stand on, and that with all that is between one part of it and another. */
  bare: ReturnType<typeof summed>
  held: ReturnType<typeof summed>
  roofed: ReturnType<typeof summed>
  /** Somebody walks in there. */
  walked: boolean
}
const last = new WeakMap<ModelSpec, { key: string; storeys: Storey[] }>()
/** The floors of a thing with headroom for something so high. They are asked for over and over, while what goes in is moved about over it. */
function storeysOf(spec: ModelSpec, size: Size, ht: number, taken: readonly Held[], over: boolean): Storey[] {
  const key = JSON.stringify([size.w, size.d, size.ht, ht, taken, over])
  const was = last.get(spec)
  if (was?.key === key) return was.storeys
  const [ky, cx, cz] = [size.ht / spec.ht, size.w / N, size.d / N]
  const free = roomsOf(spec)
  // the top of a book is a floor as well, and nothing is stood on that: a floor is a good part of the thing, if it is only the two beams of a rack
  const levels = new Map<number, { lo: number; n: number }>()
  for (const list of free)
    for (const { lo, hi } of list) {
      if ((hi === Infinity && !(over && lo > 0.1)) || (hi - lo) * ky < ht - 0.006) continue
      const at = [0, -1, 1].map((k) => levels.get(Math.round(lo / LEVEL) + k)).find((q) => q && Math.abs(q.lo - lo) < LEVEL)
      if (at) at.n++
      else levels.set(Math.round(lo / LEVEL), { lo, n: 1 })
    }
  const storeys = [...levels.values()]
    .filter((q) => q.n > N * N * 0.015)
    .map((q) => q.lo)
    .sort((a, b) => a - b)
    .slice(0, 12)
    .map((level): Storey => {
      const y = level * ky
      // which places are free all the way up, which of those hold it, and which have something over them
      const [clear, held, roofed] = [new Uint8Array(N * N), new Uint8Array(N * N), new Uint8Array(N * N)]
      let [roof, peak] = [Infinity, 0]
      free.forEach((list, i) => {
        const at = list.find((q) => q.lo <= level + LEVEL && q.hi * ky >= y + ht - 0.006)
        if (!at) return
        if (Math.abs(at.lo - level) < LEVEL) held[i] = 1
        if (at.hi < Infinity || (over && at.lo > 0.1)) {
          roofed[i] = 1
          roof = Math.min(roof, at.hi * ky)
          peak = Math.max(peak, at.hi * ky)
        }
        const [px, py] = [((i % N) + 0.5) * cx - size.w / 2, (Math.floor(i / N) + 0.5) * cz - size.d / 2]
        if (!taken.some((q) => Math.abs(q.x - px) < q.w / 2 && Math.abs(q.y - py) < q.d / 2 && q.lo < y + ht - 0.02 && q.hi > y + 0.02)) clear[i] = 1
      })
      // the roof of a greenhouse is all of it between its bars, glass being too thin to be seen here
      const over1 = summed(between(roofed))
      return { level, y, roof, clear: summed(clear), bare: summed(held), held: summed(between(held)), roofed: over1, walked: y < 0.15 && peak - y > 1.7 && over1(0, N, 0, N) * cx * cz > 1.2 }
    })
  last.set(spec, { key, storeys })
  return storeys
}

/**
 * Where something goes that is to be inside a thing, near a place on it, and how high that is above the foot of the thing. Everything is in
 * metres from the middle of the thing: x along its width, y out to its front. Nothing, where there is no room in it for that, or where what
 * room there is was never meant for it: a stool fits in under a table with a great deal to spare, and an oven in its unit with none.
 */
export function nook(spec: ModelSpec, size: Size, near: Vec2, it: Size, { taken = [], up, any, handy, over: top = false, ends, low, only, head = Infinity }: Want = {}): { x: number; y: number; h: number } | undefined {
  const [cx, cz] = [size.w / N, size.d / N]
  // how many places across and deep it takes up, less what of its front may lap over
  const across = Math.max(1, Math.ceil((it.w - 2 * LAP) / cx - 0.35))
  const deep = Math.max(1, Math.ceil((it.d - 2 * LAP) / cz - 0.35))
  if (across > N || it.d > size.d + 0.24) return undefined
  let best: { x: number; y: number; h: number; fits: number } | undefined
  for (const { level, y, roof, clear, bare, held, roofed, walked } of storeysOf(spec, size, it.ht, taken, top)) {
    const meant = up !== undefined && up > y - 0.05 && up < roof
    if (y + it.ht > head || (low && y > 0.1 && !meant) || (only && !(only === 'shown' ? meant : walked))) continue
    // a pallet hangs over its beams before and behind; and nothing comes out at the sides
    const over = Math.min(0.12, Math.max(0, (it.d - size.d) / 2))
    const rows = (j0: number) => Math.min(N, j0 + deep) - Math.max(0, j0)
    // a pallet lies on a beam at each end of it, a telephone between the two arms of a chair on nothing, and a bin on one beam falls off it: there has to be something under all four sides of it
    const lies = (i0: number, j0: number) => {
      const [i, j] = [Math.ceil(across / 3), Math.ceil(deep / 3)]
      return bare(i0, i0 + i, j0, j0 + deep) > 0 && bare(i0 + across - i, i0 + across, j0, j0 + deep) > 0 && bare(i0, i0 + across, j0, j0 + j) > 0 && bare(i0, i0 + across, j0 + deep - j, j0 + deep) > 0
    }
    // somewhere that is walked into has a door, and the rest is open at the front
    const fits = (i0: number, j0: number) => {
      const all = across * rows(j0)
      return clear(i0, i0 + across, j0, j0 + deep) === all && held(i0, i0 + across, j0, j0 + deep) > across * deep * 0.6 && roofed(i0, i0 + across, j0, j0 + deep) > all * 0.6 && (walked || clear(i0, i0 + across, j0 + deep, N) === across * Math.max(0, N - j0 - deep))
    }
    const goes = (i0: number, j0: number) => i0 >= 0 && i0 + across <= N && fits(i0, j0) && lies(i0, j0)
    // with its front as far out as that of the thing, or where the finger was, if there is a good deal of room behind and before
    const loose = walked || size.d - it.d > 0.35
    const want = { x: near.x, y: loose ? near.y : (size.d - it.d) / 2 }
    let found: { i0: number; j0: number; off: number } | undefined
    for (let j0 = -Math.ceil(over / cz); j0 + deep <= N + Math.max(Math.ceil(over / cz), Math.floor(0.12 / cz)); j0++)
      for (let i0 = 0; i0 + across <= N; i0++) {
        const off = Math.abs((i0 + across / 2) * cx - size.w / 2 - want.x) + Math.abs((j0 + deep / 2) * cz - size.d / 2 - want.y)
        if ((!found || off < found.off - 1e-9) && goes(i0, j0)) found = { i0, j0, off }
      }
    if (!found) continue
    const { i0, j0 } = found
    // how much room there is round it there: how snug a fit it is
    let [left, right, back, fore] = [i0, i0 + across, Math.max(0, j0), Math.min(N, j0 + deep)]
    const side = (i: number) => i >= 0 && i < N && clear(i, i + 1, j0, j0 + deep) === rows(j0) && roofed(i, i + 1, j0, j0 + deep) > 0
    while (side(left - 1)) left--
    while (side(right)) right++
    while (back > 0 && clear(i0, i0 + across, back - 1, back) === across) back--
    while (fore < N && clear(i0, i0 + across, fore, fore + 1) === across) fore++
    let [x0, x1] = [left * cx - size.w / 2, right * cx - size.w / 2]
    // as far one way from its middle as the other, where that is so to within one of the places
    if (Math.abs(x0 + x1) < cx * 1.6) [x0, x1] = [Math.min(x0, -x1), Math.max(x1, -x0)]
    const [z0, z1] = [back * cz - size.d / 2, fore * cz - size.d / 2]
    const shares = [it.w / (x1 - x0), it.d / (z1 - z0), it.ht / (roof - y)]
    if (!meant && !any && !walked && shares.filter((n) => n > SNUG).length < 2) continue
    // what is tapped is what is meant; else the closest fit, and the lowest of those that are as close as each other
    const how = (meant ? 10 : 0) + (any ? 1 - (handy ? Math.abs(y - 1) : y) / 9 : shares.reduce((n, k) => n * Math.min(1, k), 1))
    if (best && how <= best.fits + 0.02) continue
    // and how far it can go from there, to each side and back and forth, with something under it all the way
    let [i1, i2, j1, j2] = [i0, i0, j0, j0]
    while (goes(i1 - 1, j0)) i1--
    while (goes(i2 + 1, j0)) i2++
    while (j1 > 0 && goes(i0, j1 - 1)) j1--
    while (j2 + deep < N && goes(i0, j2 + 1)) j2++
    const deepAt = (a: number, b: number) => (over ? 0 : loose ? within(near.y, a, b, it.d) : Math.max(a + it.d / 2, Math.min(Math.max(b, a + it.d) - it.d / 2, (size.d - it.d) / 2)))
    // the middle of the room there is for it; where there is nothing under it there, the middle of what it can stand on; and else the nearest to the finger that will do
    const places: Vec2[] = [
      { x: along(near.x, x0, x1, it.w, ends), y: deepAt(z0, z1) },
      { x: along(near.x, Math.max(x0, i1 * cx - size.w / 2), Math.min(x1, (i2 + across) * cx - size.w / 2), it.w, ends), y: deepAt(Math.max(z0, j1 * cz - size.d / 2), Math.min(z1, (j2 + deep) * cz - size.d / 2)) },
      { x: (i0 + across / 2) * cx - size.w / 2, y: over ? 0 : (j0 + deep / 2) * cz - size.d / 2 },
    ]
    /** Which of the places it is counted in are under it there, if it stands on something. */
    const first = (q: number, side: number, c: number, n: number) => [Math.floor((q + side / 2) / c - n / 2 + 0.02), Math.ceil((q + side / 2) / c - n / 2 - 0.02)]
    const under = (q: Vec2) => first(q.x, size.w, cx, across).flatMap((i) => (over ? [j0] : first(q.y, size.d, cz, deep)).map((j) => ({ i, j }))).find(({ i, j }) => goes(i, j))
    const to = places.find(under) ?? places[2]
    const { i, j } = under(to) ?? { i: i0, j: j0 }
    const most = Math.max(...roomsOf(spec).flatMap((list, k) => (k % N >= i && k % N < i + across && k / N >= j && k / N < j + deep ? list.filter((q) => Math.abs(q.lo - level) < LEVEL).map((q) => q.lo) : [])))
    best = { ...to, h: (most * size.ht) / spec.ht, fits: how }
  }
  return best && { x: best.x + 0, y: best.y + 0, h: best.h }
}
/** At a place between two others, and right up to one of those where it is near. */
const within = (q: number, a: number, b: number, w: number) => (b - a < w ? (a + b) / 2 : q - a < w / 2 + 0.12 ? a + w / 2 : b - q < w / 2 + 0.12 ? b - w / 2 : q)
/** Where it goes from one side of the room for it to the other: in the middle of what holds one, and evenly where that holds two or three. */
function along(q: number, a: number, b: number, w: number, ends?: boolean): number {
  const n = Math.floor((b - a + 0.01) / (w + 0.02))
  if (ends && n > 1) return q < (a + b) / 2 ? a + w / 2 + 0.02 : b - w / 2 - 0.02
  if (n > 3) return within(q, a, b, w)
  const each = (b - a) / Math.max(1, n)
  return a + (Math.max(0, Math.min(Math.max(1, n) - 1, Math.floor((q - a) / each))) + 0.5) * each
}
