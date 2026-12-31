// One building as it stands: its storeys, each in as few pieces as can be, and its roof. It is put up again only when
// something about its own shape changes, whatever goes on in the others.

import * as THREE from 'three'
import {
  bbox,
  closestOnSeg,
  dist,
  insetPoly,
  isYard,
  less,
  levelAbove,
  levelBelow,
  levelWalls,
  norm,
  openingsOnWall,
  sideAttic,
  stairCount,
  stairLayout,
  stairRise,
  stairTo,
  sub,
  throughWall,
  v,
  type Length,
} from '../geom/geom'
import { PAIR } from '../geom/doors'
import { enclosedRooms, inRegions, levelFootprint, onFloor, openFloor, roomFloor, subtract, type Region } from '../geom/regions'
import { banisterOf, guardOf, stairWells, wellOf, type Banister } from '../geom/stairs'
import { ceilingJoists, floorType, roomJoists } from '../geom/voids'
import { FLAT_THICK, ROOF_THICK, roofForm, slopeShown, type RoofFace } from '../geom/roof'
import { planeOf } from '../geom/roofwindows'
import { atticUnder, atticsOf, headUnder, slopeBreaks, underTiles } from '../geom/attic'
import type { Building, ID, Opening, Vec2 } from '../model/types'
import { floorOf, type FloorFinish } from './finishes'
import { Heap, rgb, type Rgb, type Size } from './heap'
import { facesOf, gapsIn, leavesOf, overWell, tooLow } from './inside'
import { frontDoor } from './look'
import { mergedMesh } from './mesh'
import type { Paint } from './paint'
import { BOARD, CEIL_DROP, PLASTER, covering, deck, gableEnd, joistBoxes, mapped, plate, prism, rafters, roofWindowParts, sheet, wallFace } from './solid'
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
}

/** A building as it is drawn. */
export interface Built {
  group: THREE.Group
  storeys: Storey[]
  roof?: THREE.Group
  /** What hides whatever is behind it. */
  solid: THREE.Object3D[]
  stairs: THREE.Object3D[]
  /** The shadow round the foot of its walls, on level ground. */
  foot?: THREE.Object3D
  /** Its middle and how far it reaches from it, in its own plan, and how high it goes. */
  mid: Vec2
  reach: number
  top: number
  dispose(): void
}

/** The building as far as its shape goes: everything but where it stands, what things are called, what is noted against them and the plan traced over. */
export function shapeOf(b: Building): string {
  let s = shapes.get(b)
  if (s === undefined) {
    s = JSON.stringify({ ...b, id: 0, origin: 0, rotation: 0 }, (k, val) => (k === 'name' || k === 'notes' || k === 'code' || k === 'named' || k === 'underlay' ? undefined : val))
    // what is underfoot out of doors goes by what a place is called
    s += b.levels.flatMap((l) => l.rooms.filter((r) => r.type === 'outdoor').map((r) => floorOf(r).pattern)).join(',')
    shapes.set(b, s)
  }
  return s
}
const shapes = new WeakMap<Building, string>()

const WHITE = rgb(0xfaf8f4)
const OAK = rgb(0xc79f6e)
const OAK_DEEP = rgb(0xb98f5e)
const STEEL = rgb(0xaeb4bb)
const PAINT = rgb(0x35586e)
const PAINT_DEEP = rgb(0x2d4c60)
const SHEET = rgb(0x6a7582)
const SHEET_DEEP = rgb(0x5b6572)
const CILL = rgb(0xd2cbbd)
const PALE_GLASS = rgb(0xb7d2e0)

/** How high the skirting stands, and how thick it is. */
const SKIRT = 0.12
const SKIRT_T = 0.016
/** The width of the wood round a doorway. */
const CASING = 0.06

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

/** Where something stands on plan, turned to run along a direction, and with its other side towards `n`. */
function placed(at: Vec2, d: Vec2, y = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(d.x, 0, d.y), UP, new THREE.Vector3(-d.y, 0, d.x)).setPosition(at.x, y, at.y)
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

export function build(b: Building, paint: Paint): Built {
  const group = new THREE.Group()
  const out: Built = { group, storeys: [], solid: [], stairs: [], mid: v(0, 0), reach: 0, top: Math.max(0, ...b.levels.map((l) => l.elevation + l.height)), dispose: () => group.traverse((o) => (o as THREE.Mesh).geometry?.dispose()) }
  // asked for only when there is something to face with it: that is when its pattern is drawn
  const clad = () => paint.clad(b.finish ?? 'brick')
  const front = frontDoor(b)?.door.id
  const all: Vec2[] = []
  const feet = new Shade()

  for (const l of b.levels) {
    const lg = new THREE.Group()
    lg.position.y = l.elevation
    lg.userData = { buildingId: b.id, levelId: l.id }
    group.add(lg)
    const s: Storey = { id: l.id, buildingId: b.id, elevation: l.elevation, group: lg, close: [], floors: [], ceiling: [], under: [], shade: [] }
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
    const ceilWells = up ? stairWells(b, l) : []
    const tiles = underTiles(b, l)
    // the depth of the floor: from the ceiling of the storey below up to this floor
    const zone = under ? Math.max(0.06, l.elevation - (under.elevation + under.height)) : 0.25
    const timber = floorType(b, l) === 'timber'
    const joists: THREE.BufferGeometry[] = []
    const planks = { x: [] as THREE.BufferGeometry[], y: [] as THREE.BufferGeometry[] }
    const slabs: THREE.BufferGeometry[] = []
    const over: THREE.BufferGeometry[] = []
    const taped: THREE.BufferGeometry[] = []
    const underfoot = new Map<string, { list: THREE.BufferGeometry[]; of: FloorFinish['pattern']; lifts: boolean }>()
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
        // in an attic the roof itself is what is overhead
        const cg = l.attic ? null : sheet(through(ceilWells))
        // a hair under the top of the walls: level with it, the ceiling and the underside of whatever sits on the walls — a flat roof, the wall above — flicker through each other
        if (cg) over.push(cg.translate(0, l.height - CEIL_DROP, 0))
        if (timber) {
          const dir = roomJoists(l, r)
          planks[dir === 'y' ? 'x' : 'y'].push(geo.clone().translate(0, -BOARD, 0))
          joists.push(...joistBoxes(cut, dir, -zone + PLASTER, -BOARD))
        } else if (under) for (const reg of cut) slabs.push(deck(reg, zone - PLASTER).translate(0, -0.002, 0))
        // ceiling joists where there is only the roof above
        if (!up && !l.attic) joists.push(...joistBoxes(own, ceilingJoists(l), l.height + PLASTER, l.height + 0.11))
      }
      const f = floorOf(r)
      laid(geo, r.poly, f)
      const tone = rgb(f.tone)
      // marked out with no walls: a line round it in its own colour, as if it was taped on the floor, and a wash of that inside
      const tape = r.source === 'zone' && r.tint ? rgb(Number.parseInt(r.tint.slice(1), 16)) : undefined
      const mix = (i: 0 | 1 | 2, on: Rgb) => tone[i] * 0.84 + on[i] * 0.16
      toned(geo, () => (tape ? [mix(0, tape), mix(1, tape), mix(2, tape)] : tone))
      const line = tape && sheet(subtract([[r.poly]], [[insetPoly(r.poly, 0.07)]]))
      if (line) taped.push(toned(line, () => tape).translate(0, 0.024, 0))
      geo.translate(0, r.source === 'zone' ? 0.016 : r.source === 'walls' ? 0.013 : r.open ? 0.005 : 0.01, 0)
      // the finish of a timber floor is lifted to show the boards and joists under it
      const lifts = indoor && timber
      const key = `${f.pattern}|${lifts}`
      const had = underfoot.get(key) ?? { list: [], of: f.pattern, lifts }
      had.list.push(geo)
      underfoot.set(key, had)
    }
    join(taped, paint.tape, 'tape')
    for (const f of underfoot.values()) {
      const mesh = mergedMesh(f.list, paint.floor(f.of), { t: 'floor', buildingId: b.id, levelId: l.id, lifts: f.lifts })
      if (!mesh) continue
      lg.add(mesh)
      s.floors.push(mesh)
      out.solid.push(mesh)
    }
    const ceil = mergedMesh(over, paint.ceiling, { t: 'ceiling', levelId: l.id, buildingId: b.id })
    if (ceil) {
      lg.add(ceil)
      s.ceiling.push(ceil)
    }
    join(planks.x, paint.planks.x, 'boards', s.under)
    join(planks.y, paint.planks.y, 'boards', s.under)
    join(slabs, paint.slab, 'slab', s.under)
    join(joists, paint.joist, 'joists', s.under)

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
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const form = l.attic ? roofForm(b) : null
    // an attic over an extension has the wall of the house for one of its own
    const beside = sideAttic(l) && under ? levelAbove(b, under) : undefined
    const house = beside ? levelWalls(beside) : []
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
      const face = l.attic ? 0 : (w.out ?? 0)
      /** Where the wall is open: along it, and up it. `from` and `to` say whether the opening has a side there, and does not just run on into what is next to it. */
      const gaps: { s0: number; s1: number; y0: number; y1: number; o: Opening; from: boolean; to: boolean }[] = []
      let cur = -ext
      for (const { o, t } of ops) {
        // an opening may run on past the end of this stretch, into the next stretch of the same wall
        const s0 = Math.max(cur, t - o.width / 2)
        const s1 = Math.min(L + ext, t + o.width / 2)
        if (s1 <= s0) continue
        const from = t - o.width / 2 > cur + 0.004
        if (!from && gaps.length) gaps[gaps.length - 1].to = false
        gaps.push({ s0, s1, y0: o.sill, y1: Math.min(l.height, o.sill + o.height), o, from, to: t + o.width / 2 < L + ext - 0.004 })
        cur = s1
      }
      if (roofOver) {
        let from = -ext
        for (const g of gaps) {
          put(geos, from, g.s0, 0, l.height, w.thickness)
          put(geos, g.s0, g.s1, 0, g.y0, w.thickness)
          put(geos, g.s0, g.s1, g.y1, l.height, w.thickness)
          from = g.s1
        }
        put(geos, from, L + ext, 0, l.height, w.thickness)
        continue
      }
      // all of one piece, with its openings cut out: made up of lengths laid edge to edge, the light shows through the joints
      const place = new THREE.Matrix4().compose(new THREE.Vector3(w.a.x, 0, w.a.y), q, new THREE.Vector3(1, 1, 1))
      const foot = face && band < -0.01 ? band : 0
      const holes = gaps.filter((g) => g.y1 - g.y0 > 0.005)
      for (const shape of wallFace({ s0: -ext, s1: L + ext, y0: foot, y1: l.height }, holes)) {
        const g = new THREE.ExtrudeGeometry(shape, { depth: w.thickness, bevelEnabled: false })
        g.deleteAttribute('uv')
        g.translate(0, 0, -ext)
        geos.push(g.applyMatrix4(place))
      }
      put(tops, -ext, L + ext, l.height, l.height + 0.012, w.thickness + 0.002)
      if (!face) continue
      // the facing is a skin over that, lapping round the end of the wall so that corners close up, and over the storeys above and below.
      // Where the wall comes up against the side of another with a room behind it, it stops in the middle of that one
      const lap = 0.003
      const past = (at: number) => (inside({ x: w.a.x + Math.cos(ang) * at + nx * face * (ext + 0.014), y: w.a.y + Math.sin(ang) * at + ny * face * (ext + 0.014) }) ? 0 : ext + 0.014)
      // the sides of an opening are a hair inside it, and the skin comes out to meet them: any gap at the corner shows the plaster behind as a pale line, close to
      const e = 0.0015
      const cut = holes.map((g) => ({ s0: g.s0 + (g.from ? e : 0), s1: g.s1 - (g.to ? e : 0), y0: g.y0 > 0.005 ? g.y0 + e : g.y0, y1: g.y1 - e }))
      for (const flat of wallFace({ s0: -past(-ext - 0.05), s1: L + past(L + ext + 0.05), y0: foot - lap, y1: l.height + lap }, cut)) {
        const g = new THREE.ShapeGeometry(flat).toNonIndexed()
        g.translate(0, 0, face * (ext + 0.014))
        skin.push(mapped(g.applyMatrix4(place), l.elevation))
      }
      // its edges: along the top, and round each opening as far in as the frame
      const edge = (s0: number, y0: number, s1: number, y1: number, z0: number, z1: number) => {
        const g = plate([[s0, y0, z0], [s1, y1, z0], [s1, y1, z1], [s0, y0, z1]].map(([x, y, z]) => new THREE.Vector3(x, y, z * face)), 0)
        skin.push(mapped(g.applyMatrix4(place), l.elevation))
      }
      edge(-ext, l.height, L + ext, l.height, ext, ext + 0.004)
      for (const g of gaps) {
        const back = ext - revealOf(g.o, w.thickness, Math.cos(g.o.angle - ang) < 0 ? -face : face)
        if (g.from) edge(g.s0 + e, g.y0, g.s0 + e, g.y1, back, ext + 0.014)
        if (g.to) edge(g.s1 - e, g.y0, g.s1 - e, g.y1, back, ext + 0.014)
        edge(g.s0, g.y1 - e, g.s1, g.y1 - e, back, ext + 0.014)
        if (g.y0 > 0.005) edge(g.s0, g.y0 + e, g.s1, g.y0 + e, back, ext + 0.014)
      }
      if (Math.abs(l.elevation) < 0.3) {
        const n = v(nx * face, ny * face)
        const on = (at: number) => v(w.a.x + Math.cos(ang) * at + n.x * (ext + 0.014), w.a.y + Math.sin(ang) * at + n.y * (ext + 0.014))
        feet.along(on(-past(-ext - 0.05)), on(L + past(L + ext + 0.05)), n, 0.0075 + l.elevation, 0.55, 0.3, [true, true])
      }
    }
    join(geos, paint.wall, 'wall', out.solid)
    join(tops, paint.top, 'walltop')

    for (const o of l.openings) joinery(o)
    join(glass, paint.glass, 'glass')
    if (skin.length) join(skin, clad(), 'wall')

    /** The frame of an opening and what is in it: a door standing open, or the bars and the glass of a window. */
    function joinery(o: Opening) {
      const thick = throughWall(walls, o)
      if (!thick || o.kind === 'gap') return
      const d = v(Math.cos(o.angle), Math.sin(o.angle))
      const at = placed(o, d)
      const half = thick / 2
      const [hw, y0, y1] = [o.width / 2, o.sill, Math.min(l.height - 0.02, o.sill + o.height)]
      if (y1 - y0 < 0.1 || hw < 0.1) return
      const probe = (k: number) => inside(v(o.x - d.y * k * (half + 0.12), o.y + d.x * k * (half + 0.12)))
      const [there, here] = [probe(1), probe(-1)]
      const so = there === here ? 0 : there ? -1 : 1
      const h = so ? outer : small
      const block = (x0: number, a0: number, z0: number, x1: number, a1: number, z1: number, tone: Rgb, into = h) => into.block(at, Math.min(x0, x1), a0, Math.min(z0, z1), Math.max(x0, x1), a1, Math.max(z0, z1), tone)
      /** A frame of four sides, or three where it stands on the floor. */
      const frame = (x0: number, x1: number, a0: number, a1: number, z0: number, z1: number, wide: number, foot: boolean, into = h) => {
        block(x0, a0, z0, x0 + wide, a1, z1, WHITE, into)
        block(x1 - wide, a0, z0, x1, a1, z1, WHITE, into)
        block(x0 + wide, a1 - wide, z0, x1 - wide, a1, z1, WHITE, into)
        if (foot) block(x0 + wide, a0, z0, x1 - wide, a0 + wide, z1, WHITE, into)
      }
      const pane = (x0: number, x1: number, a0: number, a1: number, z: number, m4 = at) => glass.push(plate([[x0, a0], [x1, a0], [x1, a1], [x0, a1]].map(([x, y]) => new THREE.Vector3(x, y, z)), 0).applyMatrix4(m4))
      const skinned = so && !l.attic
      if (skinned && (b.finish ?? 'brick') === 'brick') block(-hw - 0.11, y1, so * (half + 0.01), hw + 0.11, y1 + 0.15, so * (half + 0.022), CILL)

      if (o.kind === 'window') {
        const zc = so * (half - 0.07)
        frame(-hw, hw, y0, y1, zc - 0.03, zc + 0.03, 0.045, true)
        const n = Math.max(1, Math.min(8, Math.round(o.width / 0.65)))
        const each = o.width / n
        for (let i = 1; i < n; i++) block(-hw + each * i - 0.025, y0 + 0.045, zc - 0.03, -hw + each * i + 0.025, y1 - 0.045, zc + 0.03, WHITE)
        for (let i = 0; i < n; i++) frame(-hw + each * i + (i ? 0.025 : 0.045), -hw + each * (i + 1) - (i < n - 1 ? 0.025 : 0.045), y0 + 0.045, y1 - 0.045, zc - 0.022, zc + 0.036, 0.028, true)
        if (y1 - y0 > 1.55) block(-hw + 0.045, y0 + (y1 - y0) * 0.68, zc - 0.03, hw - 0.045, y0 + (y1 - y0) * 0.68 + 0.05, zc + 0.03, WHITE)
        pane(-hw + 0.03, hw - 0.03, y0 + 0.03, y1 - 0.03, zc)
        if (y0 > 0.15) {
          if (so) {
            block(-hw - 0.035, y0, zc - so * 0.03, hw + 0.035, y0 + 0.022, -so * (half + 0.04), WHITE, small)
            block(-hw - (skinned ? 0.05 : 0), y0 - 0.05, zc, hw + (skinned ? 0.05 : 0), y0 + 0.006, so * (half + 0.055), CILL)
          } else block(-hw, y0, -half - 0.01, hw, y0 + 0.018, half + 0.01, WHITE)
        }
        return
      }

      const hung = o.swing === 'other' ? -1 : 1
      // the wood the doorway is lined with: the depth of the wall indoors, and a frame at the side the door is hung on where it is a way out
      frame(-hw, hw, 0, y1, so ? hung * (half - 0.1) : -half - 0.002, hung * (half + 0.002), 0.035, false)
      for (const side of [-1, 1]) {
        if (side === so) continue
        const [z0, z1] = [side * half, side * (half + 0.014)]
        const top = Math.min(l.height - 0.01, y1 + CASING - 0.01)
        for (const x of [-1, 1]) block(x * (hw - 0.012), 0, z0, x * (hw + CASING), top, z1, WHITE, small)
        block(-hw + 0.012, y1 - 0.012, z0, hw - 0.012, top, z1, WHITE, small)
      }
      if (so) block(-hw, 0, hung * (half - 0.11), hw, 0.022, hung * (half + 0.03), STEEL)
      const big = y1 > 2.35 || o.width > 2.6
      const glazed = so !== 0 && !big && o.width > PAIR
      const main = o.id === front
      for (const leaf of leavesOf(o, thick, walls)) {
        const la = placed(leaf.hinge, leaf.dir)
        // its thickness is on the side of the doorway
        const side = Math.sign(-leaf.dir.y * leaf.back.x + leaf.dir.x * leaf.back.y) || 1
        const [L, top] = [leaf.long, y1 - 0.045]
        const slab = (x0: number, a0: number, x1: number, a1: number, z0: number, z1: number, tone: Rgb) => h.block(la, x0, a0, Math.min(side * z0, side * z1), x1, a1, Math.max(side * z0, side * z1), tone)
        /** The two faces of it. */
        const both = (x0: number, a0: number, x1: number, a1: number, tone: Rgb, proud = 0.002) => slab(x0, a0, x1, a1, -proud, 0.042 + proud, tone)
        const stiles = (w: number, tone: Rgb) => {
          slab(0, 0.01, w, top, 0, 0.042, tone)
          slab(L - w, 0.01, L, top, 0, 0.042, tone)
          slab(w, top - w, L - w, top, 0, 0.042, tone)
        }
        if (glazed) {
          stiles(0.09, WHITE)
          slab(0.09, 0.01, L - 0.09, 0.2, 0, 0.042, WHITE)
          pane(0.08, L - 0.08, 0.18, top - 0.08, side * 0.02, la)
        } else if (big) {
          slab(0, 0.01, L, top, 0, 0.042, SHEET)
          const n = Math.max(2, Math.round(L / 0.3))
          for (let i = 0; i < n; i++) both((L * (i + 0.3)) / n, 0.05, (L * (i + 0.42)) / n, top - 0.04, SHEET_DEEP, 0.004)
        } else if (so && !main) {
          // a way out at the back or the side: glass in the top half of it
          stiles(0.1, WHITE)
          slab(0.1, 0.01, L - 0.1, 1.02, 0, 0.042, WHITE)
          both(0.17, 0.16, L - 0.17, 0.86, rgb(0xe9e7e1))
          pane(0.09, L - 0.09, 1, top - 0.09, side * 0.02, la)
        } else {
          const [face, deep] = so ? [PAINT, PAINT_DEEP] : [OAK, OAK_DEEP]
          slab(0, 0.01, L, top, 0, 0.042, face)
          if (so) {
            for (const [a0, a1] of [[0.18, 0.62], [0.76, 1.2], [1.34, top - 0.16]] as Length[]) if (a1 - a0 > 0.1) both(0.13, a0, L - 0.13, a1, a0 > 1.3 ? PALE_GLASS : deep)
          } else for (const [a0, a1] of [[0.2, 0.86], [1, top - 0.13]] as Length[]) if (a1 - a0 > 0.1) both(0.12, a0, L - 0.12, a1, deep)
        }
        if (!big) {
          both(L - 0.085, 0.95, L - 0.045, 1.12, STEEL, 0.006)
          both(L - 0.17, 1.02, L - 0.055, 1.04, STEEL, 0.045)
          slab(L - 0.17, 1.02, L - 0.075, 1.04, -0.032, 0.074, so && main ? PAINT : so || glazed ? WHITE : OAK)
        }
      }
    }

    // skirting, and the soft shadows where a wall meets the floor, the ceiling and the next wall
    const shade = new Shade()
    const aloft = new Shade()
    for (const r of indoors) {
      const kind = floorOf(r).pattern
      const y = (r.source === 'walls' ? 0.013 : 0.01) + 0.0025
      for (const f of roomFloor(l, r).flatMap((reg) => reg.flatMap((ring, k) => facesOf(walls, ring, k > 0)))) {
        const L = dist(f.a, f.b)
        const d = norm(sub(f.b, f.a))
        const on = (at: number, off = 0) => v(f.a.x + d.x * at + f.n.x * off, f.a.y + d.y * at + f.n.y * off)
        // what cannot have anything along the foot of it: over the stairs, and where the slope of the roof comes down to the floor
        const wells = [...overWell(f, floorWells), ...(form ? tooLow(L, (at) => headUnder(form, l, on(at, 0.02))) : [])]
        const ways = less([0, L], [...gapsIn(l, f, (o) => o.kind === 'door' && o.sill < SKIRT, CASING - 0.004), ...gapsIn(l, f, (o) => o.kind !== 'door' && o.sill < SKIRT), ...wells])
        // the way round that puts its face into the room
        const ahead = -d.y * f.n.x + d.x * f.n.y > 0
        const skirted = kind !== 'concrete'
        for (const [s0, s1] of ways) {
          const corner = (at: number, end: number) => (at === end ? 0 : 1)
          const [x0, x1] = [s0 === 0 && f.ends[0] === 'out' ? -SKIRT_T : s0, s1 === L && f.ends[1] === 'out' ? L + SKIRT_T : s1]
          if (skirted) small.block(placed(on(ahead ? x0 : x1), ahead ? d : v(-d.x, -d.y)), 0, 0, 0, x1 - x0, SKIRT, SKIRT_T, WHITE)
          shade.along(on(s0), on(s1), f.n, y, 0.42, 0.3, [corner(s0, 0) === 1 || f.ends[0] !== 'in', corner(s1, L) === 1 || f.ends[1] !== 'in'])
        }
        const low = skirted ? SKIRT : 0
        for (const [s0, s1] of less([0, L], [...gapsIn(l, f, (o) => o.sill < 0.5, 0.05), ...wells])) shade.up(on(s0, 0.002), on(s1, 0.002), low, 0.13, low + 0.38, 0)
        if (form) continue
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
    const slopes = form.faces.map((f, face) => ({ f, face })).filter((x) => x.f.kind === 'slope')
    const lofts = atticsOf(b)
    const loftOver = (over: ID) => lofts.find((x) => atticUnder(form, x) === over)
    const ends = form.faces.flatMap((f, face) => (f.kind === 'wall' ? gableEnd(form, face, loftOver(f.levelId)) : []))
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
    const tiled = [...sheets(slopes, ROOF_THICK), ...every('tiles')]
    if (tiled.length) add(tiled.map((g) => mapped(g)), b.finish === 'metal' ? paint.sheeting : paint.roof)
    if (ends.length) add(ends.map((g) => mapped(g)), clad())
    add(every('flat'), paint.flat)
    add(every('render'), paint.dormer)
    add(every('frame'), paint.dormer)
    line(every('glass'), paint.glass, 'glass')
    const felts: THREE.BufferGeometry[] = every('felt')
    const timbers: THREE.BufferGeometry[] = []
    for (const attic of lofts) {
      // the inside of the roof: felt between the rafters, light enough to see by
      const over = atticUnder(form, attic)
      felts.push(...sheets(slopes.filter((x) => x.f.levelId === over), 0, 0.004))
      timbers.push(...rafters(form, over, attic.elevation - 0.05, shown))
    }
    line(felts, paint.felt, 'rafters')
    line(timbers, paint.joist, 'rafters')
    add(form.flats.map((f) => deck(f.region as Region, FLAT_THICK).translate(0, f.h + FLAT_THICK, 0)), paint.flat)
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

/** How far in from the outside of a wall the frame in an opening is set. `out` is which side of the opening, as it was drawn, is out of doors. */
function revealOf(o: Opening, thick: number, out: number): number {
  if (o.kind === 'gap') return thick
  if (o.kind === 'window') return 0.045
  // a door is at the side of the wall it swings to
  return (o.swing === 'other' ? -1 : 1) === out ? 0.002 : Math.max(0.002, thick - 0.1)
}
