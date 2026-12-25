// Many small shapes put together into one, so that they are drawn in one go: each in its own colour, with a glow of its
// own if it is a lamp. Where each of them went is remembered, so that a lamp can be lit and a switch pressed without
// anything being built again.

import * as THREE from 'three'
import type { Vec3 } from '../model/types'

/** A shape to be put down any number of times: its corners, the way each of them looks, and the triangles between them. */
export interface Form {
  at: Float32Array
  way: Float32Array
  ix: Uint32Array
}

/** A colour as it is worked with in the light, each part from 0 to 1. */
export type Rgb = readonly [number, number, number]
const tints = new Map<string, Rgb>()
export function rgb(c: number | string, k = 1): Rgb {
  const key = `${c}|${k}`
  let t = tints.get(key)
  if (!t) {
    const x = new THREE.Color(c)
    tints.set(key, (t = [x.r * k, x.g * k, x.b * k]))
  }
  return t
}
const DARK: Rgb = [0, 0, 0]

/** Take a shape made with three.js into one of these. It is used up. */
export function formOf(...parts: THREE.BufferGeometry[]): Form {
  let n = 0
  let m = 0
  for (const g of parts) {
    if (!g.getAttribute('normal')) g.computeVertexNormals()
    const count = g.getAttribute('position').count
    n += count
    m += g.index ? g.index.count : count
  }
  const out: Form = { at: new Float32Array(n * 3), way: new Float32Array(n * 3), ix: new Uint32Array(m) }
  let v = 0
  let i = 0
  for (const g of parts) {
    const at = g.getAttribute('position')
    const way = g.getAttribute('normal')
    for (let k = 0; k < at.count; k++) {
      out.at.set([at.getX(k), at.getY(k), at.getZ(k)], (v + k) * 3)
      out.way.set([way.getX(k), way.getY(k), way.getZ(k)], (v + k) * 3)
    }
    const count = g.index ? g.index.count : at.count
    for (let k = 0; k < count; k++) out.ix[i++] = v + (g.index ? g.index.getX(k) : k)
    v += at.count
    g.dispose()
  }
  return out
}

/** Where something stands: a place, and which way round, turned about the upright. */
export interface Stand {
  x: number
  y: number
  z: number
  turn: number
}

/** The part of a heap that one shape takes up. */
export interface Span {
  heap: Heap
  from: number
  count: number
}

/** What a glow is halved by to be kept in a byte: a lamp shines brighter than white. */
const GLOW = 2

const grown = <A extends Float32Array | Uint8Array | Int8Array | Uint32Array>(a: A, need: number): A => {
  if (a.length >= need) return a
  const b = new (a.constructor as new (n: number) => A)(Math.max(need, a.length * 2))
  b.set(a as never)
  return b
}
const byte = (x: number) => (x <= 0 ? 0 : x >= 1 ? 255 : Math.round(x * 255))

/** Round a length of cable: six corners will do for something this thin. */
const ROUND = Array.from({ length: 6 }, (_, i): [number, number] => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)])

/** The six sides of a block: which way each looks, and its corners as one end or the other of the block, in order round it. */
const SIDES: { n: Rgb; c: [0 | 1, 0 | 1, 0 | 1][] }[] = [
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
]

export class Heap {
  private at = new Float32Array(3 * 256)
  private way = new Int8Array(4 * 256)
  private tone = new Uint8Array(4 * 256)
  private glow = new Uint8Array(4 * 256)
  private ix = new Uint32Array(6 * 256)
  private n = 0
  private m = 0
  private mesh?: THREE.Mesh<THREE.BufferGeometry>

  get empty() {
    return this.n === 0
  }

  private room(n: number, m: number) {
    this.at = grown(this.at, (this.n + n) * 3)
    this.way = grown(this.way, (this.n + n) * 4)
    this.tone = grown(this.tone, (this.n + n) * 4)
    this.glow = grown(this.glow, (this.n + n) * 4)
    this.ix = grown(this.ix, this.m + m)
  }

  /** Put one down where it stands. */
  add(f: Form, s: Stand, tone: Rgb, glow: Rgb = DARK): Span {
    const span: Span = { heap: this, from: this.n, count: f.at.length / 3 }
    this.room(span.count, f.ix.length)
    this.set(span, f, s)
    for (let i = 0; i < f.ix.length; i++) this.ix[this.m + i] = this.n + f.ix[i]
    this.n += span.count
    this.m += f.ix.length
    this.paint(span, tone, glow)
    return span
  }

  /** A square-cut block between two corners, in the space `m` stands for (which may be moved and turned, but not stretched). */
  block(m: THREE.Matrix4, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tone: Rgb, sides = SIDES) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return
    const e = m.elements
    const span: Span = { heap: this, from: this.n, count: sides.length * 4 }
    this.room(span.count, sides.length * 6)
    for (const s of sides) {
      const nx = e[0] * s.n[0] + e[4] * s.n[1] + e[8] * s.n[2]
      const ny = e[1] * s.n[0] + e[5] * s.n[1] + e[9] * s.n[2]
      const nz = e[2] * s.n[0] + e[6] * s.n[1] + e[10] * s.n[2]
      for (const c of s.c) {
        const x = c[0] ? x1 : x0
        const y = c[1] ? y1 : y0
        const z = c[2] ? z1 : z0
        const i = this.n * 3
        this.at[i] = e[0] * x + e[4] * y + e[8] * z + e[12]
        this.at[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
        this.at[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
        const j = this.n * 4
        this.way[j] = Math.round(nx * 127)
        this.way[j + 1] = Math.round(ny * 127)
        this.way[j + 2] = Math.round(nz * 127)
        this.n++
      }
      const a = this.n - 4
      this.ix.set([a, a + 1, a + 2, a, a + 2, a + 3], this.m)
      this.m += 6
    }
    this.paint(span, tone, DARK)
  }

  /**
   * A round bar from one place to the next, open at its ends and a touch longer than it need be, so that two of them
   * meet at a corner. `through` is how much of it shows where something is in front of it, for a mesh drawn that way.
   */
  bar(a: Vec3, b: Vec3, r: number, tone: Rgb, glow: Rgb = DARK, through = 1) {
    let [x, y, z] = [b.x - a.x, b.y - a.y, b.z - a.z]
    const L = Math.hypot(x, y, z)
    if (L < 0.004) return
    ;[x, y, z] = [x / L, y / L, z / L]
    // two ways square to it, and to one another
    let [ux, uy, uz] = Math.abs(y) > 0.9 ? [0, z, -y] : [z, 0, -x]
    const u = Math.hypot(ux, uy, uz)
    ;[ux, uy, uz] = [ux / u, uy / u, uz / u]
    const [wx, wy, wz] = [y * uz - z * uy, z * ux - x * uz, x * uy - y * ux]
    const span: Span = { heap: this, from: this.n, count: 12 }
    this.room(12, 36)
    for (const [end, over] of [[a, -r / 2], [b, r / 2]] as const)
      for (const [c, s] of ROUND) {
        const [nx, ny, nz] = [ux * c + wx * s, uy * c + wy * s, uz * c + wz * s]
        this.at.set([end.x + x * over + nx * r, end.y + y * over + ny * r, end.z + z * over + nz * r], this.n * 3)
        this.way.set([Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127)], this.n * 4)
        this.n++
      }
    for (let i = 0; i < 6; i++) {
      const [p, q] = [span.from + i, span.from + ((i + 1) % 6)]
      this.ix.set([p, q, q + 6, p, q + 6, p + 6], this.m)
      this.m += 6
    }
    this.paint(span, tone, glow)
    if (through < 1) for (let j = span.from * 4 + 3; j < (span.from + 12) * 4; j += 4) this.tone[j] = byte(through)
  }

  /** A shape in its place again, or another like it with as many corners: a rocker the other way over. */
  set(s: Span, f: Form, to: Stand) {
    const c = Math.cos(to.turn)
    const d = Math.sin(to.turn)
    for (let k = 0; k < s.count; k++) {
      const i = (s.from + k) * 3
      const j = (s.from + k) * 4
      const x = f.at[k * 3]
      const z = f.at[k * 3 + 2]
      this.at[i] = to.x + x * c + z * d
      this.at[i + 1] = to.y + f.at[k * 3 + 1]
      this.at[i + 2] = to.z - x * d + z * c
      const nx = f.way[k * 3]
      const nz = f.way[k * 3 + 2]
      this.way[j] = Math.round((nx * c + nz * d) * 127)
      this.way[j + 1] = Math.round(f.way[k * 3 + 1] * 127)
      this.way[j + 2] = Math.round((nz * c - nx * d) * 127)
    }
    this.changed(s, 'position', 3)
    this.changed(s, 'normal', 4)
  }

  /** Give a shape another colour, or have it shine or stop shining. */
  paint(s: Span, tone: Rgb, glow: Rgb = DARK) {
    const [r, g, b] = [byte(tone[0]), byte(tone[1]), byte(tone[2])]
    const [u, v, w] = [byte(glow[0] / GLOW), byte(glow[1] / GLOW), byte(glow[2] / GLOW)]
    for (let j = s.from * 4; j < (s.from + s.count) * 4; j += 4) {
      this.tone[j] = r
      this.tone[j + 1] = g
      this.tone[j + 2] = b
      this.tone[j + 3] = 255
      this.glow[j] = u
      this.glow[j + 1] = v
      this.glow[j + 2] = w
    }
    this.changed(s, 'color', 4)
    this.changed(s, 'glow', 4)
  }

  /** Only what has changed is sent to the graphics card. */
  private changed(s: Span, name: string, each: number) {
    const a = this.mesh?.geometry.getAttribute(name) as THREE.BufferAttribute | undefined
    if (!a) return
    a.addUpdateRange(s.from * each, s.count * each)
    a.needsUpdate = true
  }

  /** All of it as one mesh. Nothing comes back if nothing was put in. */
  made<M extends THREE.Material>(mat: M, data?: object): THREE.Mesh<THREE.BufferGeometry, M> | undefined {
    if (!this.n) return undefined
    // cut down to what was used: the mesh goes on reading these, and so do later changes to it
    this.at = this.at.slice(0, this.n * 3)
    this.way = this.way.slice(0, this.n * 4)
    this.tone = this.tone.slice(0, this.n * 4)
    this.glow = this.glow.slice(0, this.n * 4)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(this.way, 4, true))
    g.setAttribute('color', new THREE.BufferAttribute(this.tone, 4, true))
    g.setAttribute('glow', new THREE.BufferAttribute(this.glow, 4, true))
    g.setIndex(new THREE.BufferAttribute(this.n < 65536 ? Uint16Array.from(this.ix.subarray(0, this.m)) : this.ix.slice(0, this.m), 1))
    this.ix = new Uint32Array(0)
    const mesh = new THREE.Mesh(g, mat)
    if (data) mesh.userData = data
    this.mesh = mesh
    return mesh
  }
}
