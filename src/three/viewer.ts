// Three.js viewer: builds a 3D scene from the project model and provides an
// orbiting "doll's house" view and a first-person walk-through.

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { cablePath, findLevel, tailPath, worldPos } from '../elec/routes'
import {
  bbox,
  centroid,
  closestOnSeg,
  dist,
  fromSite,
  levelAbove,
  levelBelow,
  levelPoints,
  levelWalls,
  nearestWall,
  openingsOnWall,
  insetPoly,
  pointInPoly,
  roomForItem,
  spotsIn,
  sub,
  stairCount,
  stairLayout,
  stairRise,
  stairTo,
  sideAttic,
  toSite,
  v,
} from '../geom/geom'
import { cutOut, enclosedRooms, inRegions, levelFootprint, merge, onFloor, overlap, stairWells, subtract, type Region } from '../geom/regions'
import { JOIST_CENTRES, ceilingJoists, floorType, roomJoists } from '../geom/voids'
import { FLAT_THICK, ROOF_THICK, endShown, roofForm, slopeShown, type RoofFace, type RoofForm } from '../geom/roof'
import { planeOf, type RoofHole } from '../geom/roofwindows'
import { atticUnder, atticsOf, headAt, headUnder, slopeBreaks, underTiles } from '../geom/attic'
import { FAN_SWEEP, ASSET_CATEGORY, ROOM_TYPE, WALL_FINISH, pointKind } from '../model/catalog'
import type { Hit3D } from '../model/place'
import type { Layers, Target } from '../model/store'
import { LampLight, type LampSource } from './lamps'
import { cableMakeup, groupOfFan, groupOfLight, groupsOfSwitch, isCeilingFan, worked } from '../model/lighting'
import { isLinked } from '../model/site'
import { groundHeight, groundPieces, isLine, slopes } from '../model/ground'
import { buildGarden, drape, drapedShape, roadArea } from './garden'
import { mergedMesh } from './mesh'
import type { Building, Cable, CableTail, Circuit, ID, JoistDir, Level, Placed, Project, Road, Selection, Vec2, Vec3 } from '../model/types'
import { guardTap } from '../plan/hit'
import { PointerSet, isMouseWheel } from '../plan/pointers'
import { OBS_COLOR } from '../plan/symbols'
import { EYE, FLIGHT, crosses, fencesOf, groundLevel, inTheWay, nearest, outsideOf, recall, remember, roomsBySize, solidsOf, standingAt, startOnGrounds, stepTo, underFlight, wallsOf, type Barrier, type Spot, type Standing } from './walk'
import { facingWall, placeOf, roomAt, wallAt } from './where'

export interface ViewOpts {
  mode: '3d' | 'walk'
  layers: Layers
  hidden: Record<ID, boolean>
  solo?: ID
  selection: Selection
  target?: Target
  highlightCables: ID[]
  buildingId: ID
  levelId: ID
  ghost: boolean
  theme: 'dark' | 'light'
  /** Taps put an item down on whatever surface they land on, rather than selecting. */
  placing?: boolean
  /** The job's own switches are being worked: what is lit and turning, which switches are on, and whether it is by daylight. */
  work?: { lit: ReadonlySet<ID>; spin: ReadonlySet<ID>; pressed: ReadonlySet<ID>; day: boolean }
  /** The tape measure is out: taps mark where to measure from and to. */
  measuring?: boolean
  /** Whoever asked for this is about to say where to look: the view does not go anywhere of its own accord. */
  hold?: boolean
}

/** What the tape measure says: straight from one mark to the other, along the level, up or down, and each mark's height off the floor under it. */
export interface Measured {
  from: number
  to?: { straight: number; along: number; up: number; high: number }
}

/** A stretch of wall in front of the camera: the storey it is on, and a place on it in the building's own plan. */
export interface WallSpot {
  buildingId: ID
  levelId: ID
  at: Vec2
  /** The way the side of it that is seen looks. */
  out?: Vec2
}

/** What there is to go by in telling which of several things a tap is meant for. */
interface Handle {
  /** How far from its middle a tap still picks it, metres. */
  r: number
  /** Half its own size each way, where it is big enough to have a shape worth going by. */
  half?: THREE.Vector3
  /** Fixed to something, and no bigger than a hand: with its middle out of sight, all of it is. */
  small?: boolean
  /** Measured from its middle, wherever it is tapped. */
  mid?: boolean
  /** The way it looks, for something fixed to a wall. */
  front?: THREE.Vector3
}

export interface Pose {
  x: number
  z: number
  y: number
  yaw: number
  levelId: ID
  buildingId: ID
}

export interface ViewerEvents {
  onPick(sel: Selection): void
  onPose(p: Pose | null): void
  onLevel(buildingId: ID, levelId: ID): void
  /** A tap while placing: where it landed, or null when it missed the building. */
  onPlace?(hit: Hit3D | null): void
  /** Close enough to what was being looked for to call it found. */
  onArrive?(t: Target): void
  /** What is under the cross in the middle of the view, whenever that changes. */
  onLook?(sel: Selection): void
  /** A place on the floor has been marked to walk to, or is no longer. */
  onAim?(on: boolean): void
  onMeasure?(m: Measured | null): void
  /** A wall was tapped. */
  onWall?(w: WallSpot): void
}

const UP = new THREE.Vector3(0, 1, 0)

/** A solid block with a plan outline (building-local x, y) standing from height y0 up to y1. */
function prism(poly: Vec2[], y0: number, y1: number): THREE.BufferGeometry | null {
  if (poly.length < 3 || y1 - y0 < 0.005) return null
  const pos: number[] = []
  const nor: number[] = []
  const P = (q: Vec2, y: number) => new THREE.Vector3(q.x, y, q.y)
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, out: THREE.Vector3) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
    if (n.lengthSq() < 1e-12) return
    // wind every face so that it is seen from outside
    const [p, q, r] = n.dot(out) >= 0 ? [a, b, c] : [a, c, b]
    n.copy(out).normalize()
    pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z)
    for (let k = 0; k < 3; k++) nor.push(n.x, n.y, n.z)
  }
  const mid = centroid(poly)
  for (let k = 1; k + 1 < poly.length; k++) {
    tri(P(poly[0], y1), P(poly[k], y1), P(poly[k + 1], y1), new THREE.Vector3(0, 1, 0))
    tri(P(poly[0], y0), P(poly[k], y0), P(poly[k + 1], y0), new THREE.Vector3(0, -1, 0))
  }
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k]
    const b = poly[(k + 1) % poly.length]
    const e = sub(b, a)
    let out = new THREE.Vector3(e.y, 0, -e.x)
    if (out.x * ((a.x + b.x) / 2 - mid.x) + out.z * ((a.y + b.y) / 2 - mid.y) < 0) out = out.negate()
    tri(P(a, y0), P(b, y0), P(b, y1), out)
    tri(P(a, y0), P(b, y1), P(a, y1), out)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  return g
}

const toShape = (reg: Region) => {
  const shape = new THREE.Shape(reg[0].map((q) => new THREE.Vector2(q.x, q.y)))
  for (const h of reg.slice(1)) shape.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(q.x, q.y))))
  return shape
}

/** A stretch of wall square-on, or an opening in it: from and to along it, and up it. */
interface Panel {
  s0: number
  s1: number
  y0: number
  y1: number
}
/** The face of a wall with its openings cut out. They come in order along it, and none laps over the next. */
function wallFace(w: Panel, gaps: Panel[]): THREE.Shape[] {
  const e = 0.001
  const rect = (g: Panel) => [v(g.s0, g.y0), v(g.s1, g.y0), v(g.s1, g.y1), v(g.s0, g.y1)]
  let last = w.s0
  const plain = gaps.every((g) => {
    const ok = g.s0 > last + e && g.s1 < w.s1 - e && g.y1 < w.y1 - e
    last = g.s1
    return ok
  })
  // two side by side, or one that goes on round the corner or up through the top, takes more working out
  if (!plain) return cutOut(rect(w), gaps.map(rect)).map(toShape)
  const sh = new THREE.Shape()
  sh.moveTo(w.s0, w.y0)
  for (const g of gaps) {
    if (g.y0 > w.y0 + e) sh.holes.push(new THREE.Path(rect(g).map((q) => new THREE.Vector2(q.x, q.y))))
    else for (const [x, y] of [[g.s0, w.y0], [g.s0, g.y1], [g.s1, g.y1], [g.s1, w.y0]]) sh.lineTo(x, y)
  }
  sh.lineTo(w.s1, w.y0)
  sh.lineTo(w.s1, w.y1)
  sh.lineTo(w.s0, w.y1)
  sh.closePath()
  return [sh]
}

/** Flat sheet for areas on plan (building-local x, y), lying at height 0. */
function sheet(regions: Region[]): THREE.BufferGeometry | null {
  if (!regions.length) return null
  const g = new THREE.ShapeGeometry(regions.map(toShape))
  g.rotateX(Math.PI / 2)
  return g
}

/** A slab with the outline of an area on plan, its top at height 0 and `thick` deep. */
function deck(region: Region, thick: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(toShape(region), { depth: thick, bevelEnabled: false })
  g.rotateX(Math.PI / 2)
  return g
}

/** A flat-sided plate: the outline given is its underside, and it is `thick` deep measured straight up. */
function plate(pts: THREE.Vector3[], thick: number): THREE.BufferGeometry {
  const up = pts.map((q) => new THREE.Vector3(q.x, q.y + thick, q.z))
  const pos: number[] = []
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  for (let k = 1; k + 1 < pts.length; k++) {
    tri(up[0], up[k], up[k + 1])
    if (thick > 0) tri(pts[0], pts[k + 1], pts[k])
  }
  if (thick > 0)
    for (let k = 0; k < pts.length; k++) {
      const n = (k + 1) % pts.length
      tri(pts[k], pts[n], up[n])
      tri(pts[k], up[n], up[k])
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** The wall under the end of a roof, with the attic's own windows and doors left open in it. */
function gableEnd(form: RoofForm, face: number, attic: Level | undefined): THREE.BufferGeometry[] {
  const [a, b] = form.faces[face].pts
  const L = dist(a, b)
  if (L < 0.1) return []
  const d = v((b.x - a.x) / L, (b.y - a.y) / L)
  const along = (q: Vec2) => (q.x - a.x) * d.x + (q.y - a.y) * d.y
  const holes = (attic?.openings ?? [])
    .filter((o) => Math.abs((o.x - a.x) * d.y - (o.y - a.y) * d.x) < 0.3 && Math.abs(Math.cos(o.angle) * d.y - Math.sin(o.angle) * d.x) < 0.1 && along(o) > 0 && along(o) < L)
    .map((o) => {
      const [s0, s1, y0, y1] = [along(o) - o.width / 2, along(o) + o.width / 2, attic!.elevation + o.sill, attic!.elevation + o.sill + o.height]
      return [v(s0, y0), v(s1, y0), v(s1, y1), v(s0, y1)]
    })
  return endShown(form, face, holes).map((reg) => {
    const flat = new THREE.ShapeGeometry(toShape(reg)).toNonIndexed()
    const p = flat.getAttribute('position')
    const pos: number[] = []
    for (let i = 0; i < p.count; i++) pos.push(a.x + d.x * p.getX(i), p.getY(i), a.y + d.y * p.getX(i))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    flat.dispose()
    return g
  })
}

/** The covering over an area of a slope, holes and all: `h` is its underside, and it is `thick` deep measured straight up. */
function covering(regions: Region[], h: (q: Vec2) => number, thick: number): THREE.BufferGeometry[] {
  return regions.map((reg) => {
    const flat = new THREE.ShapeGeometry(toShape(reg)).toNonIndexed()
    const at = flat.getAttribute('position')
    const pos: number[] = []
    const put = (q: Vec2, up: number) => pos.push(q.x, h(q) + up, q.y)
    for (let i = 0; i < at.count; i += 3) {
      const t = [0, 1, 2].map((k) => v(at.getX(i + k), at.getY(i + k)))
      for (const q of t) put(q, thick)
      if (thick > 0) for (const q of [t[2], t[1], t[0]]) put(q, 0)
    }
    if (thick > 0)
      for (const edge of reg)
        edge.forEach((a, i) => {
          const b = edge[(i + 1) % edge.length]
          put(a, 0), put(b, 0), put(b, thick)
          put(a, 0), put(b, thick), put(a, thick)
        })
    flat.dispose()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    return g
  })
}

/** What stands in the holes in a roof: the frame and glass of a roof window, or the walls, window and roof of a dormer. */
function roofWindowParts(h: RoofHole) {
  const parts = { tiles: [] as THREE.BufferGeometry[], flat: [] as THREE.BufferGeometry[], render: [] as THREE.BufferGeometry[], felt: [] as THREE.BufferGeometry[], frame: [] as THREE.BufferGeometry[], glass: [] as THREE.BufferGeometry[] }
  const { down, t } = h.plane
  const on = (u: number, s: number) => v(h.at.x + h.across.x * u - down.x * s, h.at.y + h.across.y * u - down.y * s)
  const P = (u: number, s: number, y: number) => {
    const q = on(u, s)
    return new THREE.Vector3(q.x, y, q.y)
  }
  const w = h.width / 2
  if (h.kind === 'window') {
    const box = (d: number) => [on(-w - d, -h.back - d), on(w + d, -h.back - d), on(w + d, h.back + d), on(-w - d, h.back + d)]
    parts.frame.push(...covering([[box(0.045), box(-0.04)]], h.plane.at, ROOF_THICK + 0.035))
    parts.glass.push(...covering([[box(-0.03)]], h.plane.at, 0).map((g) => g.translate(0, ROOF_THICK * 0.8, 0)))
    return parts
  }
  // a flat piece standing up across the front, `thick` deep going back from `s`
  const standing = (outline: [number, number][], holes: [number, number][][], s: number, thick: number) => {
    const shape = new THREE.Shape(outline.map(([u, y]) => new THREE.Vector2(u, y)))
    for (const x of holes) shape.holes.push(new THREE.Path(x.map(([u, y]) => new THREE.Vector2(u, y))))
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false })
    g.deleteAttribute('uv')
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(h.across.x, 0, h.across.y), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-down.x, 0, -down.y))
    m.setPosition(P(0, s, 0))
    return g.applyMatrix4(m)
  }
  const rect = (u0: number, u1: number, y0: number, y1: number): [number, number][] => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]
  const gable = h.ridge > h.eaves + 0.01
  const [g0, g1] = [h.h0 + ROOF_THICK + 0.1, h.eaves - 0.08]
  const [a0, a1] = [-w + 0.1, w - 0.1]
  const lit = g1 - g0 > 0.2 && a1 - a0 > 0.2
  parts.render.push(standing([[-w, h.h0], [w, h.h0], [w, h.eaves], ...((gable ? [[0, h.ridge]] : []) as [number, number][]), [-w, h.eaves]], lit ? [rect(a0, a1, g0, g1)] : [], 0, 0.06))
  if (lit) {
    const n = Math.max(1, Math.round((a1 - a0) / 0.7))
    const each = (a1 - a0) / n
    const panes = Array.from({ length: n }, (_, i) => rect(a0 + each * i + 0.035, a0 + each * (i + 1) - 0.035, g0 + 0.045, g1 - 0.045))
    parts.frame.push(standing(rect(a0, a1, g0, g1), panes, 0.005, 0.045))
    parts.glass.push(plate([P(a0, 0.03, g0), P(a1, 0.03, g0), P(a1, 0.03, g1), P(a0, 0.03, g1)], 0))
  }
  // the cheeks: tiled outside, boarded in
  for (const side of [-1, 1]) {
    parts.tiles.push(plate([P(side * w, 0, h.h0), P(side * w, 0, h.eaves), P(side * w, h.back, h.eaves)], 0))
    const u = side * (w - 0.05)
    parts.render.push(plate([P(u, 0, h.h0), P(u, 0, h.eaves), P(u, h.back, h.eaves)], 0))
  }
  if (gable) {
    const p = (h.ridge - h.eaves) / w
    const low = h.eaves - 0.12 * p
    for (const side of [-1, 1]) {
      const u = side * (w + 0.12)
      parts.tiles.push(plate([P(u, -0.15, low), P(u, Math.max(0, (low - h.h0) / t), low), P(0, h.ridgeBack, h.ridge), P(0, -0.15, h.ridge)], 0.07))
      parts.felt.push(plate([P(side * w, 0.05, h.eaves - 0.004), P(side * w, h.back, h.eaves - 0.004), P(0, h.ridgeBack, h.ridge - 0.004), P(0, 0.05, h.ridge - 0.004)], 0))
    }
  } else {
    const q = [on(-w - 0.1, -0.14), on(w + 0.1, -0.14), on(w + 0.1, h.back), on(-w - 0.1, h.back)]
    parts.flat.push(...covering([[q]], () => h.eaves, 0.11))
    parts.felt.push(plate([P(-w, 0.05, h.eaves - 0.004), P(w, 0.05, h.eaves - 0.004), P(w, h.back, h.eaves - 0.004), P(-w, h.back, h.eaves - 0.004)], 0))
  }
  return parts
}

/** Rafters under what there is to see of the slopes of a roof: every 600 mm, running down from the ridge, and stopped at anything let into it. */
function rafters(form: RoofForm, over: ID, from: number, shown: Region[][]): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = []
  for (const [face, f] of form.faces.entries()) {
    if (f.kind !== 'slope' || f.levelId !== over) continue
    const holes = form.holes.filter((x) => x.face === face)
    const [a, b] = f.pts
    const c = f.pts.slice(2).find((x) => Math.abs((b.x - a.x) * (x.y - a.y) - (b.y - a.y) * (x.x - a.x)) > 1e-6)
    if (!c) continue
    const n = new THREE.Vector3(b.x - a.x, b.h - a.h, b.y - a.y).cross(new THREE.Vector3(c.x - a.x, c.h - a.h, c.y - a.y)).normalize()
    if (n.y < 0) n.negate()
    const flat = Math.hypot(n.x, n.z)
    if (flat < 0.05) continue
    // down the slope on plan, and across it
    const dn = v(n.x / flat, n.z / flat)
    const ac = v(-dn.y, dn.x)
    const h = (x: number, y: number) => a.h - (n.x * (x - a.x) + n.z * (y - a.y)) / n.y
    const us = f.pts.map((q) => q.x * ac.x + q.y * ac.y)
    for (let u = Math.ceil((Math.min(...us) + 0.05) / 0.6) * 0.6; u < Math.max(...us) - 0.05; u += 0.6) {
      const cuts: number[] = []
      for (const ring of shown[face].flat())
        ring.forEach((p, i) => {
          const q = ring[(i + 1) % ring.length]
          const [pu, qu] = [p.x * ac.x + p.y * ac.y, q.x * ac.x + q.y * ac.y]
          if (pu > u === qu > u) return
          const t = (u - pu) / (qu - pu)
          cuts.push((p.x + (q.x - p.x) * t) * dn.x + (p.y + (q.y - p.y) * t) * dn.y)
        })
      if (cuts.length < 2) continue
      cuts.sort((p, q) => p - q)
      const at = (t: number) => {
        const [x, y] = [ac.x * u + dn.x * t, ac.y * u + dn.y * t]
        return new THREE.Vector3(x, h(x, y), y)
      }
      // in and out of the slope by turns, wherever something cuts across it
      let runs: [number, number][] = []
      for (let i = 0; i + 1 < cuts.length; i += 2) runs.push([cuts[i], cuts[i + 1]])
      for (const x of holes) {
        const gap: number[] = []
        x.foot.forEach((p, i) => {
          const q = x.foot[(i + 1) % x.foot.length]
          const [pu, qu] = [p.x * ac.x + p.y * ac.y, q.x * ac.x + q.y * ac.y]
          if (pu > u !== qu > u) gap.push((p.x + ((q.x - p.x) * (u - pu)) / (qu - pu)) * dn.x + (p.y + ((q.y - p.y) * (u - pu)) / (qu - pu)) * dn.y)
        })
        if (gap.length < 2) continue
        const [g0, g1] = [Math.min(...gap) - 0.05, Math.max(...gap) + 0.05]
        runs = runs.flatMap(([a0, a1]) => ([[a0, Math.min(a1, g0)], [Math.max(a0, g1), a1]] as [number, number][]).filter(([s, e]) => e - s > 0.1))
      }
      for (const [t0, t1] of runs) {
      const [p, q] = [at(t0), at(t1)]
      // only what can be seen from inside
      if (Math.max(p.y, q.y) < from) continue
      if (q.y < from) q.lerpVectors(p, q, (p.y - from) / (p.y - q.y))
      const len = p.distanceTo(q)
      if (len < 0.15) continue
      const D = 0.1
      const g = new THREE.BoxGeometry(0.047, D, len)
      const z = q.clone().sub(p).normalize()
      const x = new THREE.Vector3(ac.x, 0, ac.y)
      g.applyMatrix4(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z))
      const mid = p.clone().add(q).multiplyScalar(0.5).addScaledVector(n, -D / 2)
      g.translate(mid.x, mid.y, mid.z)
      out.push(g)
      }
    }
  }
  return out
}

/** Thickness of floorboards, and of the plasterboard under a ceiling. */
const BOARD = 0.022
const PLASTER = 0.0125
/** How far a ceiling is drawn below the top of its walls. */
const CEIL_DROP = 0.006

/** Joists over an area on plan: a box for each, between two heights, wherever its line crosses the area. */
function joistBoxes(regions: Region[], dir: JoistDir, y0: number, y1: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = []
  if (y1 - y0 < 0.02) return out
  const W = 0.047
  for (const reg of regions) {
    const bb = bbox(reg[0])
    const lo = dir === 'y' ? bb.minX : bb.minY
    const hi = dir === 'y' ? bb.maxX : bb.maxY
    // set out from a common origin, so joists in neighbouring rooms line up
    for (let c = Math.ceil((lo + 0.05) / JOIST_CENTRES) * JOIST_CENTRES; c < hi - 0.05; c += JOIST_CENTRES) {
      const cuts: number[] = []
      for (const ring of reg)
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]
          const b = ring[(i + 1) % ring.length]
          const ac = dir === 'y' ? a.x : a.y
          const bc = dir === 'y' ? b.x : b.y
          if (ac > c === bc > c) continue
          const t = (c - ac) / (bc - ac)
          cuts.push(dir === 'y' ? a.y + (b.y - a.y) * t : a.x + (b.x - a.x) * t)
        }
      cuts.sort((p, q) => p - q)
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const len = cuts[i + 1] - cuts[i]
        if (len < 0.1) continue
        const mid = (cuts[i] + cuts[i + 1]) / 2
        const g = dir === 'y' ? new THREE.BoxGeometry(W, y1 - y0, len) : new THREE.BoxGeometry(len, y1 - y0, W)
        g.translate(dir === 'y' ? c : mid, (y0 + y1) / 2, dir === 'y' ? mid : c)
        out.push(g)
      }
    }
  }
  return out
}

/** Floorboards: planks about 150 mm wide, drawn a metre at a time and repeated. */
function plankTexture(turned: boolean): THREE.CanvasTexture {
  const size = 128
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#c4a57a'
  g.fillRect(0, 0, size, size)
  const n = 6
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'
    g.fillRect(0, (i * size) / n, size, size / n)
    g.fillStyle = 'rgba(60,40,20,.55)'
    g.fillRect(0, (i * size) / n, size, 1.5)
    // board ends, staggered
    g.fillRect(((i * 53) % size), (i * size) / n, 1.5, size / n)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  if (turned) t.rotation = Math.PI / 2
  return t
}

/** Speckled grass for the ground outside, so that walking over it can be felt. */
function grassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#7fa866'
  ctx.fillRect(0, 0, 256, 256)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * 256
    const y = rnd() * 256
    const r = 1 + rnd() * 5
    ctx.fillStyle = rnd() > 0.5 ? `rgba(60,110,50,${0.05 + rnd() * 0.12})` : `rgba(170,200,120,${0.05 + rnd() * 0.12})`
    // drawn at every wrap so the pattern has no seam when it repeats
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) ctx.fillRect(x + ox, y + oy, r, r)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const SKY_TOP = 0x4b8fdc
const SKY_HORIZON = 0xd4e6f6
const NIGHT = 0x0a0f18
/** Size of one tile of the ground's pattern, metres. */
const TILE = 6

/** A column, post or pedestal that stands out of doors, built at the origin with its foot on the ground. */
function outdoorShape(g: THREE.Group, kind: string, tall: number, cmat: THREE.Material, lamp: THREE.Material) {
  const steel = new THREE.MeshLambertMaterial({ color: 0x7d8792 })
  const dark = new THREE.MeshLambertMaterial({ color: 0x2f3742 })
  const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    g.add(m)
    return m
  }
  const pole = (r0: number, r1: number, h: number, mat: THREE.Material = steel, x = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 14), mat)
    m.position.set(x, h / 2, z)
    g.add(m)
    return m
  }
  switch (kind) {
    case 'lamp-post': {
      pole(0.09, 0.05, tall)
      // the door in the base is where it is wired: the circuit's colour
      box(0.2, 0.5, 0.2, cmat, 0, 0.55, 0)
      box(1.0, 0.06, 0.08, steel, 0.5, tall, 0)
      box(0.55, 0.1, 0.24, dark, 0.95, tall - 0.02, 0)
      box(0.45, 0.03, 0.18, lamp, 0.95, tall - 0.085, 0)
      break
    }
    case 'flood-mast': {
      pole(0.13, 0.08, tall)
      box(0.26, 0.6, 0.26, cmat, 0, 0.6, 0)
      box(1.6, 0.08, 0.08, steel, 0, tall, 0)
      for (const x of [-0.6, 0, 0.6]) {
        box(0.42, 0.3, 0.12, dark, x, tall - 0.22, 0.1)
        box(0.36, 0.24, 0.02, lamp, x, tall - 0.22, 0.17)
      }
      break
    }
    case 'bollard-light': {
      pole(0.09, 0.09, tall * 0.78, dark)
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, tall * 0.16, 14), lamp)
      band.position.y = tall * 0.86
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, tall * 0.06, 14), cmat)
      cap.position.y = tall * 0.97
      g.add(band, cap)
      break
    }
    case 'cctv-column': {
      pole(0.08, 0.05, tall)
      box(0.18, 0.4, 0.18, cmat, 0, 0.5, 0)
      box(0.32, 0.12, 0.12, dark, 0.2, tall - 0.05, 0)
      break
    }
    case 'sign-light': {
      pole(0.04, 0.04, tall, steel, -0.4)
      pole(0.04, 0.04, tall, steel, 0.4)
      box(1.0, 0.75, 0.08, lamp, 0, tall - 0.45, 0)
      box(1.06, 0.06, 0.1, cmat, 0, tall - 0.04, 0)
      break
    }
    case 'ev-post': {
      box(0.3, tall, 0.2, dark, 0, tall / 2, 0)
      box(0.2, 0.3, 0.01, lamp, 0, tall * 0.72, 0.105)
      box(0.3, 0.06, 0.2, cmat, 0, tall + 0.03, 0)
      break
    }
    case 'gate-motor': {
      box(0.35, tall, 0.35, cmat, 0, tall / 2, 0)
      // the arm of a barrier, lying across the way
      box(3.2, 0.09, 0.07, new THREE.MeshLambertMaterial({ color: 0xf1f3f5 }), 1.75, tall - 0.12, 0)
      box(0.5, 0.1, 0.08, new THREE.MeshLambertMaterial({ color: 0xd43c3c }), 3.1, tall - 0.12, 0)
      break
    }
    case 'spike-light': {
      // a spike in the ground with a small lamp on it, tipped up a little
      pole(0.012, 0.012, tall * 0.7, dark)
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.11, 12), dark)
      head.position.set(0, tall * 0.78, 0.02)
      head.rotation.x = 0.7
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 12), lamp)
      lens.position.set(0, tall * 0.78 + 0.045, 0.058)
      lens.rotation.x = 0.7
      const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10), cmat)
      tag.position.y = 0.05
      g.add(head, lens, tag)
      break
    }
    case 'post-lantern': {
      pole(0.045, 0.035, tall - 0.35, dark)
      box(0.12, 0.3, 0.12, cmat, 0, 0.35, 0)
      // the lantern: a lit glass box under a cap
      box(0.2, 0.26, 0.2, lamp, 0, tall - 0.2, 0)
      box(0.26, 0.03, 0.26, dark, 0, tall - 0.34, 0)
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 4), dark)
      cap.position.y = tall
      cap.rotation.y = Math.PI / 4
      g.add(cap)
      break
    }
    case 'deck-light': {
      // let in flush: a steel ring with the lamp in the middle of it
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16), steel)
      ring.position.y = 0.006
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 16), lamp)
      lens.position.y = 0.009
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.004, 16), cmat)
      dot.position.y = 0.002
      g.add(dot, ring, lens)
      break
    }
    case 'pond-pump': {
      box(0.22, tall * 0.7, 0.16, dark, 0, tall * 0.35, 0)
      pole(0.02, 0.02, tall, steel, 0.06)
      box(0.1, 0.05, 0.1, cmat, 0, tall * 0.72, 0)
      break
    }
    case 'pump': {
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 20), steel)
      lid.position.y = 0.04
      g.add(lid)
      box(0.5, tall, 0.3, cmat, 0.9, tall / 2, 0)
      break
    }
    default: {
      // a pedestal: hook-up points and the like
      box(0.26, tall, 0.26, steel, 0, tall / 2, 0)
      box(0.2, 0.2, 0.012, cmat, 0, tall * 0.7, 0.135)
    }
  }
}

function labelSprite(text: string, opts: { color?: string; bg?: string; size?: number; bold?: boolean } = {}): THREE.Sprite {
  const pad = 14
  const fs = 44
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.font = `${opts.bold === false ? 500 : 700} ${fs}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2
  const h = fs + pad * 1.4
  canvas.width = w
  canvas.height = h
  ctx.font = `${opts.bold === false ? 500 : 700} ${fs}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`
  if (opts.bg) {
    ctx.fillStyle = opts.bg
    const r = 16
    ctx.beginPath()
    ctx.roundRect(0, 0, w, h, r)
    ctx.fill()
  }
  ctx.fillStyle = opts.color ?? '#fff'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, pad, h / 2 + 2)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })
  const s = new THREE.Sprite(mat)
  const size = opts.size ?? 0.22
  s.scale.set((w / h) * size, size, 1)
  s.renderOrder = 20
  return s
}

function obsSprite(code: string): THREE.Sprite {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = OBS_COLOR[code] ?? '#4cc2ff'
  ctx.strokeStyle = 'rgba(0,0,0,.6)'
  ctx.lineWidth = 6
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(64, 10)
  ctx.lineTo(120, 112)
  ctx.lineTo(8, 112)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#111'
  ctx.font = '900 40px Arial'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(code === 'NOTE' ? 'i' : code, 64, 80)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }))
  s.scale.set(0.34, 0.34, 1)
  s.renderOrder = 22
  return s
}

/** A name or a marker in the view, its size in metres, and how much it matters: the least number wins where two would overlap. */
interface Label {
  s: THREE.Sprite
  w: number
  h: number
  rank: number
}
/** The least height a name is drawn at, on the screen. The words are about two thirds of it. */
const LABEL_PX = 19
/** And the most, however close by. */
const LABEL_MOST = 34
/** What takes up a whole room or more: there is no one spot in it to mark. */
const WIDE = new Set<Target['t']>(['room', 'level', 'building'])

function disposeTree(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh
    if (m.geometry) m.geometry.dispose()
    const mat = (m as { material?: THREE.Material | THREE.Material[] }).material
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
    else if (mat) {
      const map = (mat as THREE.SpriteMaterial).map
      if (map) map.dispose()
      mat.dispose()
    }
  })
}

export class Viewer {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private orbit: OrbitControls
  private fabric = new THREE.Group()
  private items = new THREE.Group()
  private cables = new THREE.Group()
  private marks = new THREE.Group()
  /** What marks the selection: a ring round an item, a picked run of cable drawn stout. Kept apart, so that picking something does not build every item and cable again. */
  private picked = new THREE.Group()
  /** Where the ring round each item on show goes, and how big it is. */
  private ringAt = new Map<string, { at: THREE.Vector3; r: number }>()
  /** Roads, paths and yards, laid on the ground. */
  private roads = new THREE.Group()
  /** The garden: lawns, patios, decking, beds and the rest, each at its own height. */
  private garden = new THREE.Group()
  /** Garden surfaces that can be tapped to walk to. */
  private gardenTops: THREE.Object3D[] = []
  /** Lays the rough grass round about a garden, with holes in it for any cellars. */
  private roughGrass?: (holes: Vec2[][]) => THREE.Group
  private gardenRough: THREE.Object3D[] = []
  private turf!: THREE.Texture
  private ground: THREE.Mesh
  private grass: THREE.Mesh
  private sky: THREE.Mesh
  private fog = new THREE.Fog(SKY_HORIZON, 90, 520)
  private grid: THREE.GridHelper
  /** The sides of the hole a cellar is dug in, and the rough grass round a garden, which has to be cut away for it. */
  private lid = new THREE.Group()
  private roofs = new Map<ID, THREE.Group>()
  private p: Project | null = null
  private opts: ViewOpts | null = null
  private pickables: THREE.Object3D[] = []
  private handles = new WeakMap<THREE.Object3D, Handle>()
  private cablePicks: THREE.Object3D[] = []
  private occluders: THREE.Object3D[] = []
  private stairPicks: THREE.Object3D[] = []
  private floors: THREE.Object3D[] = []
  private wallMats: THREE.Material[] = []
  private ceilingMeshes: THREE.Object3D[] = []
  private joistMeshes: THREE.Object3D[] = []
  private ceilMat: THREE.MeshLambertMaterial | null = null
  private boardMats: THREE.MeshLambertMaterial[] = []
  private levelGroups = new Map<ID, THREE.Group>()
  /** The walls, and then the fences and the things that stand on the floor as well: what is walked round. */
  private segs: Barrier[] = []
  private barriers: Barrier[] = []
  private raf = 0
  private dirty = true
  /** Names and markers, which are kept readable from wherever they are seen. */
  private labels: Label[] = []
  private labelsAt = 0
  private labelsOwed = false
  private last = performance.now()
  private keys = new Set<string>()
  private disposed = false
  // walk state
  pos = new THREE.Vector3(2, EYE, 2)
  yaw = 0
  pitch = 0
  private walkLevel: ID = ''
  private walkBuilding: ID = ''
  /** How many times bigger than the usual the site is: how far off it can be seen from, and where the haze begins, go by it. */
  private big = 1
  /** Height of whatever is underfoot: a floor, a step or a landing. The eye follows it smoothly. */
  private floorY = 0
  joy = { x: 0, y: 0 }
  /** On the way to somewhere. `look` goes once the person has turned to look somewhere else on the way. */
  private tween: { from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; pitch0: number; pitch1: number; t: number; dur: number; look: boolean } | null = null
  private drag: { id: number; x: number; y: number; sx: number; sy: number; moved: boolean; t: number } | null = null
  /** Every finger (or mouse, or pen) down on the view. */
  private ptrs = new PointerSet()
  /** A second finger has joined the first: whatever this turns out to be, it is no tap. */
  private many = false
  private lastTap = 0
  private targetPos: THREE.Vector3 | null = null
  private beacon: THREE.Group | null = null
  private beaconSig = ''
  /** The marks throb for a while and are then still: nothing is drawn that has not changed. */
  private throbTill = 0
  /** What has just been arrived at, lit up for a moment. */
  private found: { mesh: THREE.Mesh; till: number } | null = null
  /** Somewhere on the floor that has been tapped: tapped again, that is where to go. */
  private aim: { mesh: THREE.Mesh; at: THREE.Vector3; till: number; go: () => void } | null = null
  private tape: { a: THREE.Vector3; b?: THREE.Vector3; aHigh: number; group: THREE.Group } | null = null
  private lookAt = 0
  private lookFrom = ''
  private lookSent = ''
  markerEl: HTMLElement | null = null
  private lastPose = 0
  private poseSent = ''
  private sig = {
    fabric: null as unknown,
    /** The buildings as far as their shape goes, and a count of how often that has changed. */
    shape: '',
    fabricRev: 0,
    /** The names of the rooms, which are written over the overview. */
    names: '',
    items: '',
    itemsRev: 0,
    cables: '',
    cablesRev: 0,
    picked: '',
    roads: null as unknown,
    /** The state of the garden the roads were laid over. */
    roadsOn: undefined as unknown,
    garden: null as unknown,
    gardenOn: -1,
    gardenRev: 0,
    sized: '',
    solids: '',
    holes: '',
    see: '',
  }
  private ro: ResizeObserver
  /** The lights that are always there, each with how bright it is by day. */
  private daylight: THREE.Light[] = []
  /** Ceilings and the underside of the roof, which are given some brightness of their own by day. */
  private pale: THREE.MeshLambertMaterial[] = []
  /** What each lamp is drawn in and where its light comes from; the blades of the fans; the rockers of the switches. */
  private lampMats = new Map<ID, THREE.MeshLambertMaterial[]>()
  private lampAt = new Map<ID, THREE.Vector3>()
  private hubs = new Map<ID, THREE.Group>()
  private rockers = new Map<ID, THREE.Object3D>()
  private turning: THREE.Group[] = []
  private lamps?: LampLight

  constructor(
    private el: HTMLElement,
    private ev: ViewerEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    el.appendChild(this.renderer.domElement)
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600)
    this.camera.position.set(12, 12, 14)
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement)
    this.orbit.enableDamping = true
    this.orbit.dampingFactor = 0.12
    this.orbit.maxPolarAngle = Math.PI / 2 - 0.03
    this.orbit.minDistance = 1.5
    this.orbit.maxDistance = 220
    this.orbit.zoomToCursor = true
    this.orbit.addEventListener('change', () => (this.dirty = true))

    const sky = new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.15)
    const sun = new THREE.DirectionalLight(0xffffff, 1.25)
    sun.position.set(18, 30, 12)
    const fill = new THREE.DirectionalLight(0xffffff, 0.45)
    fill.position.set(-14, 12, -20)
    this.daylight = [sky, sun, fill]
    this.daylight.forEach((l) => {
      l.userData.k = l.intensity
      this.scene.add(l)
    })

    this.ground = new THREE.Mesh(plain(800), new THREE.MeshLambertMaterial({ color: 0x1b2430 }))
    this.ground.position.y = -0.03
    this.ground.userData = { t: 'ground' }
    this.scene.add(this.ground)
    this.grid = new THREE.GridHelper(400, 400, 0x3a4a60, 0x263243)
    this.grid.position.y = -0.02
    ;(this.grid.material as THREE.Material).transparent = true
    ;(this.grid.material as THREE.Material).opacity = 0.5
    this.scene.add(this.grid)

    // the outside: grass underfoot and a sky that pales towards the horizon
    const turf = grassTexture()
    this.turf = turf
    turf.repeat.set(1 / TILE, 1 / TILE)
    turf.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    this.grass = new THREE.Mesh(plain(1200), new THREE.MeshLambertMaterial({ map: turf }))
    this.grass.position.y = -0.03
    this.grass.userData = { t: 'ground' }
    this.scene.add(this.grass)
    const dome = new THREE.SphereGeometry(540, 32, 16)
    const top = new THREE.Color(SKY_TOP)
    const low = new THREE.Color(SKY_HORIZON)
    const tint: number[] = []
    const at = dome.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const c = low.clone().lerp(top, Math.pow(Math.max(0, at.getY(i) / 540), 0.55))
      tint.push(c.r, c.g, c.b)
    }
    dome.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
    this.sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))
    this.sky.renderOrder = -1
    this.scene.add(this.sky)
    this.scene.add(this.garden, this.roads, this.fabric, this.cables, this.items, this.picked, this.marks, this.lid)

    const dom = this.renderer.domElement
    dom.addEventListener('pointerdown', this.onDown)
    dom.addEventListener('pointermove', this.onMove)
    dom.addEventListener('pointerup', this.onUp)
    dom.addEventListener('pointercancel', this.onCancel)
    dom.addEventListener('wheel', this.onWheel, { passive: false })
    dom.addEventListener('contextmenu', (e) => e.preventDefault())
    // a graphics context that was lost and has come back is blank until something is drawn on it
    dom.addEventListener('webglcontextrestored', this.onRestored)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(el)
    this.resize()
    this.loop()
  }

  /** Make a note of where the walk has got to, to go back to. */
  private keepPlace() {
    if (this.opts?.mode !== 'walk' || !this.p) return
    const to = this.tween?.to ?? this.pos
    remember(this.p.id, { x: to.x, z: to.z, y: this.floorY, yaw: this.tween?.look ? this.tween.yaw1 : this.yaw, pitch: this.tween?.look ? this.tween.pitch1 : this.pitch, buildingId: this.walkBuilding, levelId: this.walkLevel })
  }

  dispose() {
    this.keepPlace()
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.ro.disconnect()
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.orbit.dispose()
    disposeTree(this.scene)
    this.renderer.dispose()
    // hand the graphics context back now: a browser allows only a few at a time, and would otherwise keep this one until the canvas is collected
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private onRestored = () => {
    this.dirty = true
  }

  private resize() {
    const w = this.el.clientWidth || 1
    const h = this.el.clientHeight || 1
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  // ───────────────────────── Scene building ─────────────────────────

  update(p: Project, o: ViewOpts) {
    const prev = this.opts
    const modeChanged = !prev || prev.mode !== o.mode || this.p?.id !== p.id
    if (modeChanged) this.keepPlace()
    else if (o.mode === 'walk' && this.p !== p) this.liftWith(p)
    this.p = p
    this.opts = o
    const out = o.layers.outside
    const night = !!o.work && !o.work.day
    const bg = night ? NIGHT : out ? SKY_HORIZON : o.theme === 'light' ? 0xdfe6ee : 0x0c1118
    this.fog.color.set(night ? NIGHT : SKY_HORIZON)
    ;(this.sky.material as THREE.MeshBasicMaterial).color.set(night ? 0x1a2338 : 0xffffff)
    for (const l of this.daylight) l.intensity = l.userData.k * (night ? 0.17 : 1)
    this.scene.background = new THREE.Color(bg)
    ;(this.ground.material as THREE.MeshLambertMaterial).color.set(o.theme === 'light' ? 0xc9d2dc : 0x18212c)
    this.scene.fog = out ? this.fog : null
    // A change to the buildings that leaves their shape alone — a room or a storey given a name, a note, a plan
    // to trace over — builds nothing again but the names written over the rooms.
    let reshaped = false
    if (this.sig.fabric !== p.buildings) {
      this.sig.fabric = p.buildings
      const shape = shapeOf(p.buildings)
      if (shape !== this.sig.shape) {
        this.sig.shape = shape
        this.sig.fabricRev++
        reshaped = true
      }
      this.sig.names = p.buildings.map((b) => b.levels.map((l) => l.rooms.map((r) => r.name).join('\u0001')).join('\u0002')).join('\u0003')
    }
    if (this.sig.garden !== p.ground || this.sig.gardenOn !== this.sig.fabricRev) {
      // laid again when a building changes too: buildings stand on the garden and are cut out of it
      const had = this.sig.garden
      this.sig.garden = p.ground
      this.sig.gardenOn = this.sig.fabricRev
      if (p.ground?.length || this.garden.children.length) {
        disposeTree(this.garden)
        this.garden.clear()
        const built = buildGarden(p, () => this.openTurf())
        this.garden.add(built.group)
        this.gardenTops = built.tops
        this.roughGrass = built.rough
        if (had !== p.ground) this.sig.gardenRev++
      }
    }
    const laid = this.gardenTops.length > 0
    this.sky.visible = out
    // where a garden has been laid, the ground around it is part of the garden: cut away for whatever is sunk into it
    this.grass.visible = out && !laid
    this.garden.visible = out
    this.ground.visible = !out

    if (this.sig.roads !== p.roads || this.sig.roadsOn !== this.sig.gardenRev) {
      this.sig.roads = p.roads
      this.sig.roadsOn = this.sig.gardenRev
      this.buildRoads()
    }
    if (reshaped) this.buildFabric()
    // how much there is to take in: more when a building, a road or a garden goes further out
    const size = [this.sig.fabricRev, p.ground ? idOf(p.ground) : '', p.roads ? idOf(p.roads) : ''].join('|')
    if (size !== this.sig.sized) {
      this.sig.sized = size
      this.stretch(p)
    }
    // what the buildings are drawn in is set again only when it changes: setting it makes the graphics card start afresh with each of them
    const see = [this.sig.fabricRev, o.layers.xray, o.layers.structure, o.layers.ceilings, o.layers.roof, o.layers.allLevels, o.mode, o.buildingId, o.levelId].join('|')
    if (see !== this.sig.see) {
      this.sig.see = see
      this.applyFabricVisibility()
    }
    this.openGround()

    const hid = JSON.stringify([o.hidden, o.solo])
    // only what is drawn of each: a reading written down, a note or a serial number builds nothing again
    const points = tokenOf('points', p.points)
    const boards = tokenOf('boards', p.boards)
    const assets = tokenOf('assets', p.assets)
    const circuits = tokenOf('circuits', p.circuits)
    const shown = o.layers
    // how much of the buildings is on show: all of it, or the active one cut down to the storey being worked on
    const cut = o.mode === 'walk' || o.layers.allLevels ? 'whole' : `${o.buildingId}/${o.levelId}`
    // the overview names the rooms of the storey being worked on; walking round, which storey that is makes no difference to what is drawn
    const over = o.mode === '3d' ? `${o.buildingId}/${o.levelId}/${o.theme}/${o.layers.labels ? this.sig.names : ''}` : 'walk'
    const itemsSig = [points, boards, assets, tokenOf('observations', p.observations), circuits, hid, shown.points, shown.labels, shown.assets, shown.obs, shown.allLevels, o.mode, over, this.sig.fabricRev, this.sig.gardenRev].join('|')
    if (itemsSig !== this.sig.items) {
      this.sig.items = itemsSig
      this.buildItems()
    }
    const cablesSig = [
      tokenOf('cables', p.cables),
      p.tails ? idOf(p.tails) : '',
      p.switching ? idOf(p.switching) : '',
      points,
      boards,
      circuits,
      p.roads ? idOf(p.roads) : '',
      hid,
      o.layers.cables,
      o.highlightCables.join(','),
      cut,
      p.slackPct,
      this.sig.fabricRev,
      this.sig.gardenRev,
    ].join('|')
    if (cablesSig !== this.sig.cables) {
      this.sig.cables = cablesSig
      this.buildCables()
    }
    // the selection is marked on its own: picking something else leaves the items and the cables as they are
    const pickedSig = [JSON.stringify(o.selection), this.sig.itemsRev, this.sig.cablesRev, p.switching ? idOf(p.switching) : ''].join('|')
    if (pickedSig !== this.sig.picked) {
      this.sig.picked = pickedSig
      this.buildSelection()
    }
    const solidSig = [points, boards, assets, hid, shown.points, shown.assets, this.sig.fabricRev, this.sig.gardenRev].join('|')
    if (solidSig !== this.sig.solids) {
      this.sig.solids = solidSig
      this.barriers = [...this.segs, ...fencesOf(p), ...solidsOf(p, shown, (_level, circuit) => !this.circuitHidden(circuit))]
    }
    this.buildBeacon()
    this.applyWork()
    this.grid.visible = !out && !this.grid.userData.off
    for (const m of this.lid.children) if (m instanceof THREE.Group) m.visible = out
    for (const m of this.pale) m.emissiveIntensity = night ? 0.1 : 1

    if (modeChanged) {
      // a thumb left on the joystick when the walk ended must not carry on walking the next time
      this.joy = { x: 0, y: 0 }
      this.orbit.enabled = o.mode === '3d'
      this.dropAim()
      this.dropTape()
      if (o.mode === 'walk') this.enterWalk()
      else this.frameBuilding()
    } else if (!o.hold) this.follow(prev, o)
    if (!o.measuring) this.dropTape()
    this.dirty = true
  }

  /** The storey being walked round has been raised or lowered, by a change to its height or to one below it: whoever is on it goes with it. */
  private liftWith(p: Project) {
    const was = findLevel(this.p!, this.walkBuilding, this.walkLevel)?.l.elevation
    const now = findLevel(p, this.walkBuilding, this.walkLevel)?.l.elevation
    if (was === undefined || now === undefined || Math.abs(now - was) < 1e-6) return
    this.floorY += now - was
    this.pos.y += now - was
    if (this.tween) for (const q of [this.tween.from, this.tween.to]) q.y += now - was
  }

  private quiet = ''
  /** The next change to this storey comes of something done in the view itself: the view is to stay as it is. */
  stay(levelId: ID) {
    this.quiet = levelId
  }

  /** Another building or storey has been picked while the view was open: go to it. */
  private follow(prev: ViewOpts, o: ViewOpts) {
    const quiet = this.quiet === o.levelId
    this.quiet = ''
    if (quiet && prev.levelId !== o.levelId) return
    const other = prev.buildingId !== o.buildingId
    const storey = prev.levelId !== o.levelId
    if (o.mode === 'walk') {
      if ((other || storey) && (o.buildingId !== this.walkBuilding || o.levelId !== this.walkLevel)) this.setLevel(o.buildingId, o.levelId)
      return
    }
    if (other) return this.frameBuilding(true)
    if (o.layers.allLevels && !prev.layers.allLevels) return this.frameBuilding()
    if (!storey || o.layers.allLevels) return
    // the same view, of the floor above or below
    const b = this.p!.buildings.find((x) => x.id === o.buildingId)
    const at = (id: ID) => b?.levels.find((l) => l.id === id)?.elevation ?? 0
    const up = at(o.levelId) - at(prev.levelId)
    this.orbit.target.y += up
    this.camera.position.y += up
    this.orbit.update()
  }

  /** The ground is opened up over a cellar: under the building, for the stairs down to it, and all of it while the cellar is the storey being looked into. */
  private openGround() {
    const p = this.p!
    const o = this.opts!
    const whole = o.mode === 'walk' || o.layers.allLevels
    const laid = this.gardenTops.length > 0
    const sig = [this.sig.fabricRev, this.sig.gardenRev, laid, whole ? 'whole' : `${o.buildingId}/${o.levelId}`].join('|')
    if (sig === this.sig.holes) return
    this.sig.holes = sig
    const holes: Vec2[][] = []
    for (const b of p.buildings) {
      if (b.grounds) continue
      const down = b.levels.filter((l) => l.elevation < -0.3)
      if (!down.length) continue
      const into = !whole && b.id === o.buildingId && down.some((l) => l.id === o.levelId)
      const site = (r: Region) => r[0].map((q) => toSite(b, q))
      const below = merge(down.flatMap((l) => enclosedRooms(l).map((r) => (into ? insetPoly(r.poly, -0.15) : r.poly))))
      const house = merge(b.levels.filter((l) => l.elevation >= -0.3).flatMap((l) => levelFootprint(l).map((r) => r[0])))
      holes.push(...(into ? below : overlap(below, house)).map(site))
    }
    for (const [m, size] of [[this.ground, 800], [this.grass, 1200]] as const) {
      m.geometry.dispose()
      // with a hole in it the ground stays put, so it has to reach as far as anyone might go
      m.geometry = plain(holes.length ? 2400 : size, holes)
      m.userData.fixed = holes.length > 0
    }
    this.grid.userData.off = holes.length > 0
    disposeTree(this.lid)
    this.lid.clear()
    // the earth the hole is dug in, seen between the turf and the top of the cellar walls
    const earth = holes.flatMap((poly) => poly.map((a, i) => (([c, y0, y1]) => plate([new THREE.Vector3(a.x, y0, a.y), new THREE.Vector3(c.x, y0, c.y), new THREE.Vector3(c.x, y1, c.y), new THREE.Vector3(a.x, y1, a.y)], 0))([poly[(i + 1) % poly.length], -1, -0.03] as const)))
    const sides = mergedMesh(earth, new THREE.MeshLambertMaterial({ color: 0x7a6046, side: THREE.DoubleSide }), { t: 'ground' })
    if (sides) this.lid.add(sides)
    // a garden brings its own rough grass, which is laid round the hole
    if (laid && this.roughGrass) {
      const rough = this.roughGrass(holes)
      this.lid.add(rough)
      this.gardenRough = rough.children.filter((m) => m.userData.t === 'ground')
    } else this.gardenRough = []
  }

  private workSig = ''
  /** The lamps, fans and switches as they stand while the switches are being worked — and as they are drawn otherwise. */
  private applyWork() {
    const o = this.opts!
    const p = this.p!
    const w = o.work
    const sig = w ? [idOf(w.lit), idOf(w.spin), idOf(w.pressed), this.sig.itemsRev, this.sig.cablesRev, this.sig.fabricRev, this.sig.gardenRev, w.day].join('|') : `none|${this.sig.itemsRev}`
    if (sig === this.workSig) return
    this.workSig = sig
    for (const [id, mats] of this.lampMats) {
      const lit = !w || w.lit.has(id)
      for (const m of mats) {
        m.color.set(lit ? m.userData.color : 0x77756c)
        m.emissiveIntensity = lit ? m.userData.k * (w ? 1.5 : 1) : 0
      }
    }
    for (const [id, r] of this.rockers) r.rotation.x = w ? (w.pressed.has(id) ? 0.28 : -0.28) : 0
    this.turning = w ? [...this.hubs].filter(([id]) => w.spin.has(id)).map(([, h]) => h) : []
    if (!w) return this.lamps?.off()
    this.lamps ??= new LampLight(this.scene)
    const from: LampSource[] = []
    const byId = new Map(p.points.map((x) => [x.id, x]))
    for (const id of w.lit) {
      const at = this.lampAt.get(id)
      const pt = byId.get(id)
      const loc = pt && findLevel(p, pt.buildingId, pt.levelId)
      if (!at || !pt || !loc || !this.lampMats.has(id)) continue
      const wall = pointKind(pt.kind).mount === 'wall'
      const inside = wall ? { x: pt.x + Math.cos(pt.angle) * 0.3, y: pt.y + Math.sin(pt.angle) * 0.3 } : pt
      const room = enclosedRooms(loc.l).find((r) => pointInPoly(inside, r.poly))
      from.push({
        at,
        big: pt.kind === 'batten' || pt.kind === 'floodlight' || !!pointKind(pt.kind).tall,
        room: room && { id: room.id, poly: room.poly.map((q) => toSite(loc.b, q)), y0: loc.l.elevation - 0.04, y1: loc.l.elevation + (loc.l.attic ? 9 : loc.l.height + 0.06) },
        faces: !room && wall ? this.facing(pt).dir : undefined,
      })
    }
    this.lamps.set(from)
    this.lamps.dress()
  }

  /** The rough grass, as a texture of its own for the fixed ground a garden is cut into. */
  private openTurf(): THREE.Texture {
    const t = this.turf.clone()
    t.needsUpdate = true
    // the garden's shapes are drawn in metres: one tile of the pattern every TILE metres
    t.repeat.set(1 / TILE, 1 / TILE)
    return t
  }

  /** Roads and paths as strips on the ground, yards as the shape drawn. */
  private buildRoads() {
    disposeTree(this.roads)
    this.roads.clear()
    const p = this.p
    const list: Road[] = p?.roads ?? []
    if (!p || !list.length) return
    const raised = (p.ground ?? []).some((g) => !isLine(g) && (slopes(g) || g.level !== 0))
    const pieces = raised ? groundPieces(p).pieces : []
    const mats: Record<Road['kind'], THREE.MeshLambertMaterial> = {
      road: new THREE.MeshLambertMaterial({ color: 0x3d434c }),
      path: new THREE.MeshLambertMaterial({ color: 0xa9adb3 }),
      parking: new THREE.MeshLambertMaterial({ color: 0x4a5059 }),
    }
    const line = new THREE.MeshBasicMaterial({ color: 0xe9edf2 })
    const flat = (parts: THREE.BufferGeometry[], mat: THREE.Material, y: number) => {
      const m = mergedMesh(parts, mat, { t: 'ground' })
      if (!m) return
      m.rotation.x = -Math.PI / 2
      m.position.y = y
      this.roads.add(m)
    }
    /** A broken white line down the middle of a road. */
    const dashes = (r: Road, y: number) => {
      if (r.kind !== 'road' || r.width < 4) return
      const marks: THREE.BufferGeometry[] = []
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1]
        const b = r.pts[i]
        const L = Math.hypot(b.x - a.x, b.y - a.y)
        const n = Math.floor(L / 6)
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n
          const at = (m: number, side: number) => v(a.x + (b.x - a.x) * (t + m / L) - ((b.y - a.y) / L) * side, a.y + (b.y - a.y) * (t + m / L) + ((b.x - a.x) / L) * side)
          const mark = [at(-1, -0.06), at(1, -0.06), at(1, 0.06), at(-1, 0.06)]
          for (const d of (raised && drape([[mark]], pieces)) || [{ patch: [mark], height: () => 0 }]) marks.push(drapedShape(d.patch, d.height, y + 0.006))
        }
      }
      flat(marks, line, 0)
    }
    for (const r of list) {
      // over a bank, a terrace or a ramp the road goes up and down with the ground
      const draped = raised && r.pts.length >= (r.kind === 'parking' ? 3 : 2) ? drape(roadArea(r), pieces) : null
      if (draped) {
        const lift = r.kind === 'parking' ? 0.012 : r.kind === 'road' ? 0.016 : 0.02
        flat(draped.map((d) => drapedShape(d.patch, d.height, lift)), mats[r.kind], 0)
        dashes(r, lift)
        continue
      }
      // a shape in the plan's own axes: laid flat, its y becomes the scene's z
      if (r.kind === 'parking') {
        if (r.pts.length < 3) continue
        const sh = new THREE.Shape(r.pts.map((q) => new THREE.Vector2(q.x, -q.y)))
        flat([new THREE.ShapeGeometry(sh)], mats.parking, 0.012)
        continue
      }
      const y = r.kind === 'road' ? 0.016 : 0.02
      const parts: THREE.BufferGeometry[] = []
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1]
        const b = r.pts[i]
        const L = Math.hypot(b.x - a.x, b.y - a.y)
        if (L < 0.01) continue
        const g = new THREE.PlaneGeometry(L, r.width)
        g.rotateZ(Math.atan2(-(b.y - a.y), b.x - a.x))
        g.translate((a.x + b.x) / 2, -(a.y + b.y) / 2, 0)
        parts.push(g)
      }
      dashes(r, y)
      // round the corners off
      for (let i = 1; i < r.pts.length - 1; i++) {
        const c = new THREE.CircleGeometry(r.width / 2, 20)
        c.translate(r.pts[i].x, -r.pts[i].y, 0)
        parts.push(c)
      }
      flat(parts, mats[r.kind], y)
    }
  }

  private buildFabric() {
    const p = this.p!
    disposeTree(this.fabric)
    this.fabric.clear()
    this.occluders = []
    this.stairPicks = []
    this.floors = []
    this.wallMats = []
    this.ceilingMeshes = []
    this.joistMeshes = []
    this.levelGroups.clear()
    this.roofs.clear()
    this.segs = []
    // set back a hair, and more so where it is seen edge-on: the ends of the walls just behind the brickwork would otherwise show through it as broken lines
    const wallMat = new THREE.MeshLambertMaterial({ color: 0xe6eaf0, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 })
    const wallTop = new THREE.MeshLambertMaterial({ color: 0x3a4658, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x7cc7ff, transparent: true, opacity: 0.28, depthWrite: false })
    const doorMat = new THREE.MeshLambertMaterial({ color: 0x9a7a55 })
    // lit from above, the underside of a ceiling would be in shadow: it carries some light of its own so that it reads as white
    const ceilMat = new THREE.MeshLambertMaterial({ color: 0xf4f6f8, emissive: 0x8d9299, side: THREE.DoubleSide })
    // boards run across the joists: one material for each way
    const boardsAlongX = new THREE.MeshLambertMaterial({ map: plankTexture(false), side: THREE.DoubleSide })
    const boardsAlongY = new THREE.MeshLambertMaterial({ map: plankTexture(true), side: THREE.DoubleSide })
    const joistMat = new THREE.MeshLambertMaterial({ color: 0xb08a55 })
    this.ceilMat = ceilMat
    this.boardMats = [boardsAlongX, boardsAlongY]
    const slabMat = new THREE.MeshLambertMaterial({ color: 0xcfd5dc, side: THREE.DoubleSide })
    const stairMat = new THREE.MeshLambertMaterial({ color: 0xb9a688 })
    const railMat = new THREE.MeshLambertMaterial({ color: 0x8c7758 })
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x545b66, side: THREE.DoubleSide })
    const flatMat = new THREE.MeshLambertMaterial({ color: 0x6b727c, side: THREE.DoubleSide })
    const feltMat = new THREE.MeshLambertMaterial({ color: 0xc9bda6, emissive: 0x4d483f, side: THREE.DoubleSide })
    this.pale = [ceilMat, feltMat]
    const dormerMat = new THREE.MeshLambertMaterial({ color: 0xf1efe9, side: THREE.DoubleSide })
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x3d444c, side: THREE.DoubleSide })
    this.wallMats = [wallMat, wallTop, roofMat, flatMat, feltMat, dormerMat, frameMat]

    for (const b of p.buildings) {
      const bg = new THREE.Group()
      bg.position.set(b.origin.x, 0, b.origin.y)
      bg.rotation.y = (-b.rotation * Math.PI) / 180
      this.fabric.add(bg)
      // what the outside of the building is faced with
      const cladMat = new THREE.MeshLambertMaterial({ color: WALL_FINISH[b.finish ?? 'brick'].color, side: THREE.DoubleSide })
      this.wallMats.push(cladMat)
      for (const l of b.levels) {
        const lg = new THREE.Group()
        lg.position.y = l.elevation
        lg.userData = { buildingId: b.id, levelId: l.id }
        bg.add(lg)
        this.levelGroups.set(l.id, lg)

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
        for (const r of l.rooms) {
          if (r.poly.length < 3) continue
          const cut = subtract(cutOut(r.poly, floorWells), tiles)
          const geo = sheet(cut)
          if (!geo) continue
          const col = new THREE.Color(ROOM_TYPE[r.type]?.color ?? '#bbbbbb')
          const indoor = !r.open && r.source !== 'zone'
          const floor = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }))
          floor.position.y = r.source === 'zone' ? 0.016 : r.source === 'walls' ? 0.013 : r.open ? 0.005 : 0.01
          // the finish of a timber floor is lifted to show the boards and joists under it
          floor.userData = { t: 'floor', buildingId: b.id, levelId: l.id, roomId: r.id, lifts: indoor && timber }
          lg.add(floor)
          this.floors.push(floor)
          this.occluders.push(floor)
          if (!indoor) continue
          // in an attic the roof itself is what is overhead
          const cg = l.attic ? null : ceilWells.length ? sheet(cutOut(r.poly, ceilWells)) : geo.clone()
          if (cg) {
            const ceil = new THREE.Mesh(cg, ceilMat)
            // a hair under the top of the walls: level with it, the ceiling and the underside of whatever sits on the walls — a flat roof, the wall above — flicker through each other
            ceil.position.y = l.height - CEIL_DROP
            ceil.userData = { t: 'ceiling', levelId: l.id, buildingId: b.id }
            lg.add(ceil)
            this.ceilingMeshes.push(ceil)
          }
          if (timber) {
            const dir = roomJoists(l, r)
            const boards = new THREE.Mesh(geo.clone(), dir === 'y' ? boardsAlongX : boardsAlongY)
            boards.position.y = -BOARD
            boards.userData = { t: 'boards' }
            lg.add(boards)
            joists.push(...joistBoxes(cut, dir, -zone + PLASTER, -BOARD))
          } else if (under) {
            // a concrete floor over the storey below
            for (const reg of cut) {
              const slab = new THREE.Mesh(deck(reg, zone - PLASTER), slabMat)
              slab.position.y = -0.002
              slab.userData = { t: 'slab' }
              lg.add(slab)
            }
          }
          // ceiling joists where there is only the roof above
          if (!up && !l.attic) joists.push(...joistBoxes(cutOut(r.poly, []), ceilingJoists(l), l.height + PLASTER, l.height + 0.11))
        }
        const jm = mergedMesh(joists, joistMat, { t: 'joists' })
        if (jm) {
          lg.add(jm)
          this.joistMeshes.push(jm)
        }
        /** Everything of one kind on this storey as one piece. */
        const join = (list: THREE.BufferGeometry[], mat: THREE.Material, t: string, occlude = false) => {
          const mesh = mergedMesh(list, mat, { t })
          if (!mesh) return
          lg.add(mesh)
          if (occlude) this.occluders.push(mesh)
        }

        // round each stairwell: the cut edge of the floor, and a guard rail everywhere but where the stairs arrive
        if (under) {
          const depth = Math.max(0.05, l.elevation - (under.elevation + under.height))
          const lining: THREE.BufferGeometry[] = []
          const rails: THREE.BufferGeometry[] = []
          const box = (a: Vec2, c: Vec2, y0: number, y1: number, t: number) => {
            const len = dist(a, c)
            if (len < 0.02) return
            const g = new THREE.BoxGeometry(len, y1 - y0, t)
            g.applyMatrix4(
              new THREE.Matrix4().compose(
                new THREE.Vector3((a.x + c.x) / 2, (y0 + y1) / 2, (a.y + c.y) / 2),
                new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(c.y - a.y, c.x - a.x)),
                new THREE.Vector3(1, 1, 1),
              ),
            )
            rails.push(g)
          }
          ;(under.stairs ?? []).forEach((st, k) => {
            const well = floorWells[k]
            if (stairTo(b, under, st)?.id !== l.id) return
            const lay = stairLayout(st, stairCount(st, stairRise(b, under, st)))
            // nothing to fence off where the floor up here does not reach the stairs
            if (!well || !well.some((q) => onFloor(l, q, 0.05))) return
            for (let i = 0; i < well.length; i++) {
              const a = well[i]
              const c = well[(i + 1) % well.length]
              lining.push(plate([new THREE.Vector3(a.x, -depth, a.y), new THREE.Vector3(c.x, -depth, c.y), new THREE.Vector3(c.x, 0.012, c.y), new THREE.Vector3(a.x, 0.012, a.y)], 0))
              if (closestOnSeg(lay.head, a, c).d < 0.08) continue
              box(a, c, 0.86, 0.92, 0.05)
              box(a, c, 0.42, 0.45, 0.025)
              const n = Math.max(1, Math.round(dist(a, c) / 1.1))
              for (let j = 0; j <= n; j++) {
                const q = { x: a.x + ((c.x - a.x) * j) / n, y: a.y + ((c.y - a.y) * j) / n }
                box({ x: q.x - 0.02, y: q.y }, { x: q.x + 0.02, y: q.y }, 0, 0.88, 0.04)
              }
            }
          })
          join(lining, slabMat, 'lining')
          join(rails, railMat, 'rail')
        }

        // walls
        const walls = levelWalls(l)
        const indoors = enclosedRooms(l)
        const inside = (q: Vec2) => indoors.some((r) => inRegions(q, [[r.poly]]))
        // the band of wall between the ceiling below and this floor
        const band = under ? Math.min(0, under.elevation + under.height - l.elevation) : 0
        const geos: THREE.BufferGeometry[] = []
        const tops: THREE.BufferGeometry[] = []
        const glass: THREE.BufferGeometry[] = []
        const doors: THREE.BufferGeometry[] = []
        const clad: THREE.BufferGeometry[] = []
        const m = new THREE.Matrix4()
        const q = new THREE.Quaternion()
        const form = l.attic ? roofForm(b) : null
        // an attic over an extension has the wall of the house for one of its own
        const beside = sideAttic(l) && under ? levelAbove(b, under) : undefined
        const house = beside ? levelWalls(beside) : []
        for (const w of walls) {
          if (house.length) {
            const mid = v((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2)
            if (house.some((h) => closestOnSeg(mid, h.a, h.b).d < 0.1 && closestOnSeg(v((mid.x + w.a.x) / 2, (mid.y + w.a.y) / 2), h.a, h.b).d < 0.1)) continue
          }
          const L = dist(w.a, w.b)
          const ang = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x)
          q.setFromAxisAngle(UP, -ang)
          const ext = w.thickness / 2
          const ops = openingsOnWall(l, w)
          const nx = -Math.sin(ang)
          const ny = Math.cos(ang)
          // in an attic a wall stops at the underside of the slope, across its whole thickness
          const headOn = (s: number) => {
            const c = Math.max(0, Math.min(L, s))
            const x = w.a.x + Math.cos(ang) * c
            const y = w.a.y + Math.sin(ang) * c
            return Math.min(...[-1, 0, 1].map((k) => headUnder(form, l, { x: x + nx * ext * k * 0.98, y: y + ny * ext * k * 0.98 })))
          }
          const roofOver = form
            ? (s: number) => {
                const [h, p, n] = [headOn(s), headOn(s - 0.05), headOn(s + 0.05)]
                // where a lower roof starts at the end of a higher one there is a step up: the wall keeps under the lower of them
                return (Math.abs(p - n) > 0.4 ? Math.min(h, p, n) : h) - 0.02
              }
            : undefined
          const put = (list: THREE.BufferGeometry[], s0: number, s1: number, y0: number, y1: number, t: number, off = 0) => {
            if (s1 - s0 < 0.005 || y1 - y0 < 0.005) return
            if (roofOver && y1 > 0) {
              // cut into lengths at every change of slope, each with a top that follows the roof
              const top = (s: number) => Math.max(y0, Math.min(y1, roofOver(s)))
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
                m.compose(new THREE.Vector3(w.a.x + Math.cos(ang) * mid + nx * off, 0, w.a.y + Math.sin(ang) * mid + ny * off), q, new THREE.Vector3(1, 1, 1))
                g.applyMatrix4(m)
                list.push(g)
              }
              return
            }
            const g = new THREE.BoxGeometry(s1 - s0, y1 - y0, t)
            const mid = (s0 + s1) / 2
            m.compose(new THREE.Vector3(w.a.x + Math.cos(ang) * mid + nx * off, (y0 + y1) / 2, w.a.y + Math.sin(ang) * mid + ny * off), q, new THREE.Vector3(1, 1, 1))
            g.applyMatrix4(m)
            list.push(g)
          }
          // which face of an outside wall looks outwards, if it is one
          let face = 0
          // the outside of an attic's end walls is the gable, which goes on with the roof
          if (w.shared === 1 && indoors.length && !l.attic) {
            const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }
            const reach = ext + 0.12
            const a = inside({ x: mid.x + nx * reach, y: mid.y + ny * reach })
            const c = inside({ x: mid.x - nx * reach, y: mid.y - ny * reach })
            face = a === c ? 0 : a ? -1 : 1
          }
          /** Where the wall is open: along it, and up it. */
          const gaps: { s0: number; s1: number; y0: number; y1: number }[] = []
          let cur = -ext
          for (const { o, t } of ops) {
            // an opening may run on past the end of this stretch, into the next stretch of the same wall
            const e0 = t - o.width / 2
            const e1 = t + o.width / 2
            const s0 = Math.max(cur, e0)
            const s1 = Math.min(L + ext, e1)
            if (s1 <= s0) continue
            const y1 = Math.min(l.height, o.sill + o.height)
            gaps.push({ s0, s1, y0: o.sill, y1 })
            if (o.kind === 'window') put(glass, s0, s1, o.sill, y1, 0.03)
            if (o.kind === 'door') {
              // a post only where the doorway really ends: not at the join between two stretches of wall
              const top = Math.min(l.height, o.height)
              if (s0 === e0) put(doors, s0, s0 + 0.045, 0, top, w.thickness + 0.06)
              if (s1 === e1) put(doors, s1 - 0.045, s1, 0, top, w.thickness + 0.06)
            }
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
            g.translate(0, 0, -ext)
            geos.push(g.applyMatrix4(place))
          }
          put(tops, -ext, L + ext, l.height, l.height + 0.012, w.thickness + 0.002)
          if (!face) continue
          // the facing is a skin over that, lapping round the end of the wall so that corners close up, and over the storeys above and below.
          // Where the wall comes up against the side of another with a room behind it, it stops in the middle of that one
          const lap = 0.003
          const past = (s: number) => (inside({ x: w.a.x + Math.cos(ang) * s + nx * face * (ext + 0.014), y: w.a.y + Math.sin(ang) * s + ny * face * (ext + 0.014) }) ? 0 : ext + 0.014)
          for (const skin of wallFace({ s0: -past(-ext - 0.05), s1: L + past(L + ext + 0.05), y0: foot - lap, y1: l.height + lap }, holes)) {
            const g = new THREE.ShapeGeometry(skin).toNonIndexed()
            g.deleteAttribute('uv')
            g.translate(0, 0, face * (ext + 0.014))
            clad.push(g.applyMatrix4(place))
          }
          // its edges, a hair behind its face: round each opening, and along the top
          const edge = (s0: number, y0: number, s1: number, y1: number, deep = 0.012) => {
            const g = plate([[s0, y0, ext], [s1, y1, ext], [s1, y1, ext + deep], [s0, y0, ext + deep]].map(([x, y, z]) => new THREE.Vector3(x, y, z * face)), 0)
            clad.push(g.applyMatrix4(place))
          }
          edge(-ext, l.height, L + ext, l.height, 0.004)
          for (const g of gaps) {
            edge(g.s0, g.y0, g.s0, g.y1)
            edge(g.s1, g.y0, g.s1, g.y1)
            edge(g.s0, g.y1, g.s1, g.y1)
            if (g.y0 > 0.005) edge(g.s0, g.y0, g.s1, g.y0)
          }
        }
        join(geos, wallMat, 'wall', true)
        join(tops, wallTop, 'walltop')
        join(glass, glassMat, 'glass')
        join(doors, doorMat, 'door')
        join(clad, cladMat, 'wall')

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
            if (g) parts.push(g)
          }
          const mesh = mergedMesh(parts, stairMat, { t: 'stair', id: st.id, buildingId: b.id })
          if (!mesh) continue
          lg.add(mesh)
          this.occluders.push(mesh)
          this.stairPicks.push(mesh)
        }

        this.segs.push(...wallsOf(b, l))
      }

      // the roof, and a flat covering over any lower part with nothing built on top of it
      const form = roofForm(b)
      if (form) {
        const rg = new THREE.Group()
        rg.userData = { buildingId: b.id }
        bg.add(rg)
        this.roofs.set(b.id, rg)
        // each slope, with whatever is let into it left open, and no more of it than is on top
        const shown = form.faces.map((f, face) => (f.kind === 'slope' ? slopeShown(form, face) : []))
        const sheets = (list: { f: RoofFace; face: number }[], thick: number, drop = 0) =>
          list.flatMap(({ f, face }) => {
            const plane = planeOf(f)
            return plane ? covering(shown[face], (q) => plane.at(q) - drop, thick) : []
          })
        const all = form.faces.map((f, face) => ({ f, face })).filter((x) => x.f.kind === 'slope')
        const slopes = sheets(all, ROOF_THICK)
        const lofts = atticsOf(b)
        const loftOver = (over: ID) => lofts.find((x) => atticUnder(form, x) === over)
        const ends = form.faces.flatMap((f, face) => (f.kind === 'wall' ? gableEnd(form, face, loftOver(f.levelId)) : []))
        const add = (list: THREE.BufferGeometry[], mat: THREE.Material) => {
          const mesh = mergedMesh(list, mat, { t: 'roof', id: b.id })
          if (!mesh) return
          rg.add(mesh)
          this.occluders.push(mesh)
        }
        /** What is in the roof but is not the roof: no tap lands on it. */
        const line = (list: THREE.BufferGeometry[], mat: THREE.Material, t: string) => {
          const mesh = mergedMesh(list, mat, { t })
          if (mesh) rg.add(mesh)
        }
        add(slopes, roofMat)
        add(ends, cladMat)
        for (const h of form.holes) {
          const part = roofWindowParts(h)
          add(part.tiles, roofMat)
          add(part.flat, flatMat)
          add(part.render, dormerMat)
          add(part.frame, frameMat)
          line(part.glass, glassMat, 'glass')
          line(part.felt, feltMat, 'rafters')
        }
        for (const attic of lofts) {
          // the inside of the roof: felt between the rafters, light enough to see by
          const over = atticUnder(form, attic)
          line(sheets(all.filter((x) => x.f.levelId === over), 0, 0.004), feltMat, 'rafters')
          line(rafters(form, over, attic.elevation - 0.05, shown), joistMat, 'rafters')
        }
        for (const f of form.flats) {
          const mesh = new THREE.Mesh(deck(f.region, FLAT_THICK), flatMat)
          mesh.position.y = f.h + FLAT_THICK
          mesh.userData = { t: 'roof', id: b.id }
          rg.add(mesh)
          this.occluders.push(mesh)
        }
      }
    }
  }

  private applyFabricVisibility() {
    const p = this.p!
    const o = this.opts!
    const xray = o.layers.xray
    for (const m of this.wallMats) {
      const mat = m as THREE.MeshLambertMaterial
      if (mat.transparent !== xray) mat.needsUpdate = true
      mat.transparent = xray
      mat.opacity = xray ? 0.16 : 1
      mat.depthWrite = !xray
    }
    const seenFrom = (m: THREE.Material, side: THREE.Side) => {
      if (m.side === side) return
      m.side = side
      m.needsUpdate = true
    }
    // With the structure on show a ceiling is looked down on from the floor above and seen
    // through from the room below, and the boards the other way about.
    const structure = o.layers.structure
    const showCeil = o.mode === 'walk' && !xray && o.layers.ceilings && !structure
    if (this.ceilMat) seenFrom(this.ceilMat, structure ? THREE.BackSide : THREE.DoubleSide)
    for (const m of this.boardMats) seenFrom(m, structure ? THREE.FrontSide : THREE.DoubleSide)
    for (const c of this.ceilingMeshes) {
      // in the cut-away view the ceiling of the storey being looked into stays off
      const own = o.mode === '3d' && !o.layers.allLevels && c.userData.levelId === o.levelId
      c.visible = structure ? !own && !xray : showCeil
    }
    for (const j of this.joistMeshes) j.visible = structure || (o.mode === 'walk' && !showCeil)
    for (const f of this.floors) f.visible = !(structure && f.userData.lifts)
    // In the orbit view, cut the active building down to the current level.
    const active = p.buildings.find((b) => b.id === o.buildingId)
    const cur = active?.levels.find((l) => l.id === o.levelId)
    const whole = o.mode === 'walk' || o.layers.allLevels
    for (const b of p.buildings) {
      for (const l of b.levels) {
        const g = this.levelGroups.get(l.id)
        if (!g) continue
        if (whole) g.visible = true
        else if (b.id === o.buildingId && cur) g.visible = l.elevation <= cur.elevation + 0.01
        else g.visible = l.id === b.levels[0].id
      }
      // a roof would hide the storey being worked on, so it only goes on when the whole building is on show
      const roof = this.roofs.get(b.id)
      if (roof) roof.visible = whole && o.layers.roof
    }
  }

  private levelVisible(levelId: ID): boolean {
    return this.levelGroups.get(levelId)?.visible ?? true
  }

  /** Height above which the orbit view is cut away for a building. */
  private cutHeight(buildingId: ID): number {
    const o = this.opts!
    if (o.mode === 'walk' || o.layers.allLevels) return Infinity
    const b = this.p!.buildings.find((x) => x.id === buildingId)
    if (!b) return Infinity
    const top = (b.id === o.buildingId ? b.levels.find((l) => l.id === o.levelId) : undefined) ?? b.levels[0]
    return top ? top.elevation + top.height + 0.4 : Infinity
  }

  private circuitHidden(id?: ID): boolean {
    const o = this.opts!
    if (!id) return false
    return o.solo ? o.solo !== id : !!o.hidden[id]
  }

  private facing(it: Placed): { dir: THREE.Vector3; rotY: number; half: number } {
    const p = this.p!
    const loc = findLevel(p, it.buildingId, it.levelId)
    const rot = ((loc?.b.rotation ?? 0) * Math.PI) / 180
    const a = it.angle + rot
    let half = 0.11
    if (loc) {
      const nw = nearestWall(levelWalls(loc.l), v(it.x, it.y), 0.2)
      half = nw ? nw.wall.thickness / 2 : 0
    }
    return { dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), rotY: Math.PI / 2 - a, half }
  }

  private buildItems() {
    const p = this.p!
    const o = this.opts!
    disposeTree(this.items)
    this.items.clear()
    this.labels = this.labels.filter((l) => l.s.parent === this.tape?.group)
    this.labelsOwed = true
    this.pickables = []
    this.ringAt.clear()
    this.sig.itemsRev++
    const white = new THREE.MeshLambertMaterial({ color: 0xfafafa })
    const dark = new THREE.MeshLambertMaterial({ color: 0x3b4350 })
    const pickMat = new THREE.MeshBasicMaterial({ visible: false })
    const colorOf = (id?: ID) => new THREE.Color(p.circuits.find((c) => c.id === id)?.color ?? '#9aa7b8')

    this.lampMats.clear()
    this.lampAt.clear()
    this.hubs.clear()
    this.rockers.clear()
    /** What a lamp is drawn in: lit as a matter of course, or as its switch has it while the switches are being worked. */
    const glow = (id: ID, k = 0.9, color = 0xfff2c0, emissive = 0xffd76a) => {
      const m = new THREE.MeshLambertMaterial({ color, emissive, emissiveIntensity: k })
      m.userData = { k, color }
      const had = this.lampMats.get(id)
      if (had) had.push(m)
      else this.lampMats.set(id, [m])
      return m
    }
    /** Something to tap. `body` is its own shape, for whatever is too big or too long to be found by its middle alone. */
    const addPick = (pos: THREE.Vector3, r: number, data: object, how: Omit<Handle, 'r' | 'half'> = {}, body?: { w: number; h: number; d: number; turn: number }) => {
      const pk = new THREE.Mesh(body ? new THREE.BoxGeometry(Math.max(body.w, 0.3), Math.max(body.h, 0.3), Math.max(body.d, 0.3)) : new THREE.SphereGeometry(r, 8, 6), pickMat)
      pk.position.copy(pos)
      if (body) pk.rotation.y = body.turn
      pk.userData = data
      this.handles.set(pk, { ...how, r, half: body && new THREE.Vector3(body.w / 2, body.h / 2, body.d / 2) })
      this.items.add(pk)
      this.pickables.push(pk)
    }
    // looking down into one storey, what is on the storeys under it is not named: it would seem to be on this one
    const named = (it: Placed) => o.mode === 'walk' || o.layers.allLevels || it.buildingId !== o.buildingId || it.levelId === o.levelId
    // where the ring goes when this one is picked: drawn by buildSelection
    const ring = (t: 'point' | 'board' | 'asset', id: ID, pos: THREE.Vector3, r: number) => this.ringAt.set(`${t}:${id}`, { at: pos.clone(), r })

    if (o.layers.points)
      for (const pt of p.points) {
        if (!this.levelVisible(pt.levelId) || this.circuitHidden(pt.circuitId)) continue
        const k = pointKind(pt.kind)
        const w = worldPos(p, pt)
        const col = colorOf(pt.circuitId)
        const cmat = new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.35 })
        const g = new THREE.Group()
        let center = new THREE.Vector3(w.x, w.y, w.z)
        let body: { w: number; h: number; d: number; turn: number } | undefined
        let front: THREE.Vector3 | undefined
        if (k.mount === 'wall') {
          const f = this.facing(pt)
          let pw = 0.086
          let ph = 0.086
          let pd = 0.012
          if (pt.kind === 'socket2' || pt.kind === 'cooker-switch') pw = 0.146
          if (['shower', 'ev', 'boiler', 'inverter', 'battery', 'heater', 'towel-rail', 'immersion', 'hob'].includes(pt.kind)) {
            pw = pt.kind === 'heater' ? 0.7 : pt.kind === 'towel-rail' ? 0.5 : 0.24
            ph = pt.kind === 'battery' ? 0.7 : pt.kind === 'towel-rail' ? 0.8 : 0.36
            pd = 0.1
          }
          if (k.group === 'Lighting') {
            pw = 0.14
            ph = 0.14
            pd = 0.1
          }
          g.position.set(w.x + f.dir.x * (f.half + pd / 2 + 0.002), w.y, w.z + f.dir.z * (f.half + pd / 2 + 0.002))
          g.rotation.y = f.rotY
          const back = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.03, ph + 0.03, pd * 0.5), cmat)
          back.position.z = -pd * 0.25
          const plate = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), k.group === 'Lighting' && !k.control ? glow(pt.id, 0.7) : white)
          g.add(back, plate)
          if (pt.kind.startsWith('socket')) {
            const n = pt.kind === 'socket2' ? 2 : 1
            for (let i = 0; i < n; i++) {
              const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.004), dark)
              s.position.set(n === 2 ? (i ? 0.036 : -0.036) : 0, -0.004, pd / 2)
              g.add(s)
            }
          } else if (k.control) {
            const r = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.006), new THREE.MeshLambertMaterial({ color: 0xdcdfe4 }))
            r.position.z = pd / 2
            this.rockers.set(pt.id, r)
            g.add(r)
          }
          center = g.position.clone()
          front = f.dir
          if (Math.max(pw, ph) > 0.3) body = { w: pw, h: ph, d: pd, turn: f.rotY }
          this.lampAt.set(pt.id, center.clone().addScaledVector(f.dir, 0.22))
        } else if (k.mount === 'ceiling') {
          this.lampAt.set(pt.id, new THREE.Vector3(w.x, w.y - (pt.kind === 'light' ? 0.4 : isCeilingFan(pt.kind) ? 0.5 : 0.22), w.z))
          g.position.set(w.x, w.y, w.z)
          if (pt.kind === 'light') {
            const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 6), dark)
            cord.position.y = -0.15
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), glow(pt.id))
            bulb.position.y = -0.34
            const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14), cmat)
            rose.position.y = -0.015
            g.add(cord, bulb, rose)
            center = new THREE.Vector3(w.x, w.y - 0.2, w.z)
          } else if (isCeilingFan(pt.kind)) {
            // a drop rod from the ceiling, the motor, five blades to size, and the lamp under it where it has one.
            // Under a sloping roof the rod is as long as it needs to be: the fan hangs at the height it is set to.
            const drop = 0.28
            const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.05, 18), cmat)
            canopy.position.y = -0.025
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, drop, 8), dark)
            rod.position.y = -drop / 2
            const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.13, 22), white)
            motor.position.y = -drop - 0.03
            g.add(canopy, rod, motor)
            const wood = new THREE.MeshLambertMaterial({ color: 0x8a6a48 })
            const blade = new THREE.BoxGeometry(FAN_SWEEP - 0.13, 0.008, 0.13)
            const hub = new THREE.Group()
            hub.position.y = -drop - 0.03
            this.hubs.set(pt.id, hub)
            g.add(hub)
            for (let i = 0; i < 5; i++) {
              const arm = new THREE.Group()
              const b = new THREE.Mesh(blade, wood)
              b.position.x = 0.13 + (FAN_SWEEP - 0.13) / 2
              b.rotation.x = 0.2
              arm.add(b)
              arm.rotation.y = (i * 2 * Math.PI) / 5
              hub.add(arm)
            }
            if (pt.kind === 'ceiling-fan-light') {
              const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), glow(pt.id))
              bowl.position.y = -drop - 0.09
              g.add(bowl)
            }
            center = new THREE.Vector3(w.x, w.y - drop, w.z)
          } else if (pt.kind === 'batten') {
            const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.08), glow(pt.id, 0.8, 0xffffff, 0xfff4d6))
            b.position.y = -0.03
            const base = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.012, 0.11), cmat)
            base.position.y = -0.006
            g.add(b, base)
            body = { w: 1.24, h: 0.1, d: 0.11, turn: 0 }
          } else {
            const lit = k.group === 'Lighting'
            const r = lit ? 0.05 : 0.065
            const body = new THREE.Mesh(
              new THREE.CylinderGeometry(r, r, lit ? 0.012 : 0.04, 18),
              lit ? glow(pt.id) : white,
            )
            body.position.y = lit ? -0.008 : -0.022
            const base = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.016, r + 0.016, 0.006, 18), cmat)
            base.position.y = -0.003
            g.add(body, base)
          }
        } else if (k.tall) {
          // a column, post or pedestal standing on the ground in its own right
          const base = w.y - pt.h
          g.position.set(w.x, base, w.z)
          outdoorShape(g, pt.kind, k.tall, cmat, glow(pt.id))
          this.lampAt.set(pt.id, new THREE.Vector3(w.x, base + k.tall * (k.tall > 1.5 ? 0.96 : 0.86), w.z))
          center = new THREE.Vector3(w.x, base + Math.min(1.2, k.tall * 0.6), w.z)
        } else {
          g.position.set(w.x, w.y, w.z)
          const bx = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.3), cmat)
          bx.position.y = 0.15
          g.add(bx)
          center = new THREE.Vector3(w.x, w.y + 0.15, w.z)
        }
        this.items.add(g)
        // a lamp post can be tapped anywhere up its length
        if (k.tall) addPick(new THREE.Vector3(w.x, w.y - pt.h + k.tall / 2, w.z), 0.35, { t: 'point', id: pt.id }, {}, { w: 0.3, h: k.tall + 0.1, d: 0.3, turn: 0 })
        else addPick(center, k.mount === 'ceiling' ? 0.2 : 0.17, { t: 'point', id: pt.id }, { small: !body, mid: true, front }, body)
        if (k.tall && o.layers.labels && o.mode === '3d' && pt.label) {
          const lab = labelSprite(pt.label, { bg: 'rgba(15,20,28,.85)', size: 0.2 })
          lab.position.set(w.x, w.y - pt.h + k.tall + 0.5, w.z)
          this.addLabel(this.items, lab, 5)
        }
        ring('point', pt.id, center, k.tall ? 0.6 : 0.24)
      }

    for (const b of p.boards) {
      if (!this.levelVisible(b.levelId)) continue
      const w = worldPos(p, b)
      if (b.kind === 'feeder-pillar') {
        // a cabinet standing on a plinth out of doors
        const base = w.y - b.h
        const g = new THREE.Group()
        g.position.set(w.x, base, w.z)
        const loc = findLevel(p, b.buildingId, b.levelId)
        g.rotation.y = -(((loc?.b.rotation ?? 0) * Math.PI) / 180) - b.angle
        const shell = new THREE.MeshLambertMaterial({ color: 0x5d6b5f })
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.45), new THREE.MeshLambertMaterial({ color: 0x8b8f94 }))
        plinth.position.y = 0.06
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.05, 0.35), shell)
        body.position.y = 0.12 + 0.525
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.95, 0.01), new THREE.MeshLambertMaterial({ color: 0x2a322c }))
        seam.position.set(0, 0.12 + 0.525, 0.178)
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.008), new THREE.MeshLambertMaterial({ color: 0xf2c300, emissive: 0x6b5600 }))
        sign.position.set(-0.2, 0.9, 0.18)
        g.add(plinth, body, seam, sign)
        this.items.add(g)
        const mid = new THREE.Vector3(w.x, base + 0.65, w.z)
        if (o.layers.labels) {
          const lab = labelSprite(b.name, { bg: 'rgba(15,20,28,.85)', size: o.mode === '3d' ? 0.2 : 0.13 })
          lab.position.set(w.x, base + 1.45, w.z)
          this.addLabel(this.items, lab, 1)
        }
        addPick(mid, 0.6, { t: 'board', id: b.id }, {}, { w: 0.9, h: 1.2, d: 0.45, turn: g.rotation.y })
        ring('board', b.id, mid, 0.8)
        continue
      }
      const f = this.facing(b)
      const bw = Math.min(0.9, 0.16 + b.ways * 0.019)
      const g = new THREE.Group()
      g.position.set(w.x + f.dir.x * (f.half + 0.055), w.y, w.z + f.dir.z * (f.half + 0.055))
      g.rotation.y = f.rotY
      const body = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.26, 0.11), new THREE.MeshLambertMaterial({ color: 0xf1f3f5 }))
      const door = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.05, 0.12, 0.012), new THREE.MeshLambertMaterial({ color: 0x57657a, transparent: true, opacity: 0.85 }))
      door.position.z = 0.058
      g.add(body, door)
      this.items.add(g)
      if (o.layers.labels && named(b)) {
        const lab = labelSprite(b.name, { bg: 'rgba(15,20,28,.85)', size: 0.13 })
        lab.position.set(g.position.x, w.y + 0.26, g.position.z)
        this.addLabel(this.items, lab, 1)
      }
      addPick(g.position, 0.26, { t: 'board', id: b.id }, { mid: true, front: f.dir }, { w: bw, h: 0.26, d: 0.11, turn: f.rotY })
      ring('board', b.id, g.position, 0.36)
    }

    if (o.layers.assets)
      for (const a of p.assets) {
        // the record of a column or a board is drawn as that column or board
        if (isLinked(a) || !this.levelVisible(a.levelId)) continue
        const w = worldPos(p, a)
        const loc = findLevel(p, a.buildingId, a.levelId)
        const cat = ASSET_CATEGORY[a.category]
        const col = new THREE.Color(cat.color)
        const m = new THREE.Mesh(new THREE.BoxGeometry(a.w, a.ht, a.d), new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.12 }))
        m.position.set(w.x, w.y + a.ht / 2, w.z)
        m.rotation.y = -(((loc?.b.rotation ?? 0) * Math.PI) / 180) - a.angle
        this.items.add(m)
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x0b0f14, transparent: true, opacity: 0.5 }))
        edges.position.copy(m.position)
        edges.rotation.copy(m.rotation)
        this.items.add(edges)
        // walking round, an asset is named only while it is the one picked: buildSelection sees to that
        if (o.layers.labels && o.mode === '3d' && named(a)) {
          const lab = labelSprite(a.name, { bg: 'rgba(15,20,28,.85)', size: 0.13 })
          lab.position.set(w.x, w.y + a.ht + 0.16, w.z)
          this.addLabel(this.items, lab, 4)
        }
        // by its own shape: a ball round a long low thing would take in half the wall behind it
        addPick(m.position, Math.max(0.22, Math.max(a.w, a.ht, a.d) * 0.6), { t: 'asset', id: a.id }, {}, { w: a.w, h: a.ht, d: a.d, turn: m.rotation.y })
        ring('asset', a.id, m.position, Math.max(0.3, Math.max(a.w, a.ht, a.d) * 0.75))
      }

    if (o.layers.obs)
      for (const ob of p.observations) {
        if (ob.resolved || !ob.buildingId || !ob.levelId || ob.x === undefined || ob.y === undefined) continue
        if (!this.levelVisible(ob.levelId)) continue
        const w = worldPos(p, { buildingId: ob.buildingId, levelId: ob.levelId, x: ob.x, y: ob.y, h: ob.h ?? 1.2, angle: 0 })
        const s = obsSprite(ob.code)
        s.position.set(w.x, w.y + 0.25, w.z)
        this.addLabel(this.items, s, 2)
        addPick(s.position, 0.2, { t: 'obs', id: ob.id })
      }

    // Room names in the overview
    if (o.layers.labels && o.mode === '3d')
      for (const b of p.buildings)
        for (const l of b.levels) {
          if (!this.levelVisible(l.id)) continue
          const active = b.id === o.buildingId && l.id === o.levelId
          if (!active && !(b.id !== o.buildingId)) continue
          for (const r of l.rooms) {
            // with the whole building on show the rooms are shut away behind its walls
            if (o.layers.allLevels && !r.open && r.source !== 'zone') continue
            const c = toSite(b, centroid(r.poly))
            const lab = labelSprite(r.name, { color: o.theme === 'light' ? '#17202c' : '#ffffff', size: 0.24 })
            ;(lab.material as THREE.SpriteMaterial).opacity = 0.9
            lab.position.set(c.x, l.elevation + 0.3, c.y)
            this.addLabel(this.items, lab, 3)
          }
        }
  }

  private buildCables() {
    const p = this.p!
    const o = this.opts!
    disposeTree(this.cables)
    this.cables.clear()
    this.cablePicks = []
    this.sig.cablesRev++
    if (!o.layers.cables) return
    const byCircuit = new Map<ID, THREE.BufferGeometry[]>()
    const hot: THREE.BufferGeometry[] = []
    const pickMat = new THREE.MeshBasicMaterial({ visible: false })
    const hl = new Set(o.highlightCables)
    const circuits = new Map(p.circuits.map((circuit, ci) => [circuit.id, { circuit, ci }]))
    for (const c of p.cables) {
      const of = circuits.get(c.circuitId)
      if (!of || this.circuitHidden(of.circuit.id)) continue
      const path = this.cableRun(c, of.circuit, of.ci)
      if (!path) continue
      const picks: THREE.BufferGeometry[] = []
      // a 3-core & earth is drawn stouter than a twin & earth
      const fat = cableMakeup(p, c).cores > 2
      const runs = byCircuit.get(of.circuit.id) ?? []
      byCircuit.set(of.circuit.id, runs)
      for (let i = 1; i < path.length; i++) {
        const p0 = path[i - 1]
        const p1 = path[i]
        if (!p0 || !p1) continue
        const g = tube(p0, p1, fat ? 0.024 : 0.016)
        if (g) runs.push(g)
        const pg = tube(p0, p1, 0.07)
        if (pg) picks.push(pg)
        if (hl.has(c.id)) {
          const hg = tube(p0, p1, 0.045)
          if (hg) hot.push(hg)
        }
      }
      const pm = mergedMesh(picks, pickMat, { t: 'cable', id: c.id })
      if (!pm) continue
      this.cables.add(pm)
      this.cablePicks.push(pm)
    }
    // Cables left as loose ends: drawn as far as they go, with a bead on the end still to be picked up.
    const loose: THREE.BufferGeometry[] = []
    for (const t of p.tails ?? []) {
      const path = this.tailRun(t)
      if (!path) continue
      let last: Vec3 | undefined
      for (let i = 1; i < path.length; i++) {
        const p0 = path[i - 1]
        const p1 = path[i]
        if (!p0 || !p1) continue
        const g = tube(p0, p1, 0.016)
        if (g) loose.push(g)
        last = p1
      }
      if (last) {
        const bead = new THREE.SphereGeometry(0.05, 10, 8)
        bead.translate(last.x, last.y, last.z)
        loose.push(bead)
      }
    }
    for (const [id, list] of byCircuit) this.strand(this.cables, list, circuits.get(id)?.circuit.color ?? '#ffffff', 0.3)
    this.strand(this.cables, loose, 0xf5a524, 0.45)
    this.strand(this.cables, hot, 0xff3b4e, 0.75)
  }

  /** A cable's run as it is drawn: a hair to one side of its neighbours, and stopped at the cut where it climbs into a storey that is not on show. Nothing when none of it is. */
  private cableRun(c: Cable, circuit: Circuit, ci: number): (Vec3 | undefined)[] | null {
    const p = this.p!
    const a = c.a.t === 'b' ? p.boards.find((x) => x.id === c.a.id) : p.points.find((x) => x.id === c.a.id)
    const b = c.b.t === 'b' ? p.boards.find((x) => x.id === c.b.id) : p.points.find((x) => x.id === c.b.id)
    if (!a || !b) return null
    if (!this.levelVisible(a.levelId) && !this.levelVisible(b.levelId)) return null
    const off = ((ci % 7) - 3) * 0.012
    // In the cut-away view a run that climbs into a hidden storey stops at the cut.
    const cut = Math.max(this.cutHeight(a.buildingId), this.cutHeight(b.buildingId))
    return clipPath(
      cablePath(p, c, circuit, 0.07).map((pt, i, arr) => (i === 0 || i === arr.length - 1 ? pt : { x: pt.x + off, y: pt.y + off * 0.5, z: pt.z + off })),
      cut,
    )
  }

  /** A loose end's run as it is drawn, or nothing when where it starts is not on show. */
  private tailRun(t: CableTail): (Vec3 | undefined)[] | null {
    const p = this.p!
    const from = t.from.t === 'b' ? p.boards.find((x) => x.id === t.from.id) : p.points.find((x) => x.id === t.from.id)
    if (!from || !this.levelVisible(from.levelId)) return null
    return clipPath(tailPath(p, t), this.cutHeight(from.buildingId))
  }

  /** Lengths of cable as one piece: solid, and again faintly through walls and ceilings so that runs can be traced. */
  private strand(into: THREE.Group, list: THREE.BufferGeometry[], color: THREE.ColorRepresentation, ghost: number) {
    const col = new THREE.Color(color)
    const solid = mergedMesh(list, new THREE.MeshLambertMaterial({ color: col, emissive: col, emissiveIntensity: 0.55 }))
    if (!solid) return
    into.add(solid)
    const through = new THREE.Mesh(solid.geometry, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: ghost, depthTest: false, depthWrite: false }))
    through.renderOrder = 10
    into.add(through)
  }

  /**
   * Mark what is selected: a ring round the item and round the lights and
   * switches that go with it, the name of an asset, a run of cable drawn stout.
   * Nothing else is built again for a change of selection.
   */
  private buildSelection() {
    const p = this.p!
    const o = this.opts!
    disposeTree(this.picked)
    this.picked.clear()
    const sel = o.selection
    if (!sel) return
    const ring = (key: string, color: number, r?: number) => {
      const at = this.ringAt.get(key)
      if (!at) return
      const m = new THREE.Mesh(new THREE.SphereGeometry(r ?? at.r, 16, 12), new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.8, depthTest: false }))
      m.position.copy(at.at)
      m.renderOrder = 15
      this.picked.add(m)
    }
    if (sel.t === 'point' || sel.t === 'board' || sel.t === 'asset') ring(`${sel.t}:${sel.id}`, 0x4cc2ff)
    if (sel.t === 'point') {
      // the lights a selected switch works, and the switches that work a selected light
      const own = groupOfLight(p, sel.id) ?? groupOfFan(p, sel.id)
      const linked = new Set<ID>()
      for (const g of [...groupsOfSwitch(p, sel.id), ...(own ? [own] : [])]) for (const id of [...worked(g), ...g.switches]) if (id !== sel.id) linked.add(id)
      for (const id of linked) ring(`point:${id}`, 0xffc83d, 0.2)
    }
    if (sel.t === 'asset' && o.mode !== '3d' && o.layers.labels && this.ringAt.has(`asset:${sel.id}`)) {
      const a = p.assets.find((x) => x.id === sel.id)
      if (a) {
        const w = worldPos(p, a)
        const lab = labelSprite(a.name, { bg: 'rgba(15,20,28,.85)', size: 0.13 })
        lab.position.set(w.x, w.y + a.ht + 0.16, w.z)
        this.picked.add(lab)
      }
    }
    if (!o.layers.cables) return
    let run: (Vec3 | undefined)[] | null = null
    if (sel.t === 'cable') {
      const c = p.cables.find((x) => x.id === sel.id)
      const ci = c ? p.circuits.findIndex((x) => x.id === c.circuitId) : -1
      if (c && ci >= 0 && !this.circuitHidden(c.circuitId)) run = this.cableRun(c, p.circuits[ci], ci)
    } else if (sel.t === 'tail') {
      const t = (p.tails ?? []).find((x) => x.id === sel.id)
      if (t) run = this.tailRun(t)
    }
    if (!run) return
    const stout: THREE.BufferGeometry[] = []
    for (let i = 1; i < run.length; i++) {
      const p0 = run[i - 1]
      const p1 = run[i]
      if (!p0 || !p1) continue
      const g = tube(p0, p1, 0.04)
      if (g) stout.push(g)
    }
    this.strand(this.picked, stout, 0xffffff, 0.6)
  }

  // ───────────────────────── Targets and teleporting ─────────────────────────

  private targetWorld(t: Target) {
    const at = placeOf(this.p!, t)
    return at && { ...at, pos: new THREE.Vector3(at.pos.x, at.pos.y, at.pos.z) }
  }

  private buildBeacon() {
    const t = this.opts?.target
    const tw = t ? this.targetWorld(t) : null
    this.targetPos = tw?.pos ?? null
    // the same mark in the same place is left as it is
    const sig = t && tw ? `${t.t}:${t.id}@${tw.pos.x.toFixed(3)},${tw.pos.y.toFixed(3)},${tw.pos.z.toFixed(3)}` : ''
    if (sig === this.beaconSig) return
    this.beaconSig = sig
    if (this.beacon) {
      disposeTree(this.beacon)
      this.marks.remove(this.beacon)
      this.beacon = null
    }
    if (!t || !tw || WIDE.has(t.t)) return
    const g = new THREE.Group()
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 60, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb224, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false, side: THREE.DoubleSide }),
    )
    beam.position.set(tw.pos.x, tw.pos.y + 30, tw.pos.z)
    beam.renderOrder = 12
    const halo = haloAt(tw.pos)
    halo.name = 'halo'
    g.add(beam, halo)
    this.beacon = g
    this.marks.add(g)
    this.throbTill = performance.now() + 5000
  }

  /** Got to what was being looked for: light it up for a moment, and say so. */
  private arrive(t: Target, at: THREE.Vector3) {
    this.dropFound()
    // the whole room is what was looked for, not a place in the middle of it
    if (!WIDE.has(t.t)) {
      const mesh = haloAt(at)
      this.marks.add(mesh)
      this.found = { mesh, till: performance.now() + 3500 }
    }
    this.ev.onArrive?.(t)
  }
  /** Whether whoever is walking has got to it. */
  private isAt(t: Target, at: THREE.Vector3): boolean {
    // a cable or a circuit is somewhere to follow rather than somewhere to get to
    if (t.t === 'cable' || t.t === 'circuit') return false
    if (WIDE.has(t.t)) {
      const loc = this.p && findLevel(this.p, this.walkBuilding, this.walkLevel)
      const r = loc && roomAt(loc.b, loc.l, this.pos)
      return !!r && t.id === (t.t === 'room' ? r.id : t.t === 'level' ? loc.l.id : loc.b.id)
    }
    return Math.hypot(at.x - this.pos.x, at.z - this.pos.z) < 2.3 && Math.abs(at.y - this.pos.y) < 2.8
  }
  private dropFound() {
    if (!this.found) return
    this.marks.remove(this.found.mesh)
    disposeTree(this.found.mesh)
    this.found = null
    this.dirty = true
  }

  /** Move the camera to look at the current target. */
  teleport(t: Target) {
    const p = this.p
    const o = this.opts
    if (!p || !o) return
    const tw = this.targetWorld(t)
    if (!tw) return
    if (o.mode === '3d') {
      const d = this.camera.position.clone().sub(this.orbit.target)
      const want = t.t === 'building' ? 26 : t.t === 'room' ? 9 : 6
      d.setLength(Math.min(Math.max(d.length(), 3), want))
      if (d.y < want * 0.45) d.y = want * 0.6
      this.orbit.target.copy(tw.pos)
      this.camera.position.copy(tw.pos.clone().add(d))
      this.orbit.update()
      this.dirty = true
      return
    }
    const loc = tw.buildingId && tw.levelId ? findLevel(p, tw.buildingId, tw.levelId) : undefined
    if (!loc) return
    this.dropAim()
    const floorY = loc.l.elevation
    // the ground outside is reckoned to belong to the building being walked round
    this.walkBuilding = loc.b.id
    // out of doors, what is in the way is whatever stands there
    const inWay = this.barriers.filter((g) => (loc.b.grounds ? inTheWay(g, { y: groundHeight(p, v(tw.pos.x, tw.pos.z)), buildingId: loc.b.id, levelId: loc.l.id }) : g.levelId === loc.l.id))
    let stand: THREE.Vector3
    // where the walker ends up: as a rule on the storey the target is on
    let at = { buildingId: loc.b.id, levelId: loc.l.id }
    if (tw.stair) {
      // stand a pace or two back from the bottom step, looking up the flight
      const st = tw.stair
      const d = v(Math.cos(st.angle), Math.sin(st.angle))
      // straight back from it where there is room to; else as near that as the walls allow
      const spots = [1.4, 1.1, 0.8, 0.5].flatMap((k) => [0, 0.35, -0.35, 0.7, -0.7].map((side) => v(st.x - d.x * k - d.y * side, st.y - d.y * k + d.x * side)))
      const walls = inWay
      const foot = toSite(loc.b, v(st.x + d.x * 0.1, st.y + d.y * 0.1))
      const good = (q: Vec2, room: number) => {
        const s = toSite(loc.b, q)
        return (
          loc.l.rooms.some((r) => pointInPoly(q, r.poly)) &&
          this.standing(s.x, s.y).some((c) => c.levelId === loc.l.id && Math.abs(c.y - floorY) < 0.02) &&
          !walls.some((g) => closestOnSeg(s, g.a, g.b).d < room || crosses(s.x, s.y, foot.x, foot.y, g.a, g.b))
        )
      }
      const s = toSite(loc.b, spots.find((q) => good(q, 0.3)) ?? spots.find((q) => good(q, 0.2)) ?? v(st.x - d.x * 0.5, st.y - d.y * 0.5))
      // look up the bottom steps, which may be all that can be seen before a turn
      const ahead = toSite(loc.b, v(st.x + d.x * 1.2, st.y + d.y * 1.2))
      stand = new THREE.Vector3(s.x, floorY + EYE, s.y)
      this.flyTo(stand, new THREE.Vector3(ahead.x, floorY + 1.1, ahead.y))
    } else if (tw.roomPoly) {
      // stand well inside the room, on its own floor, and look at the far end
      const c = toSite(loc.b, this.standIn(loc.b, loc.l, tw.roomPoly))
      stand = new THREE.Vector3(c.x, floorY + EYE, c.y)
      const far = tw.roomPoly.map((q) => toSite(loc.b, q)).reduce((m, q) => (Math.hypot(q.x - c.x, q.y - c.y) > Math.hypot(m.x - c.x, m.y - c.y) ? q : m))
      const look = new THREE.Vector3(far.x, floorY + 1.2, far.y)
      this.flyTo(stand, look)
    } else {
      const it = tw.item
      const rot = (loc.b.rotation * Math.PI) / 180
      // whether it is fixed to a wall is the item's own business, whatever was asked for (a circuit goes to its board)
      const board = it ? p.boards.find((x) => x === it) : undefined
      const point = it ? p.points.find((x) => x === it) : undefined
      const wallish = board ? board.kind !== 'feeder-pillar' : point ? pointKind(point.kind).mount === 'wall' : false
      let room = it ? roomForItem(loc.l, it) : undefined
      // something on the outside of a wall is looked at from outside, not through the wall from the room behind it
      if (room && it && wallish && !pointInPoly(v(it.x + Math.cos(it.angle) * 0.3, it.y + Math.sin(it.angle) * 0.3), room.poly)) room = undefined
      const candidates: THREE.Vector3[] = []
      const a = (it?.angle ?? 0) + rot
      if (it && wallish) for (const d of [1.7, 1.1, 0.7]) candidates.push(new THREE.Vector3(tw.pos.x + Math.cos(a) * d, 0, tw.pos.z + Math.sin(a) * d))
      if (room) {
        const c = toSite(loc.b, this.standIn(loc.b, loc.l, room.poly))
        const dir = new THREE.Vector3(c.x - tw.pos.x, 0, c.y - tw.pos.z)
        const L = dir.length()
        if (L > 0.3) {
          dir.normalize()
          for (const d of [1.8, 1.2]) candidates.push(new THREE.Vector3(tw.pos.x + dir.x * Math.min(d, L), 0, tw.pos.z + dir.z * Math.min(d, L)))
        }
        candidates.push(new THREE.Vector3(c.x, 0, c.y))
      }
      // and all round it, further off first
      for (const d of [1.4, 0.8]) for (let k = 0; k < 8; k++) candidates.push(new THREE.Vector3(tw.pos.x + Math.cos(a + (k * Math.PI) / 4) * d, 0, tw.pos.z + Math.sin(a + (k * Math.PI) / 4) * d))
      const walls = inWay.filter((g) => !(it && closestOnSeg(v(tw.pos.x, tw.pos.z), g.a, g.b).d < g.r && !g.levelId))
      // what is looked at: the face of a wall-mounted item rather than the middle of the wall it is on
      const reach = it && wallish ? this.facing(it).half + 0.06 : 0
      const tx = tw.pos.x + Math.cos(a) * reach
      const tz = tw.pos.z + Math.sin(a) * reach
      const inRoom = (c: THREE.Vector3) => !room || pointInPoly(fromSite(loc.b, v(c.x, c.z)), room.poly)
      const sight = (c: THREE.Vector3) => !walls.some((g) => crosses(c.x, c.z, tx, tz, g.a, g.b))
      const clear = (c: THREE.Vector3) => !walls.some((g) => closestOnSeg(v(c.x, c.z), g.a, g.b).d < g.r + 0.06)
      const stands = (c: THREE.Vector3, upright = false) => {
        const on = this.standing(c.x, c.z)
        // indoors, on the floor of the room itself: not over the stairwell, where the only footing is the flight below
        if (room && !loc.b.grounds) return on.some((s) => s.buildingId === loc.b.id && s.levelId === loc.l.id && Math.abs(s.y - floorY) < 0.02 && !(upright && s.head))
        return on.length > 0
      }
      const pick =
        candidates.find((c) => inRoom(c) && stands(c, true) && sight(c) && clear(c)) ??
        candidates.find((c) => inRoom(c) && stands(c) && sight(c) && clear(c)) ??
        candidates.find((c) => inRoom(c) && stands(c) && sight(c)) ??
        candidates.find((c) => inRoom(c) && stands(c)) ??
        candidates.find((c) => stands(c) && sight(c)) ??
        candidates.find((c) => stands(c)) ??
        candidates[0]
      // stood on whatever is underfoot there: an outside light upstairs is looked up at from the ground
      const on = nearest(this.standing(pick.x, pick.z), loc.b.grounds ? tw.pos.y - (it?.h ?? 0) : floorY)
      stand = new THREE.Vector3(pick.x, (on ? on.y : floorY) + EYE, pick.z)
      if (on) at = on
      this.flyTo(stand, tw.pos)
    }
    this.walkBuilding = at.buildingId
    this.walkLevel = at.levelId
    this.ev.onLevel(at.buildingId, at.levelId)
  }

  /**
   * Somewhere to stand in a room: on its own floor — not over a stairwell,
   * where the flight from the storey below comes up — clear of the walls, and
   * as near the middle as that allows. In the building's own plan.
   */
  private standIn(b: Building, l: Level, poly: Vec2[]): Vec2 {
    const spots = spotsIn(poly)
    const walls = this.segs.filter((g) => g.levelId === l.id)
    const own = (q: Vec2, stoop = false) => {
      if (b.grounds) return true
      const s = toSite(b, q)
      return this.standing(s.x, s.y).some((c) => c.buildingId === b.id && c.levelId === l.id && Math.abs(c.y - l.elevation) < 0.02 && (stoop || !c.head))
    }
    const clear = (q: Vec2) => {
      const s = toSite(b, q)
      return !walls.some((g) => closestOnSeg(s, g.a, g.b).d < 0.3)
    }
    // under the slope of a roof or the stairs only where there is nowhere better: there, as near the middle as anyone can get
    return spots.find((q) => own(q) && clear(q)) ?? spots.find((q) => own(q)) ?? spots.find((q) => own(q, true) && clear(q)) ?? spots.find((q) => own(q, true)) ?? spots[0] ?? v(0, 0)
  }

  private flyTo(stand: THREE.Vector3, look: THREE.Vector3) {
    const d = look.clone().sub(stand)
    const yaw = Math.atan2(d.x, d.z)
    const pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(d.y, Math.hypot(d.x, d.z))))
    let y0 = this.yaw
    while (yaw - y0 > Math.PI) y0 += Math.PI * 2
    while (yaw - y0 < -Math.PI) y0 -= Math.PI * 2
    const far = this.pos.distanceTo(stand)
    this.floorY = stand.y - EYE
    // going to stand under the slope of a roof: arrive stooped, not with a head through the tiles
    const under = nearest(this.standing(stand.x, stand.z), this.floorY)
    if (under && Math.abs(under.y - this.floorY) < 0.05) stand.setY(this.floorY + this.eyeAt(stand.x, stand.z, under.levelId, under.buildingId))
    this.tween = { from: this.pos.clone(), to: stand, yaw0: y0, yaw1: yaw, pitch0: this.pitch, pitch1: pitch, t: 0, dur: far > 25 ? 0.01 : Math.min(0.9, 0.25 + far * 0.06), look: true }
    this.dirty = true
  }

  /** Room for a very large site: seen from further off, with the sky and the haze as much further away. */
  private stretch(p: Project) {
    const pts = [...p.buildings.flatMap((b) => levelPoints(groundLevel(b)).map((q) => toSite(b, q))), ...[...(p.roads ?? []), ...(p.ground ?? [])].flatMap((r) => r.pts)]
    const bb = bbox(pts.length ? pts : [v(0, 0)])
    const across = Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY)
    this.big = Math.max(1, across / 100)
    this.orbit.maxDistance = 220 * this.big
    this.camera.far = 600 * this.big
    this.camera.updateProjectionMatrix()
    this.fog.near = 90 * this.big
    this.fog.far = 520 * this.big
    this.sky.scale.setScalar(this.big)
    for (const m of [this.grass, this.ground, this.grid]) m.scale.set(this.big, 1, this.big)
  }

  /** Set the camera to take in the building, and its neighbours if they stand close: or that one alone, when it has been picked from among them. */
  private frameBuilding(alone = false) {
    const p = this.p!
    const o = this.opts!
    const b = p.buildings.find((x) => x.id === o.buildingId) ?? p.buildings[0]
    if (!b) return
    const lv = b.levels.find((l) => l.id === o.levelId) ?? b.levels[0]
    const whole = o.layers.allLevels
    // the grounds are the whole site: every building, the roads, and whatever stands out of doors
    const sitePts = b.grounds
      ? [
          ...p.buildings.flatMap((x) => levelPoints(x.levels[0]).map((q) => toSite(x, q))),
          ...[...(p.roads ?? []), ...(p.ground ?? [])].flatMap((r) => r.pts),
          ...[...p.points, ...p.boards].filter((it) => it.buildingId === b.id).map((it) => toSite(b, v(it.x, it.y))),
        ]
      : undefined
    const pts = sitePts ?? (whole ? b.levels.flatMap((l) => levelPoints(l, b)) : levelPoints(levelPoints(lv).length ? lv : b.levels[0])).map((q) => toSite(b, q))
    let bb = bbox(pts.length ? pts : [toSite(b, v(0, 0)), toSite(b, v(8, 6))])
    const own = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY, 5)
    // Take in the neighbouring buildings too when the whole site is compact.
    const site = bbox([...pts, ...p.buildings.filter((x) => x.id !== b.id).flatMap((x) => levelPoints(x.levels[0]).map((q) => toSite(x, q)))])
    if (!alone && pts.length && Math.max(site.maxX - site.minX, site.maxY - site.minY) <= own * 2.6) bb = site
    const cx = (bb.minX + bb.maxX) / 2
    const cz = (bb.minY + bb.maxY) / 2
    const w = Math.max(bb.maxX - bb.minX, 5)
    const d = Math.max(bb.maxY - bb.minY, 5)
    // Pull back far enough for the plan to fit a narrow (phone) or a wide view.
    const aspect = this.camera.aspect || 1
    const span = Math.max(d, w / Math.max(0.55, aspect) * 0.95, 5)
    if (whole) {
      // the whole building from outside: stand further off and lower down, so the walls and roof are seen
      const top = Math.max(roofForm(b)?.top ?? 0, ...b.levels.map((l) => l.elevation + l.height))
      const reach = Math.max(span, top * 1.6)
      this.orbit.target.set(cx, top * 0.45, cz)
      this.camera.position.set(cx + reach * 0.75, top * 0.9 + reach * 0.5, cz + reach * 1.15)
    } else {
      this.orbit.target.set(cx, lv.elevation + 0.5, cz)
      this.camera.position.set(cx + span * 0.5, lv.elevation + span * 0.95, cz + span * 0.95)
    }
    this.orbit.update()
  }

  /** Stand somewhere, there and then. */
  private put(x: number, z: number, y: number, buildingId: ID, levelId: ID) {
    this.tween = null
    this.walkBuilding = buildingId
    this.walkLevel = levelId
    this.floorY = y
    this.pos.set(x, y + this.eyeAt(x, z, levelId, buildingId), z)
    this.dirty = true
  }

  private putAt(s: Spot) {
    this.put(s.at.x, s.at.y, s.y, s.buildingId, s.levelId)
    const dx = s.look.x - s.at.x
    const dz = s.look.z - s.at.y
    this.yaw = Math.atan2(dx, dz)
    this.pitch = Math.max(-0.6, Math.min(0.6, Math.atan2(s.look.y - this.pos.y, Math.hypot(dx, dz))))
  }

  private enterWalk() {
    const p = this.p!
    const o = this.opts!
    const b = p.buildings.find((x) => x.id === o.buildingId) ?? p.buildings[0]
    const l = b?.levels.find((x) => x.id === o.levelId) ?? b?.levels[0]
    if (!b || !l) return
    this.dropAim()
    // carry on from where the last walk stopped, unless another storey has been picked since
    const was = recall(p.id)
    if (was && was.buildingId === b.id && was.levelId === l.id && nearest(this.standing(was.x, was.z), was.y)) {
      this.put(was.x, was.z, nearest(this.standing(was.x, was.z), was.y)!.y, b.id, l.id)
      this.yaw = was.yaw
      this.pitch = was.pitch
    } else this.start(b, l)
    this.applyWalkCamera()
  }

  /** Where to begin on a storey nobody has walked round yet. */
  private start(b: Building, l: Level) {
    const p = this.p!
    if (b.grounds) {
      const s = startOnGrounds(p, b, this.barriers)
      if (s) return this.putAt(s)
    }
    this.pitch = -0.05
    // in the biggest closed-in room, looking along its length
    const r = roomsBySize(l)[0]
    const all = levelPoints(l)
    if (r) {
      const c = toSite(b, this.standIn(b, l, r.poly))
      this.put(c.x, c.y, l.elevation, b.id, l.id)
      const bb = bbox(r.poly)
      this.yaw = (bb.maxX - bb.minX > bb.maxY - bb.minY ? Math.PI / 2 : 0) - (b.rotation * Math.PI) / 180
      return
    }
    // walls but nothing closed in yet: the middle of what has been drawn
    const bb = all.length ? bbox(all) : { minX: 0, minY: 0, maxX: 4, maxY: 4 }
    const c = toSite(b, v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2))
    this.put(c.x, c.y, l.elevation, b.id, l.id)
  }

  /** Go to another storey, or to another building: straight up or down where there is a floor there, else to the biggest room. */
  setLevel(buildingId: ID, levelId: ID) {
    const loc = this.p ? findLevel(this.p, buildingId, levelId) : undefined
    if (!loc || this.opts?.mode !== 'walk') return
    this.dropAim()
    if (this.tween) this.pos.copy(this.tween.to)
    const { x, z } = this.pos
    const over = !loc.b.grounds && this.standing(x, z).some((c) => !c.out && c.buildingId === buildingId && c.levelId === levelId && Math.abs(c.y - loc.l.elevation) < 0.02)
    if (over && onFloor(loc.l, fromSite(loc.b, v(x, z)))) this.put(x, z, loc.l.elevation, buildingId, levelId)
    else this.start(loc.b, loc.l)
    this.applyWalkCamera()
    this.dirty = true
  }

  /** Step out of the building and turn to look back at it. */
  goOutside() {
    const p = this.p
    if (!p || this.opts?.mode !== 'walk') return
    const b = p.buildings.find((x) => x.id === this.walkBuilding && !x.grounds) ?? p.buildings.find((x) => !x.grounds && x.levels.some((l) => l.rooms.length))
    const s = b && outsideOf(p, b, this.barriers)
    if (!s) return
    this.dropAim()
    this.setWalkLevel(s.buildingId, s.levelId)
    this.flyTo(new THREE.Vector3(s.at.x, s.y + EYE, s.at.y), new THREE.Vector3(s.look.x, s.look.y, s.look.z))
  }

  /** Put the camera at one place looking at another: from outside in the 3D view, or stood on the floor there when walking. */
  shot(from: [number, number, number], to: [number, number, number]) {
    if (!this.p || !this.opts) return
    if (this.opts.mode === '3d') {
      this.orbit.target.set(to[0], to[1], to[2])
      this.camera.position.set(from[0], from[1], from[2])
      this.orbit.update()
      this.dirty = true
      return
    }
    this.dropAim()
    const at = nearest(this.standing(from[0], from[2]), from[1])
    if (at) this.setWalkLevel(at.buildingId, at.levelId)
    this.flyTo(new THREE.Vector3(from[0], (at ? at.y : from[1]) + EYE, from[2]), new THREE.Vector3(to[0], to[1], to[2]))
  }

  moveTo(x: number, z: number, y = this.floorY) {
    this.dropAim()
    const at = this.p ? nearest(this.standing(x, z), y) : undefined
    const stand = new THREE.Vector3(x, at ? at.y + EYE : this.pos.y, z)
    if (at) this.setWalkLevel(at.buildingId, at.levelId)
    const fwd = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch))
    this.flyTo(stand, stand.clone().add(fwd))
  }

  /** How high the eye is over the floor at a place: lower where the roof of an attic, or a flight of stairs, makes anyone stoop. */
  private eyeAt(x: number, z: number, levelId: ID, buildingId: ID): number {
    const loc = this.p ? findLevel(this.p, buildingId, levelId) : undefined
    if (!loc || loc.b.grounds || !(loc.l.attic || loc.l.stairs?.length)) return EYE
    const at = fromSite(loc.b, v(x, z))
    const up = this.floorY - loc.l.elevation
    const head = Math.min(loc.l.attic ? headAt(loc.b, loc.l, at) - up : Infinity, Math.abs(up) < 0.05 ? underFlight(loc.b, loc.l, at) : Infinity)
    return Math.max(0.45, Math.min(EYE, head - 0.22))
  }

  private applyWalkCamera() {
    this.camera.position.copy(this.pos)
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch))
    this.camera.lookAt(this.pos.clone().add(dir))
  }

  // ───────────────────────── Input ─────────────────────────

  private onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
    // a shortcut is not a step — and while Cmd is held a Mac never says that the letter pressed with it was let go
    if (e.metaKey || e.ctrlKey || e.altKey) return
    this.keys.add(e.key.toLowerCase())
    this.dirty = true
  }
  private onKeyUp = (e: KeyboardEvent) => {
    // letting go of Cmd is all that is heard of the keys that were held down with it
    if (e.key === 'Meta') this.keys.clear()
    else this.keys.delete(e.key.toLowerCase())
  }
  private onBlur = () => this.keys.clear()

  private onDown = (e: PointerEvent) => {
    const now = performance.now()
    if (this.ptrs.palm(e.pointerType, now)) return
    this.ptrs.down(e.pointerId, e.pointerType, e.isPrimary, e.clientX, e.clientY, now)
    if (this.opts?.mode === 'walk') {
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId)
      } catch {
        // a pointer that has already gone cannot be held on to: the look just ends where it leaves the view
      }
    }
    if (this.ptrs.size > 1) {
      // a second finger: a pinch or a two-finger turn, never a tap. The first finger keeps the look.
      this.many = true
      return
    }
    this.many = false
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, t: now }
  }
  private onMove = (e: PointerEvent) => {
    if (e.pointerType === 'pen') this.ptrs.penSeen(performance.now())
    this.ptrs.move(e.pointerId, e.clientX, e.clientY, performance.now())
    // the first of two fingers has lifted: the one still down carries on looking round
    if (!this.drag && this.many && this.ptrs.has(e.pointerId)) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: true, t: 0 }
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true
    if (this.opts?.mode === 'walk' && d.moved) {
      const s = e.pointerType === 'touch' ? 0.0052 : 0.0042
      this.yaw -= (e.clientX - d.x) * s
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - (e.clientY - d.y) * s))
      // on the way somewhere: look about, and still get there
      if (this.tween) this.tween.look = false
      this.dirty = true
    }
    d.x = e.clientX
    d.y = e.clientY
  }
  private onUp = (e: PointerEvent) => {
    this.ptrs.up(e.pointerId)
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    this.drag = null
    guardTap(e, this.renderer.domElement)
    if (this.many || d.moved || performance.now() - d.t > 600) return
    const now = performance.now()
    const dbl = now - this.lastTap < 340
    this.lastTap = now
    this.tap(e.clientX, e.clientY, dbl)
  }
  /** The system took the touch for something of its own — a scroll, a swipe from the edge: whatever it was, it was no tap. */
  private onCancel = (e: PointerEvent) => {
    this.ptrs.up(e.pointerId)
    if (this.drag?.id === e.pointerId) this.drag = null
  }
  private onWheel = (e: WheelEvent) => {
    if (this.opts?.mode !== 'walk') return
    e.preventDefault()
    // on the way to somewhere: not to be knocked off course, nor stood at the height of whatever is passed on the way
    if (this.tween || !e.deltaY) return
    // a notch of a mouse wheel is a short pace; two fingers on a trackpad send a stream of small amounts, and go as far as they are moved
    const pace = isMouseWheel(e) ? -Math.sign(e.deltaY) * 0.45 : Math.max(-0.45, Math.min(0.45, -e.deltaY * (e.ctrlKey ? 0.02 : 0.004)))
    this.stepWalk(new THREE.Vector2(0, pace))
    this.dirty = true
  }

  /** Is it on show, itself and everything it belongs to? */
  private seen(ob: THREE.Object3D | null): boolean {
    for (let n = ob; n; n = n.parent) if (!n.visible) return false
    return true
  }

  private tap(cx: number, cy: number, dbl: boolean) {
    const o = this.opts
    if (!o) return
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
    const rc = new THREE.Raycaster()
    rc.setFromCamera(ndc, this.camera)
    if (o.measuring) return this.mark(rc)
    /** Looking upwards: at a ceiling, or at the underside of a floor. */
    const rising = rc.ray.direction.y > 0
    const visible = (ob: THREE.Object3D | null) => this.seen(ob)
    const flat = (h: THREE.Intersection) => h.object.userData.t === 'floor' || h.object.userData.t === 'ceiling'
    // what is in the way: floors and whatever ceilings are on show, and — unless they are being seen through — walls, stairs and roofs.
    // A wall that is being seen through is still a wall when it comes to putting something on it.
    const occ = o.layers.xray && !o.placing ? this.floors : [...this.occluders, ...this.ceilingMeshes]
    const hitsO = rc.intersectObjects(occ, false).filter((h) => visible(h.object))
    const meant = this.meant(rc, occ, hitsO)
    const firstP = meant?.h
    if (o.placing) {
      // an item already there, tapped right on it, is picked so that it can be changed; anything else is somewhere to put the new one
      if (firstP && meant.on && firstP.object.userData.t !== 'stair') {
        this.ev.onPick(firstP.object.userData as Selection)
        return
      }
      // A ceiling is somewhere to put a light when it is looked up at — whether or not ceilings are being
      // drawn just now — and never when it is looked down on from the storey above.
      let hits = hitsO.filter((h) => h.object.userData.t !== 'ceiling')
      if (rising && this.ceilMat && o.mode === 'walk') {
        const side = this.ceilMat.side
        this.ceilMat.side = THREE.DoubleSide
        const over = rc.intersectObjects(this.ceilingMeshes, false).filter((h) => visible(h.object.parent))
        this.ceilMat.side = side
        hits = [...hits, ...over].sort((p, q) => p.distance - q.distance)
      }
      const h = hits[0]
      // looked up at from inside an attic, the slope of the roof is where a light goes
      const loft = h && o.mode === 'walk' && rising && h.object.userData.t === 'roof' ? this.p?.buildings.find((x) => x.id === h.object.userData.id) : undefined
      const under0 = loft?.levels.find((x) => x.attic && x.id === this.walkLevel)
      if (h && loft && under0) {
        const at = fromSite(loft, v(h.point.x, h.point.z))
        this.ev.onPlace?.({ buildingId: loft.id, levelId: under0.id, x: at.x, y: at.y, up: h.point.y - under0.elevation, surface: 'ceiling' })
        return
      }
      let home: THREE.Object3D | null = h?.object ?? null
      while (home && !home.userData.levelId) home = home.parent
      const b = home ? this.p?.buildings.find((x) => x.id === home!.userData.buildingId) : undefined
      let l = b?.levels.find((x) => x.id === home!.userData.levelId)
      if (!h || !b || !l || h.object.userData.t === 'roof') {
        this.ev.onPlace?.(null)
        return
      }
      const t = h.object.userData.t as string
      let surface: Hit3D['surface'] = t === 'floor' ? 'floor' : t === 'ceiling' ? 'ceiling' : 'wall'
      // the underside of a floor is the ceiling of the storey below it
      const under = t === 'floor' && rising ? levelBelow(b, l) : undefined
      if (under) {
        l = under
        surface = 'ceiling'
      }
      const local = fromSite(b, v(h.point.x, h.point.z))
      this.ev.onPlace?.({ buildingId: b.id, levelId: l.id, x: local.x, y: local.y, up: h.point.y - l.elevation, surface, out: surface === 'wall' ? this.wallOf(h)?.out : undefined })
      return
    }
    if (firstP) {
      const ud = firstP.object.userData as { t: string; id: ID; buildingId?: ID }
      if (ud.t === 'stair') {
        if (dbl && o.mode === 'walk') {
          // double tap a step to go and stand on it
          const at = nearest(
            this.standing(firstP.point.x, firstP.point.z).filter((c) => c.buildingId === ud.buildingId),
            firstP.point.y,
          )
          if (at) {
            this.dropAim()
            this.setWalkLevel(at.buildingId, at.levelId)
            const stand = new THREE.Vector3(firstP.point.x, at.y + EYE, firstP.point.z)
            this.flyTo(stand, stand.clone().add(new THREE.Vector3(Math.sin(this.yaw), Math.sin(this.pitch), Math.cos(this.yaw))))
          }
          return
        }
        this.ev.onPick({ t: 'stair', id: ud.id })
        return
      }
      this.ev.onPick(firstP.object.userData as Selection)
      return
    }
    // out of doors, the ground: nearer than anything of a building — or over the top of it, where there is a cellar below
    const ground = o.mode === 'walk' ? rc.intersectObjects([this.grass, this.ground, ...this.gardenRough, ...this.gardenTops], false).find((h) => visible(h.object)) : undefined
    const outdoors = ground && ground.distance < 60 && (!hitsO[0] || ground.distance < hitsO[0].distance) ? ground : undefined
    // somewhere to walk to: a floor in plain view, seen from above — not one behind a wall, nor the underside of the storey overhead
    const floor = !outdoors && hitsO[0]?.object.userData.t === 'floor' && !rising ? hitsO[0] : undefined
    // Walking, a cable is picked in the wall or the ceiling it runs in. Under a floor it is only in the way of going there.
    const cover = outdoors ?? hitsO[0]
    const hitsC = dbl ? undefined : rc.intersectObjects(this.cablePicks, false).find((h) => o.mode !== 'walk' || !cover || h.distance < cover.distance + (floor || outdoors ? 0 : 0.3))
    if (hitsC) {
      this.ev.onPick(hitsC.object.userData as Selection)
      return
    }
    if (outdoors) {
      // out on the grass: walk over to wherever was tapped
      this.aimAt(outdoors.point, dbl, () => this.moveTo(outdoors.point.x, outdoors.point.z, outdoors.point.y))
      if (!dbl) this.ev.onPick(null)
      return
    }
    if (floor && o.mode === 'walk') {
      const ud = floor.object.userData as { buildingId: ID; levelId: ID }
      const loc = findLevel(this.p!, ud.buildingId, ud.levelId)
      if (loc)
        this.aimAt(new THREE.Vector3(floor.point.x, loc.l.elevation, floor.point.z), dbl, () => {
          this.setWalkLevel(ud.buildingId, ud.levelId)
          const stand = new THREE.Vector3(floor.point.x, loc.l.elevation + EYE, floor.point.z)
          const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))
          this.flyTo(stand, stand.clone().add(fwd).setY(stand.y + Math.sin(this.pitch)))
        })
      if (!dbl) this.ev.onPick(null)
      return
    }
    const first = hitsO[0]
    if (first?.object.userData.t === 'roof') {
      if (!dbl) this.ev.onPick({ t: 'building', id: first.object.userData.id as ID })
      return
    }
    this.dropAim()
    if (!dbl && o.mode === 'walk' && first && !flat(first) && first.distance < 6) {
      const w = this.wallOf(first)
      if (w) this.ev.onWall?.(w)
    }
    if (!dbl) this.ev.onPick(null)
  }

  /**
   * What a tap is meant for, of all that can be picked along the way it points. Things are made easier to tap than they
   * look, so two side by side are each partly in front of the other: the one that is tapped right on counts first, the
   * nearest of those, and failing that the one whose middle the tap is closest to as it is seen. `over` is what
   * can be in the way of it, and `hits` where the way it points meets that.
   */
  private meant(rc: THREE.Raycaster, over: THREE.Object3D[], hits: THREE.Intersection[]): { h: THREE.Intersection; on: boolean } | undefined {
    // as far as the first thing in the way — and a little into it, for whatever is fixed to its face
    let reach = Infinity
    let wall = Infinity
    for (const h of hits) {
      reach = Math.min(reach, h.distance + (h.object.userData.t === 'floor' || h.object.userData.t === 'ceiling' ? 0.05 : 0.3))
      if (h.object.userData.t !== 'stair') wall = Math.min(wall, h.distance)
    }
    const c = new THREE.Vector3()
    const list = rc
      .intersectObjects([...this.pickables, ...this.stairPicks], false)
      .filter((h) => this.seen(h.object) && h.distance < reach)
      .flatMap((h) => {
        const k = this.handles.get(h.object)
        // a flight of stairs is tapped where it is seen, not through the wall beside it
        if (!k) return h.object.userData.t === 'stair' && h.distance > wall + 0.03 ? [] : [{ h, on: true, off: 0, small: false }]
        const at = h.object.getWorldPosition(c)
        const along = Math.max(0.2, at.clone().sub(rc.ray.origin).dot(rc.ray.direction))
        const aim = { h, on: rc.ray.distanceToPoint(at) < k.r / 2, off: rc.ray.distanceToPoint(at) / along, small: !!k.small }
        if (!k.half) return [aim]
        const own = rc.ray.clone().applyMatrix4(h.object.matrixWorld.clone().invert())
        const met = own.intersectBox(new THREE.Box3(k.half.clone().negate(), k.half), new THREE.Vector3())
        aim.on = !!met
        // one that stands behind a wall, however thin the wall, is behind it
        const front = met ? met.applyMatrix4(h.object.matrixWorld).distanceTo(rc.ray.origin) : along
        return h.object.userData.t === 'asset' && front > wall + 0.03 ? [] : [aim]
      })
    while (list.length) {
      const best = list.find((x) => x.on) ?? list.reduce((m, x) => (x.off < m.off ? x : m))
      if (!best.small || !this.hidden(best.h.object, over)) return best
      list.splice(list.indexOf(best), 1)
    }
    return undefined
  }

  /** Whether something small is out of sight behind any of these: on the far side of the wall that was tapped, say. */
  private hidden(it: THREE.Object3D, over: THREE.Object3D[]): boolean {
    const at = it.getWorldPosition(new THREE.Vector3())
    const from = this.camera.position
    const far = at.distanceTo(from)
    if (far < 0.05) return false
    const rc = new THREE.Raycaster(from, at.clone().sub(from).normalize(), 0, far - 0.03)
    return rc.intersectObjects(over, false).some((h) => this.seen(h.object))
  }

  /** The way a surface that has been hit looks, level with the ground and towards the camera. Nothing for a floor or a ceiling. */
  private looks(h: THREE.Intersection): THREE.Vector3 | undefined {
    if (!h.face) return undefined
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).setY(0)
    if (n.length() < 0.5) return undefined
    n.normalize()
    return n.dot(this.camera.position.clone().sub(h.point)) < 0 ? n.negate() : n
  }

  /** The stretch of wall something hit is part of. */
  private wallOf(h: THREE.Intersection): WallSpot | undefined {
    if (h.object.userData.t !== 'wall') return undefined
    const home = h.object.parent?.userData as { buildingId?: ID; levelId?: ID } | undefined
    const loc = this.p && home?.buildingId && home.levelId ? findLevel(this.p, home.buildingId, home.levelId) : undefined
    if (!loc) return undefined
    const c = this.camera.position
    const n = this.looks(h) ?? new THREE.Vector3(c.x - h.point.x, 0, c.z - h.point.z).normalize()
    const hit = fromSite(loc.b, v(h.point.x, h.point.z))
    const q = fromSite(loc.b, v(h.point.x + n.x, h.point.z + n.z))
    return { buildingId: loc.b.id, levelId: loc.l.id, ...wallAt(loc.l, hit, v(q.x - hit.x, q.y - hit.y), fromSite(loc.b, v(c.x, c.z))) }
  }

  /** The wall straight ahead, if there is one near enough to be looking at. */
  wallAhead(): WallSpot | undefined {
    const p = this.p
    if (!p) return undefined
    const loc = findLevel(p, this.walkBuilding, this.walkLevel)
    const here = loc && !loc.b.grounds && roomAt(loc.b, loc.l, this.pos) ? facingWall(loc.b, loc.l, this.pos, this.yaw) : undefined
    if (here) return { buildingId: this.walkBuilding, levelId: this.walkLevel, ...here }
    const rc = new THREE.Raycaster()
    // level with the floor: looking down at a skirting board is still looking at the wall
    rc.set(this.camera.position, new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)))
    rc.far = 12
    const h = rc.intersectObjects(this.occluders, false).filter((x) => x.object.userData.t === 'wall' && this.seen(x.object))[0]
    return h && this.wallOf(h)
  }

  /** Mark a place on the floor to walk to. A second tap on it, or a double tap to begin with, is the word to go. */
  private aimAt(at: THREE.Vector3, now: boolean, go: () => void) {
    const same = this.aim && this.aim.at.distanceTo(at) < Math.max(0.5, this.camera.position.distanceTo(at) * 0.09)
    if (now || same) {
      const to = same ? this.aim!.go : go
      this.dropAim()
      to()
      return
    }
    this.dropAim()
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.32, 36), new THREE.MeshBasicMaterial({ color: 0x4cc2ff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(at.x, at.y + 0.03, at.z)
    // far off it is drawn bigger, so that there is something to tap
    mesh.scale.setScalar(Math.max(1, this.camera.position.distanceTo(at) / 5))
    mesh.renderOrder = 14
    this.marks.add(mesh)
    this.aim = { mesh, at: at.clone(), till: performance.now() + 7000, go }
    this.dirty = true
    this.ev.onAim?.(true)
  }
  private dropAim() {
    if (!this.aim) return
    this.marks.remove(this.aim.mesh)
    disposeTree(this.aim.mesh)
    this.aim = null
    this.dirty = true
    this.ev.onAim?.(false)
  }

  // ───────────────────────── The tape measure ─────────────────────────

  /** A tap with the tape out: the first is where it is held, the next is how far it is pulled, and the one after starts again. */
  private mark(rc: THREE.Raycaster) {
    const solid = rc
      .intersectObjects([...this.occluders, ...this.ceilingMeshes, ...this.gardenTops, ...this.roads.children, ...this.gardenRough, this.grass, this.ground], false)
      .filter((h) => this.seen(h.object))[0]
    const over = [...this.occluders, ...this.ceilingMeshes]
    const hit = this.meant(rc, over, rc.intersectObjects(over, false).filter((h) => this.seen(h.object)))?.h
    const own = hit && this.handles.get(hit.object)
    const item = own && hit
    // an accessory is measured from its middle, however near the edge of it the tap lands; an appliance, from where it is tapped
    const at = own?.mid ? item!.object.getWorldPosition(new THREE.Vector3()) : (item ?? solid)?.point.clone()
    if (!at) return
    // on a wall, the floor it is over is the one a pace out from it: right under it might be the storey above, or the ground outside
    const n = own?.mid ? own.front : this.looks((item ?? solid)!)
    const off = n ? n.clone().multiplyScalar(0.35) : new THREE.Vector3()
    const under = standingAt(this.p!, at.x + off.x, at.z + off.z, this.walkBuilding, true).filter((c) => c.y < at.y + 0.05)
    const high = Math.max(0, at.y - Math.max(0, ...under.map((c) => c.y)))
    const had = this.tape && !this.tape.b ? this.tape : null
    if (!had) {
      this.dropTape(true)
      const group = new THREE.Group()
      this.marks.add(group)
      this.tape = { a: at, aHigh: high, group }
    } else had.b = at
    const t = this.tape!
    const dot = (q: THREE.Vector3) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd400, depthTest: false, transparent: true }))
      m.position.copy(q)
      m.renderOrder = 17
      t.group.add(m)
    }
    dot(at)
    if (t.b) {
      const run = mergedMesh([tube(t.a, t.b, 0.012)], new THREE.MeshBasicMaterial({ color: 0xffd400, depthTest: false, transparent: true }))
      if (run) {
        run.renderOrder = 16
        t.group.add(run)
      }
      const straight = t.a.distanceTo(t.b)
      const lab = labelSprite(`${straight.toFixed(2)} m`, { bg: 'rgba(15,20,28,.9)', color: '#ffd400', size: 0.14 })
      lab.position.copy(t.a).lerp(t.b, 0.5)
      this.addLabel(t.group, lab, 0)
      this.ev.onMeasure?.({ from: t.aHigh, to: { straight, along: Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z), up: t.b.y - t.a.y, high } })
    } else this.ev.onMeasure?.({ from: t.aHigh })
    this.dirty = true
  }
  private dropTape(quiet = false) {
    if (!this.tape) return
    this.marks.remove(this.tape.group)
    this.labels = this.labels.filter((l) => l.s.parent !== this.tape!.group)
    disposeTree(this.tape.group)
    this.tape = null
    this.dirty = true
    if (!quiet) this.ev.onMeasure?.(null)
  }
  /** Take up the tape and leave it ready to start again. */
  clearTape() {
    this.dropTape()
  }

  private stepWalk(move: THREE.Vector2) {
    // a long pace — a notch of the wheel, a slow frame — is taken in short ones: in a single stride it would clear a wall
    const n = Math.max(1, Math.ceil(move.length() / 0.12))
    const fx = Math.sin(this.yaw)
    const fz = Math.cos(this.yaw)
    // move.x is to the right and move.y straight on, in metres
    const dx = (fx * move.y - fz * move.x) / n
    const dz = (fz * move.y + fx * move.x) / n
    let at = { x: this.pos.x, z: this.pos.z, y: this.floorY, buildingId: this.walkBuilding, levelId: this.walkLevel }
    for (let i = 0; i < n; i++) {
      const next = stepTo(this.p!, at, at.x + dx, at.z + dz, this.barriers, this.opts!.ghost)
      if (!next) break
      at = next
    }
    this.pos.x = at.x
    this.pos.z = at.z
    this.floorY = at.y
    this.setWalkLevel(at.buildingId, at.levelId)
  }

  private setWalkLevel(buildingId: ID, levelId: ID) {
    if (levelId === this.walkLevel && buildingId === this.walkBuilding) return
    this.walkLevel = levelId
    this.walkBuilding = buildingId
    this.ev.onLevel(buildingId, levelId)
  }

  private standing(x: number, z: number): Standing[] {
    return standingAt(this.p!, x, z, this.walkBuilding)
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now()
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const o = this.opts
    if (!o || !this.p) return
    if (o.mode === 'walk') {
      if (this.tween) {
        const tw = this.tween
        tw.t = Math.min(1, tw.t + dt / tw.dur)
        const e = tw.t < 0.5 ? 2 * tw.t * tw.t : 1 - Math.pow(-2 * tw.t + 2, 2) / 2
        this.pos.lerpVectors(tw.from, tw.to, e)
        if (tw.look) {
          this.yaw = tw.yaw0 + (tw.yaw1 - tw.yaw0) * e
          this.pitch = tw.pitch0 + (tw.pitch1 - tw.pitch0) * e
        }
        if (tw.t >= 1) this.tween = null
        this.dirty = true
      }
      const k = this.keys
      let mx = this.joy.x
      let my = this.joy.y
      if (k.has('w') || k.has('arrowup')) my += 1
      if (k.has('s') || k.has('arrowdown')) my -= 1
      if (k.has('d')) mx += 1
      if (k.has('a')) mx -= 1
      let turn = 0
      if (k.has('arrowleft') || k.has('q')) turn += 1
      if (k.has('arrowright') || k.has('e')) turn -= 1
      if (turn) {
        if (this.tween) this.tween.look = false
        this.yaw += turn * 1.9 * dt
        this.dirty = true
      }
      // off again before getting there: be quick about it, and walk on from there. Stopped half-way, there might be no floor to stand on.
      if ((mx || my) && this.tween) this.tween.dur = Math.min(this.tween.dur, 0.12 / Math.max(0.05, 1 - this.tween.t))
      else if (mx || my) {
        const sp = (k.has('shift') ? 4.6 : 2.3) * dt
        const l = Math.max(1, Math.hypot(mx, my))
        this.stepWalk(new THREE.Vector2((mx / l) * sp, (my / l) * sp))
        this.dirty = true
      }
      if (!this.tween) {
        // the eye rises and falls with the steps rather than jumping
        const t = o.target
        if (t && this.targetPos && this.isAt(t, this.targetPos)) this.arrive(t, this.targetPos)
        const dy = this.floorY + this.eyeAt(this.pos.x, this.pos.z, this.walkLevel, this.walkBuilding) - this.pos.y
        if (Math.abs(dy) > 0.001) {
          this.pos.y += Math.abs(dy) < 0.004 ? dy : dy * Math.min(1, dt * 12)
          this.dirty = true
        }
      }
      if (this.dirty) this.applyWalkCamera()
    } else {
      this.orbit.update()
    }
    if (this.beacon && now < this.throbTill + 100) {
      const halo = this.beacon.getObjectByName('halo')
      halo?.scale.setScalar(now < this.throbTill ? 1 + 0.25 * Math.sin(now / 260) : 1)
      this.dirty = true
    }
    if (this.found) {
      if (now > this.found.till) this.dropFound()
      else {
        this.found.mesh.scale.setScalar(1 + 0.25 * Math.sin(now / 200))
        this.dirty = true
      }
    }
    if (this.aim && now > this.aim.till) this.dropAim()
    if (this.turning.length) {
      for (const h of this.turning) h.rotation.y -= dt * 9
      this.dirty = true
    }
    if (this.labelsOwed && !this.dirty && now - this.labelsAt > 120) this.dirty = true
    if (this.dirty) {
      const cam = this.camera.position
      this.focusNear(o.mode === 'walk' ? 0.1 : Math.max(0.05, Math.min(2 * this.big, cam.distanceTo(this.orbit.target) * 0.01)))
      this.readable(now)
      this.lamps?.nearest(o.mode === 'walk' ? cam : this.orbit.target)
      this.sky.position.set(cam.x, 0, cam.z)
      if (this.grass.userData.fixed) this.grass.position.set(0, -0.03, 0)
      else {
        const tile = TILE * this.big
        this.grass.position.set(Math.round(cam.x / tile) * tile, -0.03, Math.round(cam.z / tile) * tile)
      }
      this.renderer.render(this.scene, this.camera)
      this.dirty = false
      this.updateMarker()
    }
    if (now - this.lastPose > 120) {
      this.lastPose = now
      // only a walk has a place to tell of
      const pose: Pose | null = o.mode === 'walk' ? { x: this.pos.x, z: this.pos.z, y: this.pos.y, yaw: this.yaw, levelId: this.walkLevel, buildingId: this.walkBuilding } : null
      // standing still, there is nothing new to tell
      const key = pose ? `${pose.x.toFixed(3)}|${pose.z.toFixed(3)}|${pose.y.toFixed(3)}|${pose.yaw.toFixed(4)}|${pose.levelId}|${pose.buildingId}` : ''
      if (key !== this.poseSent) {
        this.poseSent = key
        this.ev.onPose(pose)
      }
    }
    if (now - this.lookAt > 200) {
      this.lookAt = now
      this.lookAhead()
    }
  }

  /** Say what is under the cross in the middle of the view, if the view has moved since it was last looked at. */
  private lookAhead() {
    const o = this.opts!
    const c = this.camera
    const from = o.mode === 'walk' ? [...c.position.toArray(), this.yaw, this.pitch].map((n) => n.toFixed(3)).join('|') + `|${this.sig.itemsRev}` : ''
    if (from === this.lookFrom) return
    this.lookFrom = from
    let sel: Selection = null
    if (from && !this.tween) {
      const rc = new THREE.Raycaster()
      rc.setFromCamera(new THREE.Vector2(0, 0), c)
      rc.far = 9
      // the same thing that a tap on the cross would pick
      const over = o.layers.xray ? this.floors : [...this.occluders, ...this.ceilingMeshes]
      const it = this.meant(rc, over, rc.intersectObjects(over, false).filter((x) => this.seen(x.object)))?.h.object.userData
      if (it) sel = { t: it.t, id: it.id } as Selection
    } else if (this.tween) this.lookFrom = ''
    const key = sel ? `${sel.t}:${sel.id}` : ''
    if (key === this.lookSent) return
    this.lookSent = key
    this.ev.onLook?.(sel)
  }

  /** How near things can come before they are cut off. The further back the view stands the further that can be, and the steadier what is far away is drawn. */
  private focusNear(near: number) {
    if (Math.abs(this.camera.near - near) < this.camera.near * 0.15) return
    this.camera.near = near
    this.camera.updateProjectionMatrix()
  }

  // ───────────────────────── Names ─────────────────────────

  private addLabel(into: THREE.Object3D, s: THREE.Sprite, rank: number) {
    into.add(s)
    this.labels.push({ s, w: s.scale.x, h: s.scale.y, rank })
    this.labelsOwed = true
  }

  /**
   * Names are drawn no smaller than can be read, however far off they are. Where two would lie over
   * each other the one that matters more is shown, or else the nearer; coming closer brings the other back.
   */
  private readable(now: number) {
    if (!this.labels.length) return
    // on a big site there may be hundreds: a few times a second is enough while the view is moving
    if (this.labels.length > 60 && now - this.labelsAt < 120) {
      this.labelsOwed = true
      return
    }
    this.labelsAt = now
    this.labelsOwed = false
    const walk = this.opts!.mode === 'walk'
    const H = this.el.clientHeight || 1
    const W = this.el.clientWidth || 1
    const cam = this.camera
    cam.updateMatrixWorld()
    const k = H / (2 * Math.tan((cam.fov * Math.PI) / 360))
    const at = new THREE.Vector3()
    const list: { l: Label; x: number; y: number; w: number; h: number; d: number }[] = []
    for (const l of this.labels) {
      l.s.visible = false
      l.s.getWorldPosition(at)
      const d = at.distanceTo(cam.position)
      // walking round, what is a long way off is behind walls
      if (d < 0.2 || (walk && d > (l.rank > 1 ? 9 : 16))) continue
      at.project(cam)
      if (at.z > 1 || Math.abs(at.x) > 1.2 || Math.abs(at.y) > 1.2) continue
      const px = (l.h * k) / d
      const grow = px < LABEL_PX ? LABEL_PX / px : px > LABEL_MOST ? LABEL_MOST / px : 1
      l.s.scale.set(l.w * grow, l.h * grow, 1)
      list.push({ l, x: (at.x * W) / 2, y: (at.y * H) / 2, w: (l.w * grow * k) / d, h: (l.h * grow * k) / d, d })
    }
    list.sort((a, b) => a.l.rank - b.l.rank || a.d - b.d)
    const kept: typeof list = []
    for (const a of list) {
      if (kept.some((b) => Math.abs(a.x - b.x) * 2 < (a.w + b.w) * 0.96 && Math.abs(a.y - b.y) * 2 < (a.h + b.h) * 0.9)) continue
      kept.push(a)
      a.l.s.visible = true
    }
  }

  /** Position the DOM marker that points towards the current target. */
  private updateMarker() {
    const el = this.markerEl
    if (!el) return
    const t = this.targetPos
    if (!t || !this.opts?.target) {
      el.style.display = 'none'
      return
    }
    const w = this.el.clientWidth
    const h = this.el.clientHeight
    const cam = this.camera
    const v3 = t.clone().project(cam)
    const behind = t.clone().sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) < 0
    let x = (v3.x * 0.5 + 0.5) * w
    let y = (-v3.y * 0.5 + 0.5) * h
    if (behind) {
      x = w - x
      y = h - 40
    }
    const m = 46
    const off = behind || x < m || x > w - m || y < m + 50 || y > h - m
    x = Math.max(m, Math.min(w - m, x))
    y = Math.max(m + 50, Math.min(h - m, y))
    const d = t.distanceTo(cam.position)
    el.style.display = 'flex'
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -110%)`
    el.dataset.off = off ? '1' : ''
    const span = el.querySelector('[data-dist]')
    if (span) span.textContent = `${d.toFixed(1)} m`
  }

  /** The view as it stands, as a picture. */
  picture(): Promise<Blob | null> {
    this.labelsAt = 0
    this.readable(performance.now())
    // copied off in the same breath as it is drawn: a moment later the browser is free to wipe it
    this.renderer.render(this.scene, this.camera)
    return new Promise((done) => this.renderer.domElement.toBlob(done, 'image/jpeg', 0.9))
  }
}

const TUBE_Q = new THREE.Quaternion()
const TUBE_M = new THREE.Matrix4()
const TUBE_ONE = new THREE.Vector3(1, 1, 1)
/** A round length of cable from one place to the next. */
function tube(a: Vec3, b: Vec3, r: number): THREE.BufferGeometry | null {
  const A = new THREE.Vector3(a.x, a.y, a.z)
  const B = new THREE.Vector3(b.x, b.y, b.z)
  const len = A.distanceTo(B)
  if (len < 0.004) return null
  const g = new THREE.CylinderGeometry(r, r, len + r, 6, 1, false)
  TUBE_Q.setFromUnitVectors(UP, B.clone().sub(A).normalize())
  TUBE_M.compose(A.clone().add(B).multiplyScalar(0.5), TUBE_Q, TUBE_ONE)
  g.applyMatrix4(TUBE_M)
  return g
}

/** The buildings as far as their shape goes: everything but what things are called, what is noted against them and the plan traced over. */
function shapeOf(buildings: Building[]): string {
  return JSON.stringify(buildings, (k, val) => (k === 'name' || k === 'notes' || k === 'code' || k === 'named' || k === 'underlay' ? undefined : val))
}

function idOf(o: unknown): string {
  // Stable identity token for immutable project slices.
  let id = idMap.get(o as object)
  if (!id) {
    id = String(++idSeq)
    idMap.set(o as object, id)
  }
  return id
}
const idMap = new WeakMap<object, string>()
let idSeq = 0

/** Trim a 3D path where it rises above `cut`; gaps are returned as holes. */
function clipPath(path: Vec3[], cut: number): (Vec3 | undefined)[] {
  if (!isFinite(cut)) return path
  const out: (Vec3 | undefined)[] = []
  for (let i = 0; i < path.length; i++) {
    const a = path[i]
    const prev = path[i - 1]
    const lerp = (u: Vec3, w: Vec3): Vec3 => {
      const t = (cut - u.y) / (w.y - u.y)
      return { x: u.x + (w.x - u.x) * t, y: cut, z: u.z + (w.z - u.z) * t }
    }
    if (prev && prev.y <= cut !== a.y <= cut) {
      // Crossing the cut: end the visible stretch, or start a new one, at the cut.
      if (a.y > cut) out.push(lerp(prev, a), undefined)
      else out.push(undefined, lerp(prev, a))
    }
    if (a.y <= cut) out.push(a)
  }
  return out
}

/** The glow round something that is being looked for, or has just been found. */
function haloAt(at: THREE.Vector3): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffb224, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }))
  m.position.copy(at)
  m.renderOrder = 13
  return m
}

/** Level ground, `size` metres each way, with any holes in it, and its pattern measured out in metres. */
function plain(size: number, holes: Vec2[][] = []): THREE.BufferGeometry {
  // laid in slabs, small ones where people are: a single one half a mile wide is drawn a hair too high now and then, and comes up through the floors
  const h = size / 2
  const near = holes.length ? bbox(holes.flat()) : { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  const lines = (a: number, b: number) => [-h, a - 90, a - 15, b + 15, b + 90, h]
  const xs = lines(near.minX, near.maxX)
  const ys = lines(near.minY, near.maxY)
  const slab = (i: number, j: number) => [v(xs[i], ys[j]), v(xs[i + 1], ys[j]), v(xs[i + 1], ys[j + 1]), v(xs[i], ys[j + 1])]
  const slabs = xs.slice(1).flatMap((_, i) => ys.slice(1).flatMap((_, j): Region[] => (i === 2 && j === 2 ? cutOut(slab(i, j), holes) : [[slab(i, j)]])))
  const g = sheet(slabs) ?? new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2)
  // turned over to face the sky: a sheet is laid out to be seen from either side
  const idx = g.index
  if (idx) for (let i = 0; i < idx.count; i += 3) idx.setXYZ(i, idx.getX(i), idx.getX(i + 2), idx.getX(i + 1))
  const up = g.getAttribute('normal')
  for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0)
  const at = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i), at.getZ(i))
  return g
}

/** What is known about each of these things but makes no difference to how they are drawn. */
const UNDRAWN = new Set(['test', 'notes', 'measured', 'pat', 'make', 'model', 'serial', 'installed', 'lastService', 'nextDue', 'condition', 'joins', 'text', 'where', 'created', 'zdb', 'ipf', 'mainRating', 'mainBs', 'spdType', 'spd', 'ocpd'])
const lastDrawn = new Map<string, { of: string; token: string }>()
const tokens = new WeakMap<object, string>()
/** A mark that stays the same for as long as nothing changes in a list that would show. */
function tokenOf(kind: string, list: object): string {
  let t = tokens.get(list)
  if (t) return t
  const of = JSON.stringify(list, (k, val) => (UNDRAWN.has(k) ? undefined : val))
  const last = lastDrawn.get(kind)
  t = last?.of === of ? last.token : `${kind}${++idSeq}`
  lastDrawn.set(kind, { of, token: t })
  tokens.set(list, t)
  return t
}
