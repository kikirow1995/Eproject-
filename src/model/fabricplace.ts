// Where a pillar, a beam, a section of a wall or an open piece of ceiling goes when a place is tapped for it, and how big it has to be to
// fit there: a pillar from the ground up to the underside of whatever is over it, a beam from one wall to the other. What they are is in
// fabric.ts. landing.ts asks here for all of them, so that it is the same on the plan, in 3D, in Walk, and for the AI.

import { headAt, roofAt } from '../geom/attic'
import { closestOnSeg, dist, fromSite, levelBelow, levelWalls, pointInPoly, round, toSite, v, type WallSeg } from '../geom/geom'
import { enclosedRooms, inRegions, levelFootprint, subtract } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { fabricOf, isBuilt, type Fabric } from './fabric'
import { frame, roomSides, toFace, type Frame } from './faces'
import { groundHeight } from './ground'
import { askew, tidy, type Body, type How, type Landed, type Spot } from './landing'
import { footprint, standBy, under } from './stand'
import type { Asset, Building, Level, Project, Vec2 } from './types'

const QUARTER = Math.PI / 2
const mm = (n: number) => Math.round(n * 1000) / 1000 + 0
const near = (q: number, a: number, b: number) => Math.max(a, Math.min(b, q))
/** A place so far along a wall, and so far out from the middle of it. */
const offFace = (f: Frame, s: number, out: number): Vec2 => v(f.a.x + f.d.x * s + f.n.x * out, f.a.y + f.d.y * s + f.n.y * out)
/** A pillar no taller than this is a stump, and is as tall as it came instead. */
const STUMP = 0.1

type Site = Pick<Project, 'buildings' | 'assets' | 'ground'>

// ───────────────────────── What is over a place, and under it ─────────────────────────

/** The lowest storey of a building that is not a cellar: the one that the ground outside goes with. */
export const onTheGround = (b: Building): Level | undefined => [...b.levels].filter((x) => !x.attic && x.elevation > -0.6).sort((x, y) => x.elevation - y.elevation)[0]
const inRoom = (l: Level, q: Vec2) => enclosedRooms(l).some((r) => pointInPoly(q, r.poly))

/** How high over the site the underside of a storey is, where there is nothing of the building below it. */
export const undersideOf = (b: Building, l: Level): number => {
  const low = levelBelow(b, l)
  return low ? Math.min(l.elevation, low.elevation + low.height) : l.elevation
}
/** The storey that goes out over a place beside one below it. */
export function storeyOver(b: Building, l: Level, q: Vec2): Level | undefined {
  return b.levels.filter((x) => !x.attic && x.elevation > l.elevation + 0.5 && inRegions(q, levelFootprint(x))).sort((x, y) => x.elevation - y.elevation)[0]
}
/** The underside of whatever roof hangs out over a place outside, from the floor of a storey: the eaves. Nothing where there is none. */
function eavesOver(b: Building, l: Level, q: Vec2): number | undefined {
  const form = b.grounds ? null : roofForm(b)
  const all = form ? b.levels.filter((x) => !x.attic && x.elevation > l.elevation - 0.1).flatMap((x) => roofAt(form, q, x.id) ?? []) : []
  return all.length ? Math.min(...all) - l.elevation : undefined
}
/** How high there is over a place, from the floor of its storey: to a beam, to the ceiling, to the underside of a storey that goes out over it, or to the eaves. Nothing out in the open. */
export function topOver(p: Site, b: Building, l: Level, q: Vec2, not?: ReadonlySet<string>): number | undefined {
  const up = inRoom(l, q) ? undefined : storeyOver(b, l, q)
  const head = b.grounds ? undefined : inRoom(l, q) ? headAt(b, l, q) : up ? undersideOf(b, up) - l.elevation : eavesOver(b, l, q)
  const beams = p.assets.filter((a) => a.levelId === l.id && isBuilt(a, 'beam') && !not?.has(a.id) && under(a, q)).map((a) => a.h)
  const all = [...beams, ...(head === undefined ? [] : [head])].filter((h) => h > 0.3)
  return all.length ? mm(Math.min(...all)) : undefined
}
/** How high what is underfoot is at a place, from the floor of a storey: nought indoors, and out of doors the ground as it is there. */
export function footUnder(p: Site, b: Building, l: Level, q: Vec2): number {
  // things in the grounds are as high as the ground is there already
  if (b.grounds || l.rooms.some((r) => pointInPoly(q, r.poly))) return 0
  const roof = b.levels.filter((x) => !x.attic && x.elevation < l.elevation - 0.5 && inRoom(x, q)).sort((x, y) => y.elevation - x.elevation)[0]
  const y = roof ? roof.elevation + roof.height : groundHeight(p, toSite(b, q))
  return mm(y - l.elevation)
}

/** What of the storeys over one goes out past it, as an outline: where something is wanted to hold it up. */
export function overhangs(b: Building, l: Level): { level: Level; area: Vec2[][][] }[] {
  const own = levelFootprint(l)
  return b.levels.filter((x) => !x.attic && !l.attic && x.elevation > l.elevation + 0.5).flatMap((level) => {
    const area = subtract(levelFootprint(level), own).filter((reg) => reg[0]?.length > 2)
    return area.length ? [{ level, area }] : []
  })
}

// ───────────────────────── Whose it is ─────────────────────────

/** The part of the building that a place is meant for: what is put in the ground under a house that goes out over it is that house's, and goes where it goes. */
export function homeOf(p: Site, built: Fabric, at: Spot): Spot {
  const b = p.buildings.find((x) => x.id === at.buildingId)
  const l = b?.levels.find((x) => x.id === at.levelId)
  if (!b || !l) return at
  if (!b.grounds) {
    // up on a storey, and outside it with nothing below: it is from the ground that it goes up
    const low = onTheGround(b)
    const out = built.built === 'pillar' && low && low !== l && l.elevation > 1 && !at.on && !l.rooms.some((r) => pointInPoly(at, r.poly)) && !b.levels.some((x) => x.elevation < l.elevation && inRoom(x, at))
    return out ? { ...at, levelId: low.id, up: undefined } : at
  }
  const site = toSite(b, at)
  for (const h of p.buildings) {
    const low = h.grounds ? undefined : onTheGround(h)
    if (!low) continue
    const q = fromSite(h, site)
    const wanted = built.built === 'section' ? levelWalls(low).some((w) => w.out && closestOnSeg(q, w.a, w.b).d < 0.8) : inRoom(low, q) || !!storeyOver(h, low, q)
    if (!wanted) continue
    const out = at.out && ((n) => v(n.x - q.x, n.y - q.y))(fromSite(h, toSite(b, v(at.x + at.out.x, at.y + at.out.y))))
    return { ...at, buildingId: h.id, levelId: low.id, x: q.x, y: q.y, ...(out && { out }) }
  }
  return at
}

// ───────────────────────── Pillars ─────────────────────────

/** A wall that a pillar is brought to, and how far out from the middle of that the middle of it can be. `out`: the way that the outside is. */
interface Line {
  w: WallSeg
  offs: (half: number, out: number) => number[]
  pull: number
}
/** The ways that the walls by a place go. */
function wayOf(walls: readonly Pick<WallSeg, 'a' | 'b'>[], at: Vec2, max = Infinity): number | undefined {
  let best: { d: number; way: number } | undefined
  for (const w of walls) {
    const { d } = closestOnSeg(at, w.a, w.b)
    if (d < max && (!best || d < best.d - 0.01)) best = { d, way: Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) }
  }
  return best && askew(best.way, 0)
}

function pillar(p: Site, b: Building, l: Level, me: Body, at: Spot, how: How): Landed {
  const over = b.grounds ? undefined : storeyOver(b, l, at)
  const near1 = [...levelWalls(l), ...(over ? levelWalls(over) : []), ...(b.grounds ? [] : overhangs(b, l).flatMap((x) => levelWalls(x.level)))]
  const turn = how.held ? (how.turn ?? 0) : tidy((wayOf(near1, at, 4) ?? how.turn ?? 0) + (how.quarter ?? 0) * QUARTER)
  const base = askew(turn, 0)
  const flip = Math.abs(Math.sin(turn - base)) > 0.5
  const [hx, hy] = flip ? [me.d / 2, me.w / 2] : [me.w / 2, me.d / 2]
  const [c, s] = [Math.cos(base), Math.sin(base)]
  const local = (q: Vec2) => v(q.x * c + q.y * s, q.y * c - q.x * s)
  const q = local(at)
  const pull = how.held ? 0.12 : 0.3
  const lines: Line[] = [
    // in under the corner of what goes out over it: its outside level with the outside of that
    ...near1.filter((w) => !levelWalls(l).includes(w)).map((w) => ({ w, pull: pull + 0.1, offs: (half: number, out: number) => [out * (w.thickness / 2 - half)] })),
    // in a wall, or up against the side of it
    ...levelWalls(l).map((w) => ({ w, pull: Math.min(pull, 0.2), offs: (half: number) => [0, w.thickness / 2 + half, -w.thickness / 2 - half] })),
  ]
  const to = { x: Math.round(q.x * 20) / 20, y: Math.round(q.y * 20) / 20 }
  const best = { x: Infinity, y: Infinity }
  const bring = (k: 'x' | 'y', n: number, within: number, bias = 0) => {
    const d = Math.abs(n - q[k])
    if (d > within || d + bias >= best[k]) return
    best[k] = d + bias
    to[k] = n
  }
  for (const { w, offs, pull } of lines) {
    if (closestOnSeg(at, w.a, w.b).d > pull + Math.max(hx, hy) + 0.25) continue
    const [e, f] = [local(w.a), local(w.b)]
    const long = dist(e, f) || 1
    const out = w.out || w.faced || 1
    if (Math.abs(e.x - f.x) < 0.02) for (const o of offs(hx, (-(f.y - e.y) / long) * out)) bring('x', e.x + o, pull)
    else if (Math.abs(e.y - f.y) < 0.02) for (const o of offs(hy, ((f.x - e.x) / long) * out)) bring('y', e.y + o, pull)
  }
  // in line with the others that are there
  for (const a of p.assets) {
    if (a.levelId !== l.id || !isBuilt(a, 'pillar') || how.not?.has(a.id)) continue
    const o = local(a)
    if (Math.hypot(o.x - q.x, o.y - q.y) < 0.05) continue
    bring('x', o.x, how.held ? 0.08 : 0.15, 0.05)
    bring('y', o.y, how.held ? 0.08 : 0.15, 0.05)
  }
  const spot = v(mm(to.x * c - to.y * s), mm(to.x * s + to.y * c))
  const h = footUnder(p, b, l, spot)
  // the corner of it may be in under what its middle is beside, and the other way about
  const top = [spot, at, ...footprint({ ...spot, w: me.w * 0.9, d: me.d * 0.9, angle: turn })].map((o) => topOver(p, b, l, o, how.not)).filter((t) => t !== undefined)
  const ht = top.length ? mm(Math.min(...top) - h) : undefined
  return { ...spot, h, angle: turn, ...(!how.held && me.fit !== false && ht !== undefined && ht > STUMP && { size: { ht } }) }
}

/** How tall a pillar has to be to go from where its foot is up to what is over it. */
export function fitsUnder(p: Site, a: Asset): number | undefined {
  const b = p.buildings.find((x) => x.id === a.buildingId)
  const l = b?.levels.find((x) => x.id === a.levelId)
  if (!b || !l) return undefined
  const tops = [a, ...footprint({ ...a, w: a.w * 0.9, d: a.d * 0.9 })].map((q) => topOver(p, b, l, q, new Set([a.id]))).filter((t) => t !== undefined)
  const ht = tops.length ? mm(Math.min(...tops) - a.h) : 0
  return ht > STUMP ? ht : undefined
}

// ───────────────────────── Beams ─────────────────────────

/** From a place to what is in the way, one way and the other: the faces of the walls of the room that it is in, or the edges of what goes out over it. */
export function spanAt(b: Building, l: Level, q: Vec2, way: number): { lo: number; hi: number } | undefined {
  const room = enclosedRooms(l).filter((r) => pointInPoly(q, r.poly))
  const over = room.length || b.grounds ? undefined : storeyOver(b, l, q)
  const ring = room.length ? room.sort((x, y) => size(x.poly) - size(y.poly))[0].poly : over && subtract(levelFootprint(over), levelFootprint(l)).find((reg) => inRegions(q, [reg]))?.[0]
  if (!ring) return undefined
  const d = v(Math.cos(way), Math.sin(way))
  const walls = levelWalls(l)
  let [lo, hi] = [-Infinity, Infinity]
  ring.forEach((e, i) => {
    const f = ring[(i + 1) % ring.length]
    const [ex, ey] = [f.x - e.x, f.y - e.y]
    const det = d.x * ey - d.y * ex
    if (Math.abs(det) < 1e-6) return
    const t = ((e.x - q.x) * ey - (e.y - q.y) * ex) / det
    const k = ((e.x - q.x) * d.y - (e.y - q.y) * d.x) / det
    if (k < -1e-6 || k > 1 + 1e-6) return
    const hit = v(q.x + d.x * t, q.y + d.y * t)
    const wall = walls.find((w) => closestOnSeg(hit, w.a, w.b).d < 0.06)
    const thick = ((wall?.thickness ?? 0) / 2) * (Math.hypot(ex, ey) / Math.abs(det))
    if (t > 0) hi = Math.min(hi, t - thick)
    else lo = Math.max(lo, t + thick)
  })
  return Number.isFinite(lo) && Number.isFinite(hi) && hi - lo > 0.1 ? { lo, hi } : undefined
}
const size = (poly: readonly Vec2[]) => Math.abs(poly.reduce((s, a, i) => s + a.x * poly[(i + 1) % poly.length].y - poly[(i + 1) % poly.length].x * a.y, 0))

function beam(p: Site, b: Building, l: Level, me: Body, at: Spot, how: How): Landed {
  const fit = !how.held && me.fit !== false
  const over = topOver(p, b, l, at, new Set([...(how.not ?? []), ...p.assets.filter((a) => isBuilt(a, 'beam')).map((a) => a.id)]))
  if (over === undefined && fit) {
    // out in the open it goes across from the top of one pillar to the next
    const posts = p.assets.filter((a) => a.levelId === l.id && isBuilt(a, 'pillar'))
    let best: { d: number; x: Asset; y: Asset } | undefined
    posts.forEach((x, i) => {
      for (const y of posts.slice(i + 1)) {
        const { d } = closestOnSeg(at, x, y)
        if (d < (best?.d ?? 0.6) && dist(x, y) > 0.3) best = { d, x, y }
      }
    })
    if (best) {
      const { x, y } = best
      const [mid, angle] = [v(mm((x.x + y.x) / 2), mm((x.y + y.y) / 2)), tidy(Math.atan2(y.y - x.y, y.x - x.x))]
      return { ...mid, h: mm(Math.max(x.h + x.ht, y.h + y.ht)), angle, size: { w: mm(dist(x, y) + Math.max(x.w, y.w)) } }
    }
  }
  const walls = [...levelWalls(l), ...overhangs(b, l).flatMap((x) => levelWalls(x.level))]
  const base = wayOf(walls, at, 12) ?? 0
  let way = how.held ? (how.turn ?? base) : base
  if (!how.held) {
    // the shorter way across, which is the way that one goes to hold anything up
    const [e, f] = [base, base + QUARTER].map((k) => spanAt(b, l, at, k))
    const across = e && f && f.hi - f.lo < e.hi - e.lo - 0.05 ? 1 : 0
    way = tidy(base + (across + (how.quarter ?? 0)) * QUARTER)
  }
  const [c, s] = [Math.cos(way), Math.sin(way)]
  // so many steps from the wall that it is along, and in the middle where that is near
  const side = spanAt(b, l, at, way + QUARTER)
  const room = side && side.hi - side.lo
  const off = side ? ((d) => (Math.abs(d - room! / 2) < 0.12 ? room! / 2 : near(round(d, 0.05), Math.min(me.d / 2, room! / 2), Math.max(room! / 2, room! - me.d / 2))))(-side.lo) + side.lo : 0
  const q = v(at.x - s * off, at.y + c * off)
  const along = spanAt(b, l, q, way)
  const w = fit && along ? mm(along.hi - along.lo) : me.w
  const mid = along ? (fit || w > along.hi - along.lo ? (along.lo + along.hi) / 2 : near(0, along.lo + w / 2, along.hi - w / 2)) : 0
  const h = Math.max(0, mm((over ?? 2.4 + me.ht) - me.ht))
  return { x: mm(q.x + c * mid), y: mm(q.y + s * mid), h, angle: way, ...(fit && along && { size: { w } }) }
}

// ───────────────────────── A section of a wall ─────────────────────────

/** One face of a wall, as far as it goes on in a line, whatever rooms are behind it: how thick the wall is, and where along it the face starts and ends. */
export interface WallSide {
  a: Vec2
  b: Vec2
  thick: number
  from: number
  to: number
  outside: boolean
}
/** The face of a wall by a place, seen from the side that the place is on, or from the side that `out` looks out of. */
export function wallSideAt(b: Building, l: Level, at: Vec2, max: number, out?: Vec2): WallSide | undefined {
  const rooms = enclosedRooms(l)
  const inside = rooms.filter((r) => pointInPoly(at, r.poly))
  const sides: { a: Vec2; b: Vec2; outside: boolean }[] = []
  for (const r of inside.length && !out ? inside : rooms)
    for (const s of roomSides(r)) {
      if (inside.includes(r) || out) sides.push({ ...s, outside: false })
      if (!inside.includes(r) || out) sides.push({ a: s.b, b: s.a, outside: true })
    }
  for (const w of l.walls ?? []) sides.push({ a: w.a, b: w.b, outside: !inRoom(l, at) }, { a: w.b, b: w.a, outside: !inRoom(l, at) })
  const walls = levelWalls(l)
  const reach = (s: { a: Vec2; b: Vec2 }) => closestOnSeg(at, s.a, s.b).d
  const best = sides
    .filter((s) => {
      const f = frame(s)
      return reach(s) < max && (out ? f.n.x * out.x + f.n.y * out.y > 0.7 : toFace(f, at).off > -0.12)
    })
    .sort((s, t) => reach(s) - reach(t))[0]
  if (!best) return undefined
  const f = frame(best)
  const s0 = toFace(f, at).s
  // a face that is the other side of a room is not the outside of the house
  const beyond = offFace(f, near(s0, 0.02, f.L - 0.02), 0.3)
  const outside = !inRoom(l, beyond)
  // on past the corners of the rooms that are behind it, as far as the wall goes on in the same line
  const on = walls.flatMap((w) => {
    const [e, g] = [toFace(f, w.a), toFace(f, w.b)]
    return Math.abs(e.off) < 0.03 && Math.abs(g.off) < 0.03 ? [{ lo: Math.min(e.s, g.s), hi: Math.max(e.s, g.s), thick: w.thickness }] : []
  })
  const own = on.find((w) => s0 > w.lo - 0.02 && s0 < w.hi + 0.02) ?? on[0]
  if (!own) return undefined
  let [lo, hi] = [own.lo, own.hi]
  const clear = (s: number) => (outside ? !inRoom(l, offFace(f, s, own.thick / 2 + 0.06)) : inRoom(l, offFace(f, s, own.thick / 2 + 0.06)))
  for (let n = 0; n < on.length; n++)
    for (const w of on) {
      if (w.lo < hi + 0.03 && w.hi > hi + 0.01 && clear(hi + 0.02) && clear(hi - 0.02)) hi = w.hi
      if (w.hi > lo - 0.03 && w.lo < lo - 0.01 && clear(lo - 0.02) && clear(lo + 0.02)) lo = w.lo
    }
  // indoors the walls that go off from this one cut it short
  if (!outside) for (const w of walls) {
    const [e, g] = [toFace(f, w.a), toFace(f, w.b)]
    if (Math.max(e.off, g.off) < own.thick / 2 + 0.1 || Math.abs(e.s - g.s) > 0.05) continue
    if (Math.min(e.off, g.off) > own.thick / 2) continue
    if (e.s > lo + 0.1 && e.s < s0) lo = e.s
    if (e.s < hi - 0.1 && e.s > s0) hi = e.s
  }
  const half = own.thick / 2
  const open = (s: number) => (outside ? !inRoom(l, offFace(f, s, half + 0.06)) : inRoom(l, offFace(f, s, half + 0.06)))
  const at0 = open(lo - half - 0.06) ? lo - half : lo + half
  const at1 = open(hi + half + 0.06) ? hi + half : hi - half
  return { a: best.a, b: best.b, thick: own.thick, from: mm(at0), to: mm(at1), outside }
}
/** How high the face of a wall goes at a place, from the floor: outside it goes on up to the storey over it, or to the eaves. `deep`: how far out from it there has to be room for what is put on it. */
export function wallTop(b: Building, l: Level, s: WallSide, along: number, deep = 0): number {
  const f = frame(s)
  const q = offFace(f, along, s.outside ? -s.thick / 2 - 0.05 : s.thick / 2 + 0.05)
  if (!s.outside) return mm(headAt(b, l, q))
  const up = b.levels.filter((x) => !x.attic && x.elevation > l.elevation + 0.5).sort((x, y) => x.elevation - y.elevation)[0]
  if (up && inRegions(offFace(f, along, -0.2), levelFootprint(up))) return mm(up.elevation - l.elevation)
  const eaves = eavesOver(b, l, offFace(f, along, s.thick / 2 + deep + 0.01))
  return mm(eaves !== undefined && eaves > l.height / 2 ? Math.min(l.height, eaves) : l.height)
}

/** What the edges of a section are brought to: the ends of the wall, the sides of doors and windows, and other sections. */
function edgesOn(p: Site, l: Level, s: WallSide, not?: ReadonlySet<string>): number[] {
  const f = frame(s)
  const at = (x: { x: number; y: number }, half: number, tol: number) => {
    const q = toFace(f, x)
    return Math.abs(q.off) < tol ? [q.s - half, q.s + half] : []
  }
  return [s.from, s.to, ...l.openings.flatMap((o) => at(o, o.width / 2, 0.16)), ...p.assets.filter((a) => a.levelId === l.id && isBuilt(a, 'section') && !not?.has(a.id)).flatMap((a) => at(a, a.w / 2, s.thick / 2 + a.d))]
}

function section(p: Site, b: Building, l: Level, me: Body, at: Spot, how: How): Landed | undefined {
  if (b.grounds) return undefined
  const side = wallSideAt(b, l, at, at.surface === 'wall' ? 0.8 : how.held ? 1.6 : 2, at.surface === 'wall' ? at.out : undefined)
  if (!side) return undefined
  const f = frame(side)
  const q = toFace(f, at)
  const long = side.to - side.from
  let s = me.w >= long - 0.01 ? (side.from + side.to) / 2 : near(round(q.s, 0.05), side.from + me.w / 2, side.to - me.w / 2)
  let least = how.held ? 0.08 : 0.15
  for (const e of edgesOn(p, l, side, how.not))
    for (const k of [-1, 1]) {
      const to = e + (k * me.w) / 2
      if (Math.abs(to - q.s) < least && to - me.w / 2 > side.from - 0.02 && to + me.w / 2 < side.to + 0.02) {
        least = Math.abs(to - q.s)
        s = to
      }
    }
  const top = wallTop(b, l, side, near(s, side.from, side.to), me.d)
  let h = me.h ?? 0
  const over = !how.held && h + me.ht > top + 0.001 && me.ht >= top - 0.3
  if (at.up !== undefined && me.ht < top - 0.02) {
    h = near(round(at.up - me.ht / 2, 0.05), 0, top - me.ht)
    if (h < 0.15) h = 0
    else if (top - me.ht - h < 0.15) h = top - me.ht
  }
  const to = standBy({ a: side.a, b: side.b, thickness: side.thick }, s, me.d)
  // one that is as tall as the wall goes in under the eaves, and is no taller than that
  return { x: to.x, y: to.y, h: mm(h), angle: tidy(to.angle), by: 'wall', ...(over && { size: { ht: mm(top - h) } }) }
}

/** The wall that a section is on, and where along that it is. */
export function sectionOn(p: Site, a: Asset): { b: Building; l: Level; side: WallSide; s: number } | undefined {
  const b = p.buildings.find((x) => x.id === a.buildingId)
  const l = b?.levels.find((x) => x.id === a.levelId)
  if (!b || !l) return undefined
  // which way it looks: with its front to whoever sees it
  const n = v(-Math.sin(a.angle), Math.cos(a.angle))
  const side = wallSideAt(b, l, v(a.x - n.x * (a.d / 2), a.y - n.y * (a.d / 2)), 0.6, n)
  return side && { b, l, side, s: toFace(frame(side), a).s }
}

// ───────────────────────── An open piece of ceiling ─────────────────────────

/** Whether there is a ceiling over a place that can be left open. */
const ceiled = (b: Building, l: Level, q: Vec2) => {
  const r = b.grounds || l.attic ? undefined : enclosedRooms(l).filter((x) => pointInPoly(q, x.poly)).sort((x, y) => size(x.poly) - size(y.poly))[0]
  return r && Math.abs(headAt(b, l, q) - l.height) < 0.02 ? r : undefined
}
function openCeiling(b: Building, l: Level, me: Body, at: Spot, how: How): Landed | undefined {
  const r = ceiled(b, l, at)
  if (!r) return undefined
  const turn = how.held ? (how.turn ?? 0) : tidy((wayOf(roomSides(r), at) ?? 0) + (how.quarter ?? 0) * QUARTER)
  const all = wholeCeiling(l, r.poly, turn)
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const [x, y] = [at.x * c + at.y * s, at.y * c - at.x * s]
  const [w, d] = how.held ? [me.w, me.d] : [Math.min(me.w, all.w), Math.min(me.d, all.d)]
  const put = (q: number, mid: number, room: number, own: number) => (Math.abs(q - mid) < 0.12 || own >= room ? mid : near(round(q, 0.05), mid - (room - own) / 2, mid + (room - own) / 2))
  const [u, k] = [put(x, all.u, all.w, w), put(y, all.v, all.d, d)]
  return { x: mm(u * c - k * s), y: mm(u * s + k * c), h: mm(l.height), angle: turn, ...((w !== me.w || d !== me.d) && { size: { w: mm(w), d: mm(d) } }) }
}
/** The whole of a ceiling between the faces of its walls, as a size and a middle, the way that is turned. */
function wholeCeiling(l: Level, poly: readonly Vec2[], turn: number) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const pts = poly.map((q) => v(q.x * c + q.y * s, q.y * c - q.x * s))
  const walls = levelWalls(l)
  const thick = (Math.max(0, ...poly.map((q, i) => ((m) => walls.find((w) => closestOnSeg(m, w.a, w.b).d < 0.06)?.thickness ?? 0)(v((q.x + poly[(i + 1) % poly.length].x) / 2, (q.y + poly[(i + 1) % poly.length].y) / 2)))) || 0.1) / 2
  const [x0, x1, y0, y1] = [Math.min(...pts.map((q) => q.x)) + thick, Math.max(...pts.map((q) => q.x)) - thick, Math.min(...pts.map((q) => q.y)) + thick, Math.max(...pts.map((q) => q.y)) - thick]
  return { u: (x0 + x1) / 2, v: (y0 + y1) / 2, w: mm(x1 - x0), d: mm(y1 - y0) }
}

// ───────────────────────── All of them ─────────────────────────

/** Where one goes, or nothing where there is no wall or no ceiling there for it. */
export function landFabric(p: Site, me: Body, at: Spot, how: How, built: Fabric): Landed | undefined {
  const b = p.buildings.find((x) => x.id === at.buildingId)
  const l = b?.levels.find((x) => x.id === at.levelId)
  if (!b || !l) return undefined
  switch (built.built) {
    case 'pillar':
      return pillar(p, b, l, me, at, how)
    case 'beam':
      return beam(p, b, l, me, at, how)
    case 'section':
      return section(p, b, l, me, at, how)
    default:
      return openCeiling(b, l, me, at, how)
  }
}

/** One made to fit where it is: a pillar up to what is over it, a beam from wall to wall, a section over all of its wall or from top to bottom of it, and all of a ceiling. */
export type Fit = 'up' | 'across' | 'wall' | 'tall' | 'room'
export function fitsOf(a: Asset): { id: Fit; label: string }[] {
  const f = fabricOf(a)
  if (f?.built === 'pillar') return [{ id: 'up', label: 'Up to what is over it' }]
  if (f?.built === 'beam') return [{ id: 'across', label: 'Wall to wall' }, { id: 'up', label: 'Up to the ceiling' }]
  if (f?.built === 'section') return [{ id: 'wall', label: 'Whole wall' }, { id: 'tall', label: 'Top to bottom' }]
  return f ? [{ id: 'room', label: 'Whole ceiling' }] : []
}
export function fitted(p: Site, a: Asset, fit: Fit): Pick<Asset, 'x' | 'y' | 'h' | 'w' | 'd' | 'ht'> | undefined {
  const b = p.buildings.find((x) => x.id === a.buildingId)
  const l = b?.levels.find((x) => x.id === a.levelId)
  if (!b || !l) return undefined
  const was = { x: a.x, y: a.y, h: a.h, w: a.w, d: a.d, ht: a.ht }
  if (fit === 'up' && isBuilt(a, 'pillar')) {
    const ht = fitsUnder(p, a)
    return ht ? { ...was, ht } : undefined
  }
  if (fit === 'up') {
    const top = topOver(p, b, l, a, new Set(p.assets.filter((x) => isBuilt(x, 'beam')).map((x) => x.id)))
    return top === undefined ? undefined : { ...was, h: mm(top - a.ht) }
  }
  if (fit === 'across') {
    const s = spanAt(b, l, a, a.angle)
    if (!s) return undefined
    const mid = (s.lo + s.hi) / 2
    return { ...was, x: mm(a.x + Math.cos(a.angle) * mid), y: mm(a.y + Math.sin(a.angle) * mid), w: mm(s.hi - s.lo) }
  }
  if (fit === 'room') {
    const r = ceiled(b, l, a)
    if (!r) return undefined
    const all = wholeCeiling(l, r.poly, a.angle)
    const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
    return { ...was, x: mm(all.u * c - all.v * s), y: mm(all.u * s + all.v * c), w: all.w, d: all.d }
  }
  const on = sectionOn(p, a)
  if (!on) return undefined
  const { side } = on
  const s = fit === 'wall' ? (side.from + side.to) / 2 : on.s
  const to = standBy({ a: side.a, b: side.b, thickness: side.thick }, s, a.d)
  const top = wallTop(b, l, side, near(s, side.from + 0.02, side.to - 0.02), a.d)
  return fit === 'wall' ? { ...was, x: to.x, y: to.y, w: mm(side.to - side.from) } : { ...was, h: 0, ht: top }
}
