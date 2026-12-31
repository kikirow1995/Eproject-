// What a stretch of the outside of a house is faced with, where that is not what the rest of it has. The walls round a room are the room's,
// and nobody has drawn them: so this is kept beside them on the storey, by where it is, and goes along when they are moved, pulled about
// or taken away. A wall that was drawn as one says for itself what it is faced with (`Wall.clad`), and none of this is about that.

import { add, dist, dot, levelWalls, mul, norm, sub, v } from '../geom/geom'
import type { Facing, Level, Project, Room, Vec2 } from './types'

/** Nearer to a wall than this, and it is on it, metres. */
const NEAR = 0.02

export interface Line {
  a: Vec2
  b: Vec2
}

/** How much of a line another lies along, from the first end of it, metres: nothing if they are apart, or only meet. */
export function shares({ a, b }: Line, f: Line, near = NEAR): [number, number] | undefined {
  const L = dist(a, b)
  if (L < 0.05) return undefined
  const d = norm(sub(b, a))
  if ([f.a, f.b].some((q) => Math.abs((q.x - a.x) * -d.y + (q.y - a.y) * d.x) > near)) return undefined
  const on = [f.a, f.b].map((q) => dot(sub(q, a), d))
  const [lo, hi] = [Math.max(0, Math.min(...on)), Math.min(L, Math.max(...on))]
  return hi - lo < NEAR ? undefined : [lo < NEAR ? 0 : lo, hi > L - NEAR ? L : hi]
}

export const bare = (q: Vec2): Vec2 => ({ x: q.x, y: q.y })
/** So far along a line. */
export const at = ({ a, b }: Line, s: number): Vec2 => add(a, mul(norm(sub(b, a)), s))
export const closed = (r: Room) => !r.open && r.source !== 'zone'
export const sideOf = (poly: Vec2[], i: number): Line => ({ a: poly[i], b: poly[(i + 1) % poly.length] })

/** As much of a facing as lies along a line. */
export const partOf = (f: Facing, on: Line): Facing[] => {
  const o = shares(f, on)
  return o ? [{ a: bare(at(f, o[0])), b: bare(at(f, o[1])), clad: f.clad }] : []
}
/** Every stretch of the outside of a storey that is faced with something of its own, whichever way that is kept. */
export const facedOn = (l: Level): Facing[] => levelWalls(l).flatMap(({ a, b, clad }) => (clad ? [{ a: bare(a), b: bare(b), clad }] : []))
/** The same on a storey that is put up on the walls of this one. */
export function facedLike(src: Level, to: Level) {
  const all = joined(facedOn(src))
  if (all.length) to.facings = all
}

/** Those that go on from one another in the same thing are one. */
export function joined(list: Facing[]): Facing[] {
  const out: Facing[] = []
  for (const f of list) {
    let one = { a: bare(f.a), b: bare(f.b), clad: f.clad }
    for (let i = 0; i < out.length; ) {
      const x = out[i]
      const L = dist(one.a, one.b)
      const d = norm(sub(one.b, one.a))
      const off = [x.a, x.b].every((q) => Math.abs((q.x - one.a.x) * -d.y + (q.y - one.a.y) * d.x) < NEAR)
      const on = [x.a, x.b].map((q) => dot(sub(q, one.a), d))
      if (x.clad !== one.clad || !off || Math.min(...on) > L + NEAR || Math.max(...on) < -NEAR) {
        i++
        continue
      }
      const line = one
      one = { a: bare(at(line, Math.min(0, ...on))), b: bare(at(line, Math.max(L, ...on))), clad: one.clad }
      out.splice(i, 1)
      i = 0
    }
    out.push(one)
  }
  return out
}

/**
 * Where a side of a room is, now that the room has been altered: by its place in the outline or, where corners have come or gone, on the
 * sides that look the same way and are along it, the nearest first.
 */
function sidesNow(was: Vec2[], i: number, now: Vec2[]): { sides: Line[]; same: boolean } {
  const n = was.length
  if (now.length === n) {
    // an outline that has been traced again may start from another corner: it is matched as it lies about its own middle
    const middle = (list: Vec2[]) => mul(list.reduce((s, q) => add(s, q), v(0, 0)), 1 / list.length)
    const [m, k] = [middle(was), middle(now)]
    const off = (turn: number) => was.reduce((s, q, j) => s + dist(sub(q, m), sub(now[(j + turn) % n], k)), 0)
    let best = 0
    for (let turn = 1; turn < n; turn++) if (off(turn) < off(best) - 1e-6) best = turn
    return { sides: [sideOf(now, (i + best) % n)], same: true }
  }
  const mine = sideOf(was, i)
  const d = norm(sub(mine.b, mine.a))
  const far = (x: Line) => Math.abs((x.a.x - mine.a.x) * -d.y + (x.a.y - mine.a.y) * d.x)
  const sides = now.map((_, j) => sideOf(now, j)).filter((x) => dist(x.a, x.b) > 0.05 && dot(norm(sub(x.b, x.a)), d) > 0.98 && shares(mine, x, Infinity))
  return { sides: sides.sort((p, q) => far(p) - far(q)), same: false }
}
/** As much of a stretch of one line as lies beside any of some others, on those: each bit of it on the first that has it. */
function laidOn(line: Line, [s, e]: [number, number], sides: Line[]): Line[] {
  const out: Line[] = []
  let left: [number, number][] = [[s, e]]
  for (const side of sides) {
    const o = shares(line, side, Infinity)
    if (!o) continue
    left = left.flatMap(([p, q]): [number, number][] => {
      const [from, to] = [Math.max(p, o[0]), Math.min(q, o[1])]
      if (to - from < 0.05) return [[p, q]]
      const on = shares(side, { a: at(line, from), b: at(line, to) }, Infinity)
      if (on) out.push({ a: at(side, on[0]), b: at(side, on[1]) })
      return ([[p, from], [to, q]] as [number, number][]).filter(([x, y]) => y - x > 0.05)
    })
  }
  return out
}

/** The rooms of a storey as they are now: what the outside of them was faced with goes where their sides have gone. */
function followed(was: Level, now: Level, kept: Facing[]): Facing[] {
  const fresh = now.rooms.filter((r) => closed(r) && !was.rooms.some((x) => x.id === r.id)).map((r) => r.poly.map(bare))
  return joined(
    kept.flatMap((f): Facing[] => {
      let any = false
      const out = was.rooms.filter(closed).flatMap((r) =>
        r.poly.flatMap((_, i): Facing[] => {
          const side = sideOf(r.poly, i)
          const o = shares(side, f)
          if (!o) return []
          any = true
          const to = now.rooms.find((x) => x.id === r.id)
          if (!to || !closed(to)) return []
          const { sides, same } = sidesNow(r.poly, i, to.poly.map(bare))
          if (!same) return laidOn(side, o, sides).map((x) => ({ ...x, clad: f.clad }))
          const [L, N] = [dist(side.a, side.b), dist(sides[0].a, sides[0].b)]
          return [{ a: at(sides[0], (o[0] / L) * N), b: at(sides[0], (o[1] / L) * N), clad: f.clad }]
        }),
      )
      // on no room that there was: it is in nobody's way, and stays
      if (!any) return [f]
      // a room that has been divided is one of the two, and the other of them has some of the same wall
      return [...out, ...fresh.flatMap((poly) => poly.flatMap((_, i) => partOf(f, sideOf(poly, i))))]
    }),
  )
}

const alike = (p: Facing, q: Facing) => p.clad === q.clad && dist(p.a, q.a) < 1e-9 && dist(p.b, q.b) < 1e-9

/** After any change to a job: `d` is being changed, and `was` is how it was before. */
export function followFacings(d: Project, was: Project) {
  for (const b of was.buildings)
    for (const l of b.levels) {
      if (!l.facings?.length) continue
      const n = d.buildings.find((x) => x.id === b.id)?.levels.find((x) => x.id === l.id)
      const had = l.facings
      if (!n?.facings?.length || !n.rooms) continue
      const still = (r: Room) => n.rooms.some((x) => x.id === r.id && closed(x) === closed(r) && x.poly.length === r.poly.length && x.poly.every((q, i) => q.x === r.poly[i].x && q.y === r.poly[i].y))
      if (l.rooms.every(still)) continue
      // one that has been put there in this same change is where it is meant to be
      const now = n.facings.map((f) => ({ a: bare(f.a), b: bare(f.b), clad: f.clad }))
      const [old, fresh] = [now.filter((f) => had.some((x) => alike(x, f))), now.filter((f) => !had.some((x) => alike(x, f)))]
      const all = joined([...fresh, ...followed(l, n, old)])
      if (all.length) n.facings = all
      else delete n.facings
    }
}
