// Where something goes when a place is tapped for it, or it is let go of there. By a wall it has its back to the wall and faces the room. In
// a row it goes edge to edge with the one beside it, and on round the corner. What stands on tables goes on the table, a chair goes up to
// one, and what hangs on a wall goes at its own height.
//
// Nothing here touches the job: the tap, the outline under the finger, a drag, "Same again" and whoever furnishes a room all ask the same
// thing, on the plan, in 3D and in Walk alike. Undoing and saying so is for putting.ts.

import { findLevel } from '../elec/routes'
import { headAt } from '../geom/attic'
import { bbox, closestOnSeg, dist, fromSite, lerp, levelBelow, levelWalls, nearestWall, pointInPoly, polyArea, round, stairCount, stairLayout, stairRise, toSite, v, type StairTread } from '../geom/geom'
import { wellOf } from '../geom/stairs'
import { fabricOf, type Fabric } from './fabric'
import { landFabric } from './fabricplace'
import { frame, fromFace, roomSides, toFace, type Frame } from './faces'
import { libOf, type LibThing, type ModelSpec } from './library'
import { tooLow, upTheSlope } from './lowroof'
import { nook, type Held, type Want } from './nooks'
import { backedTo, pillarAt } from './fixings'
import { backing, footprint, onThing, standBy, under } from './stand'
import { cornerOf, footOf, isRound, mouthsOf, perch, setOf, type Mouth } from './tops'
import type { Asset, Building, ID, Level, Project, Vec2 } from './types'

export { stoodOn } from './stand'

/** What is to be put somewhere: how big it is, and what it stands on. */
export interface Body {
  w: number
  d: number
  ht: number
  stands: ModelSpec['stands']
  /** How high its foot is, where that is not on what it stands on. */
  h?: number
  /** What its number starts with, which says what sort of thing it is. */
  code: string
  name: string
  spec?: ModelSpec
  /** It is a part of the building, and goes by rules of its own (fabricplace.ts): which part. */
  built?: Fabric
  /** Of such a part: it is not to be made as tall or as long as there is room for where it goes, as how tall or how long it is has been said. */
  fit?: false
}

/** The place that was tapped, or that the middle of the thing has been dragged to. */
export interface Spot {
  buildingId: ID
  levelId: ID
  x: number
  y: number
  /** In 3D: how high it was tapped, on what, and the way the side of the wall that was tapped looks. */
  up?: number
  surface?: 'wall' | 'floor' | 'ceiling'
  out?: Vec2
  /** The thing that was tapped, where it was one. */
  on?: ID
  /** The pillar that was tapped, for what hangs on a wall. */
  fixed?: ID
}

export interface How {
  /** The way round of the last one: where there is nothing to say which way this is to be, it is put down like that. */
  turn?: number
  /** Quarter turns from having its back to the wall, or to the one that it goes up to. */
  quarter?: number
  /** What is not in its way: itself, and what is stood on it. */
  not?: ReadonlySet<ID>
  /** It is being dragged and not put in: a door is not kept clear for somebody who means to go across it, and it is drawn to things from less far. */
  held?: boolean
  /** It is the next one in a row, and the same way round as the last. */
  row?: boolean
}

export interface Landed {
  x: number
  y: number
  h: number
  angle: number
  /** What it is stood on, and what has a side of it against it. */
  on?: ID
  by?: 'wall' | 'table'
  /** The pillar that it hangs on. */
  fixed?: ID
  /** How big a part of the building has to be to fit there. */
  size?: Partial<Record<'w' | 'd' | 'ht', number>>
}

const QUARTER = Math.PI / 2
const mm = (n: number) => Math.round(n * 1000) / 1000 + 0
const near = (q: number, a: number, b: number) => Math.max(a, Math.min(b, q))
/** An angle between half a turn one way and half a turn the other. */
export const tidy = (a: number): number => {
  const t = a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI
  return Math.abs(t) < 1e-9 ? 0 : t <= -Math.PI + 1e-9 ? Math.PI : t
}
/** How far one way round is from being square with another, an eighth of a turn at the most. */
export const askew = (a: number, b: number) => a - b - Math.round((a - b) / QUARTER) * QUARTER

const SEATS = new Set(['CHR', 'OCH', 'STL', 'BEN'])
/** What is stood in a row with others like it, close up: it is drawn to them from further off than one thing is to another. */
const ROWS: Record<string, string> = { KUN: 'kitchen', SNK: 'kitchen', SST: 'kitchen', APP: 'kitchen', TBL: 'table', DSK: 'desk', RCK: 'rack', CBD: 'store', CHD: 'store', WRD: 'store', SHF: 'store', CHR: 'seat', OCH: 'seat', STL: 'seat', BEN: 'seat', BAR: 'bar', CTR: 'bar', LDR: 'ladder', RUG: '', PLT: '', TRE: '', ORN: '' }
/** What is made to go on from one end to the other, by what it is called, and what one of those goes on from another of. */
const RUNS = /\b(hedge|fenc(e|ing)|hoarding|barrier|trellis|railings?|balustrade|partition|conveyor|racking|shelving|planter|trough|lavender|flowers in a bed|raised bed|sand ?bags|kerb|edging|gates?)\b/i
const ROUND_A_PLOT = new Set(['PLT', 'SIT', 'GDN'])
/** What goes round the outside of somewhere, and so round corners. */
const CORNERS = /\b(hedge|fenc(e|ing)|hoarding|barrier|trellis|railings?|balustrade|kerb|edging)\b/i
const runOf = (code: string, name = '') => (RUNS.test(name) ? (ROUND_A_PLOT.has(code) ? 'bounds' : code) : '')
const rowOf = (code: string, name = '') => (ROUND_A_PLOT.has(code) && runOf(code, name)) || (ROWS[code] ?? code)
/** At the height that it was made for, wherever on the wall it is tapped. */
const SET_HIGH = new Set(['KUN', 'SNK', 'WC', 'BSN', 'URN', 'SHR', 'RAD', 'TNK'])
/** What is walked in under. */
const COVER = /\b(pergola|gazebo|parasol|arch|canopy)\b/i

export const bodyFrom = (t: LibThing & { spec: ModelSpec }, size?: Pick<Asset, 'w' | 'd' | 'ht'>): Body => ({ w: size?.w ?? t.spec.w, d: size?.d ?? t.spec.d, ht: size?.ht ?? t.spec.ht, stands: t.spec.stands, h: t.spec.h, code: t.spec.code, name: t.name, spec: t.spec, built: fabricOf({ lib: t.id }) })

/** What one that is on the job already is, to be moved. Equipment from the list stands on the floor, or where it has been put. */
export function bodyOf(p: Pick<Project, 'lib'>, a: Asset): Body {
  const t = libOf(p, a.lib)
  if (t?.spec.t === 'model') return bodyFrom(t as LibThing & { spec: ModelSpec }, a)
  const built = fabricOf(a)
  return { w: a.w, d: a.d, ht: a.ht, stands: !built || built.built === 'pillar' ? 'floor' : built.built === 'section' ? 'wall' : 'ceiling', h: a.h, code: '', name: a.name, built }
}

// ───────────────────────── What is in the way ─────────────────────────

/** Something that takes up floor: a thing, a piece of one that goes round a corner, or a length of wall. */
interface Box {
  x: number
  y: number
  w: number
  d: number
  angle: number
  lo: number
  hi: number
  code: string
  a?: Asset
  spec?: ModelSpec
  wall?: boolean
  /** A flight of stairs, from as high as there is room under it, the hole in the floor that one comes up through, or where a roof is too low. */
  fixed?: boolean
}

/** The least box round some places on the plan that is turned so far. */
function boxRound(pts: readonly Vec2[], angle: number) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const bb = bbox(pts.map((q) => v(q.x * c + q.y * s, q.y * c - q.x * s)))
  const [x, y] = [(bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2]
  return { x: x * c - y * s, y: x * s + y * c, w: bb.maxX - bb.minX, d: bb.maxY - bb.minY, angle }
}
/** How high off the floor it stands: what stands on tables, and is given none, stands on the floor. */
const standsAt = (me: Body): number => (me.stands === 'floor' ? (me.h ?? 0) : 0)
/** How thick a flight is under its steps. */
const FLIGHT = 0.18
/** The stairs that go up from a storey, and the holes in its floor for those that come up to it. */
function stairsBy(b: Building, l: Level): Box[] {
  const way = (pts: readonly Vec2[]) => Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x)
  const boxes = (treads: readonly StairTread[], lo: (t: StairTread) => number): Box[] => {
    const out: Box[] = []
    for (let k = 0; k < treads.length; ) {
      const [t, angle] = [treads[k], way(treads[k].poly)]
      let n = k + 1
      // a few steps of a straight flight at a time: that is near enough for what goes in under them
      while (t.kind === 'step' && n < k + 3 && treads[n]?.kind === 'step' && Math.abs(askew(way(treads[n].poly), angle)) < 0.01) n++
      out.push({ ...boxRound(treads.slice(k, n).flatMap((x) => x.poly), angle), lo: lo(t), hi: 99, code: '', fixed: true })
      k = n
    }
    return out
  }
  const under = levelBelow(b, l)
  return [
    ...(l.stairs ?? []).flatMap((st) => {
      const rise = stairRise(b, l, st)
      const lay = stairLayout(st, stairCount(st, rise))
      return boxes(lay.treads, (t) => ((t.i - 1) * rise) / lay.n - FLIGHT)
    }),
    ...(under?.stairs ?? []).flatMap((st) => {
      const well = wellOf(b, under!, st)
      if (!well) return []
      const all = boxRound(well, way(well))
      if (Math.abs(polyArea(well)) > 0.9 * all.w * all.d) return [{ ...all, lo: -1, hi: 99, code: '', fixed: true }]
      const lay = stairLayout(st, stairCount(st, stairRise(b, under!, st)))
      return boxes(lay.treads.filter((t) => pointInPoly(boxRound(t.poly, 0), well)), () => -1)
    }),
  ]
}

/** A piece of a thing, given as shares of its width and depth. */
function piece(a: Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle'>, f: { x0: number; x1: number; z0: number; z1: number }) {
  const [cx, cy] = [((f.x0 + f.x1) / 2 - 0.5) * a.w, ((f.z0 + f.z1) / 2 - 0.5) * a.d]
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  return { x: a.x + cx * c - cy * s, y: a.y + cx * s + cy * c, w: (f.x1 - f.x0) * a.w, d: (f.z1 - f.z0) * a.d, angle: a.angle }
}

/** What there is on a storey for something to be put beside, on or clear of. */
class About {
  readonly things: Box[] = []
  readonly walls: Box[]
  /** What else of the building there is no room in. */
  readonly built: Box[]
  /** A door has to be got to, and nobody stands a wardrobe before a window. */
  readonly ways: Box[] = []
  constructor(
    readonly p: Project,
    readonly b: Building,
    readonly l: Level,
    at: Vec2,
    me: Body,
    how: How,
  ) {
    const far = 6 + Math.max(me.w, me.d)
    for (const a of p.assets) {
      if (a.levelId !== l.id || a.buildingId !== b.id || a.pointId || a.boardId || how.not?.has(a.id) || Math.hypot(a.x - at.x, a.y - at.y) > far + Math.max(a.w, a.d)) continue
      const t = libOf(p, a.lib)
      const spec = t?.spec.t === 'model' ? t.spec : undefined
      const code = spec?.code ?? ''
      if (COVER.test(a.name) && a.ht > 2) continue
      // a tree is in the way as far as its trunk goes, and no further
      const at2 = code === 'TRE' && a.ht > 2 ? { ...a, w: Math.min(a.w, 0.5), d: Math.min(a.d, 0.5) } : a
      for (const f of spec ? footOf(spec, t!.name) : [WHOLE]) this.things.push({ ...piece(at2, f), lo: a.h, hi: a.h + a.ht, code, a, spec })
    }
    this.walls = levelWalls(l).map((w) => ({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2, w: dist(w.a, w.b), d: w.thickness, angle: Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x), lo: 0, hi: 99, code: '', wall: true }))
    this.built = [...stairsBy(b, l), ...(me.stands === 'wall' ? [] : tooLow(b, l, standsAt(me) + me.ht).map((x): Box => ({ ...x, angle: 0, lo: -1, hi: 99, code: '', fixed: true })))]
    // whoever goes up them has to get to the foot
    for (const st of how.held ? [] : (l.stairs ?? [])) this.ways.push({ x: st.x - Math.cos(st.angle) * 0.45, y: st.y - Math.sin(st.angle) * 0.45, w: st.width, d: 0.9, angle: tidy(st.angle + QUARTER), lo: 0, hi: 2, code: '' })
    for (const o of how.held ? [] : l.openings) {
      if (o.kind === 'window') this.ways.push({ x: o.x, y: o.y, w: o.width, d: 0.8, angle: o.angle, lo: Math.max(1.3, o.sill + 0.1), hi: o.sill + o.height, code: '' })
      else this.ways.push({ x: o.x, y: o.y, w: o.width, d: 1.1, angle: o.angle, lo: 0, hi: o.height, code: '' })
    }
  }
}
const WHOLE = { x0: 0, x1: 1, z0: 0, z1: 1 }

/** Whether two things would be in the same place if one were stood where the other is: a lamp on a table is not in the way of what goes under it, and nothing is in the way of a rug but another. */
function inTheWay(me: { lo: number; hi: number; code: string }, b: Box): boolean {
  if (b.wall) return true
  if (b.fixed) return me.hi > b.lo
  const flat = (x: { lo: number; hi: number }) => x.hi < 0.045
  if (flat(me) !== flat(b)) return false
  const over = Math.min(me.hi, b.hi) - Math.max(me.lo, b.lo)
  return over > 0.05 || over > 0.6 * Math.min(me.hi - me.lo, b.hi - b.lo)
}

/** The most that anything overlaps by without being in the way: what stands edge to edge does so by a hair. */
const HAIR = 0.006
/** Whether two boxes overlap, whichever way round each of them is. */
function meets(a: Pick<Box, 'x' | 'y' | 'w' | 'd' | 'angle'>, b: Pick<Box, 'x' | 'y' | 'w' | 'd' | 'angle'>): boolean {
  if (Math.hypot(a.x - b.x, a.y - b.y) > (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2) return false
  const [p, q] = [footprint(a), footprint(b)]
  for (const t of [a.angle, a.angle + QUARTER, b.angle, b.angle + QUARTER]) {
    const [c, s] = [Math.cos(t), Math.sin(t)]
    const [m, n] = [p, q].map((k) => k.map((o) => o.x * c + o.y * s))
    if (Math.min(Math.max(...m), Math.max(...n)) - Math.max(Math.min(...m), Math.min(...n)) < HAIR) return false
  }
  return true
}

// ───────────────────────── Along a line ─────────────────────────

/** A length of a line that something is on already. `pull`: from how far off the next one is drawn up to it. */
interface Taken {
  from: number
  to: number
  pull: number
  wall?: boolean
}

/** How much of a line a box is on, between so far out from it and so far. */
function onLine(f: Frame, b: Box, from: number, to: number): [number, number] | undefined {
  let pts = footprint(b).map((q) => toFace(f, q))
  for (const over of [(q: { off: number }) => q.off - from, (q: { off: number }) => to - q.off])
    pts = pts.flatMap((q, i) => {
      const r = pts[(i + 1) % pts.length]
      const [x, y] = [over(q), over(r)]
      return [...(x >= 0 ? [q] : []), ...(x >= 0 !== y >= 0 ? [{ s: q.s + ((r.s - q.s) * x) / (x - y), off: q.off + ((r.off - q.off) * x) / (x - y) }] : [])]
    })
  if (!pts.length) return undefined
  const s = pts.map((q) => q.s)
  return [Math.min(...s), Math.max(...s)]
}

/** The place along a line from 0 to `L` nearest to `s` where there is room for something `w` long: right up to what is beside it where that is near, or else to the nearest 50 mm. */
function room(s: number, w: number, L: number, taken: Taken[], step = 0.05): { s: number; lo?: Taken; hi?: Taken } | undefined {
  let best: { s: number; lo?: Taken; hi?: Taken } | undefined
  let from = 0
  let lo: Taken | undefined
  const gap = (to: number, hi?: Taken) => {
    if (to - from < w - HAIR) return
    const [a, b] = [from + w / 2, Math.max(from + w / 2, to - w / 2)]
    const [da, db] = [Math.abs(s - a), Math.abs(s - b)]
    const [pa, pb] = [lo?.pull ?? 0.1, hi?.pull ?? 0.1]
    const at = s < a || (da <= pa && (da <= db || db > pb)) ? a : s > b || db <= pb ? b : near(round(s, step), a, b)
    if (!best || Math.abs(at - s) < Math.abs(best.s - s)) best = { s: at, lo, hi }
  }
  for (const t of [...taken].sort((x, y) => x.from - y.from)) {
    if (t.to <= 0 || t.from >= L) continue
    gap(t.from, t)
    if (t.to > from) [from, lo] = [t.to, t]
  }
  gap(L)
  return best
}

// ───────────────────────── The walls ─────────────────────────

/** A side of a wall that something can go against. `thick`: how thick it is, where that is not to be looked up. */
interface Side {
  a: Vec2
  b: Vec2
  thick?: number
}

/** The sides of the walls that are near a place, as they are seen from there. In the grounds they are the outsides of the buildings. */
function sidesBy(p: Project, b: Building, l: Level, at: Vec2, max: number, out?: Vec2): Side[] {
  const sides: Side[] = []
  if (b.grounds) {
    for (const h of p.buildings) {
      const floor = h.grounds ? undefined : [...h.levels].filter((x) => !x.attic && x.elevation > -0.6).sort((x, y) => x.elevation - y.elevation)[0]
      for (const w of floor ? levelWalls(floor) : []) {
        if (!w.out) continue
        const [s, e] = [w.a, w.b].map((q) => fromSite(b, toSite(h, q)))
        sides.push(w.out > 0 ? { a: s, b: e, thick: w.thickness } : { a: e, b: s, thick: w.thickness })
      }
    }
  } else {
    const rooms = l.rooms.filter((r) => !r.open && r.source !== 'zone')
    const inside = rooms.filter((r) => pointInPoly(at, r.poly))
    for (const r of inside.length && !out ? inside : rooms)
      for (const s of roomSides(r)) {
        if (inside.includes(r) || out) sides.push(s)
        if (!inside.includes(r) || out) sides.push({ a: s.b, b: s.a })
      }
    for (const w of l.walls ?? []) sides.push(w, { a: w.b, b: w.a })
  }
  const walls = b.grounds ? [] : levelWalls(l)
  return sides.filter((s) => {
    const to = closestOnSeg(at, s.a, s.b)
    if (to.d > max) return false
    const f = frame(s)
    // tapped on, it is the side that was seen; and else the side that the place is on
    if (out) return f.n.x * out.x + f.n.y * out.y > 0.7
    if (toFace(f, at).off < -0.12) return false
    // and never the far side of the next room, through the wall between
    return to.d < 0.4 || !walls.some((w) => throughIt(at, lerp(at, to.pt, 1 - 0.12 / to.d), w))
  })
}
/** Whether a straight line on the plan goes through a wall. */
function throughIt(p: Vec2, q: Vec2, w: { a: Vec2; b: Vec2 }): boolean {
  const side = (a: Vec2, b: Vec2, c: Vec2) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  return side(p, q, w.a) * side(p, q, w.b) < 0 && side(w.a, w.b, p) * side(w.a, w.b, q) < 0
}
/** As much of the way from one place to another as there is before a wall: what is being dragged is in the room that the finger is in. */
export function onThisSide(p: Project, at: { buildingId: ID; levelId: ID }, from: Vec2, to: Vec2): Vec2 {
  const l = findLevel(p, at.buildingId, at.levelId)?.l
  const far = dist(from, to)
  if (!l || far < 0.01) return to
  let least = 1
  for (const w of levelWalls(l)) {
    if (!throughIt(from, to, w)) continue
    const n = frame(w).n
    const [a, b] = [(from.x - w.a.x) * n.x + (from.y - w.a.y) * n.y, (to.x - w.a.x) * n.x + (to.y - w.a.y) * n.y]
    // up to the face of it, and a little short of that
    least = Math.min(least, Math.max(0, (Math.abs(a) - w.thickness / 2 - 0.02) / Math.abs(a - b)))
  }
  return least < 1 ? lerp(from, to, least) : to
}
const thickness = (l: Level, s: Side, along: number, w: number) => s.thick ?? backing(l, s, along, w)?.thickness

/** With its back to a wall, or whichever side of it `quarter` says. */
function backed(side: Side, thick: number, s: number, me: Body, quarter: number) {
  const at = standBy({ a: side.a, b: side.b, thickness: thick }, s, quarter % 2 ? me.w : me.d)
  return { x: at.x, y: at.y, angle: tidy(at.angle + quarter * QUARTER) }
}

/** Against the wall that a place is by, or nothing where there is none near enough, or no room at it. */
function against(all: About, me: Body, at: Spot, how: How, lo: number): Landed | undefined {
  const { p, b, l } = all
  const quarter = how.quarter ?? 0
  const [w, d] = quarter % 2 ? [me.d, me.w] : [me.w, me.d]
  // from as far as the middle of it would be if it were nearly there; a tap on the wall itself is always meant for the wall
  const reach = at.surface === 'wall' ? 0.8 : how.held ? d / 2 + 0.2 : Math.max(0.35, d / 2 + Math.min(0.35, d / 2))
  const row = rowOf(me.code, me.name)
  const corner = !quarter && me.spec ? cornerOf(me.spec, me.name) : undefined
  let best: (Landed & { cost: number }) | undefined
  const found = (x: Landed, cost: number) => {
    if (!best || cost < best.cost) best = { ...x, cost }
  }
  const mine = { lo, hi: lo + me.ht, code: me.code }
  for (const side of sidesBy(p, b, l, at, corner ? 1.6 + me.w : reach + 0.3, at.surface === 'wall' ? at.out : undefined)) {
    const f = frame(side)
    const q = toFace(f, at)
    const s = near(q.s, 0, f.L)
    const thick = thickness(l, side, s, w)
    if (thick === undefined) continue
    const face = thick / 2
    const line = (list: Box[], soft?: boolean): Taken[] =>
      list.flatMap((x) => {
        const on = inTheWay(mine, x) && onLine(f, x, face + HAIR, face + d - HAIR)
        return on ? [{ from: on[0], to: on[1], pull: x.wall ? (row === 'kitchen' ? 0.3 : 0.2) : row && row === rowOf(x.code, x.a?.name) ? 0.3 : 0.15, wall: x.wall, ...(soft ? { pull: 0.1 } : {}) }] : []
      })
    const solid = line([...all.things, ...all.walls, ...all.built])
    if (corner) {
      // the corner that it was made for is at one end of a wall, and is a corner with somebody inside of it
      const end = room(corner === 'left' ? 0 : f.L, w, f.L, solid)
      if (end && (corner === 'left' ? end.lo : end.hi)?.wall) {
        const x = backed(side, thick, end.s, me, 0)
        const off = dist(x, at)
        if (off < Math.max(w, d) / 2 + (how.held ? 0.35 : 1.1)) found({ ...x, h: lo, by: 'wall' }, off - 2)
      }
    }
    const gap = q.off - face
    if (gap > reach + 1e-6 || gap < -thick - 0.15) continue
    const far = how.held ? w / 2 + 0.4 : w / 2 + 0.75
    const to = [room(s, w, f.L, [...solid, ...line(all.ways, true)]), room(s, w, f.L, solid)].find((x) => x && Math.abs(x.s - s) <= far)
    if (!to) continue
    // as thick as it is there: a length of partition may go on as an outside wall
    const x = { side, thick: thickness(l, side, to.s, w) ?? thick, s: to.s }
    const cost = Math.max(0, gap) + Math.abs(to.s - s) * 0.8 - (how.turn !== undefined && Math.abs(tidy(Math.atan2(f.d.y, f.d.x) + quarter * QUARTER - how.turn)) < 0.02 ? 0.06 : 0)
    found({ ...backed(x.side, x.thick, x.s, me, quarter), h: lo, by: 'wall' }, cost)
  }
  if (!best) return undefined
  const { cost: _cost, ...x } = best
  return x
}

// ───────────────────────── Out on the floor ─────────────────────────

/** Square with the walls round about, where nobody has said which way round it is to be. */
function square(l: Level, at: Vec2, turn = 0): number {
  if (turn) return turn
  let best: { d: number; angle: number } | undefined
  for (const w of levelWalls(l)) {
    const { d } = closestOnSeg(at, w.a, w.b)
    if (!best || d < best.d - 0.01) best = { d, angle: Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) }
  }
  const off = best ? askew(best.angle, 0) : 0
  return Math.abs(off) > 0.01 ? tidy(off) : 0
}

/** What is stood before a sofa lies along it, whichever way round the last thing was: a low table, a rug, a footstool. */
const BEFORE = new Set(['TBL', 'RUG', 'STL'])
function before(all: About, me: Body, at: Vec2): number | undefined {
  if (!BEFORE.has(me.code) || me.ht > 0.6) return undefined
  const near = all.things
    .filter((x) => x.code === 'SOF' && !x.wall)
    .map((x) => ({ x, q: onThing(x.a!, at) }))
    .filter(({ x, q }) => Math.abs(q.x) < x.a!.w / 2 + 0.2 && q.y > 0 && q.y < x.a!.d / 2 + 1.4)
    .sort((i, j) => i.q.y - j.q.y)[0]
  return near && near.x.angle
}

/** The two ends of a length of wall. */
const ends = (o: Box) => ({ a: v(o.x - (Math.cos(o.angle) * o.w) / 2, o.y - (Math.sin(o.angle) * o.w) / 2), b: v(o.x + (Math.cos(o.angle) * o.w) / 2, o.y + (Math.sin(o.angle) * o.w) / 2) })

/** Clear of the walls: with one side of it up to a thing or a wall that it is near, or else to the nearest 50 mm. */
function open(all: About, me: Body, at: Spot, how: How, lo: number): Landed {
  const mine = { lo, hi: lo + me.ht, code: me.code }
  const row = rowOf(me.code, me.name)
  const others = [...all.things, ...all.walls, ...all.built].filter((x) => inTheWay(mine, x))
  const put = (angle: number): (Landed & { free: boolean; walled: boolean }) => {
    const f = { a: v(at.x, at.y), b: v(at.x + 1, at.y), d: v(Math.cos(angle), Math.sin(angle)), n: v(-Math.sin(angle), Math.cos(angle)), L: 1 }
    const place = (x: number, y: number) => v(at.x + f.d.x * x + f.n.x * y, at.y + f.d.y * x + f.n.y * y)
    const free = (q: Vec2) => !others.some((o) => meets({ ...q, w: me.w, d: me.d, angle }, o))
    const grid = v(round(at.x), round(at.y))
    const here = free(grid)
    // each way that it could go up to something: so much further along its own width, and out to its front
    const ways: { x: number; y: number; cost: number }[] = []
    const edges: { x?: number; y?: number; pull: number }[] = []
    for (const o of others) {
      // nothing goes up to what stands askew to it, but there is a way out from where that is
      if (here && Math.abs(askew(o.angle, angle)) > 0.02) continue
      const pts = footprint(o).map((q) => toFace(f, q))
      const [x0, x1] = [Math.min(...pts.map((q) => q.s)), Math.max(...pts.map((q) => q.s))]
      const [y0, y1] = [Math.min(...pts.map((q) => q.off)), Math.max(...pts.map((q) => q.off))]
      if (Math.max(x0 - me.w / 2, -x1 - me.w / 2, y0 - me.d / 2, -y1 - me.d / 2) > 0.8) continue
      const pull = here ? (o.wall ? 0.15 : row && row === rowOf(o.code, o.a?.name) ? 0.3 : row ? 0.12 : 0) : Math.max(me.w, me.d) / 2 + 0.75
      const by = here ? Math.min(pull, 0.25) : pull
      for (const x of [x1 + me.w / 2, x0 - me.w / 2]) {
        if (Math.abs(x) > pull) continue
        edges.push({ x, pull })
        // level with it at the back, the middle or the front, or as it is
        if (!o.wall) for (const y of [y0 + me.d / 2, (y0 + y1) / 2, y1 - me.d / 2]) if (Math.abs(y) <= by) ways.push({ x, y, cost: Math.hypot(x, y) * 0.8 })
        if (y0 < me.d / 2 && y1 > -me.d / 2) ways.push({ x, y: 0, cost: Math.abs(x) + 0.05 })
      }
      for (const y of [y1 + me.d / 2, y0 - me.d / 2]) {
        if (Math.abs(y) > pull) continue
        edges.push({ y, pull })
        if (!o.wall) for (const x of [x0 + me.w / 2, (x0 + x1) / 2, x1 - me.w / 2]) if (Math.abs(x) <= by) ways.push({ x, y, cost: Math.hypot(x, y) * 0.8 })
        if (x0 < me.w / 2 && x1 > -me.w / 2) ways.push({ x: 0, y, cost: Math.abs(y) + 0.05 })
      }
    }
    for (const i of edges) if (i.x !== undefined) for (const j of edges) if (j.y !== undefined) ways.push({ x: i.x, y: j.y, cost: Math.hypot(i.x, j.y) * 0.8 })
    ways.sort((i, j) => i.cost - j.cost)
    // the first of them that is clear of everything, the nearest being tried first: and never through a wall to get there
    const thisSide = (w: { x: number; y: number; cost: number }) => !(w.cost > 0.2 && all.walls.some((o) => throughIt(at, place(w.x, w.y), ends(o))))
    const near = ways.slice(0, 160)
    const way = near.find((w) => free(place(w.x, w.y)) && thisSide(w))
    // with no room anywhere near, it is in among the other things sooner than in the wall
    const walled = (q: Vec2) => all.walls.some((o) => meets({ ...q, w: me.w, d: me.d, angle }, o))
    const out = way || here || !walled(grid) ? undefined : near.find((w) => !walled(place(w.x, w.y)) && thisSide(w))
    const to = way ?? out
    const q = to ? place(to.x, to.y) : grid
    return { x: mm(q.x), y: mm(q.y), h: lo, angle: tidy(angle), free: here || !!way, walled: walled(q) }
  }
  const along = how.held ? undefined : before(all, me, at)
  const first = put(along === undefined ? square(all.l, at, how.turn) : tidy(along + (how.quarter ?? 0) * QUARTER))
  // a car does not go across a garage, whichever way round the last one was
  const second = first.free || how.held ? undefined : put(tidy(first.angle + QUARTER))
  const { x, y, h, angle } = second && (second.free || (first.walled && !second.walled)) ? second : first
  return { x, y, h, angle }
}

// ───────────────────────── End to end ─────────────────────────

/** A way for something to go on from the end of another: the thing that it goes on from, and which end of that. */
interface Joint {
  x: number
  y: number
  angle: number
  of: Box
  end: Mouth
  corner?: true
}
/** The ends of something that goes on: as they are drawn, or else the middle of each end, as of flowers in a bed. */
const endsOf = (spec: ModelSpec): Mouth[] => {
  const drawn = mouthsOf(spec)
  return drawn.length ? drawn : [-1, 1].map((k) => ({ x: k / 2, y: 0, out: v(k, 0), half: spec.d / 2 }))
}
/** Every way that something can go on from the ends of those like it: a hedge from a hedge and round its corner, a conveyor from its bend. */
function joints(all: About, me: Body, lo: number): Joint[] {
  const run = runOf(me.code, me.name)
  const mine = run && me.stands === 'floor' && me.spec ? endsOf(me.spec) : []
  const out: Joint[] = []
  if (!mine.length) return out
  const bends = (m: readonly { out: Vec2 }[]) => m[0].out.y !== m[1].out.y && m[0].out.x !== m[1].out.x
  const isBend = bends(mine)
  const [kw, kd] = [me.w / me.spec!.w, me.d / me.spec!.d]
  for (const o of all.things) {
    if (!o.spec || runOf(o.code, o.a!.name) !== run || Math.abs(o.lo - lo) > 0.05) continue
    const theirs = endsOf(o.spec)
    const [c, s] = [Math.cos(o.angle), Math.sin(o.angle)]
    const oBend = bends(theirs)
    const clear = (q: Vec2, angle: number) =>
      ![...all.things, ...all.walls, ...all.built].some((x) => x.a !== o.a && inTheWay({ lo, hi: lo + me.ht, code: me.code }, x) && (x.a && runOf(x.code, x.a.name) === run ? Math.hypot(x.x - q.x, x.y - q.y) < Math.min(me.w, x.w) / 2 : meets({ ...q, w: me.w, d: me.d, angle }, x)))
    for (const m of theirs) {
      const at = v(o.x + m.x * o.w * c - m.y * o.d * s, o.y + m.x * o.w * s + m.y * o.d * c)
      const n = v(m.out.x * c - m.out.y * s, m.out.x * s + m.out.y * c)
      const half = m.half * (m.out.x ? o.d / o.spec.d : o.w / o.spec.w)
      for (const t of mine) {
        // what is straight has the same side of it to the front, all the way along
        if (!isBend && !oBend && t.out.x === m.out.x) continue
        const to = (q: Vec2, way: Vec2, corner?: true) => {
          const angle = tidy(Math.atan2(-way.y, -way.x) - Math.atan2(t.out.y, t.out.x))
          const [a, b, x, y] = [Math.cos(angle), Math.sin(angle), t.x * me.w, t.y * me.d]
          const mid = v(mm(q.x - x * a + y * b), mm(q.y - x * b - y * a))
          if (clear(mid, angle)) out.push({ ...mid, angle, of: o, end: m, ...(corner && { corner }) })
        }
        to(at, n)
        // round the corner, with the outside of it as far out as the end that it goes on from
        if (isBend || oBend || !CORNERS.test(me.name) || !CORNERS.test(o.a!.name)) continue
        const deep = t.half * (t.out.x ? kd : kw)
        for (const k of [1, -1]) to(v(at.x - n.x * deep - n.y * half * k, at.y - n.y * deep + n.x * half * k), v(-n.y * k, n.x * k), true)
      }
    }
  }
  return out
}

/** On from the end of one like it, where it is set down about where that would be. */
function joined(all: About, me: Body, at: Spot, how: How, lo: number): Landed | undefined {
  let best: { j: Joint; cost: number } | undefined
  for (const j of joints(all, me, lo)) {
    const off = onThing({ ...j, w: me.w, d: me.d }, at)
    const askew1 = how.turn === undefined ? 0 : Math.abs(tidy(j.angle - how.turn))
    if (j.corner) {
      // round a corner is out past the end of the last one, and well away from the line of it: before the middle of it, it is another row that is begun
      const q = onThing(j.of, at)
      if (how.row || q.x * j.end.out.x < j.of.w / 2 - me.d / 2 - 0.1 || Math.abs(q.y - j.end.y * j.of.d) < me.w * 0.3) continue
    }
    // from right at the end of the last one, to a stride past where it would be: further off than that a gap is meant. What is being dragged stays the way round that it is
    const past = off.x * Math.sign(onThing({ ...j, w: me.w, d: me.d }, j.of).x || 1) * -1
    if (how.held ? Math.hypot(off.x, off.y) > 0.35 || askew1 > 0.02 : past > 0.6 || past < -me.w / 2 - 0.2 || Math.abs(off.y) > Math.max(0.45, me.d / 2 + 0.2)) continue
    const cost = Math.hypot(off.x, off.y) + (askew1 > 0.02 ? 0.2 : 0)
    if (!best || cost < best.cost) best = { j, cost }
  }
  return best && { x: best.j.x, y: best.j.y, h: lo, angle: best.j.angle }
}

/** The next way round that something can be and still go on from what it goes on from now: a hedge round the one corner or the other, a bend to the left or to the right. Nothing, where it does not, or there is no other way. */
export function swung(p: Project, me: Body, a: Pick<Asset, 'id' | 'buildingId' | 'levelId' | 'x' | 'y' | 'h' | 'angle'>, by: number): Landed | undefined {
  const loc = findLevel(p, a.buildingId, a.levelId)
  if (!loc) return undefined
  const ways = joints(new About(p, loc.b, loc.l, a, me, { not: new Set([a.id]), held: true }), me, a.h)
  const now = ways.find((j) => Math.hypot(j.x - a.x, j.y - a.y) < 0.03 && Math.abs(tidy(j.angle - a.angle)) < 0.02)
  if (!now) return undefined
  const turned = (j: Joint) => (((j.angle - a.angle) * Math.sign(by)) % (2 * Math.PI) + 2 * Math.PI + 0.01) % (2 * Math.PI)
  const next = ways.filter((j) => j.of === now.of && j.end === now.end && turned(j) > 0.05).sort((i, j) => turned(i) - turned(j))[0]
  return next && { x: next.x, y: next.y, h: a.h, angle: next.angle }
}

// ───────────────────────── Up to a table ─────────────────────────

const TABLES = new Set(['TBL', 'DSK', 'BAR', 'GAM', 'SST', 'WKB', 'KUN', 'SIT', 'GDN'])
/** Somewhere that people sit up to: a table, a desk, a bar, an island in a kitchen. */
const satAt = (x: Box): boolean => !!x.spec?.top && TABLES.has(x.code) && x.lo < 0.05 && x.hi > 0.62 && x.hi < 1.25 && (x.code !== 'KUN' || /island/i.test(x.a!.name)) && (x.code !== 'GDN' || /table/i.test(x.a!.name))

/** A seat goes up to the table that is near, facing it and a little way in under it, evenly along the side of it or round it. */
function upTo(all: About, me: Body, at: Spot, how: How): Landed | undefined {
  const reach = how.held ? 0.35 : 0.6
  const seats = all.things.filter((x) => SEATS.has(x.code))
  const walls = all.walls
  let best: (Landed & { cost: number }) | undefined
  const tried = new Set<ID>()
  for (const t of all.things) {
    if (!satAt(t) || tried.has(t.a!.id)) continue
    tried.add(t.a!.id)
    const a = t.a!
    const q = onThing(a, at)
    const [ox, oy] = [Math.abs(q.x) - a.w / 2, Math.abs(q.y) - a.d / 2]
    const off = Math.hypot(Math.max(0, ox), Math.max(0, oy))
    if (off > me.d / 2 + reach) continue
    const tuck = me.code === 'STL' ? 0.12 : me.code === 'OCH' ? 0.1 : 0.15
    // of a table that came with its chairs, only the table: and nobody else sits where one of those is
    const set = setOf(t.spec!, a)
    const [tw, td] = set ? [set.w, set.d] : [a.w, a.d]
    const clear = (x: Pick<Landed, 'x' | 'y' | 'angle'>) => ![...seats, ...walls].some((o) => o.a !== a && meets({ ...x, w: me.w, d: me.d }, o))
    const add = (x: Omit<Landed, 'h' | 'by'>, odd: number) => {
      const cost = dist(x, at) + odd + (off ? 0 : -0.5)
      if (clear(x) && (!best || cost < best.cost)) best = { x: mm(x.x), y: mm(x.y), h: 0, angle: tidy(x.angle), by: 'table', cost }
    }
    /** At a place in the table's own frame, looking so many quarter turns on from the way that it looks. */
    const seat = (x: number, y: number, look: number, odd = 0) => {
      if (set?.taken(x, y, me.w / 2)) return
      const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
      add({ x: a.x + x * c - y * s, y: a.y + x * s + y * c, angle: a.angle + look }, odd)
    }
    if (isRound(t.spec!)) {
      const r = tw / 2 + me.d / 2 - tuck
      // facing the middle of it from all round, and rather a quarter of the way round from the last than nearly that
      for (let i = 0; i < 24; i++) {
        const k = (i * Math.PI) / 12
        seat(Math.sin(k) * r, Math.cos(k) * r, Math.PI - k, i % 6 ? (i % 3 ? 0.16 : 0.08) : 0)
      }
      continue
    }
    const desk = t.code === 'DSK'
    const crook = cornerOf(t.spec!, a.name)
    // round a desk there is one side that is sat at, unless it is a bench of them back to back; and a bar has its own side for whoever serves
    for (let k = 0; k < 4; k++) {
      if ((desk || t.code === 'BAR') && k !== 0 && !(desk && k === 2 && a.d > 1.3 && !crook)) continue
      const [long, deep] = k % 2 ? [td, tw] : [tw, td]
      const each = desk ? Math.max(1, Math.round(long / 1.6)) : Math.max(1, Math.floor(long / (me.w + (me.w > 0.7 ? 0.02 : 0.08))))
      for (let i = 0; i < each; i++) {
        let along = ((i + 0.5) / each - 0.5) * long
        let out = deep / 2 + me.d / 2 - tuck
        if (crook) {
          // in the crook of a corner desk, and not at the end of the arm of it
          along = (crook === 'left' ? 1 : -1) * long * 0.2
          out = (footOf(t.spec!, a.name)[0].z1 - 0.5) * deep + me.d / 2 - tuck
        }
        // the front of it, its left, its back and its right, as it looks itself
        if (k === 0) seat(along, out, Math.PI)
        else if (k === 1) seat(-out, along, -QUARTER)
        else if (k === 2) seat(-along, -out, 0)
        else seat(out, -along, QUARTER)
      }
    }
  }
  if (!best || best.cost > me.d / 2 + reach + 0.9) return undefined
  const { cost: _cost, ...x } = best
  return { ...x, angle: tidy(x.angle + (how.quarter ?? 0) * QUARTER) }
}

// ───────────────────────── On top of something ─────────────────────────

/** Whether anything is to be stood on it. */
const hasTop = (x: Box) => !!x.spec?.top
/** Low and broad, and there for things to be stood on: a pallet, a stage. */
const isStage = (x: Box) => hasTop(x) && x.hi - x.lo < 0.36 && (x.code === 'PAL' || x.code === 'SCH')

/** What is on a thing or in it, between one height and another, as that has it: turned any other way than square with it, it takes up a little more. */
const upon = (all: About, a: Asset, lo: number, hi: number): Held[] =>
  all.things
    .filter((x) => x.a !== a && x.lo > lo && x.lo < hi && under(a, x, 0.05))
    .map((x) => {
      const q = footprint(x).map((o) => onThing(a, o))
      const [x0, x1, y0, y1] = [Math.min(...q.map((o) => o.x)), Math.max(...q.map((o) => o.x)), Math.min(...q.map((o) => o.y)), Math.max(...q.map((o) => o.y))]
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, d: y1 - y0, lo: x.lo - a.h, hi: x.hi - a.h }
    })
/** A place on a thing, as a place on the plan. */
const stoodAt = (a: Asset, to: { x: number; y: number; h: number }, quarter: number): Landed => {
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  return { x: mm(a.x + to.x * c - to.y * s), y: mm(a.y + to.x * s + to.y * c), h: mm(a.h + to.h), angle: tidy(a.angle + quarter * QUARTER), on: a.id }
}

/** How high the ceiling is over a thing: out of doors there is none. Racking may go up through it, where nobody has said yet how high it is there, and what is stood on that does not. */
function ceilingOver({ b, l }: About, a: Asset): number {
  if (b.grounds || !l.rooms.some((r) => !r.open && r.source !== 'zone' && pointInPoly(a, r.poly))) return Infinity
  return headAt(b, l, a) + 0.02
}

/** Onto what a place is on top of, the same way round as that, clear of its edges and of what is on it already. `beside`: from how far off what stands on tables is drawn onto one. */
function onTop(all: About, me: Body, at: Spot, how: How, beside = 0): Landed | undefined {
  const small = me.stands === 'top'
  const tops = all.things.filter((x) => (small ? hasTop(x) : isStage(x) && Math.min(x.a!.w, x.a!.d) >= Math.min(me.w, me.d) * 0.7))
  // the one that was tapped; and else the highest of those that it is right over, or beside
  const over = (slack: number) => tops.filter((x) => under(x.a!, at, slack)).sort((x, y) => y.hi - x.hi)[0]
  const on = tops.find((x) => x.a!.id === at.on) ?? over(beside)
  // on top of a wardrobe there may be no room for it under the ceiling
  if (!on || on.hi + me.ht > ceilingOver(all, on.a!)) return undefined
  const a = on.a!
  const quarter = how.quarter ?? 0
  const [w, d] = quarter % 2 ? [me.d, me.w] : [me.w, me.d]
  const q = onThing(a, at)
  // a hob is in the middle of its worktop from the front of it to the back, and a television in the middle of the unit that it is on: what takes up most of the top is meant to be
  if (d > a.d * 0.6 && a.d - d < 0.18) q.y = 0
  if (w > a.w * 0.5 && Math.abs(q.x) < 0.12) q.x = 0
  return stoodAt(a, perch(on.spec!, a, v(round(q.x, 0.01), round(q.y, 0.01)), w, d, upon(all, a, a.h + Math.min(0.05, a.ht / 2), a.h + a.ht + 0.03)), quarter)
}

/** What there are places in for other things: units and cupboards, shelves, racking, under a desk, in a shed. */
const HOLDS = new Set(['KUN', 'SST', 'DSK', 'CBD', 'CHD', 'WRD', 'SHF', 'RCK', 'STG', 'DSP', 'BAR', 'CTR', 'WKB', 'SHD', 'BIK', 'TRL'])
/** Made for all sorts to be stood on it, one over another. */
const isShelf = (x: Box) => x.code === 'SHF' || x.code === 'RCK' || x.code === 'DSP' || /\bshel(f|ves|ving)\b/i.test(x.a!.name)

/** Into what has a place for it, where it is that which was tapped: an oven into its unit, a pallet onto the beams of its racking, drawers in under a desk. */
function into(all: About, me: Body, at: Spot, how: How, only?: Want['only']): Landed | undefined {
  const quarter = how.quarter ?? 0
  const [w, d] = quarter % 2 ? [me.d, me.w] : [me.w, me.d]
  const small = me.stands === 'top'
  const hosts = all.things.filter((x) => x.spec && (x.a!.id === at.on || under(x.a!, at)) && (only === 'shown' || HOLDS.has(x.code))).sort((x, y) => Number(y.a!.id === at.on) - Number(x.a!.id === at.on))
  for (const [i, x] of hosts.entries()) {
    const a = x.a!
    // the two pieces of what goes round a corner are the one thing
    if (hosts.findIndex((o) => o.a === a) < i) continue
    const up = at.up !== undefined && (at.on === a.id || at.surface === 'floor') ? at.up - a.h : undefined
    const desk = x.code === 'DSK'
    const to = nook(x.spec!, a, onThing(a, at), { w, d, ht: me.ht }, { taken: upon(all, a, a.h - 0.01, a.h + a.ht + 0.03), up, only, head: ceilingOver(all, a) - a.h, ends: desk, any: isShelf(x) || (desk && w * d < 0.35), handy: small, over: isShelf(x), low: !small && !isShelf(x) && !((me.h ?? 0) > 0.05) })
    if (!to) continue
    const at2 = stoodAt(a, to, quarter)
    // what is deeper than its racking hangs over at the front and the back of it, and all of it at the front where that has its back to a wall
    const over = (d - a.d) / 2
    return over > 0 && all.walls.some((o) => meets({ ...at2, w: me.w, d: me.d }, o)) ? stoodAt(a, { ...to, y: to.y + over }, quarter) : at2
  }
  return undefined
}

// ───────────────────────── On a wall, and overhead ─────────────────────────

/** On the wall that is nearest, at the height that it was made to go at: or where it was tapped, if that is well away from there. */
function hung(all: About, me: Body, at: Spot, how: How): Landed | undefined {
  const { p, b, l } = all
  const quarter = how.quarter === 2 ? 0 : (how.quarter ?? 0)
  const [w, d] = quarter % 2 ? [me.d, me.w] : [me.w, me.d]
  const usual = me.h ?? 1
  const curtain = me.code === 'CUR'
  const row = rowOf(me.code)
  let best: (Landed & { cost: number }) | undefined
  for (const side of sidesBy(p, b, l, at, at.surface === 'wall' ? 0.8 : how.held ? 1.6 : 2.6, at.surface === 'wall' ? at.out : undefined)) {
    const f = frame(side)
    const q = toFace(f, at)
    let s = near(q.s, 0, f.L)
    const thick = thickness(l, side, s, w)
    if (thick === undefined) continue
    const face = thick / 2
    // where the ceiling comes down with the roof, it is at one end of it lower than at the other
    const head = b.grounds ? Infinity : Math.min(...(l.attic ? [-w / 2, 0, w / 2] : [0]).map((by) => headAt(b, l, fromFace(f, near(s + by, 0, f.L)))))
    // a roof that comes down to the floor leaves no wall to hang anything on
    if (l.attic && head < me.ht - 0.1 && !how.held) continue
    let h = usual
    if (at.up !== undefined && !SET_HIGH.has(me.code) && !curtain && (at.up < usual - 0.25 || at.up > usual + me.ht + 0.25)) {
      h = round(at.up - me.ht / 2)
      // level with the one that is beside it
      const beside = all.things.find((x) => x.code === me.code && x.lo > 0.2 && Math.abs(x.lo - h) < 0.15 && Math.hypot(x.x - at.x, x.y - at.y) < 1.5)
      if (beside) h = beside.lo
    }
    // over a window it goes in the middle of that
    const window = curtain && l.openings.filter((o) => o.kind !== 'gap').map((o) => ({ o, q: toFace(f, o) })).filter((x) => Math.abs(x.q.off) < 0.16 && Math.abs(x.q.s - s) < x.o.width / 2 + 0.6).sort((x, y) => Math.abs(x.q.s - s) - Math.abs(y.q.s - s))[0]
    if (window) s = window.q.s
    h = Math.max(0, Math.min(h, mm(head - me.ht)))
    const mine = { lo: h, hi: h + me.ht, code: me.code }
    const line = (list: Box[]): Taken[] =>
      list.flatMap((x) => {
        const on = inTheWay(mine, x) && onLine(f, x, face + HAIR, face + d - HAIR)
        return on ? [{ from: on[0], to: on[1], pull: x.wall ? (row === 'kitchen' ? 0.3 : 0.1) : row && row === rowOf(x.code) ? (row === 'kitchen' ? 0.3 : 0.12) : 0.08, wall: x.wall }] : []
      })
    const solid = line([...all.things, ...all.walls])
    // nothing but a curtain is hung across a window or a door
    const glass = curtain || how.held ? [] : l.openings.map((o): Box => ({ x: o.x, y: o.y, w: o.width, d: 1, angle: o.angle, lo: o.kind === 'window' ? o.sill : 0, hi: o.kind === 'window' ? o.sill + o.height : o.height, code: '' }))
    const corner = !quarter && me.spec ? cornerOf(me.spec, me.name) : undefined
    const end = corner && room(corner === 'left' ? 0 : f.L, w, f.L, solid)
    if (end && (corner === 'left' ? end.lo : end.hi)?.wall) {
      const x = backed(side, thick, end.s, me, 0)
      const off = dist(x, at)
      if (off < w / 2 + 1.1 && (!best || off - 3 < best.cost)) best = { ...x, h, by: 'wall', cost: off - 3 }
    }
    const far = w / 2 + (how.held ? 0.3 : 0.75)
    const to = window ? { s } : ([room(s, w, f.L, [...solid, ...line(glass)]), room(s, w, f.L, solid)].find((x) => x && Math.abs(x.s - s) <= far) ?? { s: near(round(s), Math.min(w / 2, f.L / 2), Math.max(f.L / 2, f.L - w / 2)) })
    const cost = Math.max(0, q.off - face) + Math.abs(to.s - s) * 0.8
    if (best && cost >= best.cost) continue
    best = { ...backed(side, thickness(l, side, to.s, w) ?? thick, to.s, me, quarter), h, by: 'wall', cost }
  }
  if (!best) return undefined
  const { cost: _cost, ...x } = best
  return x
}

/** Hung from the ceiling, or from the slope of a roof: in the middle of the room where that is near. */
function overhead(all: About, me: Body, at: Spot, how: How): Landed {
  const { p, b, l } = all
  let q = v(round(at.x), round(at.y))
  for (const r of l.rooms) {
    if (!pointInPoly(at, r.poly)) continue
    const [xs, ys] = [r.poly.map((o) => o.x), r.poly.map((o) => o.y)]
    const mid = v((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2)
    q = v(Math.abs(at.x - mid.x) < 0.2 ? mm(mid.x) : q.x, Math.abs(at.y - mid.y) < 0.2 ? mm(mid.y) : q.y)
  }
  const angle = tidy(square(l, at, how.turn) + (how.quarter ?? 0) * QUARTER)
  // and out from the walls, as far as all of it is
  for (const side of sidesBy(p, b, l, at, Math.max(me.w, me.d) / 2 + 0.3)) {
    const f = frame(side)
    const face = (thickness(l, side, near(toFace(f, q).s, 0, f.L), me.w) ?? 0) / 2
    const least = Math.min(...footprint({ ...q, w: me.w, d: me.d, angle }).map((o) => toFace(f, o).off))
    if (least < face) q = v(q.x + f.n.x * (face - least), q.y + f.n.y * (face - least))
  }
  return { x: mm(q.x), y: mm(q.y), h: Math.max(0, mm((b.grounds ? 2.4 : headAt(b, l, q)) - me.ht)), angle }
}

// ───────────────────────── All of it ─────────────────────────

/**
 * Upstairs there is nothing outside the walls to stand on, or to hang from: a tap on the outside of one, or a step off it, is meant for the
 * room behind it. Nothing comes back where there is no room near. Over a lower storey there may be a flat roof, and that is stood on.
 */
function indoors(p: Project, b: Building, l: Level, me: Body, at: Spot, how: How): Spot | undefined {
  // what the app lists itself has always gone wherever it is put: a heat pump on a bracket
  if (b.grounds || !me.code || me.stands === 'wall' || at.on || how.row || Math.abs(l.elevation) < 1) return at
  const rooms = l.rooms.filter((r) => r.source !== 'zone' && r.poly.length > 2)
  const within = (q: Vec2) => rooms.some((r) => pointInPoly(q, r.poly))
  if (!rooms.length || within(at) || b.levels.some((x) => x.elevation < l.elevation && x.rooms.some((r) => pointInPoly(at, r.poly)))) return at
  // one that is out there already can be moved about there
  if (p.assets.some((a) => how.not?.has(a.id) && a.levelId === l.id && !within(a))) return at
  let best: { d: number; to: Vec2; n: Vec2 } | undefined
  for (const r of rooms)
    for (const s of roomSides(r)) {
      const { d, pt } = closestOnSeg(at, s.a, s.b)
      if (d < (best?.d ?? 0.9)) best = { d, to: pt, n: frame(s).n }
    }
  if (!best) return undefined
  const { to, n } = best
  const by = [0.35, -0.35].find((k) => within(v(to.x + n.x * k, to.y + n.y * k))) ?? 0
  return by ? { ...at, x: to.x + n.x * by, y: to.y + n.y * by, ...(at.out ? { out: v(-at.out.x, -at.out.y) } : {}) } : undefined
}

/** What hangs on a wall, on the side of the pillar that was tapped: at the height that it is hung at, or where it was tapped, where that is some way off. */
function onPillar(p: Project, l: Level, me: Body, at: Spot): Landed | undefined {
  const usual = me.h ?? 1
  const wall = at.fixed ? undefined : nearestWall(levelWalls(l), at, 2.6)
  const a = at.fixed ? p.assets.find((x) => x.id === at.fixed) : wall || at.surface ? pillarAt(p, l, at, wall ? Math.max(0, wall.d - wall.wall.thickness / 2) : Infinity) : undefined
  if (!a) return undefined
  const far = at.up !== undefined && (at.up < usual - 0.25 || at.up > usual + me.ht + 0.25)
  return { ...backedTo(a, at, me.d, at.out), h: mm(Math.max(0, Math.min(a.h + a.ht - me.ht, far ? round(at.up! - me.ht / 2) : usual))), by: 'wall' }
}

/** Where something goes that a place has been tapped for, or that has been dragged there. Nothing: it goes on a wall and there is none, or there is no floor there for it. */
export function landing(p: Project, me: Body, tapped: Spot, how: How = {}): Landed | undefined {
  if (me.built) return landFabric(p, me, tapped, how, me.built)
  const loc = findLevel(p, tapped.buildingId, tapped.levelId)
  const at = loc && indoors(p, loc.b, loc.l, me, tapped, how)
  if (!loc || !at) return undefined
  const all = new About(p, loc.b, loc.l, at, me, how)
  const lo = standsAt(me)
  // under the slope of a roof it goes as far in as there is the height for it, and looks out from there
  const slope = me.stands === 'wall' ? undefined : upTheSlope(loc.b, loc.l, at, Math.min(me.w, me.d) / 2, lo + me.ht)
  const clear = slope ? { buildingId: at.buildingId, levelId: at.levelId, ...slope.at } : at
  const out = slope && !how.held && !how.quarter ? { ...how, turn: tidy(Math.atan2(-slope.up.x, slope.up.y)) } : how
  if (me.stands === 'ceiling') return overhead(all, me, clear, how)
  const pillar = me.stands === 'wall' && me.code !== 'CUR' ? onPillar(p, loc.l, me, tapped) : undefined
  if (pillar) return pillar
  if (me.stands === 'wall') return hung(all, me, at, how) ?? (loc.b.grounds ? { ...open(all, me, at, how, me.h ?? 0) } : undefined)
  const small = me.stands === 'top'
  const loose = !SEATS.has(me.code) && me.code !== 'RUG'
  const on = (loose && at.up !== undefined && into(all, me, at, how, 'shown')) || onTop(all, me, at, how) || (loose && into(all, me, at, how)) || (small && onTop(all, me, at, how, how.held ? 0.1 : 0.25))
  if (on) return on
  if (SEATS.has(me.code)) {
    const seat = upTo(all, me, at, how) ?? into(all, me, at, how, 'walked')
    if (seat) return seat
  }
  return joined(all, me, clear, how, lo) ?? (me.code === 'RUG' ? undefined : against(all, me, clear, how, lo)) ?? open(all, me, clear, out, lo)
}

/** Whether there is room for something at a place: nothing else is there, and no wall. */
export function isClear(p: Project, me: Body, at: Spot & { h: number; angle: number }, not?: ReadonlySet<ID>): boolean {
  const loc = findLevel(p, at.buildingId, at.levelId)
  if (!loc) return false
  const all = new About(p, loc.b, loc.l, at, me, { not, held: true })
  const mine = { lo: at.h, hi: at.h + me.ht, code: me.code }
  return ![...all.things, ...all.walls, ...(me.stands === 'wall' ? [] : all.built)].some((x) => inTheWay(mine, x) && !tucked(me, x) && meets({ x: at.x, y: at.y, w: me.w, d: me.d, angle: at.angle }, x))
}
/** Whether one thing is in another that has room for it, and not only before it or behind: an oven in its unit, a pallet in its racking. */
export function isIn(p: Project, a: Asset, host: Asset): boolean {
  if (a.h > host.h + host.ht - 0.05 || a.h < host.h - 0.01 || !under(host, a)) return false
  const quarter = (((Math.round((a.angle - host.angle) / QUARTER) % 4) + 4) % 4) as 0 | 1 | 2 | 3
  const to = landing(p, bodyOf(p, a), { buildingId: host.buildingId, levelId: host.levelId, x: a.x, y: a.y, on: host.id, up: a.h + 0.02 }, { quarter, not: new Set([a.id]), held: true })
  return to?.on === host.id && Math.abs(to.h - a.h) < 0.05
}
/** A chair is meant to be part of the way in under its table. */
const tucked = (me: Body, x: Box) => (SEATS.has(me.code) && satAt(x)) || (SEATS.has(x.code) && !!me.spec?.top)

/** A place that has been turned and moved along with something: where it was on that before, and is again. */
export function goesWith(was: Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle'>, now: Pick<Asset, 'x' | 'y' | 'angle'>, x: Pick<Asset, 'x' | 'y' | 'angle'>): { x: number; y: number; angle: number } {
  const q = onThing(was, x)
  const [c, s] = [Math.cos(now.angle), Math.sin(now.angle)]
  return { x: mm(now.x + q.x * c - q.y * s), y: mm(now.y + q.x * s + q.y * c), angle: tidy(x.angle + now.angle - was.angle) }
}

/** Whether it has one side of it against a wall, and which: how many quarter turns that is from having its back there. */
export function wallSide(p: Project, a: Pick<Asset, 'buildingId' | 'levelId' | 'x' | 'y' | 'w' | 'd' | 'angle'>): { quarter: number; s: number; side: Side; thick: number } | undefined {
  const loc = findLevel(p, a.buildingId, a.levelId)
  if (!loc) return undefined
  let best: { quarter: number; s: number; side: Side; thick: number; gap: number } | undefined
  for (const side of sidesBy(p, loc.b, loc.l, a, Math.max(a.w, a.d) / 2 + 0.4)) {
    const f = frame(side)
    const way = Math.atan2(f.d.y, f.d.x)
    if (Math.abs(askew(a.angle, way)) > 0.02) continue
    const quarter = (((Math.round((a.angle - way) / QUARTER) % 4) + 4) % 4) as 0 | 1 | 2 | 3
    const q = toFace(f, a)
    if (q.s < 0 || q.s > f.L) continue
    const thick = thickness(loc.l, side, q.s, quarter % 2 ? a.d : a.w)
    if (thick === undefined) continue
    const gap = q.off - thick / 2 - (quarter % 2 ? a.w : a.d) / 2
    // with two sides of it against walls, as in a corner, it is its back that counts
    if (Math.abs(gap) < 0.06 && (!best || (quarter === 0 && best.quarter !== 0))) best = { quarter, s: q.s, side, thick, gap }
  }
  return best && { quarter: best.quarter, s: best.s, side: best.side, thick: best.thick }
}

/** Away from a place by so much, the way that something so turned has its width or its front. */
export const alongIt = (a: Pick<Asset, 'x' | 'y' | 'angle'>, by: number, out = 0): Vec2 => v(a.x + Math.cos(a.angle) * by - Math.sin(a.angle) * out, a.y + Math.sin(a.angle) * by + Math.cos(a.angle) * out)
