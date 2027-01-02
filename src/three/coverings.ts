// What somebody has chosen to have on the walls, the floors, the ceilings and the roof of a building, as it goes on in 3D. Where nothing has
// been chosen, or what was chosen is not here yet, there is what such a place has by itself, and none of this has any part in it.

import * as THREE from 'three'
import { headAlong } from '../geom/arch'
import { closestOnSeg, dist, dot, levelAbove, norm, openingsOnWall, sub, v, type WallSeg } from '../geom/geom'
import { headUnder, slopeBreaks } from '../geom/attic'
import { openRoof, underRoof } from '../geom/glass'
import { cutOut, inRegions, levelFootprint, roomFloor } from '../geom/regions'
import { roofForm, type RoofForm } from '../geom/roof'
import { slopeOver } from '../geom/roofwindows'
import { kept } from '../geom/still'
import { libOf, shelfNow, usesOf } from '../model/library'
import { nearestFinish, surfaceOf, type Surface } from '../model/surfaces'
import type { Building, ID, Level, Project, Room, Vec2 } from '../model/types'
import { isFaced, lowWall } from './glass'
import { facesOf } from './inside'
import { mapped, ringOf, toShape, wallFace, type Panel } from './solid'

type Owner = Pick<Project, 'lib'>
/** Finds a finish by what it goes by: nothing for one that nobody here knows, or not yet. */
export type Find = (id: ID | undefined) => Surface | undefined
export const finder = (p?: Owner): Find => (id) => (id ? surfaceOf(id, p) : undefined)

/** Shapes put by, each with those that are to be covered with the same. */
export class Piles {
  private all = new Map<ID, { s: Surface; list: THREE.BufferGeometry[] }>()
  of(s: Surface): THREE.BufferGeometry[] {
    let x = this.all.get(s.id)
    if (!x) this.all.set(s.id, (x = { s, list: [] }))
    return x.list
  }
  each(to: (list: THREE.BufferGeometry[], s: Surface) => void) {
    for (const { s, list } of this.all.values()) if (list.length) to(list, s)
  }
}

/** Whether a wall in this is of brick, and so has something to carry the brick over its doors and windows. */
export const isBrick = (b: Building, s: Surface | undefined): boolean => (s ? nearestFinish(s) : (b.finish ?? 'brick')) === 'brick'

/**
 * The way that the boards and tiles of a storey are laid: along the walls round the outside of it, the longer way of it. It is one way for
 * the whole of the storey, so that the same floor in two rooms is one floor, and it goes round with the building.
 */
export function layOf(walls: WallSeg[]): Vec2 {
  const ways: { d: Vec2; L: number }[] = []
  for (const w of walls) {
    const L = dist(w.a, w.b)
    if (!w.out || L < 0.05) continue
    const e = norm(sub(w.b, w.a))
    // the same whichever end of it is taken for the first
    const d = e.x < -1e-6 || (Math.abs(e.x) <= 1e-6 && e.y < 0) ? v(-e.x, -e.y) : e
    const had = ways.find((x) => Math.abs(dot(x.d, d)) > 0.9998)
    if (had) had.L += L
    else ways.push({ d, L })
  }
  return ways.reduce((m, x) => (x.L > m.L * 1.02 || (x.L > m.L * 0.98 && x.d.x > m.d.x + 1e-3) ? x : m), { d: v(1, 0), L: 0 }).d
}

/** Turn the pattern on a shape that lies flat, measured out in metres, to run along a way. */
export function runAlong(g: THREE.BufferGeometry, way: Vec2): THREE.BufferGeometry {
  const uv = g.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    const [x, y] = [uv.getX(i), uv.getY(i)]
    uv.setXY(i, x * way.x + y * way.y, y * way.x - x * way.y)
  }
  return g
}

/** The way that the longest side of something on the ground goes, on a shape that is put down with its y the other way up. `round`: it comes back to where it starts. */
export function longWay(pts: readonly Vec2[], round = true): Vec2 {
  let [way, most] = [v(1, 0), 0]
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]
    const L = dist(a, b)
    if (L <= most + 0.01 || (!round && i === pts.length - 1)) return
    most = L
    way = norm(v(b.x - a.x, a.y - b.y))
  })
  return way
}

/** How far off the plaster it is: under the soft shadows in the corners, which are twice as far. */
const OFF = 0.001
/** And off the outside of a wall of the house that a room of glass is built against, which has its facing on. */
const OFF_FACING = 0.0155

/**
 * The walls of a room lined with what was chosen for them, from the floor to the ceiling and round whatever is in them. `form`: the roof, where
 * the room is up in it. `faced`: only those that have the facing of the house on that side, as the one has that a room of glass is built against, or only the others.
 */
export function lining(b: Building, l: Level, r: Room, walls: WallSeg[], form: RoofForm | null, faced: boolean): THREE.BufferGeometry[] {
  const roof = faced ? openRoof(b, l, r) : undefined
  return roomFloor(l, r).flatMap((reg) =>
    reg.flatMap((ring, k) =>
      facesOf(walls, ring, k > 0).flatMap((f) => {
        const high = f.wall.make ? lowWall(f.wall.make, l.height) : l.height
        if (high < 0.02 || isFaced(f.wall, f.n) !== faced) return []
        // set out from the end that puts its face into the room
        const flip = dot(v(-(f.b.y - f.a.y), f.b.x - f.a.x), f.n) < 0
        const [a, c] = flip ? [f.b, f.a] : [f.a, f.b]
        const L = dist(a, c)
        const d = norm(sub(c, a))
        const on = (s: number, out: number) => v(a.x + d.x * s + f.n.x * out, a.y + d.y * s + f.n.y * out)
        // there it goes on up past the ceiling next door, and so do the windows of the storey over that
        const storeys = roof ? b.levels.filter((x) => x === l || (!x.attic && x.elevation > l.elevation)) : [l]
        const holes = storeys
          .flatMap((x) => openingsOnWall(x, f.wall).map(({ o }) => ({ o, up: x.elevation - l.elevation, most: roof ? Infinity : high })))
          .map(({ o, up, most }): Panel => {
            const s = dot(sub(o, a), d)
            return { s0: Math.max(0, s - o.width / 2), s1: Math.min(L, s + o.width / 2), y0: Math.max(0, up + o.sill), y1: Math.min(most, up + o.sill + o.height), top: o.arch && headAlong(o, s, Math.max(0, s - o.width / 2), Math.min(L, s + o.width / 2))?.map((q) => v(q.x, up + q.y)) }
          })
          .filter((g) => g.s1 - g.s0 > 0.005 && g.y1 - g.y0 > 0.005)
          .sort((x, y) => x.s0 - y.s0)
        const off = faced ? OFF_FACING : OFF
        const place = new THREE.Matrix4().makeBasis(new THREE.Vector3(d.x, 0, d.y), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-d.y, 0, d.x)).setPosition(a.x + f.n.x * off, 0, a.y + f.n.y * off)
        const top = form
          ? (s: number) => headUnder(form, l, on(s, 0.02)) - 0.02
          : roof && ((s: number) => Math.min(underRoof(b, l, roof, on(s, 0.05)), houseTo(b, l, on(s, -0.002), on(s, -f.wall.thickness / 2 - 0.03))))
        // a hair past its ends, or the plaster shows through as a line of dots between this and what is next to it
        return (top ? upTo(top, L, holes) : wallFace({ s0: -OFF, s1: L + OFF, y0: 0, y1: high }, holes)).map((x) => mapped(new THREE.ShapeGeometry(x).applyMatrix4(place)))
      }),
    ),
  )
}

/** How high the wall of a house goes over the floor of a storey, at a place on the face of it and one just behind that: up through whatever stands on it, and up the end of the roof over that. */
function houseTo(b: Building, l: Level, face: Vec2, behind: Vec2): number {
  let on = l
  for (let up = levelAbove(b, l); up && !up.attic && inRegions(behind, levelFootprint(up)); up = levelAbove(b, up)) on = up
  const h = slopeOver(roofForm(b)?.over ?? [], on.id, face)?.h ?? 0
  return Math.max(on.elevation + on.height, h - 0.02) - l.elevation
}

/** The face of a wall that is as high as the slope of a roof is over it. */
function upTo(high: (s: number) => number, L: number, holes: Panel[]): THREE.Shape[] {
  const top = (s: number) => Math.max(0, high(s))
  const breaks = slopeBreaks(v(0, 0), v(L, 0), (q) => top(q.x), 0.04).map((q) => v(q.x, top(q.x)))
  if (!breaks.some((q) => q.y > 0.03)) return []
  breaks[0] = v(-OFF, breaks[0].y)
  breaks[breaks.length - 1] = v(L + OFF, breaks[breaks.length - 1].y)
  const line = [v(-OFF, 0), v(L + OFF, 0), ...breaks.reverse()].filter((q, i, all) => i === 0 || dist(q, all[i - 1]) > 0.002)
  return cutOut(line, holes.map(ringOf)).map(toShape)
}

/** What the wall that a door or a window is in is faced with, where that was drawn with a facing of its own. */
export const facingAt = (walls: WallSeg[], o: Vec2): ID | undefined => walls.find((w) => w.clad && closestOnSeg(o, w.a, w.b).d < 0.06)?.clad

/** Whether a wall goes straight on from one end of another as something else is faced. */
export const goesOn = (walls: WallSeg[], w: WallSeg, end: Vec2): boolean =>
  walls.some((x) => x !== w && x.out && x.clad !== w.clad && Math.min(dist(x.a, end), dist(x.b, end)) < 0.02 && Math.abs(dot(norm(sub(x.b, x.a)), norm(sub(w.b, w.a)))) > 0.999)

/** What the wall is faced with that the end of a roof goes up from, where that was drawn with a facing of its own. */
export function facingUnder(walls: WallSeg[], a: Vec2, b: Vec2): ID | undefined {
  const mid = v((a.x + b.x) / 2, (a.y + b.y) / 2)
  const d = norm(sub(b, a))
  return walls.find((w) => {
    if (!w.clad || !w.out) return false
    const e = norm(sub(w.b, w.a))
    const q = sub(mid, w.a)
    const s = dot(q, e)
    return Math.abs(dot(d, e)) > 0.99 && s > 0 && s < dist(w.a, w.b) && Math.abs(q.x * -e.y + q.y * e.x) < w.thickness / 2 + 0.1
  })?.clad
}

// ───────────────────────── Knowing when it has changed ─────────────────────────

let last = 0
const numbers = new WeakMap<object, number>()
/** A number for each thing out of the library as it is now: one that has been changed is another thing. */
function numberOf(x: object): number {
  let n = numbers.get(x)
  if (n === undefined) numbers.set(x, (n = ++last))
  return n
}
const mark = (id: ID, p: Owner): string => {
  const t = libOf(p, id)
  return t?.spec.t === 'texture' ? `${id}:${numberOf(t)}` : ''
}
const worn = new WeakMap<Building, { lib: Project['lib']; shelf: unknown; s: string }>()
/** Which finishes there are on a building that can be had by now, and as what: with another answer than before, it has to be put up again. Nothing on it out of the library: nothing. */
export function wornBy(b: Building, p: Owner): string {
  const make = () => ({ lib: p.lib, shelf: shelfNow(), s: [...usesOf({ buildings: [b], lib: p.lib })].map((id) => mark(id, p)).join('') })
  const had = kept(worn, b, make)
  if (had.lib === p.lib && had.shelf === shelfNow()) return had.s
  const now = make()
  worn.set(b, now)
  return now.s
}
/** The same of the ground or of the roads. */
export const wornOn = (list: readonly { look?: ID }[] | undefined, p: Owner): string => (list ?? []).map((x) => (x.look ? mark(x.look, p) : '')).join('')
