// A room of glass as it is built: the frame and the panes of its walls, on their low wall or up from the floor, and the bars, the ridge, the
// gutters and the glass of its roof. Frames go in with the door frames of the storey and glass with that of its windows, so that a conservatory
// is drawn in as many goes as the house was without it.

import * as THREE from 'three'
import { closestOnSeg, dist, dot, less, norm, sub, v, type Length, type WallSeg } from '../geom/geom'
import { glassTop, lowWall, panesIn, runsIn } from '../geom/glass'
import { inRegions, type Region } from '../geom/regions'
import type { RoofForm } from '../geom/roof'
import { planeOf } from '../geom/roofwindows'
import { colour } from '../model/fields'
import type { Vec2, WallMake } from '../model/types'
import { rgb, type Heap, type Rgb } from './heap'
import { covering, gableEnd, plate, type Panel } from './solid'

export { glassTop, lowWall }

/** Half of a post, and of how deep the frame is. */
const POST = 0.035
/** The rail along the foot of the glass, and the one along the top that the roof sits on. */
const FOOT = 0.06
const HEAD = 0.075
/** What the low wall is finished with on top: how thick that is, and how far it comes out. */
export const CAP = 0.04
const CAP_OUT = 0.03
/** Glass taller than this has a bar across it, with small panes over that. */
const TALL = 1.25
/** How deep the bars of a roof are under the glass, and how much of them is on top of it. */
const BAR = 0.05
const PROUD = 0.012
/** What is dressed over the top of it, where it comes up against the house, and how far up the wall that goes. */
const LEAD = rgb(0x8b9095)
const UP = 0.13

/** What the frames are painted. A colour from another copy of the app that is none is left out. */
export const frameTone = (make: WallMake | undefined): Rgb => rgb(colour(make?.colour) ?? '#faf8f4')

/** The side of a wall that is as it is out of doors, though a room of glass stands there: whether a face of it that looks `n` is on that side. */
export const isFaced = (w: WallSeg, n: Vec2): boolean => {
  if (!w.faced) return false
  const d = sub(w.b, w.a)
  return dot(n, v(-d.y, d.x)) * w.faced > 0
}
/** Which side of a door or a window that is, as it was drawn, where it is in such a wall. The old way out goes on looking like one. */
export function facedSide(walls: WallSeg[], o: Vec2 & { angle: number }): 1 | -1 | undefined {
  const w = walls.find((x) => x.faced && closestOnSeg(o, x.a, x.b).d < 0.06)
  return w && (isFaced(w, v(-Math.sin(o.angle), Math.cos(o.angle))) ? 1 : -1)
}
/** The glass that a door or a window is in. */
export const glassAt = (walls: WallSeg[], o: Vec2): WallMake | undefined => walls.find((x) => x.make && closestOnSeg(o, x.a, x.b).d < 0.06)?.make

/** A stretch of glass, as it is set out along its wall. */
export interface GlassWall {
  /** Turned to run along it, from its first end and from the floor. */
  at: THREE.Matrix4
  L: number
  /** Half as thick as the wall it stands on, and how much of that it goes on past each end. */
  ext: number
  past: Length
  low: number
  top: number
  make: WallMake
  gaps: Panel[]
}

/** The frame of it, and its panes. */
export function glassWall(w: GlassWall, frame: Heap, panes: THREE.BufferGeometry[]) {
  const { at, L, ext, past, low, top, make, gaps } = w
  const tone = frameTone(make)
  const block = (x0: number, y0: number, x1: number, y1: number, deep = POST) => frame.block(at, x0, y0, -deep, x1, y1, deep, tone)
  const pane = (x0: number, y0: number, x1: number, y1: number) => {
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return
    // it is seen from either side of it, and each of the two is only drawn from its own
    const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => new THREE.Vector3(x, y, 0))
    for (const side of [q, [...q].reverse()]) panes.push(plate(side, 0).applyMatrix4(at))
  }
  const ends: Length = [-POST, L + POST]
  const clear = gaps.filter((g) => g.y1 > low && g.y0 < top)
  const cap = ext + CAP_OUT
  if (low > 0) for (const [a, c] of less([-cap * past[0], L + cap * past[1]], clear.filter((g) => g.y0 < low + CAP).map((g) => [g.s0, g.s1]))) block(a, low, c, low + CAP, cap)
  const foot = low > 0 ? low + CAP : 0
  const head = top - HEAD
  frame.block(at, ends[0], head, -POST * 1.6, ends[1], top, POST * 1.6, tone)
  for (const [a, c] of less(ends, clear.map((g) => [g.s0, g.s1]))) {
    block(a, foot, c, foot + FOOT)
    const n = panesIn(c - a, make)
    for (let i = 0; i <= n; i++) {
      // the posts at the ends of it stand in the corner, or beside the opening; the rest are thinner
      const x = i === 0 ? a + POST : i === n ? c - POST : a + ((c - a) * i) / n
      const half = i === 0 || i === n ? POST : POST * 0.72
      block(x - half, foot + FOOT, x + half, head)
    }
    if (head - foot > TALL) block(a + POST, head - 0.4, c - POST, head - 0.35, POST * 0.8)
    pane(a, foot + FOOT / 2, c, head + 0.02)
  }
  for (const g of clear) {
    const [a, c] = [Math.max(ends[0], g.s0), Math.min(ends[1], g.s1)]
    if (c - a < 0.02) continue
    // over a door, and under and over a window
    if (head - g.y1 > 0.02) {
      block(a, g.y1, c, Math.min(head, g.y1 + 0.05))
      pane(a, g.y1 + 0.03, c, head + 0.02)
    }
    if (g.y0 - foot > 0.05) {
      block(a, foot, c, Math.min(g.y0, foot + FOOT))
      block(a, Math.max(foot, g.y0 - 0.05), c, g.y0)
      pane(a, foot + 0.03, c, g.y0 - 0.02)
    }
  }
}

const P = (q: Vec2, y: number) => new THREE.Vector3(q.x, y, q.y)
/** A length of frame from one place to another, wherever they are: so wide, and so far down and up from the line between them. */
function beam(into: Heap, a: THREE.Vector3, b: THREE.Vector3, wide: number, down: number, up: number, tone: Rgb, aside = 0) {
  const x = b.clone().sub(a)
  const L = x.length()
  if (L < 0.03) return
  x.divideScalar(L)
  const flat = Math.hypot(x.x, x.z)
  const y = flat < 1e-3 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3((-x.x * x.y) / flat, flat, (-x.z * x.y) / flat)
  const z = x.clone().cross(y)
  into.block(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a), 0, -down, aside - wide / 2, L, up, aside + wide / 2, tone)
}

/**
 * The roof of one part of a building where that is glass, and what fills in under the ends of it. `shown`: what there is to see of each
 * slope, on plan. `walls` are those of its storey. `clear` is false for one that is covered in something else, which has only its ends to be made.
 * `sheets`: where what is on the slopes goes, if that is not the glass of the ends.
 */
export function glassRoof(form: RoofForm, part: number, shown: Region[][], walls: WallSeg[], make: WallMake | undefined, clear: boolean, frame: Heap, panes: THREE.BufferGeometry[], ends: THREE.BufferGeometry[], sheets = panes) {
  const tone = frameTone(make)
  const house = form.parts[part].beside
  const done = new Set<string>()
  const near = (q: Vec2) => `${Math.round(q.x * 50)},${Math.round(q.y * 50)}`
  /** The edges of a slope: which way is out of it, and whether that is down the slope, along the foot of it. */
  const round = (reg: Region[], down: Vec2) =>
    reg.flat().flatMap((ring) =>
      ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length]
        const d = norm(sub(q, p))
        const mid = v((p.x + q.x) / 2, (p.y + q.y) / 2)
        const level = Math.abs(dot(d, down)) < 0.02
        const out = inside(v(mid.x - d.y * 0.02, mid.y + d.x * 0.02), ring) ? v(d.y, -d.x) : v(-d.y, d.x)
        return { p, q, d, mid, level, out, foot: level && dot(out, down) > 0 }
      }),
    )
  const gutters = clear ? form.faces.flatMap((f, face) => (f.part === part && f.kind === 'slope' ? round(shown[face], planeOf(f)?.down ?? v(0, 0)).filter((e) => e.foot && dist(e.p, e.q) >= 0.05) : [])) : []
  /** How far a gutter goes on past the end of it: to where it meets the one round the corner. */
  const onTo = (e: { d: Vec2; out: Vec2 }, end: Vec2): number => {
    const next = gutters.find((g) => Math.abs(dot(g.d, e.d)) < 0.999 && (dist(g.p, end) < 0.03 || dist(g.q, end) < 0.03))
    if (!next || dot(sub(next.mid, end), e.out) > 0) return 0.02
    return 0.08 * Math.tan(Math.acos(Math.max(-1, Math.min(1, dot(next.out, e.out)))) / 2)
  }
  form.faces.forEach((f, face) => {
    if (f.part !== part) return
    if (f.kind === 'wall') {
      // the end of a gable, or the side of a lean-to
      const [a, c] = f.pts
      const flat = gableEnd(form, face, undefined)
      if (!make) return void ends.push(...flat)
      for (const g of flat) panes.push(g, turned(g))
      const [L, d] = [dist(a, c), norm(sub(c, a))]
      const top = (s: number) => {
        // how high it goes at a distance along it
        const q = v(a.x + d.x * s, a.y + d.y * s)
        let most = a.h
        for (let i = 1; i < f.pts.length; i++) {
          const [p, r] = [f.pts[i], f.pts[(i + 1) % f.pts.length]]
          const [s0, s1] = [dot(sub(p, a), d), dot(sub(r, a), d)]
          if ((s0 - s) * (s1 - s) <= 0 && Math.abs(s1 - s0) > 1e-6) most = Math.max(most, p.h + ((r.h - p.h) * (s - s0)) / (s1 - s0))
        }
        return { q, most }
      }
      const n = panesIn(L, make)
      for (let i = 1; i < n; i++) {
        const { q, most } = top((L * i) / n)
        if (most - a.h > 0.1 && !house.some((r) => inside(q, r))) beam(frame, P(q, a.h), P(q, most), 0.05, 0.02, 0.03, tone)
      }
      return
    }
    if (!clear) return
    const plane = planeOf(f)
    if (!plane) return
    const reg = shown[face]
    sheets.push(...covering(reg, plane.at, 0.006))
    // the bars up the slope, evenly between one side of it and the other
    const across = v(-plane.down.y, plane.down.x)
    const us = reg.flatMap((r) => r[0].map((q) => dot(q, across)))
    const [u0, u1] = [Math.min(...us), Math.max(...us)]
    const n = panesIn(u1 - u0, make)
    for (let i = 1; i < n; i++) {
      const from = v(across.x * (u0 + ((u1 - u0) * i) / n), across.y * (u0 + ((u1 - u0) * i) / n))
      for (const [s, e] of runsIn(reg, from, plane.down)) {
        const [p, q] = [s, e].map((k) => v(from.x + plane.down.x * k, from.y + plane.down.y * k))
        beam(frame, P(p, plane.at(p)), P(q, plane.at(q)), 0.045, BAR, PROUD, tone)
      }
    }
    // and round the edges of it: the gutter along the foot, the ridge, the hips and the sides
    for (const e of round(reg, plane.down)) {
      const { p, q, d, mid, level, out, foot } = e
      const key = [near(p), near(q)].sort().join('|')
      if (dist(p, q) < 0.05 || done.has(key)) continue
      done.add(key)
      const [a, c] = [P(p, plane.at(p)), P(q, plane.at(q))]
      const wall = walls.find((x) => !x.make && closestOnSeg(mid, x.a, x.b).d < 0.03 && Math.abs(dot(norm(sub(x.b, x.a)), d)) > 0.999)
      if (wall) {
        // up against the house: a bar along the face of the wall, and the lead over it, as far up as there is a wall. What goes up past the roof of a low house ends there as it does at its other end
        const by = (k: number) => (e: THREE.Vector3) => e.clone().add(new THREE.Vector3(-out.x * k, 0, -out.y * k))
        const face = wall.thickness / 2 + 0.014
        const [low, high] = a.y < c.y ? [a, c] : [c, a]
        const behind = form.parts.find((x, i) => i !== part && inRegions(v(mid.x + out.x * 0.3, mid.y + out.y * 0.3), [x.area]))
        const most = (!behind ? form.base : behind.roof.kind === 'flat' ? behind.top : behind.base) - UP
        const to = high.y <= most ? high : low.clone().lerp(high, Math.max(0, most - low.y) / (high.y - low.y || 1))
        beam(frame, by(face + 0.028)(low), by(face + 0.028)(to), 0.06, BAR + 0.01, 0.03, tone)
        beam(frame, by(face + 0.004)(low), by(face + 0.004)(to), 0.008, 0, UP, LEAD)
        beam(frame, to, high, level ? 0.11 : 0.075, BAR + 0.01, 0.025, tone)
      } else if (foot) {
        const [k0, k1] = [onTo(e, p), onTo(e, q)]
        beam(frame, P(v(p.x - d.x * k0, p.y - d.y * k0), a.y), P(v(q.x + d.x * k1, q.y + d.y * k1), c.y), 0.1, 0.075, 0.025, tone, dot(out, v(-d.y, d.x)) * 0.03)
      } else beam(frame, a, c, level ? 0.11 : 0.075, BAR + 0.01, level ? 0.035 : 0.025, tone)
    }
  })
}

const inside = (q: Vec2, reg: Vec2[] | Region): boolean => {
  const ring = Array.isArray(reg[0]) ? (reg as Region)[0] : (reg as Vec2[])
  let is = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i].y > q.y !== ring[j].y > q.y && q.x < ((ring[j].x - ring[i].x) * (q.y - ring[i].y)) / (ring[j].y - ring[i].y) + ring[i].x) is = !is
  return is
}

/** The same shape to be seen from its other side. */
function turned(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const at = g.getAttribute('position')
  const pos: number[] = []
  for (let i = 0; i < at.count; i += 3) for (const k of [i + 2, i + 1, i]) pos.push(at.getX(k), at.getY(k), at.getZ(k))
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.computeVertexNormals()
  return out
}
