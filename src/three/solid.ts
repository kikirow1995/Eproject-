// The shapes a building and what is in it are made of: blocks, sheets, slabs, slopes and lengths of cable. Nothing here
// knows about the view or the job as a whole, and none of it needs a screen.

import * as THREE from 'three'
import { outline } from '../geom/arch'
import { bbox, centroid, dist, sub, v } from '../geom/geom'
import { cutOut, type Region } from '../geom/regions'
import { JOIST_CENTRES } from '../geom/voids'
import { ROOF_THICK, endShown, type RoofForm } from '../geom/roof'
import type { RoofHole } from '../geom/roofwindows'
import type { ID, JoistDir, Level, Vec2, Vec3 } from '../model/types'

const UP = new THREE.Vector3(0, 1, 0)

/** Where something stands on plan, turned to run along a direction: x is that way, and z is to the right of it as the plan is looked at. */
export function placed(at: Vec2, d: Vec2, y = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(new THREE.Vector3(d.x, 0, d.y), UP, new THREE.Vector3(-d.y, 0, d.x)).setPosition(at.x, y, at.y)
}

/** A solid block with a plan outline (building-local x, y) standing from height y0 up to y1. */
export function prism(poly: Vec2[], y0: number, y1: number): THREE.BufferGeometry | null {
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

export const toShape = (reg: Region) => {
  const shape = new THREE.Shape(reg[0].map((q) => new THREE.Vector2(q.x, q.y)))
  for (const h of reg.slice(1)) shape.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(q.x, q.y))))
  return shape
}

/** A stretch of wall square-on, or an opening in it: from and to along it, and up it. */
export interface Panel {
  s0: number
  s1: number
  y0: number
  y1: number
  /** The line over the top of it, from the one side to the other, where that is an arch. */
  top?: readonly Vec2[]
}
/** All round one. */
export const ringOf = (g: Panel): Vec2[] => [v(g.s0, g.y0), v(g.s1, g.y0), ...(g.top ? [...g.top].reverse().map((q) => v(q.x, Math.min(g.y1, q.y))) : [v(g.s1, g.y1), v(g.s0, g.y1)])]
/** The face of a wall with its openings cut out. They come in order along it, and none laps over the next. */
export function wallFace(w: Panel, gaps: Panel[]): THREE.Shape[] {
  const e = 0.001
  const rect = ringOf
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
    else for (const q of [v(g.s0, w.y0), ...(g.top ?? [v(g.s0, g.y1), v(g.s1, g.y1)]), v(g.s1, w.y0)]) sh.lineTo(q.x, q.y)
  }
  sh.lineTo(w.s1, w.y0)
  sh.lineTo(w.s1, w.y1)
  sh.lineTo(w.s0, w.y1)
  sh.closePath()
  return [sh]
}

/** Flat sheet for areas on plan (building-local x, y), lying at height 0. */
export function sheet(regions: Region[]): THREE.BufferGeometry | null {
  if (!regions.length) return null
  const g = new THREE.ShapeGeometry(regions.map(toShape))
  g.rotateX(Math.PI / 2)
  return g
}

/** A flat sheet stood on its edge, along a line on plan and from one height up to another. */
export function upright(a: Vec2, b: Vec2, y0: number, y1: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([a.x, y0, a.y, b.x, y0, b.y, b.x, y1, b.y, a.x, y0, a.y, b.x, y1, b.y, a.x, y1, a.y], 3))
  return g
}

/** A slab with the outline of an area on plan, its top at height 0 and `thick` deep. */
export function deck(region: Region, thick: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(toShape(region), { depth: thick, bevelEnabled: false })
  g.rotateX(Math.PI / 2)
  return g
}

/** A flat-sided plate: the outline given is its underside, and it is `thick` deep measured straight up. */
export function plate(pts: THREE.Vector3[], thick: number): THREE.BufferGeometry {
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
export function gableEnd(form: RoofForm, face: number, attic: Level | undefined): THREE.BufferGeometry[] {
  const [a, b] = form.faces[face].pts
  const L = dist(a, b)
  if (L < 0.1) return []
  const d = v((b.x - a.x) / L, (b.y - a.y) / L)
  const along = (q: Vec2) => (q.x - a.x) * d.x + (q.y - a.y) * d.y
  const holes = (attic?.openings ?? [])
    .filter((o) => Math.abs((o.x - a.x) * d.y - (o.y - a.y) * d.x) < 0.3 && Math.abs(Math.cos(o.angle) * d.y - Math.sin(o.angle) * d.x) < 0.1 && along(o) > 0 && along(o) < L)
    .map((o) => {
      const ring = outline(o, along(o))
      return ring.map((q) => v(q.x, attic!.elevation + q.y)).reverse()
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
export function covering(regions: Region[], h: (q: Vec2) => number, thick: number): THREE.BufferGeometry[] {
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
          for (const q of [a, b]) put(q, 0)
          put(b, thick)
          put(a, 0)
          for (const q of [b, a]) put(q, thick)
        })
    flat.dispose()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    return g
  })
}

/** What stands in the holes in a roof: the frame and glass of a roof window, or the walls, window and roof of a dormer. */
export function roofWindowParts(h: RoofHole) {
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
export function rafters(form: RoofForm, over: ID, from: number, shown: Region[][]): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = []
  for (const [face, f] of form.faces.entries()) {
    if (f.kind !== 'slope' || f.levelId !== over || form.parts[f.part].room) continue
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
export const BOARD = 0.022
export const PLASTER = 0.0125
/** How far a ceiling is drawn below the top of its walls. */
export const CEIL_DROP = 0.006

const CUBE = new THREE.BoxGeometry(2, 2, 2)
/** Square-cut blocks, all in one shape: the middle of each, and how far it goes from there. A floor has hundreds of joists, and with a shape made for each of them they were a good part of what it takes to put a building up. */
function blocks(list: { mid: Vec3; half: Vec3 }[]): THREE.BufferGeometry {
  const [at, way, uv, ix] = [...['position', 'normal', 'uv'].map((k) => CUBE.getAttribute(k).array), CUBE.index!.array]
  const [ats, ways, uvs] = [at, way, uv].map((x) => new Float32Array(x.length * list.length))
  const ixs = new Uint32Array(ix.length * list.length)
  list.forEach(({ mid, half }, k) => {
    const from = k * at.length
    for (let i = 0; i < at.length; i += 3) {
      ats[from + i] = Math.fround(at[i] * half.x) + mid.x
      ats[from + i + 1] = Math.fround(at[i + 1] * half.y) + mid.y
      ats[from + i + 2] = Math.fround(at[i + 2] * half.z) + mid.z
    }
    ways.set(way, k * way.length)
    uvs.set(uv, k * uv.length)
    for (let i = 0; i < ix.length; i++) ixs[k * ix.length + i] = ix[i] + from / 3
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(ats, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(ways, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  g.setIndex(new THREE.BufferAttribute(ixs, 1))
  return g
}

/** Joists over an area on plan: a block for each, between two heights, wherever its line crosses the area. */
export function joistBoxes(regions: Region[], dir: JoistDir, y0: number, y1: number): THREE.BufferGeometry[] {
  const out: { mid: Vec3; half: Vec3 }[] = []
  if (y1 - y0 < 0.02) return []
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
        const [y, half] = [(y0 + y1) / 2, (y1 - y0) / 2]
        out.push(dir === 'y' ? { mid: { x: c, y, z: mid }, half: { x: W / 2, y: half, z: len / 2 } } : { mid: { x: mid, y, z: c }, half: { x: len / 2, y: half, z: W / 2 } })
      }
    }
  }
  return out.length ? [blocks(out)] : []
}
/**
 * Give a shape the pattern of what it is faced with, measured out in metres: along it on the level, and up it. Worked
 * out from the way each face looks, so that courses of brick run on level from one piece to the next, round the end of
 * a gable and over the storeys, and tiles run square to the slope they are on. `lift` is how high the shape will be put.
 */
export function mapped(g: THREE.BufferGeometry, lift = 0): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g
  if (flat !== g) g.dispose()
  const at = flat.getAttribute('position')
  const uv = new Float32Array(at.count * 2)
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const n = new THREE.Vector3()
  const along = new THREE.Vector3()
  const up = new THREE.Vector3()
  for (let i = 0; i + 2 < at.count; i += 3) {
    a.fromBufferAttribute(at, i)
    b.fromBufferAttribute(at, i + 1)
    c.fromBufferAttribute(at, i + 2)
    n.subVectors(b, a).cross(up.subVectors(c, a)).normalize()
    if (Math.abs(n.y) > 0.995 || !n.lengthSq()) {
      along.set(1, 0, 0)
      up.set(0, 0, 1)
    } else {
      along.set(n.z, 0, -n.x).normalize()
      // the two sides of a wall, and the two of a slab, are measured the same way
      if (along.x < -1e-6 || (Math.abs(along.x) <= 1e-6 && along.z < 0)) along.negate()
      up.crossVectors(n, along)
      if (up.y < 0) up.negate()
    }
    ;[a, b, c].forEach((q, k) => {
      uv[(i + k) * 2] = q.dot(along)
      uv[(i + k) * 2 + 1] = q.dot(up) + lift * up.y
    })
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return flat
}

/** Trim a 3D path where it rises above `cut`; gaps are returned as holes. */
export function clipPath(path: Vec3[], cut: number): (Vec3 | undefined)[] {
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

/** Level ground, `size` metres each way, with any holes in it, and its pattern measured out in metres. */
export function plain(size: number, holes: Vec2[][] = []): THREE.BufferGeometry {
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

