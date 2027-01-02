// One building as it stands: its storeys, each in as few pieces as can be, and its roof. It is put up again only when
// something about its own shape changes, whatever goes on in the others.

import * as THREE from 'three'
import {
  bbox,
  closestOnSeg,
  dist,
  insetPoly,
  isYard,
  lerp,
  less,
  levelAbove,
  levelBelow,
  levelWalls,
  norm,
  openingsOnWall,
  polyArea,
  roomsAt,
  sideAttic,
  stairCount,
  stairLayout,
  stairRise,
  stairTo,
  sub,
  v,
  type Length,
} from '../geom/geom'
import { headAlong } from '../geom/arch'
import { banisterOf, guardOf, type Banister } from '../geom/banisters'
import { enclosedRooms, inRegions, levelFootprint, onFloor, openFloor, roomFloor, subtract, type Region } from '../geom/regions'
import { stairWells, wellOf } from '../geom/stairs'
import { ceilingJoists, floorType, roomJoists } from '../geom/voids'
import { FLAT_THICK, ROOF_THICK, roofForm, slopeShown, type RoofFace } from '../geom/roof'
import { planeOf } from '../geom/roofwindows'
import { atticUnder, atticsOf, headUnder, slopeBreaks, underTiles } from '../geom/attic'
import { lanternsOver, makeUnder, mitred, openRoof } from '../geom/glass'
import { clearRoof, POST, postsOf } from '../geom/oneroof'
import { openIn } from '../model/fabric'
import type { Surface } from '../model/surfaces'
import type { Building, ID, Level, Opening, Project, Room, Vec2 } from '../model/types'
import { Piles, facingAt, facingUnder, finder, goesOn, isBrick, layOf, lining, runAlong } from './coverings'
import { floorOf, type FloorFinish } from './finishes'
import { Heap, rgb, type Rgb, type Size } from './heap'
import { frameTone, glassRoof, glassTop, glassWall, isFaced, lowWall } from './glass'
import { CASING, type Doors, fitted, revealOf } from './doors'
import { facesOf, gapsIn, overWell, tooLow } from './inside'
import { frontDoor } from './look'
import { mergedMesh } from './mesh'
import type { Paint } from './paint'
import { BOARD, CEIL_DROP, PLASTER, covering, deck, gableEnd, joistBoxes, mapped, placed, plate, prism, rafters, roofWindowParts, sheet, wallFace } from './solid'
import { FLIGHT } from './walk'

const UP = new THREE.Vector3(0, 1, 0)
/** How much joinery a storey had the last time it was put up, indoors and out. */
const sizes = new Map<string, Size>()

/** One storey as it is drawn, in pieces that are shown and hidden by themselves. */
export interface Storey {
  id: ID
  buildingId: ID
  elevation: number
  group: THREE.Group
  /** What is only made out from close by: skirting, shadows, the doors indoors. */
  close: THREE.Object3D[]
  floors: THREE.Mesh[]
  ceiling: THREE.Object3D[]
  /** Boards, joists and slabs: under the floor, where nobody sees them until a ceiling or a floor is taken off. */
  under: THREE.Object3D[]
  /** The soft shadows in the corners. */
  shade: THREE.Object3D[]
  /** The glass roofs of rooms on it: they hide nothing of the storey, and are on show with it. */
  over: THREE.Object3D[]
}

/** A building as it is drawn. */
export interface Built {
  group: THREE.Group
  storeys: Storey[]
  roof?: THREE.Group
  /** What hides whatever is behind it. */
  solid: THREE.Object3D[]
  stairs: THREE.Object3D[]
  /** The doors that somebody has opened or shut, storey by storey. */
  doors: Doors[]
  /** The shadow round the foot of its walls, on level ground. */
  foot?: THREE.Object3D
  /** Its middle and how far it reaches from it, in its own plan, and how high it goes. */
  mid: Vec2
  reach: number
  top: number
  dispose(): void
}

/** The building as far as its shape goes: everything but where it stands, what things are called, what is noted against them, how far open its doors are and the plan traced over. */
export function shapeOf(b: Building): string {
  let s = shapes.get(b)
  if (s === undefined) {
    s = JSON.stringify({ ...b, id: 0, origin: 0, rotation: 0 }, (k, val) => (k === 'name' || k === 'notes' || k === 'code' || k === 'named' || k === 'underlay' ? undefined : k === 'open' && typeof val === 'number' ? 0 : val))
    // what is underfoot out of doors goes by what a place is called
    s += b.levels.flatMap((l) => l.rooms.filter((r) => r.type === 'outdoor').map((r) => floorOf(r).pattern)).join(',')
    shapes.set(b, s)
  }
  return s
}
const shapes = new WeakMap<Building, string>()

const WHITE = rgb(0xfaf8f4)
const OAK = rgb(0xc79f6e)

/** How high the skirting stands, and how thick it is. */
const SKIRT = 0.12
const SKIRT_T = 0.016

/** The soft shadows of a storey, collected as four-cornered patches, each corner as dark as it is to be. */
class Shade {
  private at: number[] = []
  private dark: number[] = []
  private corner(x: number, y: number, z: number, a: number) {
    this.at.push(x, y, z)
    this.dark.push(0, 0, 0, Math.round(a * 255))
  }
  patch(...q: [x: number, y: number, z: number, dark: number][]) {
    for (let k = 1; k + 1 < q.length; k++) for (const c of [q[0], q[k], q[k + 1]]) this.corner(...c)
  }
  /** Lying flat along a line, fading away from it. At an end that is open it fades round the corner as well. */
  along(a: Vec2, b: Vec2, n: Vec2, y: number, wide: number, dark: number, open: [boolean, boolean]) {
    const d = norm(sub(b, a))
    const out = (p: Vec2): [number, number, number, number] => [p.x + n.x * wide, y, p.y + n.y * wide, 0]
    this.patch([a.x, y, a.y, dark], [b.x, y, b.y, dark], out(b), out(a))
    for (const [p, side, is] of [[a, -1, open[0]], [b, 1, open[1]]] as const) {
      if (!is) continue
      const rim = [0, 1, 2, 3].map((k) => {
        const t = (k * Math.PI) / 6
        return [p.x + (n.x * Math.cos(t) + d.x * side * Math.sin(t)) * wide, y, p.y + (n.y * Math.cos(t) + d.y * side * Math.sin(t)) * wide, 0] as [number, number, number, number]
      })
      this.patch([p.x, y, p.y, dark], ...rim)
    }
  }
  /** Standing up a wall, from one height to another. */
  up(a: Vec2, b: Vec2, y0: number, d0: number, y1: number, d1: number) {
    this.patch([a.x, y0, a.y, d0], [b.x, y0, b.y, d0], [b.x, y1, b.y, d1], [a.x, y1, a.y, d1])
  }
  made(paint: Paint): THREE.Mesh | undefined {
    if (!this.at.length) return undefined
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3))
    g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(this.dark), 4, true))
    const m = new THREE.Mesh(g, paint.shade)
    m.renderOrder = 1
    return m
  }
}

/** A banister, or the rail upstairs round the opening: a wooden rail on white spindles, between posts with a cap on. */
function railed(into: Heap, x: Banister) {
  const facing = (q: { at: Vec2; angle: number }) => placed(q.at, v(Math.cos(q.angle), Math.sin(q.angle)))
  for (const r of x.rails) {
    const flat = dist(r.a, r.b)
    if (flat < 0.01) continue
    const d = norm(sub(r.b, r.a))
    const L = Math.hypot(flat, r.yb - r.ya)
    const [c, up] = [flat / L, (r.yb - r.ya) / L]
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(d.x * c, up, d.y * c), new THREE.Vector3(-d.x * up, c, -d.y * up), new THREE.Vector3(-d.y, 0, d.x)).setPosition(r.a.x, r.ya, r.a.y)
    into.block(m, 0, -0.05, -0.03, L, 0, 0.03, OAK)
  }
  for (const s of x.spindles) into.block(facing(s), -0.013, s.foot, -0.013, 0.013, s.top, 0.013, WHITE)
  for (const s of x.posts) {
    const m = facing(s)
    into.block(m, -0.045, s.foot, -0.045, 0.045, s.top, 0.045, WHITE)
    into.block(m, -0.055, s.top, -0.055, 0.055, s.top + 0.025, 0.055, OAK)
  }
}

/** Every corner of a shape given one colour. */
function toned(g: THREE.BufferGeometry, of: (up: number) => Rgb): THREE.BufferGeometry {
  const n = g.getAttribute('normal')
  const c = new Float32Array(n.count * 3)
  for (let i = 0; i < n.count; i++) c.set(of(n.getY(i)), i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

/** A floor's pattern, run the long way of the room and set out from its first corner. */
function laid(g: THREE.BufferGeometry, poly: Vec2[], f: FloorFinish) {
  let long = v(1, 0)
  let most = 0
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]
    if (dist(a, b) > most + 0.01) {
      most = dist(a, b)
      long = norm(sub(b, a))
    }
  })
  const uv = g.getAttribute('uv')
  const k = 1 / (f.size ?? 1)
  for (let i = 0; i < uv.count; i++) {
    const [x, y] = [uv.getX(i) - poly[0].x, uv.getY(i) - poly[0].y]
    uv.setXY(i, (x * long.x + y * long.y) * k, (y * long.x - x * long.y) * k)
  }
}

/** A bay off the shelf is part of the room that it opens into: it has the floor of that, where nobody has given it one of its own. */
function laidLike(l: Level, r: Room): Room {
  if (!r.built || r.floor || r.type !== 'other') return r
  const way = l.openings.find((o) => o.kind === 'gap' && r.poly.some((a, i) => closestOnSeg(o, a, r.poly[(i + 1) % r.poly.length]).d < 0.1))
  return (way && [0.4, -0.4].map((k) => roomsAt(l, v(way.x - Math.sin(way.angle) * k, way.y + Math.cos(way.angle) * k))[0]).find((x) => x && x !== r)) || r
}

/** Put a building up. `p`: the job that it is on, which has with it any finish on it that did not come with the app. */
export function build(b: Building, paint: Paint, p?: Pick<Project, 'lib'> & Partial<Pick<Project, 'assets'>>): Built {
  const group = new THREE.Group()
  const out: Built = { group, storeys: [], solid: [], stairs: [], doors: [], mid: v(0, 0), reach: 0, top: Math.max(0, ...b.levels.map((l) => l.elevation + l.height)), dispose: () => group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()) }
  // asked for only when there is something to face with it: that is when its pattern is drawn
  const find = finder(p)
  const own = find(b.clad)
  const clad = () => (own ? paint.cover(own, 'outside') : paint.clad(b.finish ?? 'brick'))
  const front = frontDoor(b)?.door.id
  const all: Vec2[] = []
  const feet = new Shade()

  for (const l of b.levels) {
    const lg = new THREE.Group()
    lg.position.y = l.elevation
    lg.userData = { buildingId: b.id, levelId: l.id }
    group.add(lg)
    const s: Storey = { id: l.id, buildingId: b.id, elevation: l.elevation, group: lg, close: [], floors: [], ceiling: [], under: [], shade: [], over: [] }
    out.storeys.push(s)

    /** Everything of one kind on this storey as one piece. */
    const join = (list: THREE.BufferGeometry[], mat: THREE.Material, t: string, into?: THREE.Object3D[]) => {
      const mesh = mergedMesh(list, mat, { t })
      if (!mesh) return
      lg.add(mesh)
      into?.push(mesh)
    }

    // floors and ceilings, opened up wherever a flight of stairs passes through them
    const up = levelAbove(b, l)
    const under = levelBelow(b, l)
    // a stairwell is cut a touch smaller than the flight so the floor meets the top step
    const floorWells = under ? stairWells(b, under) : []
    const lanterns = lanternsOver(b, l)
    const ceilWells = [...(up ? stairWells(b, l) : []), ...lanterns, ...openIn(p?.assets ?? [], l)]
    const tiles = underTiles(b, l)
    // the depth of the floor: from the ceiling of the storey below up to this floor
    const zone = under ? Math.max(0.06, l.elevation - (under.elevation + under.height)) : 0.25
    const timber = floorType(b, l) === 'timber'
    const joists: THREE.BufferGeometry[] = []
    const planks = { x: [] as THREE.BufferGeometry[], y: [] as THREE.BufferGeometry[] }
    const slabs: THREE.BufferGeometry[] = []
    const over: THREE.BufferGeometry[] = []
    const taped: THREE.BufferGeometry[] = []
    const underfoot = new Map<string, { list: THREE.BufferGeometry[]; of: FloorFinish['pattern']; on?: Surface; lifts: boolean }>()
    const overhead = new Piles()
    let lay: Vec2 | undefined
    const along = () => (lay ??= layOf(levelWalls(l)))
    const open = openFloor(l)
    const bare = open && sheet(subtract([[open]], floorWells.map((w) => [w])))
    if (open && bare) {
      all.push(...open)
      const f = floorOf({ type: 'other', name: '' })
      laid(bare, open, f)
      underfoot.set(`${f.pattern}|false`, { list: [toned(bare, () => rgb(f.tone)).translate(0, 0.006, 0)], of: f.pattern, lifts: false })
    }
    for (const r of l.rooms) {
      if (r.poly.length < 3) continue
      all.push(...r.poly)
      // a courtyard is open all the way up: there is nothing in it to stand on but the ground
      if (under && isYard(l.rooms, r)) continue
      // its own floor and ceiling, and not those of a smaller room that stands in it
      const own = roomFloor(l, r)
      const through = (wells: Vec2[][]) => subtract(own, wells.map((w) => [w]))
      const cut = subtract(through(floorWells), tiles)
      const geo = sheet(cut)
      if (!geo) continue
      const indoor = !r.open && r.source !== 'zone'
      if (indoor) {
        // in an attic the roof itself is what is overhead, and in a conservatory
        const sky = !!openRoof(b, l, r)
        const cg = l.attic || sky ? null : sheet(through(ceilWells))
        // a hair under the top of the walls: level with it, the ceiling and the underside of whatever sits on the walls — a flat roof, the wall above — flicker through each other
        const lid = find(r.ceiling)
        if (cg) (lid ? overhead.of(lid) : over).push((lid ? runAlong(cg, along()) : cg).translate(0, l.height - CEIL_DROP, 0))
        if (timber) {
          const dir = roomJoists(l, r)
          planks[dir === 'y' ? 'x' : 'y'].push(geo.clone().translate(0, -BOARD, 0))
          joists.push(...joistBoxes(cut, dir, -zone + PLASTER, -BOARD))
        } else if (under) for (const reg of cut) slabs.push(deck(reg, zone - PLASTER).translate(0, -0.002, 0))
        // ceiling joists where there is only the roof above
        if (!up && !l.attic && !sky) joists.push(...joistBoxes(lanterns.length ? through(lanterns) : own, ceilingJoists(l), l.height + PLASTER, l.height + 0.11))
      }
      const like = laidLike(l, r)
      const f = floorOf(like)
      const on = find(like.floor)
      if (on) runAlong(geo, along())
      else laid(geo, r.poly, f)
      const tone = rgb(on ? 0xffffff : f.tone)
      // marked out with no walls: a line round it in its own colour, as if it was taped on the floor, and a wash of that inside
      const tape = r.source === 'zone' && r.tint ? rgb(Number.parseInt(r.tint.slice(1), 16)) : undefined
      const mix = (i: 0 | 1 | 2, on: Rgb) => tone[i] * 0.84 + on[i] * 0.16
      toned(geo, () => (tape ? [mix(0, tape), mix(1, tape), mix(2, tape)] : tone))
      const line = tape && sheet(subtract([[r.poly]], [[insetPoly(r.poly, 0.07)]]))
      if (line) taped.push(toned(line, () => tape).translate(0, 0.024, 0))
      geo.translate(0, r.source === 'zone' ? 0.016 : r.source === 'walls' ? 0.013 : r.open ? 0.005 : 0.01, 0)
      // the finish of a timber floor is lifted to show the boards and joists under it
      const lifts = indoor && timber
      const key = `${on ? `:${on.id}` : f.pattern}|${lifts}`
      const had = underfoot.get(key) ?? { list: [], of: f.pattern, on, lifts }
      had.list.push(geo)
      underfoot.set(key, had)
    }
    join(taped, paint.tape, 'tape')
    for (const f of underfoot.values()) {
      const mesh = mergedMesh(f.list, f.on ? paint.cover(f.on, 'floor') : paint.floor(f.of), { t: 'floor', buildingId: b.id, levelId: l.id, lifts: f.lifts })
      if (!mesh) continue
      lg.add(mesh)
      s.floors.push(mesh)
      out.solid.push(mesh)
    }
    const ceil = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
      const mesh = mergedMesh(list, mat, { t: 'ceiling', levelId: l.id, buildingId: b.id })
      if (!mesh) return
      lg.add(mesh)
      s.ceiling.push(mesh)
    }
    ceil(over, paint.ceiling)
    overhead.each((list, x) => ceil(list, paint.cover(x, 'ceiling')))
    join(planks.x, paint.planks.x, 'boards', s.under)
    join(planks.y, paint.planks.y, 'boards', s.under)
    join(slabs, paint.slab, 'slab', s.under)
    join(joists, paint.joist, 'joists', s.under)
    // where a storey goes out past the one below it, or stands on pillars, what is over them is closed in from below
    if (under && !l.attic) {
      const g = sheet(subtract(levelFootprint(l), b.levels.filter((x) => !x.attic && x.elevation < l.elevation - 0.01).flatMap(levelFootprint)))
      if (g) join([g.translate(0, Math.min(-0.06, under.elevation + under.height - l.elevation) - 0.002, 0)], paint.ceiling, 'soffit')
    }

    const walls = levelWalls(l)
    all.push(...walls.flatMap((w) => [w.a, w.b]))
    const indoors = enclosedRooms(l)
    const print = levelFootprint(l)
    const inside = (q: Vec2) => inRegions(q, print)
    /** Skirting and doors indoors, which are lost sight of from a way off; and what is seen from outside. */
    const [small, outer] = [new Heap(sizes.get(`${l.id} in`)), new Heap(sizes.get(`${l.id} out`))]

    // round each stairwell: the cut edge of the floor, and a rail wherever there is floor to walk off
    if (under) {
      // down past the ceiling below, which hangs a hair under the top of its walls
      const depth = Math.max(0.05, l.elevation - (under.elevation + under.height)) + CEIL_DROP + 0.002
      for (const st of under.stairs ?? []) {
        const hole = stairTo(b, under, st)?.id === l.id ? wellOf(b, under, st) : undefined
        // nothing to edge where the floor up here does not reach the stairs
        if (!hole || !hole.some((q) => onFloor(l, q, 0.05))) continue
        const well = insetPoly(hole, 0.02)
        well.forEach((a, i) => {
          const c = well[(i + 1) % well.length]
          const L = dist(a, c)
          if (L > 0.02) outer.block(placed(a, norm(sub(c, a))), 0, -depth, -0.006, L, 0.012, 0.006, WHITE)
        })
        railed(small, guardOf(b, under, st))
      }
    }

    // the band of wall between the ceiling below and this floor
    const band = under ? Math.min(0, under.elevation + under.height - l.elevation) : 0
    const geos: THREE.BufferGeometry[] = []
    const tops: THREE.BufferGeometry[] = []
    const glass: THREE.BufferGeometry[] = []
    const skin: THREE.BufferGeometry[] = []
    const skins = new Piles()
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const form = l.attic ? roofForm(b) : null
    // an attic over an extension has the wall of the house for one of its own
    const beside = sideAttic(l) && under ? levelAbove(b, under) : undefined
    const house = beside ? levelWalls(beside) : []
    // put up all at once off the shelf, a bay with slanting sides for one: the ends of its walls are cut to meet at whatever slant they do
    const goesPast = mitred(l, walls)
    for (const w of walls) {
      const L = dist(w.a, w.b)
      // only as far as that goes: past the corner of the house it is a wall like any other
      const theirs = house.flatMap((h): Length[] => {
        const on = [h.a, h.b].map((q) => ((q.x - w.a.x) * (w.b.x - w.a.x) + (q.y - w.a.y) * (w.b.y - w.a.y)) / L)
        const [s0, s1] = [Math.max(0, Math.min(...on)), Math.min(L, Math.max(...on))]
        const at = (s: number) => v(w.a.x + ((w.b.x - w.a.x) * s) / L, w.a.y + ((w.b.y - w.a.y) * s) / L)
        return s1 - s0 > 0.05 && [s0, s1].every((s) => closestOnSeg(at(s), h.a, h.b).d < 0.1) ? [[s0 < 0.05 ? -1 : s0, s1 > L - 0.05 ? L + 1 : s1]] : []
      })
      const ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x)
      q.setFromAxisAngle(UP, -ang)
      const ext = w.thickness / 2
      const ops = openingsOnWall(l, w)
      const nx = -Math.sin(ang)
      const ny = Math.cos(ang)
      // in an attic a wall stops at the underside of the slope, across its whole thickness
      const headOn = (at: number) => {
        const c = Math.max(0, Math.min(L, at))
        const x = w.a.x + Math.cos(ang) * c
        const y = w.a.y + Math.sin(ang) * c
        return Math.min(...[-1, 0, 1].map((k) => headUnder(form, l, { x: x + nx * ext * k * 0.98, y: y + ny * ext * k * 0.98 })))
      }
      const roofOver = form
        ? (at: number) => {
            const [h, p, n] = [headOn(at), headOn(at - 0.05), headOn(at + 0.05)]
            // where a lower roof starts at the end of a higher one there is a step up: the wall keeps under the lower of them
            return (Math.abs(p - n) > 0.4 ? Math.min(h, p, n) : h) - 0.02
          }
        : undefined
      const put = (list: THREE.BufferGeometry[], s0: number, s1: number, y0: number, y1: number, t: number) => {
        if (theirs.length) for (const [r0, r1] of less([s0, s1], theirs)) lay(list, r0, r1, y0, y1, t)
        else lay(list, s0, s1, y0, y1, t)
      }
      const lay = (list: THREE.BufferGeometry[], s0: number, s1: number, y0: number, y1: number, t: number) => {
        if (s1 - s0 < 0.005 || y1 - y0 < 0.005) return
        if (roofOver && y1 > 0) {
          // cut into lengths at every change of slope, each with a top that follows the roof
          const top = (at: number) => Math.max(y0, Math.min(y1, roofOver(at)))
          const at = slopeBreaks({ x: s0, y: 0 }, { x: s1, y: 0 }, (k) => top(k.x), 0.04).map((k) => k.x)
          for (let i = 1; i < at.length; i++) {
            const [a, c] = [at[i - 1], at[i]]
            const [ha, hc] = [top(a), top(c)]
            if (Math.max(ha, hc) - y0 < 0.03) continue
            const g = new THREE.BoxGeometry(c - a, 1, t)
            const pos = g.getAttribute('position') as THREE.BufferAttribute
            for (let j = 0; j < pos.count; j++) pos.setY(j, pos.getY(j) < 0 ? y0 : pos.getX(j) < 0 ? ha : hc)
            g.computeVertexNormals()
            const mid = (a + c) / 2
            m.compose(new THREE.Vector3(w.a.x + Math.cos(ang) * mid, 0, w.a.y + Math.sin(ang) * mid), q, new THREE.Vector3(1, 1, 1))
            g.applyMatrix4(m)
            list.push(g)
          }
          return
        }
        const g = new THREE.BoxGeometry(s1 - s0, y1 - y0, t)
        const mid = (s0 + s1) / 2
        m.compose(new THREE.Vector3(w.a.x + Math.cos(ang) * mid, (y0 + y1) / 2, w.a.y + Math.sin(ang) * mid), q, new THREE.Vector3(1, 1, 1))
        g.applyMatrix4(m)
        list.push(g)
      }
      // which face of an outside wall looks outwards, if it is one. The outside of an attic's end walls is the gable, which goes on with the roof
      const face = l.attic ? 0 : (w.out ?? w.faced ?? 0)
      // of a wall of glass only what the glass stands on is built as a wall
      const full = w.make && !roofOver ? lowWall(w.make, l.height) : l.height
      const shut = goesPast(w)
      const [e0, e1] = [ext * shut[0], ext * shut[1]]
      /** Where the wall is open: along it, and up it. `from` and `to` say whether the opening has a side there, and does not just run on into what is next to it. */
      const gaps: { s0: number; s1: number; y0: number; y1: number; top?: Vec2[]; o: Opening; from: boolean; to: boolean }[] = []
      let cur = -e0
      for (const { o, t } of ops) {
        // an opening may run on past the end of this stretch, into the next stretch of the same wall
        const s0 = Math.max(cur, t - o.width / 2)
        const s1 = Math.min(L + e1, t + o.width / 2)
        if (s1 <= s0) continue
        const from = t - o.width / 2 > cur + 0.004
        if (!from && gaps.length) gaps[gaps.length - 1].to = false
        gaps.push({ s0, s1, y0: o.sill, y1: Math.min(l.height, o.sill + o.height), top: headAlong(o, t, s0, s1), o, from, to: t + o.width / 2 < L + e1 - 0.004 })
        cur = s1
      }
      if (roofOver) {
        let from = -ext
        for (const g of gaps) {
          put(geos, from, g.s0, 0, l.height, w.thickness)
          put(geos, g.s0, g.s1, 0, g.y0, w.thickness)
          put(geos, g.s0, g.s1, g.y1, l.height, w.thickness)
          for (const [i, a] of (g.top ?? []).entries()) {
            const c = g.top![i + 1]
            if (c) put(geos, a.x, c.x, Math.min(g.y1, (a.y + c.y) / 2), g.y1, w.thickness)
          }
          from = g.s1
        }
        put(geos, from, L + ext, 0, l.height, w.thickness)
        continue
      }
      // all of one piece, with its openings cut out: made up of lengths laid edge to edge, the light shows through the joints
      const place = new THREE.Matrix4().compose(new THREE.Vector3(w.a.x, 0, w.a.y), q, new THREE.Vector3(1, 1, 1))
      const foot = face && band < -0.01 ? band : 0
      if (w.make) glassWall({ at: place, L, ext, past: shut, low: full, top: glassTop(w.make, l.height), make: w.make, gaps }, outer, glass)
      if (full - foot < 0.05) continue
      const holes = gaps.filter((g) => g.y1 - g.y0 > 0.005 && g.y0 < full - 0.005)
      for (const shape of wallFace({ s0: -e0, s1: L + e1, y0: foot, y1: full }, holes)) {
        const g = new THREE.ExtrudeGeometry(shape, { depth: w.thickness, bevelEnabled: false })
        g.deleteAttribute('uv')
        g.translate(0, 0, -ext)
        geos.push(g.applyMatrix4(place))
      }
      if (!w.make) put(tops, -e0, L + e1, l.height, l.height + 0.012, w.thickness + 0.002)
      if (!face) continue
      // the facing is a skin over that, lapping round the end of the wall so that corners close up, and over the storeys above and below.
      // Where the wall comes up against the side of another with a room behind it, it stops in the middle of that one
      const lap = 0.003
      const facing = find(w.clad)
      const onto = facing ? skins.of(facing) : skin
      // one with a facing of its own stands out a hair from the rest, and stops where another goes on from the end of it
      const out = ext + (facing ? 0.015 : 0.014)
      const past = (at: number) => (facing && goesOn(walls, w, at < 0 ? w.a : w.b) ? 0 : inside({ x: w.a.x + Math.cos(ang) * at + nx * face * (ext + 0.014), y: w.a.y + Math.sin(ang) * at + ny * face * (ext + 0.014) }) ? 0 : (ext + 0.014) * shut[at < 0 ? 0 : 1])
      // the sides of an opening are a hair inside it, and the skin comes out to meet them: any gap at the corner shows the plaster behind as a pale line, close to
      const e = 0.0015
      const cut = holes.map((g) => ({ s0: g.s0 + (g.from ? e : 0), s1: g.s1 - (g.to ? e : 0), y0: g.y0 > 0.005 ? g.y0 + e : g.y0, y1: g.y1 - e, top: g.top?.map((q) => v(Math.max(g.s0 + (g.from ? e : 0), Math.min(g.s1 - (g.to ? e : 0), q.x)), q.y - e)) }))
      for (const flat of wallFace({ s0: -past(-ext - 0.05), s1: L + past(L + ext + 0.05), y0: foot - lap, y1: full + lap }, cut)) {
        const g = new THREE.ShapeGeometry(flat).toNonIndexed()
        g.translate(0, 0, face * out)
        onto.push(mapped(g.applyMatrix4(place), l.elevation))
      }
      // its edges: along the top, and round each opening as far in as the frame
      const edge = (s0: number, y0: number, s1: number, y1: number, z0: number, z1: number) => {
        const g = plate([[s0, y0, z0], [s1, y1, z0], [s1, y1, z1], [s0, y0, z1]].map(([x, y, z]) => new THREE.Vector3(x, y, z * face)), 0)
        onto.push(mapped(g.applyMatrix4(place), l.elevation))
      }
      const ends: Length = [-e0, L + e1]
      // that of the low wall under glass stops at a doorway, which goes up past it
      for (const [a, c] of w.make ? less(ends, holes.filter((g) => g.y1 > full).map((g) => [g.s0, g.s1])) : [ends]) {
        // a flat strip that thin is not always hidden by the skin in front of it: from a way off it is a row of light specks between two storeys, which
        // are seen on a wall of one colour. One that slopes is hidden, and closes more of the gap for anybody who looks down on it
        if (facing ?? own) onto.push(mapped(plate([[a, 0, 0], [c, 0, 0], [c, 0.01, 0.01], [a, 0.01, 0.01]].map(([x, down, z]) => new THREE.Vector3(x, full - down, (ext + z) * face)), 0).applyMatrix4(place), l.elevation))
        else edge(a, full, c, full, ext, ext + 0.004)
      }
      for (const g of holes) {
        // there the frame is in the middle of it, and it is plastered on the inside of that
        const back = w.make ? 0 : ext - revealOf(g.o, w.thickness, Math.cos(g.o.angle - ang) < 0 ? -face : face)
        const y1 = Math.min(g.y1, full)
        // an arch springs from lower down than the top of it
        const side = (q: Vec2 | undefined) => (q ? Math.min(y1, q.y) : y1)
        if (g.from) edge(g.s0 + e, g.y0, g.s0 + e, side(g.top?.[0]), back, out)
        if (g.to) edge(g.s1 - e, g.y0, g.s1 - e, side(g.top?.at(-1)), back, out)
        if (g.top) g.top.slice(1).forEach((q, i) => edge(g.top![i].x, g.top![i].y - e, q.x, q.y - e, back, out))
        else if (g.y1 < full + e) edge(g.s0, g.y1 - e, g.s1, g.y1 - e, back, out)
        if (g.y0 > 0.005) edge(g.s0, g.y0 + e, g.s1, g.y0 + e, back, out)
      }
      if (w.out && Math.abs(l.elevation) < 0.3) {
        const n = v(nx * face, ny * face)
        const on = (at: number) => v(w.a.x + Math.cos(ang) * at + n.x * (ext + 0.014), w.a.y + Math.sin(ang) * at + n.y * (ext + 0.014))
        feet.along(on(-past(-ext - 0.05)), on(L + past(L + ext + 0.05)), n, 0.0075 + l.elevation, 0.55, 0.3, [true, true])
      }
    }
    // what is only a roof stands on posts, with a beam along the top of them
    for (const r of l.rooms) {
      const posts = postsOf(l, r)
      if (!posts.length) continue
      const [tone, top] = [frameTone(r.make), r.make?.tall ?? l.height]
      const half = POST / 2
      for (const q of posts) outer.block(placed(q, norm(sub(r.poly[1], r.poly[0]))), -half, 0, -half, half, top, half, tone)
      const [z0, z1] = polyArea(r.poly) > 0 ? [half - 0.03, half + 0.03] : [-half - 0.03, 0.03 - half]
      r.poly.forEach((a, i) => {
        const c = r.poly[(i + 1) % r.poly.length]
        const against = walls.some((w) => [0.25, 0.5, 0.75].every((k) => closestOnSeg(lerp(a, c, k), w.a, w.b).d < 0.1))
        if (!against) outer.block(placed(a, norm(sub(c, a))), 0, top - 0.16, z0, dist(a, c), top, z1, tone)
      })
    }
    join(geos, paint.wall, 'wall', out.solid)
    join(tops, paint.top, 'walltop')

    // the doors and windows. Those doors that somebody has opened or shut are a piece by themselves
    const frosted: THREE.BufferGeometry[] = []
    const facedWith = (o: Opening) => find(facingAt(walls, o))
    const onFace = (o: Opening) => {
      const x = facedWith(o)
      return x ? skins.of(x) : skin
    }
    const doors = fitted({ outer, small, clear: glass, frosted }, { l, walls, front, inside, brick: (o) => isBrick(b, facedWith(o) ?? own), facing: onFace }, paint)
    if (doors) {
      lg.add(doors.group)
      s.close.push(doors.close)
      out.doors.push(doors)
    }
    join(glass, paint.glass, 'glass')
    join(frosted, paint.frosted, 'glass')
    if (skin.length) join(skin, clad(), 'wall')
    skins.each((list, x) => join(list, paint.cover(x, 'outside'), 'wall'))
    // what goes over the bricks of the house, in a room of glass that is against it, lies otherwise than what goes on plaster
    for (const faced of walls.some((w) => w.faced) ? [false, true] : [false]) {
      const linings = new Piles()
      for (const r of indoors) {
        const x = find(r.walls)
        if (x) linings.of(x).push(...lining(b, l, r, walls, form, faced))
      }
      linings.each((list, x) => join(list, paint.cover(x, 'inside', faced), 'lining'))
    }

    // skirting, and the soft shadows where a wall meets the floor, the ceiling and the next wall
    const shade = new Shade()
    const aloft = new Shade()
    for (const r of indoors) {
      const sky = !!openRoof(b, l, r)
      const kind = floorOf(r).pattern
      const y = (r.source === 'walls' ? 0.013 : 0.01) + 0.0025
      for (const f of roomFloor(l, r).flatMap((reg) => reg.flatMap((ring, k) => facesOf(walls, ring, k > 0)))) {
        // there is nothing to put a skirting on, and no shadow, where glass comes down to the floor
        const stand = f.wall.make && lowWall(f.wall.make, l.height)
        if (stand === 0) continue
        const L = dist(f.a, f.b)
        const d = norm(sub(f.b, f.a))
        const on = (at: number, off = 0) => v(f.a.x + d.x * at + f.n.x * off, f.a.y + d.y * at + f.n.y * off)
        // what cannot have anything along the foot of it: over the stairs, and where the slope of the roof comes down to the floor
        const wells = [...overWell(f, floorWells), ...(form ? tooLow(L, (at) => headUnder(form, l, on(at, 0.02))) : [])]
        const ways = less([0, L], [...gapsIn(l, f, (o) => o.kind === 'door' && o.sill < SKIRT, CASING - 0.004), ...gapsIn(l, f, (o) => o.kind !== 'door' && o.sill < SKIRT), ...wells])
        // the way round that puts its face into the room
        const ahead = -d.y * f.n.x + d.x * f.n.y > 0
        const skirted = kind !== 'concrete' && !isFaced(f.wall, f.n)
        for (const [s0, s1] of ways) {
          const corner = (at: number, end: number) => (at === end ? 0 : 1)
          const [x0, x1] = [s0 === 0 && f.ends[0] === 'out' ? -SKIRT_T : s0, s1 === L && f.ends[1] === 'out' ? L + SKIRT_T : s1]
          if (skirted) small.block(placed(on(ahead ? x0 : x1), ahead ? d : v(-d.x, -d.y)), 0, 0, 0, x1 - x0, SKIRT, SKIRT_T, WHITE)
          shade.along(on(s0), on(s1), f.n, y, 0.42, 0.3, [corner(s0, 0) === 1 || f.ends[0] !== 'in', corner(s1, L) === 1 || f.ends[1] !== 'in'])
        }
        const low = skirted ? SKIRT : 0
        if (stand === undefined || stand > low + 0.38) for (const [s0, s1] of less([0, L], [...gapsIn(l, f, (o) => o.sill < 0.5, 0.05), ...wells])) shade.up(on(s0, 0.002), on(s1, 0.002), low, 0.13, low + 0.38, 0)
        if (form || sky || stand) continue
        for (const [s0, s1] of less([0, L], gapsIn(l, f, (o) => o.sill + o.height > l.height - 0.3))) shade.up(on(s0, 0.002), on(s1, 0.002), l.height - CEIL_DROP, 0.1, l.height - 0.3, 0)
        aloft.along(f.a, f.b, f.n, l.height - CEIL_DROP - 0.002, 0.4, 0.1, [f.ends[0] !== 'in', f.ends[1] !== 'in'])
        const wide = Math.min(0.32, L / 2)
        for (const [at, k, end] of [[0, 1, f.ends[0]], [L, -1, f.ends[1]]] as const) {
          if (end !== 'in' || less([Math.min(at, at + k * wide), Math.max(at, at + k * wide)], gapsIn(l, f, () => true, 0.05)).length !== 1) continue
          const [p, e] = [on(at, 0.002), on(at + k * wide, 0.002)]
          shade.patch([p.x, low, p.y, 0.12], [e.x, low, e.y, 0], [e.x, l.height, e.y, 0], [p.x, l.height, p.y, 0.12])
        }
      }
    }
    for (const [list, into] of [[shade, [s.shade, s.close]], [aloft, [s.ceiling, s.close]]] as const) {
      const mesh = list.made(paint)
      if (!mesh) continue
      lg.add(mesh)
      for (const x of into) x.push(mesh)
    }
    sizes.set(`${l.id} in`, small.size).set(`${l.id} out`, outer.size)
    for (const [heap, into] of [[small, s.close], [outer, undefined]] as const) {
      const mesh = heap.made(paint.joinery, { t: 'joinery' })
      if (!mesh) continue
      lg.add(mesh)
      into?.push(mesh)
    }

    // stairs: a solid block under every step, landing and winder
    for (const st of l.stairs ?? []) {
      const rise = stairRise(b, l, st)
      const lay = stairLayout(st, stairCount(st, rise))
      const parts: THREE.BufferGeometry[] = []
      // each step reaches down past the one below, so the staircase reads as one solid piece
      const body = FLIGHT + rise / lay.n
      for (const t of lay.treads) {
        const top = (rise * t.i) / lay.n
        const g = prism(t.poly, Math.max(0, top - body), top)
        if (g) parts.push(toned(g, (n) => (n > 0.5 ? OAK : WHITE)))
      }
      const mesh = mergedMesh(parts, paint.stair, { t: 'stair', id: st.id, buildingId: b.id })
      if (!mesh) continue
      lg.add(mesh)
      out.solid.push(mesh)
      out.stairs.push(mesh)
      const rails = new Heap()
      railed(rails, banisterOf(b, l, st))
      const beside = rails.made(paint.joinery, { t: 'stair', id: st.id, buildingId: b.id })
      if (!beside) continue
      lg.add(beside)
      out.solid.push(beside)
      out.stairs.push(beside)
    }
  }

  // the roof, and a flat covering over any lower part with nothing built on top of it
  const form = roofForm(b)
  if (form) {
    out.top = Math.max(out.top, form.top)
    const rg = new THREE.Group()
    rg.userData = { buildingId: b.id }
    group.add(rg)
    out.roof = rg
    // each slope, with whatever is let into it left open, and no more of it than is on top
    const shown = form.faces.map((f, face) => (f.kind === 'slope' ? slopeShown(form, face) : []))
    const sheets = (list: { f: RoofFace; face: number }[], thick: number, drop = 0) =>
      list.flatMap(({ f, face }) => {
        const plane = planeOf(f)
        return plane ? covering(shown[face], (at) => plane.at(at) - drop, thick) : []
      })
    // what is seen through is put up by itself, with the frame of it; and so are the ends of any roof over a room of glass
    const [bars, glazing, sides]: [Heap, THREE.BufferGeometry[], THREE.BufferGeometry[]] = [new Heap(), [], []]
    const rooms = form.parts.map((x) => (x.room ? b.levels.find((q) => q.id === x.levelId)?.rooms.find((r) => r.id === x.room) : undefined))
    const makes = form.parts.map((x) => makeUnder(b, x))
    const special = form.parts.map((x, n) => clearRoof(x.roof) || (!!makes[n] && !rooms[n]?.open))
    // a glass roof that a room has to itself is part of the storey it is on, and is seen with that
    const aloft = new Map<Storey, { bars: Heap; glazing: THREE.BufferGeometry[]; tinted: Piles }>()
    const tinted = new Piles()
    const panes = (piles: Piles) => {
      const list: (THREE.Mesh | undefined)[] = []
      piles.each((shapes, x) => list.push(mergedMesh(shapes.map((g) => mapped(g)), paint.cover(x, 'roof'), { t: 'glass' })))
      return list
    }
    special.forEach((is, n) => {
      if (!is) return
      const x = form.parts[n]
      const own = x.room && clearRoof(x.roof) && x.lantern === undefined ? out.storeys.find((s) => s.id === x.levelId) : undefined
      const into = (own && aloft.get(own)) ?? (own ? { bars: new Heap(), glazing: [], tinted: new Piles() } : { bars, glazing, tinted })
      if (own) aloft.set(own, into)
      // plain glass is that of the windows; a tint, or sheets with a pattern to them, are as they were chosen
      const sheet = x.cover === 'glass-clear' ? undefined : find(x.cover)
      glassRoof(form, n, shown, levelWalls(b.levels.find((l) => l.id === x.levelId)!), makes[n], clearRoof(x.roof), into.bars, into.glazing, rooms[n]?.open ? [] : sides, sheet && into.tinted.of(sheet))
    })
    // what stands up out of a flat roof is on a kerb, finished in white right down to the ceiling
    for (const x of form.parts) {
      if (x.lantern === undefined) continue
      const [ring, from] = [x.area[0], form.parts[x.lantern].base - CEIL_DROP - 0.002]
      ring.forEach((a, i) => {
        const c = ring[(i + 1) % ring.length]
        bars.block(placed(a, norm(sub(c, a))), -0.03, from, -0.03, dist(a, c) + 0.03, x.base, 0.03, WHITE)
      })
    }
    for (const [s, x] of aloft)
      for (const mesh of [x.bars.made(paint.joinery, { t: 'joinery' }), mergedMesh(x.glazing, paint.glass, { t: 'glass' }), ...panes(x.tinted)]) {
        if (!mesh) continue
        mesh.position.y = -s.elevation
        s.group.add(mesh)
        s.over.push(mesh)
      }
    const slopes = form.faces.map((f, face) => ({ f, face })).filter((x) => x.f.kind === 'slope' && !clearRoof(form.parts[x.f.part].roof))
    const lofts = atticsOf(b)
    const loftOver = (over: ID) => lofts.find((x) => atticUnder(form, x) === over)
    const chosen = new Piles()
    const gable = (f: RoofFace, face: number) => {
      const g = gableEnd(form, face, loftOver(f.levelId))
      const x = find(facingUnder(levelWalls(b.levels.find((l) => l.id === f.levelId)!), f.pts[0], f.pts[1]))
      return x ? (chosen.of(x).push(...g), []) : g
    }
    const ends = [...sides, ...form.faces.flatMap((f, face) => (f.kind === 'wall' && !special[f.part] && !rooms[f.part]?.open ? gable(f, face) : []))]
    // over a porch on posts there is no wall for that to go up from: it is boarded, and so is the underside
    const boarded = form.faces.flatMap((f, face) => (f.kind === 'wall' && !special[f.part] && rooms[f.part]?.open ? gableEnd(form, face, undefined) : []))
    const add = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
      const mesh = mergedMesh(list, mat, { t: 'roof', id: b.id })
      if (!mesh) return
      rg.add(mesh)
      out.solid.push(mesh)
    }
    /** What is in the roof but is not the roof: no tap lands on it. */
    const line = (list: THREE.BufferGeometry[], mat: THREE.Material, t: string) => {
      const mesh = mergedMesh(list, mat, { t })
      if (mesh) rg.add(mesh)
    }
    const parts = form.holes.map(roofWindowParts)
    const every = (k: keyof ReturnType<typeof roofWindowParts>) => parts.flatMap((x) => x[k])
    const covers = new Piles()
    /** The shapes that a part of the roof is covered with: put by, where somebody has chosen what with. */
    const covered = (part: number, list: THREE.BufferGeometry[]) => {
      const x = find(form.parts[part]?.cover)
      return x ? (covers.of(x).push(...list), []) : list
    }
    const tiled = [...slopes.flatMap((x) => covered(x.f.part, sheets([x], ROOF_THICK))), ...parts.flatMap((x, i) => covered(form.faces[form.holes[i].face].part, x.tiles))]
    const flats = form.flats.flatMap((f) => covered(f.part, [deck(f.region as Region, FLAT_THICK).translate(0, f.h + FLAT_THICK, 0)]))
    covers.each((list, x) => add(list.map((g) => mapped(g)), paint.cover(x, 'roof')))
    chosen.each((list, x) => add(list.map((g) => mapped(g)), paint.cover(x, 'outside')))
    if (tiled.length) add(tiled.map((g) => mapped(g)), b.finish === 'metal' ? paint.sheeting : paint.roof)
    if (ends.length) add(ends.map((g) => mapped(g)), clad())
    add(every('flat'), paint.flat)
    add([...every('render'), ...boarded], paint.dormer)
    add(every('frame'), paint.dormer)
    line([...every('glass'), ...glazing], paint.glass, 'glass')
    for (const mesh of panes(tinted)) if (mesh) rg.add(mesh)
    const framed = bars.made(paint.joinery, { t: 'joinery' })
    if (framed) rg.add(framed)
    // a room that is open up to a roof of tiles sees the plaster on the underside of it
    line(sheets(slopes.filter((x) => makes[x.f.part] || rooms[x.f.part]?.open), 0, 0.004), paint.ceiling, 'ceiling')
    const felts: THREE.BufferGeometry[] = every('felt')
    const timbers: THREE.BufferGeometry[] = []
    for (const attic of lofts) {
      // the inside of the roof: felt between the rafters, light enough to see by
      const over = atticUnder(form, attic)
      felts.push(...sheets(slopes.filter((x) => x.f.levelId === over && !form.parts[x.f.part].room), 0, 0.004))
      timbers.push(...rafters(form, over, attic.elevation - 0.05, shown))
    }
    line(felts, paint.felt, 'rafters')
    line(timbers, paint.joist, 'rafters')
    add(flats, paint.flat)
  }
  const foot = feet.made(paint)
  if (foot) {
    group.add(foot)
    out.foot = foot
  }
  const bb = bbox(all.length ? all : [v(0, 0)])
  out.mid = v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2)
  out.reach = Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY) / 2
  return out
}
