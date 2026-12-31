// A thing as it is seen from right above: how high it is, at each place of it. A lamp is stood on the top of a desk, and not on the screen
// along the back of it; chairs go round a round table, and along a straight one; and what is made for a corner goes into it. Worked out
// from its shapes, once for each thing.

import type { ModelSpec } from './library'
import { bake } from './look3'
import type { Vec2 } from './types'

/** So many places each way. */
const N = 40
/** Two places that are as high as each other: near enough for something to stand on both. */
const LEVEL = 0.012

/** How high it is at each place, metres above its own foot, row by row from the back left. Less than nothing where there is none of it. */
type Heights = Float32Array
const known = new WeakMap<ModelSpec, Heights>()

function heightsOf(spec: ModelSpec): Heights {
  let out = known.get(spec)
  if (out) return out
  const hs = (out = new Float32Array(N * N).fill(-1))
  const [kx, kz] = [N / spec.w, N / spec.d]
  const put = (x: number, z: number, y: number) => {
    const i = Math.max(0, Math.min(N - 1, z)) * N + Math.max(0, Math.min(N - 1, x))
    if (y > hs[i]) hs[i] = y
  }
  for (const { form } of bake(spec)) {
    const { at, ix } = form
    for (let t = 0; t < ix.length; t += 3) {
      const [i, j, l] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3]
      const [ax, az] = [(at[i] + spec.w / 2) * kx, (at[i + 2] + spec.d / 2) * kz]
      const [bx, bz] = [(at[j] + spec.w / 2) * kx, (at[j + 2] + spec.d / 2) * kz]
      const [cx, cz] = [(at[l] + spec.w / 2) * kx, (at[l + 2] + spec.d / 2) * kz]
      // along its edges first: a screen on a desk is so thin that it would be between one place and the next
      for (const [px, pz, m, qx, qz, n] of [[ax, az, i, bx, bz, j], [bx, bz, j, cx, cz, l], [cx, cz, l, ax, az, i]]) {
        const steps = Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qz - pz)) * 2)
        for (let k = 0; k <= steps; k++) {
          const u = steps ? k / steps : 0
          put(Math.floor(px + (qx - px) * u), Math.floor(pz + (qz - pz) * u), at[m + 1] + (at[n + 1] - at[m + 1]) * u)
        }
      }
      const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
      // stood on its edge
      if (Math.abs(area) < 1e-9) continue
      const zEnd = Math.min(N - 1, Math.floor(Math.max(az, bz, cz) - 0.5))
      const xFrom = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5))
      const xEnd = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))
      for (let z = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5)); z <= zEnd; z++)
        for (let x = xFrom; x <= xEnd; x++) {
          const [px, pz] = [x + 0.5, z + 0.5]
          const u = ((bx - px) * (cz - pz) - (bz - pz) * (cx - px)) / area
          const v = ((cx - px) * (az - pz) - (cz - pz) * (ax - px)) / area
          if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue
          put(x, z, u * at[i + 1] + v * at[j + 1] + (1 - u - v) * at[l + 1])
        }
    }
  }
  // a top of glass is not drawn, and only the frame that it is in: what is as high as the thing all the way round it is so in the middle
  const round = Array.from({ length: N }, (_, k) => [k, (N - 1) * N + k, k * N, k * N + N - 1]).flat()
  if (spec.top && round.filter((i) => hs[i] > spec.ht - LEVEL).length > round.length * 0.95) hs.forEach((y, i) => (y < spec.ht - 0.05 ? (hs[i] = spec.ht) : 0))
  known.set(spec, hs)
  return hs
}

/** The part of it from one share of its width to another, and of its depth: how much of that there is anything of. */
function filled(h: Heights, x0: number, x1: number, z0: number, z1: number): number {
  let [n, all] = [0, 0]
  for (let z = Math.round(z0 * N); z < Math.round(z1 * N); z++)
    for (let x = Math.round(x0 * N); x < Math.round(x1 * N); x++) {
      all++
      if (h[z * N + x] >= 0) n++
    }
  return n / (all || 1)
}

/** A round table, or anything else that is as much round as it is across: none of it is in the corners, and all of its middle is there. */
export function isRound(spec: ModelSpec): boolean {
  if (Math.abs(spec.w - spec.d) > 0.08 * spec.w) return false
  const h = heightsOf(spec)
  const e = 0.1
  return filled(h, 0, e, 0, e) + filled(h, 1 - e, 1, 0, e) + filled(h, 0, e, 1 - e, 1) + filled(h, 1 - e, 1, 1 - e, 1) === 0 && filled(h, 0.35, 0.65, 0.35, 0.65) > 0.9 && filled(h, 0.45, 0.55, 0, 0.08) > 0.4 && filled(h, 0, 0.08, 0.45, 0.55) > 0.4
}

/** A table that came with its chairs, whose backs are higher than it is: how big the table itself is, and whether somebody who sat at a place round it would be in one of those. `x` and `y` are from the middle of it, and `size` is how big it is now. */
export function setOf(spec: ModelSpec, size: { w: number; d: number }): { w: number; d: number; taken: (x: number, y: number, by: number) => boolean } | undefined {
  if (!spec.top || spec.code !== 'TBL' || spec.ht < 0.8 || spec.ht > 1) return undefined
  const at = (i: number, all: number) => ((i + 0.5) / N - 0.5) * all
  const places = Array.from(heightsOf(spec), (h, i) => ({ h, x: at(i % N, size.w), y: at(Math.floor(i / N), size.d) }))
  const [table, backs] = [places.filter((q) => q.h > 0.65 && q.h < 0.79), places.filter((q) => q.h >= 0.79)]
  if (table.length < N * N * 0.2 || !backs.length) return undefined
  return { w: 2 * Math.max(...table.map((q) => Math.abs(q.x))) + size.w / N, d: 2 * Math.max(...table.map((q) => Math.abs(q.y))) + size.d / N, taken: (x, y, by) => backs.some((q) => Math.hypot(q.x - x, q.y - y) < by + 0.26) }
}

/** What is made to go in a corner says so in its name, and has the corner that goes there at its back: on the left of whoever looks at the front of it, or on the right. */
export function cornerOf(spec: ModelSpec, name: string): 'left' | 'right' | undefined {
  // but for the counter of a bar, which goes round the outside of one
  if (!/\bcorner\b/i.test(name) || spec.code === 'BAR') return undefined
  const h = heightsOf(spec)
  const e = 0.22
  const [fl, fr] = [filled(h, 0, e, 1 - e, 1), filled(h, 1 - e, 1, 1 - e, 1)]
  return Math.abs(fl - fr) < 0.3 ? undefined : fl > fr ? 'left' : 'right'
}

/** A side of a thing that another goes on from: the end of a hedge, or of a conveyor. Where the middle of it is, as shares of the width and the depth from the middle of the thing, which way is out, and half as broad as it is, in metres. */
export interface Mouth {
  x: number
  y: number
  out: { x: number; y: number }
  half: number
}
const mouths = new WeakMap<ModelSpec, Mouth[]>()
/** Where it goes on from: at both ends of what is as broad at the one as at the other, and at the two sides of a bend. Nothing, where it has no two ends that are alike. */
export function mouthsOf(spec: ModelSpec): Mouth[] {
  let found = mouths.get(spec)
  if (found) return found
  // from where to where it comes right up to each side of it, left, right, back and front: over its feet, which are broader than it is
  const sides = [0, 1, 2, 3].map(() => ({ lo: Infinity, hi: -Infinity }))
  const meet = (k: number, q: number) => Object.assign(sides[k], { lo: Math.min(sides[k].lo, q), hi: Math.max(sides[k].hi, q) })
  for (const { form } of bake(spec))
    for (let i = 0; i < form.at.length; i += 3) {
      const [x, y, z] = [form.at[i], form.at[i + 1], form.at[i + 2]]
      if (y < spec.ht * 0.3) continue
      if (x < 0.01 - spec.w / 2) meet(0, z)
      if (x > spec.w / 2 - 0.01) meet(1, z)
      if (z < 0.01 - spec.d / 2) meet(2, x)
      if (z > spec.d / 2 - 0.01) meet(3, x)
    }
  const broad = sides.map((s) => Math.max(0, s.hi - s.lo))
  const mouth = (k: number): Mouth => {
    const mid = (sides[k].lo + sides[k].hi) / 2
    const out = [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }][k]
    return { x: k < 2 ? out.x / 2 : mid / spec.w, y: k < 2 ? mid / spec.d : out.y / 2, out, half: broad[k] / 2 }
  }
  const alike = (a: number, b: number) => broad[a] > 0.012 && Math.abs(broad[a] - broad[b]) < Math.max(0.02, broad[a] * 0.15)
  found = []
  if (alike(0, 1) && Math.abs(sides[0].lo - sides[1].lo) < Math.max(0.02, broad[0] * 0.1)) {
    // leaf by leaf the two ends of a hedge are not quite the same, and a row of them is straight all the same
    const [l, r] = [mouth(0), mouth(1)]
    const y = (l.y + r.y) / 2
    found = [{ ...l, y }, { ...r, y }]
  }
  // round a bend it comes up to two sides that are next to each other, and no more than touches the others
  else for (const [a, b] of [[0, 2], [0, 3], [1, 2], [1, 3]]) if (alike(a, b) && Math.max(broad[1 - a], broad[5 - b]) < broad[a] * 0.3) found = [mouth(a), mouth(b)]
  mouths.set(spec, found)
  return found
}

/** The floor that it takes up, as shares of its width and depth: two pieces of what goes round a corner, for something may well stand in the crook of it. */
export function footOf(spec: ModelSpec, name: string): { x0: number; x1: number; z0: number; z1: number }[] {
  const whole = [{ x0: 0, x1: 1, z0: 0, z1: 1 }]
  const side = cornerOf(spec, name)
  if (!side) return whole
  const h = heightsOf(spec)
  // how far across the end of it comes that stands out into the room, and how deep the other is
  let [arm, deep] = [0, 0]
  for (let i = 0; i < N; i++) {
    const x = side === 'left' ? i : N - 1 - i
    if (h[(N - 2) * N + x] >= 0) arm = i + 1
    if (h[i * N + (side === 'left' ? N - 2 : 1)] >= 0) deep = i + 1
  }
  if (!arm || !deep || arm > N * 0.85 || deep > N * 0.85) return whole
  return [
    { x0: 0, x1: 1, z0: 0, z1: deep / N },
    side === 'left' ? { x0: 0, x1: arm / N, z0: deep / N, z1: 1 } : { x0: 1 - arm / N, x1: 1, z0: deep / N, z1: 1 },
  ]
}

/**
 * Where something `w` by `d` goes that is to stand on a thing near a place on it, and how high that is above the foot of the thing. All
 * of it is over one level part, clear of what is there already, and as near to the place as that can be had. Everything is in metres from
 * the middle of the thing: x along its width, y out to its front. `size`: how big the thing is, where that is not as it came.
 */
export function perch(spec: ModelSpec, size: { w: number; d: number; ht: number }, near: Vec2, w: number, d: number, taken: readonly { x: number; y: number; w: number; d: number }[] = []): { x: number; y: number; h: number } {
  const heights = heightsOf(spec)
  const up = size.ht / spec.ht
  const [cx, cz] = [size.w / N, size.d / N]
  // what is thin and high at the edge of a top is no place to stand anything, and nor is a hearth or a foot rail
  const areas = new Map<number, number>()
  for (const h of heights) if (h * up > 0.1 || h > spec.ht * 0.6) areas.set(Math.round(h / LEVEL), (areas.get(Math.round(h / LEVEL)) ?? 0) + 1)
  const wide = (h: number) => (areas.get(Math.round(h / LEVEL)) ?? 0) + (areas.get(Math.round(h / LEVEL) - 1) ?? 0) + (areas.get(Math.round(h / LEVEL) + 1) ?? 0) >= N * N * 0.04
  /** The squares that are under something stood there. */
  const below = (x: number, y: number) => {
    const [i0, i1] = [Math.round((x - w / 2 + size.w / 2) / cx), Math.round((x + w / 2 + size.w / 2) / cx) - 1]
    const [j0, j1] = [Math.round((y - d / 2 + size.d / 2) / cz), Math.round((y + d / 2 + size.d / 2) / cz) - 1]
    return { i0, i1: Math.max(i0, i1), j0, j1: Math.max(j0, j1) }
  }
  /** Whether it is level under all of it, and none of it hangs over an edge. */
  const isLevel = (x: number, y: number): boolean => {
    const { i0, i1, j0, j1 } = below(x, y)
    if (i0 < 0 || j0 < 0 || i1 >= N || j1 >= N) return false
    const h = heights[((j0 + j1) >> 1) * N + ((i0 + i1) >> 1)]
    if (h < 0 || !wide(h)) return false
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.abs(heights[j * N + i] - h) > LEVEL) return false
    return true
  }
  /** How high most of what is under it is: that, and not the rim of a hole for wires that is under a corner of it. */
  const highAt = (x: number, y: number): number => {
    const { i0, i1, j0, j1 } = below(x, y)
    const all: number[] = []
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) all.push(heights[j * N + i])
    return all.sort((a, b) => a - b)[all.length >> 1]
  }
  const clear = (x: number, y: number) => !taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 - 0.002 && Math.abs(t.y - y) < (t.d + d) / 2 - 0.002)
  const look = (free: boolean) => {
    let best: Vec2 | undefined
    let far = Infinity
    const ask = (x: number, y: number) => {
      const off = Math.hypot(x - near.x, y - near.y)
      if (off < far && (!free || clear(x, y)) && isLevel(x, y)) [best, far] = [{ x, y }, off]
    }
    const [ex, ey] = [size.w / 2 - w / 2, size.d / 2 - d / 2]
    if (ex < -0.005 || ey < -0.005) return undefined
    const within = (q: number, e: number) => Math.max(-e, Math.min(e, q)) + 0
    ask(within(near.x, ex), within(near.y, ey))
    if (!best) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) ask(within(i * cx - size.w / 2, ex), within(j * cz - size.d / 2, ey))
    return best
  }
  const found = look(true) ?? look(false)
  if (found) return { ...found, h: highAt(found.x, found.y) * up }
  // too big for it all round: in the middle of the biggest part that is level
  let [top, most] = [spec.ht, 0]
  for (const [k, n] of areas) if (n > most) [top, most] = [k * LEVEL, n]
  let [sx, sy, n] = [0, 0, 0]
  heights.forEach((h, i) => {
    if (Math.abs(h - top) > LEVEL * 1.5) return
    sx += (i % N) + 0.5
    sy += Math.floor(i / N) + 0.5
    n++
  })
  let high = 0
  heights.forEach((h) => (Math.abs(h - top) <= LEVEL * 1.5 ? (high = Math.max(high, h)) : 0))
  return n ? { x: (sx / n) * cx - size.w / 2, y: (sy / n) * cz - size.d / 2, h: high * up } : { x: 0, y: 0, h: size.ht }
}
