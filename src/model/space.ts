// The floor of one room, for whoever furnishes it: the walls there are to stand things against, what takes up floor already, and what is
// to be left open, so that every door can be got to and everything can be used. Nothing here touches the job. A copy of its list of
// things is added to one at a time, and what came of that is put in all at once: see furnish.ts, which says what goes in which room.

import { headUnder } from '../geom/attic'
import { hungOn } from '../geom/doors'
import { bbox, closestOnSeg, dist, dot, interiorPoint, less, levelBelow, levelWalls, pointInPoly, polyArea, stairCount, stairLayout, stairRise, throughWall, v, type Length, type WallSeg } from '../geom/geom'
import { roofForm, type RoofForm } from '../geom/roof'
import { stairWells } from '../geom/stairs'
import { pointKind } from './catalog'
import { faceOpenings, frame, fromFace, roomSides, toFace, type Frame } from './faces'
import { bodyFrom, landing, tidy } from './landing'
import { assetFrom, libOf, shelfNow, type LibThing, type ModelSpec } from './library'
import { asDrawn, footprint, keptOff, standBy } from './stand'
import { footOf } from './tops'
import type { Asset, Building, ID, Level, Opening, Point, Project, Room, Vec2 } from './types'

export type Model = LibThing & { spec: ModelSpec }
/** A thing that is to be put in, and where. `asset` is one as it would be on the job, with an id that is good for here only. */
export interface Planned {
  thing: Model
  asset: Asset
  room: ID
}

/** A piece of the floor from one height to another, by its corners. */
interface Block {
  pts: Vec2[]
  lo: number
  hi: number
  /** Not every corner of it sticks out: a well in the floor with a turn in it. */
  bent?: true
  /** It does no harm behind something that stands there: a socket. */
  soft?: true
  id?: ID
}
/** A wall as somebody in the room sees it: how thick it is along each length of it, and what there is of it between the corners. */
export interface Side {
  f: Frame
  walls: { from: number; to: number; thick: number }[]
  /** Half as thick as the thickest of it: where its face is. */
  face: number
  span: Length[]
  ways: { o: Opening; s: number }[]
}
/** A place against a wall. `left` and `right`: how much more room there is on either hand of it. */
export interface Place {
  side: number
  s: number
  x: number
  y: number
  angle: number
  left: number
  right: number
}
/** One that has been stood somewhere. */
export interface Stood {
  a: Asset
  t?: Model
}
export interface Size {
  w?: number
  d?: number
  ht?: number
}
export interface Ask {
  /** How much is kept clear in front of it, metres. Not said: what is usual for such a thing. */
  front?: number
  size?: Size
  /** How high its foot is, where that is not what it was made for. */
  h?: number
  tints?: readonly string[]
  /** It can stand before a socket that would be behind it all the same: only where there is nowhere else. */
  soft?: boolean
  /** What it is allowed to be in the way of: a chair is part of the way in under its table. */
  not?: ReadonlySet<ID>
  name?: string
  /** How much is kept clear on either hand of it, for elbows. */
  hands?: number
  /** Said to be false of one that may stand across a window, where there is nowhere else. */
  glass?: boolean
  /** Somebody has to get in behind it as well: a counter that is served at. */
  behind?: boolean
  /** How many quarter turns round from what it is stood on: a till looks at whoever serves, and the counter at whoever is waiting. */
  turn?: number
}

/** One of several that go in together. `score`: how well a place does for it, the more the better. */
export interface Wanted {
  t: Model
  ask?: Ask
  score: (x: Place) => number | undefined
  /** How far apart the places are that are tried. */
  step?: number
}

/** One as it would be on the job. `id`: good for as long as it is only planned. */
export function laid(t: Model, at: Pick<Asset, 'buildingId' | 'levelId' | 'x' | 'y' | 'h' | 'angle'>, { size, tints, name }: Ask, id: ID): Asset {
  const [w, d, ht] = [size?.w ?? t.spec.w, size?.d ?? t.spec.d, size?.ht ?? t.spec.ht]
  const own = Math.abs(w - t.spec.w) > 0.001 || Math.abs(d - t.spec.d) > 0.001 || Math.abs(ht - t.spec.ht) > 0.001
  return {
    id, tag: '', make: '', model: '', serial: '', installed: '', lastService: '', nextDue: '', condition: 'good', notes: '', pat: [],
    ...assetFrom(t, tints), ...(own && { w: mm(w), d: mm(d), ht: mm(ht) }), ...(name && { name }),
    buildingId: at.buildingId, levelId: at.levelId, x: mm(at.x), y: mm(at.y), h: mm(at.h), angle: tidy(at.angle),
  }
}

const QUARTER = Math.PI / 2
/** The most that anything overlaps by without being in the way. */
const HAIR = 0.008
const mm = (n: number) => Math.round(n * 1000) / 1000 + 0

/** What is kept clear in front of a thing, to stand at it or to open it: by what its number starts with. */
const FRONTS: Record<string, number> = { WRD: 0.6, CHD: 0.6, CBD: 0.5, KUN: 0.8, SNK: 0.8, SST: 0.9, WC: 0.5, BSN: 0.55, BTH: 0.5, SHR: 0.55, URN: 0.6, DSK: 0.75, WKB: 0.8, SHF: 0.5, SOF: 0.3, ARM: 0.3, RCK: 1.2, STG: 0.4, CTR: 0.7, BAR: 0.7, DSP: 0.7, FIR: 0.6, SAF: 0.4, TNK: 0.4 }
const frontOf = (t: Model) => FRONTS[t.spec.code] ?? (t.spec.elec && t.spec.stands === 'floor' && t.spec.w > 0.4 && t.spec.ht > 0.6 ? 0.7 : 0)

/** How big what is wired and stands out from its wall is: across, deep, and from its foot to its top above where it is wired. */
const FITTED: Record<string, (h: number) => [number, number, number, number]> = {
  hob: () => [0.6, 0.6, 0, 0.95],
  'cooker-hood': (h) => [0.6, 0.46, h - 0.05, 2.4],
  immersion: () => [0.46, 0.46, 0, 1.3],
  boiler: (h) => [0.45, 0.33, h - 0.36, h + 0.36],
  shower: (h) => [0.26, 0.1, h - 0.2, h + 0.2],
  'water-heater': (h) => [0.36, 0.25, h - 0.18, h + 0.18],
  'hand-dryer': (h) => [0.3, 0.17, h - 0.16, h + 0.16],
  heater: (h) => [0.75, 0.12, Math.max(0, h - 0.25), h + 0.25],
  'towel-rail': (h) => [0.52, 0.12, h - 0.42, h + 0.42],
  'air-con': (h) => [0.84, 0.22, h - 0.15, h + 0.15],
  'heat-pump': () => [1, 0.4, 0, 0.85],
  inverter: (h) => [0.4, 0.2, h - 0.25, h + 0.25],
  battery: (h) => [0.55, 0.2, Math.max(0, h - 0.4), h + 0.4],
  ev: (h) => [0.3, 0.2, h - 0.25, h + 0.25],
  motor: () => [0.6, 0.6, 0, 0.6],
}
/** What it matters to nobody to have behind a sofa. */
const BEHIND = new Set(['socket1', 'socket2', 'socket-usb', 'socket-appliance', 'socket-floor', 'tv', 'data', 'satellite', 'hdmi', 'phone', 'flex-outlet', 'fcu', 'cooker-outlet', 'motor-valve', 'heating-pump'])

/** Whether two outlines are in the same place, by more than a hair. Of two with no corner that turns in there is a line between them if they are not. */
function meets(a: Block, b: Block): boolean {
  if (a.bent || b.bent) return crosses(a.pts, b.pts)
  for (const [p, q] of [[a.pts, b.pts], [b.pts, a.pts]])
    for (let i = 0; i < p.length; i++) {
      const [c, d] = [p[i], p[(i + 1) % p.length]]
      const [ex, ey] = [d.x - c.x, d.y - c.y]
      const long = Math.hypot(ex, ey)
      if (long < 1e-6) continue
      let [m0, m1, n0, n1] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const o of p) {
        const t = (o.x * -ey + o.y * ex) / long
        if (t < m0) m0 = t
        if (t > m1) m1 = t
      }
      for (const o of q) {
        const t = (o.x * -ey + o.y * ex) / long
        if (t < n0) n0 = t
        if (t > n1) n1 = t
      }
      if (Math.min(m1, n1) - Math.max(m0, n0) < HAIR) return false
    }
  return true
}
function crosses(a: Vec2[], b: Vec2[]): boolean {
  if (a.some((q) => pointInPoly(q, b)) || b.some((q) => pointInPoly(q, a))) return true
  const side = (p: Vec2, q: Vec2, o: Vec2) => (q.x - p.x) * (o.y - p.y) - (q.y - p.y) * (o.x - p.x)
  return a.some((p, i) => {
    const q = a[(i + 1) % a.length]
    return b.some((c, j) => {
      const d = b[(j + 1) % b.length]
      return side(p, q, c) * side(p, q, d) < 0 && side(c, d, p) * side(c, d, q) < 0
    })
  })
}

/** From where to where along a wall an outline comes, between so far out from it and so far. */
function onStrip(f: Frame, pts: Vec2[], from: number, to: number): Length | undefined {
  let at = pts.map((q) => toFace(f, q))
  for (const over of [(q: { off: number }) => q.off - from, (q: { off: number }) => to - q.off])
    at = at.flatMap((q, i) => {
      const r = at[(i + 1) % at.length]
      const [x, y] = [over(q), over(r)]
      return [...(x >= 0 ? [q] : []), ...(x >= 0 !== y >= 0 ? [{ s: q.s + ((r.s - q.s) * x) / (x - y), off: q.off + ((r.off - q.off) * x) / (x - y) }] : [])]
    })
  if (!at.length) return undefined
  const s = at.map((q) => q.s)
  const out: Length = [Math.min(...s), Math.max(...s)]
  return out[1] - out[0] > HAIR ? out : undefined
}

/** A piece of floor before a wall: so wide with its middle `s` along it, and from so far out from the middle of the wall to so far. */
const before = (f: Frame, s: number, w: number, from: number, to: number): Vec2[] =>
  [[-w / 2, from], [w / 2, from], [w / 2, to], [-w / 2, to]].map(([x, y]) => v(f.a.x + f.d.x * (s + x) + f.n.x * y, f.a.y + f.d.y * (s + x) + f.n.y * y))

/** A door that is not walked through but driven through, or that goes up out of the way. */
const UP = new Set(['roller', 'upover', 'sectional', 'sidehung'])
const PATIO = new Set(['french', 'sliding', 'bifold'])
/** What stands for a door onto a garden, before which there are no curtains and no furniture but which nobody comes home by. */
export const isPatio = (o: Opening): boolean => o.kind === 'door' && PATIO.has(o.style ?? '')

export class Space {
  readonly sides: Side[]
  readonly area: number
  /** The ways in, that which is most come in by before the others. `to`: the room on the other side, where there is one. `up`: it is driven through. */
  readonly doors: { o: Opening; side: number; s: number; at: Vec2; to?: Room; up: boolean }[] = []
  readonly windows: { o: Opening; side: number; s: number; at: Vec2 }[] = []
  /** What was in the room before. */
  readonly had: Asset[]
  readonly points: Point[]
  readonly planned: Planned[] = []
  /** What was wanted and there was no room for. */
  readonly left: string[] = []

  private readonly walls: WallSeg[]
  private readonly solid: Block[] = []
  private readonly open: Block[] = []
  private readonly fronts: Block[] = []
  private readonly onWalls: Block[] = []
  private readonly glass: Block[] = []
  private readonly form: RoofForm | null
  private readonly zone: boolean

  constructor(
    /** The job, with a list of things of its own that can be added to. */
    readonly p: Project,
    readonly b: Building,
    readonly l: Level,
    readonly r: Room,
    /** Half as wide as the way through that is left. */
    readonly way: number,
    /** What belongs to other areas marked out on the same floor. */
    others: readonly Room[] = [],
  ) {
    this.walls = levelWalls(l)
    this.zone = r.source === 'zone'
    this.area = Math.abs(polyArea(r.poly))
    this.form = l.attic ? roofForm(b) : null
    const bb = bbox(r.poly)
    const by = (q: Vec2, far: number) => q.x > bb.minX - far && q.x < bb.maxX + far && q.y > bb.minY - far && q.y < bb.maxY + far
    this.sides = roomSides(r).map((s) => this.sideOf(s))

    for (const w of this.walls) {
      const f = frame(w)
      if (closestOnSeg(interiorPoint(r.poly), w.a, w.b).d < Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) + 1) this.solid.push({ pts: before(f, f.L / 2, f.L, -w.thickness / 2, w.thickness / 2), lo: 0, hi: 99 })
    }
    this.stairs()
    this.ways()
    for (const o of others) this.open.push({ pts: o.poly, lo: 0, hi: 99, bent: true })

    this.points = p.points.filter((x) => x.levelId === l.id && x.buildingId === b.id && by(x, 0.4))
    for (const x of this.points) this.wired(x)
    for (const x of p.boards) {
      if (x.levelId !== l.id || x.buildingId !== b.id || !by(x, 0.4)) continue
      const f = this.outOf(x)
      const half = throughWall(this.walls, x) / 2
      this.onWalls.push({ pts: before(f, 0, 0.6, half - 0.02, half + 0.16), lo: x.h - 0.3, hi: x.h + 0.35 })
      this.open.push({ pts: before(f, 0, 0.8, half, half + 1), lo: 0, hi: 2 })
    }
    const here = p.assets.filter((a) => a.levelId === l.id && a.buildingId === b.id && !a.pointId && !a.boardId && by(a, 1.5))
    this.had = here.filter((a) => pointInPoly(v(a.x, a.y), r.poly)).map((a) => asDrawn(l, a))
    this.squares()
    for (const a of here) this.takes(asDrawn(l, a))
    this.starts = this.waysIn()
    // only what is in here, and could be got to before anything was put in, has to be got to after it
    const [seen, own] = [this.flood(), new Set(this.had.map((a) => a.id))]
    this.goals = this.goals.filter((g) => own.has(g.id) && g.at.some((q) => this.near(q, seen, 0.28, 1) >= 0))
    this.starts = this.starts.filter((x, i) => !i || x.ks.some((k) => seen[k]))
  }

  private sideOf(s: { a: Vec2; b: Vec2 }): Side {
    const f = frame(s)
    const walls = this.walls.flatMap((w) => {
      const [p, q] = [toFace(f, w.a), toFace(f, w.b)]
      if (Math.abs(p.off) > 0.06 || Math.abs(q.off) > 0.06) return []
      const [from, to] = [Math.max(0, Math.min(p.s, q.s)), Math.min(f.L, Math.max(p.s, q.s))]
      return to - from > 0.02 ? [{ from, to, thick: w.thickness }] : []
    })
    const backing = { a: f.a, b: f.b, thickness: 0 }
    // clear of the walls that meet it at either end
    const [lo, hi] = walls.length ? [keptOff(this.l, backing, -1e6, 0), keptOff(this.l, backing, 1e6, 0)] : [0, 0]
    const span = less([lo, Math.max(lo, hi)], less([-1, f.L + 1], walls.map((w): Length => [w.from - 0.03, w.to + 0.03])))
    return { f, walls, face: Math.max(0, ...walls.map((w) => w.thick)) / 2, span, ways: faceOpenings(this.l, f) }
  }

  /** Where something fixed to a wall is, as a wall of its own to be seen from the front of it. */
  private outOf(it: { x: number; y: number; angle: number }): Frame {
    const n = v(Math.cos(it.angle), Math.sin(it.angle))
    const d = v(n.y, -n.x)
    const at = v(it.x, it.y)
    return { a: at, b: at, d, n, L: 0 }
  }

  private stairs() {
    const { b, l } = this
    const ends = (at: Vec2, dir: Vec2, w: number, on: 1 | -1) => {
      // stood on to go up or down: before the bottom step, and past the top one
      const f: Frame = { a: at, b: at, d: v(-dir.y, dir.x), n: v(dir.x * on, dir.y * on), L: 0 }
      this.open.push({ pts: before(f, 0, w, 0, 0.9), lo: 0, hi: 2 })
    }
    for (const st of l.stairs ?? []) {
      const lay = stairLayout(st, stairCount(st, stairRise(b, l, st)))
      for (const t of lay.treads) this.solid.push({ pts: t.poly, lo: 0, hi: 99 })
      ends(v(st.x, st.y), v(Math.cos(st.angle), Math.sin(st.angle)), st.width, -1)
    }
    const under = levelBelow(b, l)
    if (!under) return
    for (const w of stairWells(b, under, 0)) this.solid.push({ pts: w, lo: -1, hi: 99, bent: true })
    for (const st of under.stairs ?? []) {
      const lay = stairLayout(st, stairCount(st, stairRise(b, under, st)))
      ends(lay.head, lay.headDir, st.width, 1)
    }
  }

  private ways() {
    this.sides.forEach((side, i) => {
      const { f } = side
      for (const { o, s } of side.ways) {
        const at = fromFace(f, s)
        const thick = side.walls.find((w) => w.from <= s && w.to >= s)?.thick ?? 0.1
        const [lo, hi] = o.kind === 'window' ? [o.sill, o.sill + o.height] : [0, o.sill + o.height]
        this.glass.push({ pts: before(f, s, o.width + 0.06, thick / 2 - 0.02, thick / 2 + 0.5), lo, hi })
        if (o.kind === 'window') {
          this.windows.push({ o, side: i, s, at })
          continue
        }
        // all of them want somewhere to stand, and one that opens into the room the floor that it goes across
        this.open.push({ pts: before(f, s, o.width + 0.1, -0.05, thick / 2 + (UP.has(o.style ?? '') ? 0.4 : this.area < 7 ? 0.65 : 0.9)), lo: 0, hi: 2, id: o.id })
        const u = v(Math.cos(o.angle), Math.sin(o.angle))
        const into = o.swing ? v(u.y, -u.x) : v(-u.y, u.x)
        if (o.kind === 'door' && !UP.has(o.style ?? '') && o.style !== 'sliding' && o.style !== 'shopdoor' && dot(into, f.n) > 0)
          for (const { end, long } of hungOn(o)) {
            const hinge = v(o.x + (u.x * end * o.width) / 2, o.y + (u.y * end * o.width) / 2)
            const far = long + 0.03
            const round = [0, 0.25, 0.5, 0.75, 1].map((k) => [Math.cos(k * QUARTER) * far * -end, Math.sin(k * QUARTER) * far])
            this.open.push({ pts: [hinge, ...round.map(([x, y]) => v(hinge.x + u.x * x + into.x * y, hinge.y + u.y * x + into.y * y))], lo: 0, hi: 2, id: o.id })
          }
        const past = v(at.x - f.n.x * 0.3, at.y - f.n.y * 0.3)
        this.doors.push({ o, side: i, s, at, to: this.l.rooms.find((x) => x !== this.r && !x.open && x.source !== 'zone' && pointInPoly(past, x.poly)), up: UP.has(o.style ?? '') })
      }
    })
    // from the hall before the room next door, and from there before the garden
    const WAYS = new Set(['hall', 'landing', 'corridor', 'porch', 'stairs'])
    const rank = (x: (typeof this.doors)[number]) => (x.to ? (WAYS.has(x.to.type) ? 0 : 1) : WAYS.has(this.r.type) ? -1 : 2) + (isPatio(x.o) || x.up ? 1.5 : 0)
    this.doors.sort((x, y) => rank(x) - rank(y))
  }

  private wired(x: Point) {
    const k = pointKind(x.kind)
    if (k.mount === 'ceiling') return
    const f = this.outOf(x)
    const half = k.mount === 'wall' ? throughWall(this.walls, x) / 2 : 0
    const own = libOf(this.p, x.lib)?.spec
    const big = own?.t === 'model' ? ([own.w, own.d, k.mount === 'floor' ? 0 : x.h - own.ht / 2, k.mount === 'floor' ? own.ht : x.h + own.ht / 2] as const) : FITTED[x.kind]?.(x.h)
    if (big) {
      const [w, d, lo, hi] = big
      this.solid.push({ pts: k.mount === 'wall' ? before(f, 0, w, half, half + d) : before(f, 0, w, -d / 2, d / 2), lo, hi, id: x.id })
      const front = x.kind === 'hob' ? 0.8 : x.kind === 'heater' ? 0.25 : 0
      if (front) this.fronts.push({ pts: before(f, 0, w, half + d, half + d + front), lo: 0, hi: 1.2, id: x.id })
      return
    }
    const soft = BEHIND.has(x.kind)
    this.onWalls.push({ pts: before(f, 0, x.kind === 'socket2' ? 0.16 : 0.1, half - 0.02, half + 0.08), lo: x.h - 0.06, hi: x.h + 0.06, ...(soft && { soft }), id: x.id })
  }

  /** A piece of the floor that nothing is to be stood on, but what is said to be allowed to by the name that it is given. */
  keep(a: { x: number; y: number; w: number; d: number; angle: number }, id: ID) {
    this.open.push({ pts: footprint(a), lo: 0, hi: 2, id })
  }

  /** The floor that one takes up, and what is kept clear before it. */
  private takes(a: Asset, t: LibThing | undefined = libOf(this.p, a.lib), front?: number, behind?: boolean) {
    const spec = t?.spec.t === 'model' ? t.spec : undefined
    for (const q of spec ? footOf(spec, t!.name) : [{ x0: 0, x1: 1, z0: 0, z1: 1 }]) {
      const [cx, cy] = [((q.x0 + q.x1) / 2 - 0.5) * a.w, ((q.z0 + q.z1) / 2 - 0.5) * a.d]
      const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
      const block: Block = { pts: footprint({ x: a.x + cx * c - cy * s, y: a.y + cx * s + cy * c, w: (q.x1 - q.x0) * a.w, d: (q.z1 - q.z0) * a.d, angle: a.angle }), lo: a.h, hi: a.h + a.ht, id: a.id }
      this.solid.push(block)
      if (a.h < 1.2 && a.ht > 0.05) this.mark(block.pts)
    }
    const out = front ?? (spec ? frontOf(t as Model) : 0)
    if (out > 0 && a.h < 0.6) {
      this.fronts.push({ pts: this.ahead(a, out), lo: 0, hi: 1.5, id: a.id })
      this.goals.push({ at: this.stoodAt(a, out), id: a.id })
    }
    if (behind) this.goals.push({ at: this.stoodAt({ ...a, angle: a.angle + Math.PI }, 0.6), id: a.id })
  }

  /** The floor in front of something. */
  private ahead(a: Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle'>, out: number): Vec2[] {
    const at = this.on(a, 0, (a.d + out) / 2)
    return footprint({ ...at, w: a.w, d: out, angle: a.angle })
  }
  /** Where somebody would stand to use it: any of these will do. */
  private stoodAt(a: Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle'>, out: number): Vec2[] {
    const far = a.d / 2 + Math.max(0.2, Math.min(out, 0.6) * 0.7)
    return [0, -0.25, 0.25, -0.45, 0.45].map((k) => this.on(a, k * a.w, far))
  }

  /** A place on the plan, so far along the width of a thing from its middle and so far out to its front. */
  on(a: Pick<Asset, 'x' | 'y' | 'angle'>, x: number, y: number): Vec2 {
    const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
    return v(mm(a.x + x * c - y * s), mm(a.y + x * s + y * c))
  }

  // ───────────────────────── Getting about ─────────────────────────

  private cells = new Uint8Array(0)
  private nx = 0
  private ny = 0
  private step = 0.1
  private from = v(0, 0)
  /** Where each thing that is used is stood at. */
  private goals: { at: Vec2[]; id: ID }[] = []
  /** Just inside each door, all across it: any of the squares there will do. */
  private starts: { ks: number[]; door?: ID }[] = []

  /** The floor in small squares, each of which somebody can stand in the middle of or not. */
  private squares() {
    const bb = bbox(this.r.poly)
    const [w, d] = [bb.maxX - bb.minX, bb.maxY - bb.minY]
    this.step = Math.max(0.1, Math.sqrt((w * d) / 9000))
    this.from = v(bb.minX, bb.minY)
    this.nx = Math.max(1, Math.ceil(w / this.step))
    this.ny = Math.max(1, Math.ceil(d / this.step))
    this.cells = new Uint8Array(this.nx * this.ny)
    for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) if (!pointInPoly(this.cell(i, j), this.r.poly)) this.cells[j * this.nx + i] = 1
    for (const x of this.solid) if (x.lo < 1.2 && x.hi > 0.1) this.mark(x.pts)
  }
  private cell = (i: number, j: number): Vec2 => v(this.from.x + (i + 0.5) * this.step, this.from.y + (j + 0.5) * this.step)

  private mark(pts: Vec2[], into: Uint8Array = this.cells) {
    if (!this.nx) return
    const bb = bbox(pts)
    const e = this.way
    const [i0, i1] = [Math.max(0, Math.floor((bb.minX - e - this.from.x) / this.step)), Math.min(this.nx - 1, Math.ceil((bb.maxX + e - this.from.x) / this.step))]
    const [j0, j1] = [Math.max(0, Math.floor((bb.minY - e - this.from.y) / this.step)), Math.min(this.ny - 1, Math.ceil((bb.maxY + e - this.from.y) / this.step))]
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i
        if (into[k]) continue
        const q = this.cell(i, j)
        if (pointInPoly(q, pts) || pts.some((a, n) => closestOnSeg(q, a, pts[(n + 1) % pts.length]).d < e)) into[k] = 1
      }
  }
  /** The square nearest to a place that can be stood in, or of those marked as `is`, no further from it than `far`. */
  private near(q: Vec2, cells: Uint8Array = this.cells, far = 0.45, is = 0): number {
    let [best, at] = [far, -1]
    const n = Math.ceil(far / this.step)
    const [ci, cj] = [Math.floor((q.x - this.from.x) / this.step), Math.floor((q.y - this.from.y) / this.step)]
    for (let j = Math.max(0, cj - n); j <= Math.min(this.ny - 1, cj + n); j++)
      for (let i = Math.max(0, ci - n); i <= Math.min(this.nx - 1, ci + n); i++) {
        if (cells[j * this.nx + i] !== is) continue
        const d = dist(q, this.cell(i, j))
        if (d < best) [best, at] = [d, j * this.nx + i]
      }
    return at
  }
  private waysIn(): { ks: number[]; door?: ID }[] {
    const at: { ks: number[]; door?: ID }[] = this.doors.flatMap(({ o, side, s }) => {
      const { f, face } = this.sides[side]
      const half = Math.max(0, o.width / 2 - 0.4)
      const ks = new Set<number>()
      for (let k = -half; k <= half + 0.01; k += Math.max(0.2, half / 2)) ks.add(this.near(fromFace({ ...f, a: v(f.a.x + f.n.x * (face + 0.45), f.a.y + f.n.y * (face + 0.45)) }, s + k)))
      ks.delete(-1)
      return ks.size ? [{ ks: [...ks], door: o.id }] : []
    })
    // an area that is marked out on a floor is walked into, and through, by each side of it that has no wall
    for (const { f, walls } of this.zone ? this.sides : [])
      for (const [from, to] of less([0, f.L], walls.map((w): Length => [w.from, w.to]))) {
        const ks = new Set<number>()
        for (let s = from + 0.4; s <= to - 0.39; s += 0.25) ks.add(this.near(fromFace({ ...f, a: v(f.a.x + f.n.x * 0.2, f.a.y + f.n.y * 0.2) }, s), this.cells, 0.3))
        ks.delete(-1)
        if (ks.size) at.push({ ks: [...ks] })
      }
    if (at.length) return at
    // and what has neither from wherever there is most of it
    const k = this.near(interiorPoint(this.r.poly), this.cells, 5)
    return k < 0 ? [] : [{ ks: [k] }]
  }
  /** Everywhere that can be walked to from the door. */
  private flood(cells: Uint8Array = this.cells): Uint8Array {
    const seen = new Uint8Array(cells.length)
    const list = (this.starts[0]?.ks ?? []).filter((k) => !cells[k])
    for (const k of list) seen[k] = 1
    for (let n = 0; n < list.length; n++) {
      const k = list[n]
      const i = k % this.nx
      for (const m of [i > 0 ? k - 1 : -1, i < this.nx - 1 ? k + 1 : -1, k - this.nx, k + this.nx]) if (m >= 0 && m < cells.length && !seen[m] && !cells[m]) {
        seen[m] = 1
        list.push(m)
      }
    }
    return seen
  }
  /** Whether everybody could still get about with these stood there as well: from each door to every other, and up to everything. `by`: where a desk is got to by from now on, by the chair at it. */
  private passable(more: { pts: Vec2[]; goals?: Vec2[][] }[], by?: { ids?: ReadonlySet<ID>; at: Vec2[] }): boolean {
    const cells = this.cells.slice()
    for (const x of more) this.mark(x.pts, cells)
    // a door that could be come in by can be come in by yet, and be got to from the others
    const seen = this.flood(cells)
    if (this.starts.some((x) => !x.ks.some((k) => seen[k]))) return false
    const ok = (g: Vec2[]) => g.some((q) => this.near(q, seen, 0.28, 1) >= 0)
    return this.goals.every((g) => ok(g.at) || (!!by?.ids?.has(g.id) && ok(by.at))) && more.every((x) => !x.goals || x.goals.every(ok))
  }

  // ───────────────────────── Where there is room ─────────────────────────

  private roomFor(a: { x: number; y: number; w: number; d: number; angle: number }, ht: number): boolean {
    if (!this.l.attic) return true
    const need = Math.min(ht, this.l.height - 0.05)
    return footprint(a).every((q) => headUnder(this.form, this.l, q) >= need - 0.02)
  }
  private inside(a: { x: number; y: number; w: number; d: number; angle: number }): boolean {
    return footprint({ ...a, w: Math.max(0.02, a.w - 0.03), d: Math.max(0.02, a.d - 0.03) }).every((q) => pointInPoly(q, this.r.poly))
  }

  /** The lengths of each wall that are free for something so deep, from one height to another. `front`: with that much clear before it. */
  lengths({ d, lo, hi, front = 0, soft, glass = true, not }: { d: number; lo: number; hi: number; front?: number; soft?: boolean; glass?: boolean; not?: ReadonlySet<ID> }): { side: number; from: number; to: number }[] {
    // a basin on the wall is as much in the way of a door as one on a pedestal, and a picture is not
    const bulky = hi >= 0.06 && (lo < 0.3 || d > 0.13)
    const over = (x: Block, a = lo, b = hi) => Math.min(b, x.hi) - Math.max(a, x.lo) > 0.04 && !(x.id && not?.has(x.id))
    return this.sides.flatMap(({ f, face, span }, side) => {
      if (!span.length) return []
      const cuts: Length[] = []
      const cut = (x: Block, from: number, to: number) => {
        const on = onStrip(f, x.pts, from, to)
        if (on) cuts.push(on)
      }
      const [a, b] = [face + HAIR, face + d - HAIR]
      for (const x of this.solid) if (over(x)) cut(x, a, b)
      if (front) for (const x of this.solid) if (over(x, 0.06, 1.3)) cut(x, b + 2 * HAIR, b + front)
      if (bulky) for (const x of this.open) if (over(x)) cut(x, a, b)
      if (bulky && lo < 1.2) for (const x of this.fronts) if (over(x)) cut(x, a, b)
      for (const x of this.onWalls) if (over(x) && !(soft && x.soft)) cut(x, face - 0.02, face + 0.1)
      if (glass) for (const x of this.glass) if (over(x)) cut(x, face - 0.02, face + 0.1)
      return span.flatMap((s) => less(s, cuts)).map(([from, to]) => ({ side, from, to }))
    })
  }

  /** The places against the walls where there is room for something: at either end of each free length, in the middle of it, and every few centimetres between. */
  places(t: Model, ask: Ask & { step?: number } = {}): Place[] {
    const { w, d, ht } = this.sizeOf(t, ask)
    const lo = ask.h ?? t.spec.h ?? 0
    const front = ask.front ?? frontOf(t)
    const out: Place[] = []
    const free = this.lengths({ d, lo, hi: lo + ht, front, soft: ask.soft, glass: ask.glass, not: ask.not })
    const half = w / 2 + (ask.hands ?? 0)
    for (const { side, from, to } of free) {
      if (to - from < 2 * half - HAIR) continue
      // a hair short of its width it still goes in, in the middle, so that it is not all to one side of it
      const [a, b] = to - from < 2 * half ? [(from + to) / 2, (from + to) / 2] : [from + half, to - half]
      const at = new Set([a, (a + b) / 2, b])
      const step = ask.step ?? 0.1
      for (let s = a + step; s < b - 0.02; s += step) at.add(s)
      for (const s of at) {
        const x = { side, s, ...this.stand(side, s, w, d), left: Math.max(0, s - a), right: Math.max(0, b - s) }
        if (this.inside({ ...x, w, d }) && this.roomFor({ ...x, w, d }, lo + ht)) out.push(x)
      }
    }
    return out
  }
  /** With its back to a wall, its middle so far along it. */
  stand(side: number, s: number, w: number, d: number): { x: number; y: number; angle: number } {
    const { f, walls, face } = this.sides[side]
    const thick = walls.reduce((m, x) => (Math.min(x.to, s + w / 2) - Math.max(x.from, s - w / 2) > 0.01 ? Math.max(m, x.thick) : m), 0) || face * 2
    return standBy({ a: f.a, b: f.b, thickness: thick }, s, d)
  }
  /** Which wall something has its back to, and how far along it is. */
  behind(a: Pick<Asset, 'x' | 'y' | 'd' | 'angle'>): { side: number; s: number } | undefined {
    for (const [side, { f, face }] of this.sides.entries()) {
      const q = toFace(f, a)
      if (Math.abs(tidy(a.angle - Math.atan2(f.d.y, f.d.x))) < 0.03 && q.s > 0 && q.s < f.L && Math.abs(q.off - face - a.d / 2) < 0.12) return { side, s: q.s }
    }
    return undefined
  }
  /** Hung on a wall with its middle so far along it, if that much of the wall is free. */
  hang(t: Model | undefined, side: number, s: number, ask: Ask = {}): Stood | undefined {
    if (!t) return undefined
    const { w, d, ht } = this.sizeOf(t, ask)
    const h = ask.h ?? t.spec.h ?? 1
    const at = { ...this.stand(side, s, w, d), h }
    if (h + ht > this.l.height - 0.02 || !this.inside({ ...at, w, d }) || !this.roomFor({ ...at, w, d }, h + ht)) return undefined
    const free = this.lengths({ d, lo: h, hi: h + ht, glass: ask.glass }).some((x) => x.side === side && x.from <= s - w / 2 + HAIR && x.to >= s + w / 2 - HAIR)
    return free ? this.put(t, at, { ...ask, front: 0 }) : undefined
  }
  /** Whether nothing at all is on a piece of the floor, from one height to another. */
  empty(at: { x: number; y: number; w: number; d: number; angle: number }, lo = 0, hi = 1.8, not?: ReadonlySet<ID>): boolean {
    if (!this.inside(at) || !this.roomFor(at, hi)) return false
    const me: Block = { pts: footprint(at), lo, hi }
    const hit = (x: Block) => Math.min(hi, x.hi) - Math.max(lo, x.lo) > 0.04 && !(x.id && not?.has(x.id)) && meets(me, x)
    return !this.solid.some(hit) && !this.open.some(hit) && !this.fronts.some(hit)
  }
  /** Along the longest wall of the room, and across it. */
  get turns(): number[] {
    const long = [...this.sides].sort((x, y) => y.f.L - x.f.L)[0]
    const a = long ? Math.atan2(long.f.d.y, long.f.d.x) : 0
    const along = tidy(a - Math.round(a / Math.PI) * Math.PI)
    return [along, tidy(along + QUARTER)]
  }
  /** Where there is most room for something so big to stand out on the floor, as near to a place as it can be had. `most`: more room round it than this is of no more use. */
  roomiest(w: number, d: number, { most = 0.6, least = 0, near = interiorPoint(this.r.poly), turns = this.turns, ht = 1.2 }: { most?: number; least?: number; near?: Vec2; turns?: number[]; ht?: number } = {}): { x: number; y: number; angle: number; room: number } | undefined {
    const bb = bbox(this.r.poly)
    const step = Math.max(0.1, Math.sqrt(this.area) / 40)
    let best: { x: number; y: number; angle: number; room: number; n: number } | undefined
    for (const [i, angle] of turns.entries())
      for (let y = bb.minY + step; y < bb.maxY; y += step)
        for (let x = bb.minX + step; x < bb.maxX; x += step) {
          const cost = Math.hypot(x - near.x, y - near.y) * 0.12 + i * 0.05
          if (best && most - cost <= best.n) continue
          let room = -1
          for (let m = least; m <= most + 1e-6; m += 0.1) {
            if (!this.empty({ x, y, w: w + 2 * m, d: d + 2 * m, angle }, 0, ht)) break
            room = m
          }
          if (room >= 0 && (!best || room - cost > best.n)) best = { x: mm(x), y: mm(y), angle, room, n: room - cost }
        }
    return best
  }
  private sizeOf = (t: Model, ask: Ask) => ({ w: ask.size?.w ?? t.spec.w, d: ask.size?.d ?? t.spec.d, ht: ask.size?.ht ?? t.spec.ht })

  /** Whether there is room for something at a place: nothing is there, it is in nobody's way, and it can be got to. */
  clear(t: Model, at: { x: number; y: number; angle: number }, ask: Ask = {}): boolean {
    const size = this.sizeOf(t, ask)
    const lo = ask.h ?? t.spec.h ?? 0
    const flat = size.ht < 0.06 && lo < 0.05
    const me: Block = { pts: footprint({ ...at, ...size }), lo, hi: lo + size.ht }
    const over = (x: Block, a = me.lo, b = me.hi) => Math.min(b, x.hi) - Math.max(a, x.lo) > 0.04 && !(x.id && ask.not?.has(x.id))
    if (!this.inside({ ...at, ...size }) || !this.roomFor({ ...at, ...size }, lo + size.ht)) return false
    if (flat) return !this.solid.some((x) => (x.hi < 0.06 ? !(x.id && ask.not?.has(x.id)) : x.hi > 50) && meets(me, x))
    if (this.solid.some((x) => over(x) && meets(me, x))) return false
    if (lo > 0.5 && size.d <= 0.13) return true
    if (this.open.some((x) => over(x) && meets(me, x)) || (lo < 1.2 && this.fronts.some((x) => over(x) && meets(me, x)))) return false
    if (lo > 0.5) return true
    if ((ask.glass !== false && this.glass.some((x) => over(x) && meets(me, x))) || this.onWalls.some((x) => over(x) && !(ask.soft && x.soft) && meets(me, x))) return false
    const front = ask.front ?? frontOf(t)
    return !front || !this.solid.some((x) => over(x, 0.06, 1.3) && meets({ pts: this.ahead({ ...at, ...size }, front), lo: 0, hi: 1.3 }, x))
  }

  /** What stands there would be, to ask whether it can still be got about with it. */
  private stoodThere(t: Model, at: { x: number; y: number; angle: number }, ask: Ask) {
    const size = this.sizeOf(t, ask)
    const lo = ask.h ?? t.spec.h ?? 0
    const front = ask.front ?? frontOf(t)
    const a = { ...at, ...size }
    return lo > 1.2 || size.ht < 0.06 ? [] : footOf(t.spec, t.name).map((q, i) => {
      const [cx, cy] = [((q.x0 + q.x1) / 2 - 0.5) * a.w, ((q.z0 + q.z1) / 2 - 0.5) * a.d]
      const goals = i ? [] : [...(front && lo < 0.6 ? [this.stoodAt(a, front)] : []), ...(ask.behind ? [this.stoodAt({ ...a, angle: a.angle + Math.PI }, 0.6)] : [])]
      return { pts: footprint({ ...this.on(a, cx, cy), w: (q.x1 - q.x0) * a.w, d: (q.z1 - q.z0) * a.d, angle: a.angle }), goals }
    })
  }
  /** Whether everybody could still get about with all of these put in. */
  walkable(all: { t: Model; at: { x: number; y: number; angle: number }; ask?: Ask }[]): boolean {
    return this.passable(all.flatMap((x) => this.stoodThere(x.t, x.at, x.ask ?? {})))
  }

  // ───────────────────────── Putting something in ─────────────────────────

  /** As it is now, to be gone back to if what comes next does not do. */
  asItWas(): () => void {
    const lists: unknown[][] = [this.solid, this.open, this.fronts, this.onWalls, this.glass, this.planned, this.left, this.p.assets]
    const [long, cells, starts, goals] = [lists.map((x) => x.length), this.cells.slice(), this.starts, this.goals.map((g) => ({ ...g }))]
    return () => {
      for (const [i, x] of lists.entries()) x.length = long[i]
      this.cells = cells.slice()
      this.starts = starts
      this.goals = goals.map((g) => ({ ...g }))
    }
  }

  /** Put one there, without asking. */
  put(t: Model, at: { x: number; y: number; angle: number; h?: number }, ask: Ask = {}): Stood {
    const a = laid(t, { buildingId: this.b.id, levelId: this.l.id, ...at, h: at.h ?? ask.h ?? t.spec.h ?? 0 }, ask, `f${this.p.assets.length}`)
    this.p.assets.push(a)
    this.planned.push({ thing: t, asset: a, room: this.r.id })
    this.takes(a, t, ask.front, ask.behind)
    return { a, t }
  }

  /** The same, if there is room for it there and everybody can still get about. */
  tryAt(t: Model | undefined, at: { x: number; y: number; angle: number }, ask: Ask = {}): Stood | undefined {
    if (!t || !this.clear(t, at, ask)) return undefined
    // what it is stood up to is sat at now, and is got to from beside it or from behind it
    const { w, d } = this.sizeOf(t, ask)
    const by = { ids: ask.not, at: [this.on(at, 0, -d / 2 - 0.35), this.on(at, w / 2 + 0.35, 0), this.on(at, -w / 2 - 0.35, 0)] }
    if (!this.passable(this.stoodThere(t, at, ask), by)) return undefined
    for (const g of this.goals) if (ask.not?.has(g.id)) g.at = [...g.at, ...by.at]
    return this.put(t, at, ask)
  }

  /** Driven in by the door that it goes in and out by, and as far over as leaves somebody room to get out of it. What it stands before then is no way in for anybody on foot. */
  drive(t: Model | undefined, by: Space['doors'][number]): Stood | undefined {
    if (!t) return undefined
    const { f, face } = this.sides[by.side]
    const [angle, not, was] = [Math.atan2(f.d.y, f.d.x), new Set([by.o.id]), this.starts]
    for (const over of [0, 0.15, -0.15, 0.3, -0.3])
      for (const far of [0.4, 0.15, 0.8]) {
        const out = face + far + t.spec.d / 2
        const at = { x: by.at.x + f.d.x * over + f.n.x * out, y: by.at.y + f.d.y * over + f.n.y * out, angle }
        if (!this.clear(t, at, { front: 0, not })) continue
        const cells = this.cells.slice()
        this.mark(footprint({ ...at, w: t.spec.w, d: t.spec.d }), cells)
        const rest = was.filter((x) => x.door !== by.o.id)
        const beside = [1, -1].map((k) => this.near(this.on(at, k * (t.spec.w / 2 + 0.45), 0), cells)).filter((k) => k >= 0)
        this.starts = rest.length ? rest : beside.length ? [{ ks: beside }] : []
        if (this.starts.length && this.passable([{ pts: footprint({ ...at, w: t.spec.w, d: t.spec.d }) }])) return this.put(t, at, { front: 0 })
        this.starts = was
      }
    return undefined
  }

  /** Against whichever wall suits it best. `score`: how well a place does, the more the better; nothing said, or nothing given back, it will not do. */
  against(t: Model | undefined, ask: Ask & { step?: number } = {}, score: (x: Place) => number | undefined = () => 0): Stood | undefined {
    if (!t) return undefined
    const marks = (soft: boolean) =>
      this.places(t, { ...ask, soft })
        .flatMap((x) => {
          const n = score(x)
          return n === undefined ? [] : [{ x, n }]
        })
        .sort((x, y) => y.n - x.n)
    for (const soft of ask.soft ? [true] : [false, true])
      for (const { x } of marks(soft).slice(0, 24)) {
        // it has been measured by the wall: what is asked again is only whether it can be got past
        if (this.passable(this.stoodThere(t, x, ask))) return this.put(t, x, ask)
      }
    return undefined
  }

  /**
   * Several at once, each against a wall, in the best way that there is of having them all. In a small bathroom the first that is put where
   * it would like to be leaves no room for the next. `with`: how well a set of places does together, over how well each does by itself.
   */
  together(list: readonly Wanted[], withAll: (at: Place[]) => number = () => 0): Stood[] | undefined {
    for (const soft of [false, true]) {
      const all = list.map(({ t, ask, score, step = 0.2 }) => {
        const size = this.sizeOf(t, ask ?? {})
        const front = ask?.front ?? frontOf(t)
        return this.places(t, { ...ask, soft: soft || ask?.soft, step })
          .flatMap((x) => {
            const n = score(x)
            if (n === undefined) return []
            const lo = ask?.h ?? t.spec.h ?? 0
            const wide = { ...size, w: size.w + 2 * (ask?.hands ?? 0) }
            return [{ x, n, body: { pts: footprint({ ...x, ...size }), lo, hi: lo + size.ht } as Block, hands: { pts: footprint({ ...x, ...wide }), lo, hi: lo + size.ht } as Block, front: front ? ({ pts: this.ahead({ ...x, ...size }, front), lo: 0, hi: 1.3 } as Block) : undefined }]
          })
          .sort((x, y) => y.n - x.n)
          .slice(0, 60)
      })
      if (all.some((x) => !x.length)) continue
      const over = (a: Block, b: Block) => Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) > 0.04 && meets(a, b)
      type One = (typeof all)[number][number]
      const apart = (a: One, b: One) => !over(a.hands, b.body) && !over(b.hands, a.body) && !(a.front && over(a.front, b.body)) && !(b.front && over(b.front, a.body))
      // the most that those still to come can add
      const most = all.map((_, i) => all.slice(i + 1).reduce((sum, x) => sum + x[0].n, 0))
      let best: { set: One[]; n: number }[] = []
      const KEEP = 40
      let tries = 0
      const go = (set: One[], n: number) => {
        const i = set.length
        if (i === all.length) {
          best.push({ set, n: n + withAll(set.map((x) => x.x)) })
          if (best.length > KEEP * 3) best = best.sort((x, y) => y.n - x.n).slice(0, KEEP)
          return
        }
        for (const x of all[i]) {
          if (++tries > 60000) return
          if (best.length >= KEEP && n + x.n + most[i] + 1 < best[KEEP - 1].n) return
          if (set.every((o) => apart(o, x))) go([...set, x], n + x.n)
        }
      }
      go([], 0)
      const found = best.sort((x, y) => y.n - x.n).slice(0, KEEP).find(({ set }) => this.walkable(set.map((x, i) => ({ t: list[i].t, at: x.x, ask: list[i].ask }))))
      if (found) return found.set.map((x, i) => this.put(list[i].t, x.x, list[i].ask))
    }
    return undefined
  }

  /** On top of something, as near to a place on that as can be: so far along it from its middle, and out to its front, as shares of its size. */
  onTop(t: Model | undefined, base: Stood | undefined, x = 0, y = 0, ask: Ask = {}): Stood | undefined {
    if (!t || !base) return undefined
    const at = this.on(base.a, x * base.a.w, y * base.a.d)
    const to = landing(this.p, bodyFrom(t, { ...this.sizeOf(t, ask) }), { buildingId: this.b.id, levelId: this.l.id, x: at.x, y: at.y, on: base.a.id }, { quarter: ask.turn })
    if (to?.on !== base.a.id) return undefined
    const size = this.sizeOf(t, ask)
    const me: Block = { pts: footprint({ ...to, ...size }), lo: to.h, hi: to.h + size.ht }
    // over the edge of it, and into the wall behind
    const under = footprint({ ...base.a, w: base.a.w + 0.07, d: base.a.d + 0.07 })
    if (!me.pts.every((q) => pointInPoly(q, under))) return undefined
    const not = new Set([base.a.id])
    // up among the wall units, in a lamp that is there already, on a hob though that is only as thick as its glass, or so high that it takes the light
    if ([...this.solid, ...(size.ht > 0.6 ? this.glass : [])].some((o) => !(o.id && not.has(o.id)) && Math.min(me.hi, o.hi) - Math.max(me.lo, o.lo) > Math.min(0.02, (o.hi - o.lo) / 2) && !(o.hi > 50) && meets(me, o))) return undefined
    return this.put(t, to, { ...ask, front: 0 })
  }

  has = (kinds: readonly string[]): Point[] => this.points.filter((x) => kinds.includes(x.kind) && pointInPoly(v(x.x + Math.cos(x.angle) * 0.2, x.y + Math.sin(x.angle) * 0.2), this.r.poly))
  thing = (id: ID): Model | undefined => {
    const t = shelfNow().get(id)
    return t?.spec.t === 'model' ? (t as Model) : undefined
  }
}
