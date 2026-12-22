// The garden in 3D: every surface at its own height with its own finish,
// sides carried down so raised and sunken ground reads as solid, steps as real
// treads, and the fences, hedges and walls that stand round them.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { pointInPoly } from '../geom/geom'
import { merge, overlap, subtract, type Region } from '../geom/regions'
import { GROUND_KIND, groundFloor, groundHeight, groundPieces, heightIn, isLine, slopes, type GroundPiece, type Patch } from '../model/ground'
import type { Ground, GroundKind, Project, Road, Vec2 } from '../model/types'

/** How far below its nominal height a surface is laid, so that paths and floors at the same height lie cleanly over it. */
const SINK = 0.01

function canvas(size: number, base: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = base
  g.fillRect(0, 0, size, size)
  return [c, g]
}

function finish(c: HTMLCanvasElement, tile: number): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.repeat.set(1 / tile, 1 / tile)
  t.anisotropy = 4
  return t
}

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

/** Speckle that wraps cleanly at the edges of the tile. */
function speckle(g: CanvasRenderingContext2D, size: number, n: number, seed: number, colours: string[], min = 1, max = 4) {
  const rnd = rng(seed)
  for (let i = 0; i < n; i++) {
    const x = rnd() * size
    const y = rnd() * size
    const r = min + rnd() * (max - min)
    g.fillStyle = colours[Math.floor(rnd() * colours.length)]
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) g.fillRect(x + ox, y + oy, r, r)
  }
}

type Finish = GroundKind | 'earth' | 'brick' | 'leaf' | 'panel'
/** Drawn once and kept: a finish thrown away with the mesh it was on is simply sent to the graphics card again. */
const DRAWN = new Map<Finish, THREE.CanvasTexture>()
function texture(kind: Finish): THREE.CanvasTexture {
  let t = DRAWN.get(kind)
  if (!t) {
    t = draw(kind)
    DRAWN.set(kind, t)
  }
  return t
}

function draw(kind: Finish): THREE.CanvasTexture {
  switch (kind) {
    case 'lawn': {
      // a mown lawn: stripes a metre wide, and finer than the rough grass beyond it
      const [c, g] = canvas(256, '#6aa152')
      g.fillStyle = 'rgba(255,255,255,.07)'
      g.fillRect(0, 0, 128, 256)
      speckle(g, 256, 3200, 11, ['rgba(50,110,45,.16)', 'rgba(150,200,110,.14)', 'rgba(90,150,70,.18)'], 1, 3)
      return finish(c, 2)
    }
    case 'patio': {
      const [c, g] = canvas(256, '#c9c3b6')
      const rnd = rng(5)
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '80,70,50'},${0.04 + rnd() * 0.08})`
          g.fillRect(i * 128, j * 128, 128, 128)
        }
      speckle(g, 256, 900, 3, ['rgba(120,110,95,.12)', 'rgba(255,255,255,.1)'], 1, 3)
      g.fillStyle = '#8d877a'
      for (const q of [0, 128]) {
        g.fillRect(q, 0, 3, 256)
        g.fillRect(0, q, 256, 3)
      }
      return finish(c, 1.2)
    }
    case 'decking': {
      const [c, g] = canvas(256, '#b08a5c')
      const n = 8
      const rnd = rng(9)
      for (let i = 0; i < n; i++) {
        const y = (i * 256) / n
        g.fillStyle = `rgba(${rnd() > 0.5 ? '255,235,200' : '70,45,20'},${0.05 + rnd() * 0.1})`
        g.fillRect(0, y, 256, 256 / n)
        // the grooves along each board
        g.fillStyle = 'rgba(60,40,20,.28)'
        for (let k = 1; k < 5; k++) g.fillRect(0, y + (k * 256) / n / 5, 256, 1)
        g.fillStyle = 'rgba(40,25,10,.8)'
        g.fillRect(0, y, 256, 2.5)
        g.fillRect((i * 97) % 256, y, 2, 256 / n)
      }
      return finish(c, 1.12)
    }
    case 'paving': {
      const [c, g] = canvas(256, '#b8846a')
      const rnd = rng(21)
      const bw = 64
      const bh = 32
      for (let j = 0; j < 8; j++)
        for (let i = -1; i < 5; i++) {
          const x = i * bw + (j % 2 ? bw / 2 : 0)
          g.fillStyle = `rgba(${rnd() > 0.5 ? '255,220,190' : '90,40,25'},${0.05 + rnd() * 0.16})`
          g.fillRect(x, j * bh, bw, bh)
          g.strokeStyle = 'rgba(70,45,35,.75)'
          g.lineWidth = 2
          g.strokeRect(x, j * bh, bw, bh)
        }
      return finish(c, 0.8)
    }
    case 'gravel': {
      const [c, g] = canvas(256, '#cfc6ad')
      speckle(g, 256, 2600, 17, ['#a69c82', '#b9af95', '#e2dac4', '#8f866e', '#d8cfb6'], 2, 5)
      return finish(c, 1)
    }
    case 'bed':
    case 'earth': {
      const [c, g] = canvas(128, kind === 'bed' ? '#6b4a2e' : '#7a6046')
      speckle(g, 128, 700, 29, ['rgba(40,25,10,.3)', 'rgba(150,110,70,.25)', 'rgba(90,60,35,.3)'], 1, 4)
      return finish(c, 1)
    }
    case 'pond': {
      const [c, g] = canvas(256, '#4f93bb')
      const rnd = rng(31)
      g.strokeStyle = 'rgba(210,235,250,.35)'
      g.lineWidth = 2
      for (let i = 0; i < 26; i++) {
        const x = rnd() * 256
        const y = rnd() * 256
        const w = 18 + rnd() * 30
        for (const ox of [-256, 0, 256]) {
          g.beginPath()
          g.moveTo(x + ox, y)
          g.quadraticCurveTo(x + ox + w / 2, y - 5, x + ox + w, y)
          g.stroke()
        }
      }
      return finish(c, 2)
    }
    case 'brick': {
      const [c, g] = canvas(256, '#a4553c')
      const rnd = rng(41)
      const bw = 64
      const bh = 21.33
      for (let j = 0; j < 12; j++)
        for (let i = -1; i < 5; i++) {
          const x = i * bw + (j % 2 ? bw / 2 : 0)
          g.fillStyle = `rgba(${rnd() > 0.5 ? '255,200,170' : '60,20,10'},${0.04 + rnd() * 0.16})`
          g.fillRect(x, j * bh, bw, bh)
          g.strokeStyle = 'rgba(215,205,190,.85)'
          g.lineWidth = 2
          g.strokeRect(x, j * bh, bw, bh)
        }
      return finish(c, 0.9)
    }
    case 'leaf': {
      const [c, g] = canvas(128, '#48783c')
      speckle(g, 128, 900, 51, ['rgba(30,70,25,.5)', 'rgba(120,170,90,.45)', 'rgba(70,120,55,.5)'], 2, 6)
      return finish(c, 0.8)
    }
    case 'panel': {
      // feather-edge boards, upright
      const [c, g] = canvas(128, '#8b6a45')
      const rnd = rng(61)
      for (let i = 0; i < 8; i++) {
        g.fillStyle = `rgba(${rnd() > 0.5 ? '255,230,190' : '50,30,10'},${0.05 + rnd() * 0.12})`
        g.fillRect(i * 16, 0, 16, 128)
        g.fillStyle = 'rgba(45,28,12,.7)'
        g.fillRect(i * 16, 0, 1.5, 128)
      }
      return finish(c, 0.96)
    }
    default: {
      const [c, g] = canvas(64, '#a9a69c')
      speckle(g, 64, 160, 71, ['rgba(80,80,70,.15)', 'rgba(255,255,255,.12)'], 1, 3)
      return finish(c, 0.6)
    }
  }
}

/** The colour of the sides of a surface that stands up out of the ground, or of the ground cut away beside a sunken one. */
const SIDE: Record<GroundKind, number> = {
  lawn: 0x8a7a66,
  patio: 0x9d978b,
  decking: 0x7f5f3d,
  paving: 0x8f6654,
  gravel: 0x9c9482,
  bed: 0x6f5137,
  pond: 0x5a6f78,
  steps: 0x8f8c83,
  fence: 0x8b6a45,
  hedge: 0x48783c,
  gwall: 0x9a8f86,
}

export interface GardenBuilt {
  group: THREE.Group
  /** The surfaces that can be walked on: a tap on one of them is somewhere to walk to. */
  tops: THREE.Object3D[]
}

/** Build the whole garden. `openMap` is the rough grass of the ground beyond what has been laid. */
export function buildGarden(p: Project, openMap: THREE.Texture): GardenBuilt {
  const group = new THREE.Group()
  const tops: THREE.Object3D[] = []
  const list = p.ground ?? []
  if (!list.length) return { group, tops }
  const floor = groundFloor(p)
  const { pieces, open } = groundPieces(p)
  const topMats = new Map<string, THREE.Material>()
  const sideMats = new Map<number, THREE.Material>()
  const topMat = (kind: GroundKind) => {
    let m = topMats.get(kind)
    if (!m) {
      m = new THREE.MeshLambertMaterial({ map: texture(kind) })
      topMats.set(kind, m)
    }
    return m
  }
  const sideMat = (colour: number) => {
    let m = sideMats.get(colour)
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: colour })
      sideMats.set(colour, m)
    }
    return m
  }

  /** One patch of a surface: its top, and its sides carried down below everything. */
  const lay = (patch: Patch, height: (at: Vec2) => number, top: THREE.Material, side: THREE.Material) => {
    const [outer, ...holes] = patch
    const sh = new THREE.Shape(outer.map((q) => new THREE.Vector2(q.x, -q.y)))
    for (const h of holes) sh.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(q.x, -q.y))))
    const geo = new THREE.ShapeGeometry(sh)
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setZ(i, height({ x: pos.getX(i), y: -pos.getY(i) }))
    geo.rotateX(-Math.PI / 2)
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, top)
    mesh.userData = { t: 'ground' }
    group.add(mesh)
    tops.push(mesh)

    // the sides: each faces out of the patch, so two that share an edge never fight
    const verts: number[] = []
    const norms: number[] = []
    patch.forEach((ringPts, ri) => {
      const n = ringPts.length
      if (n < 3) return
      // which way is out: try a point just to one side of the longest edge
      let best = 0
      let bestLen = 0
      for (let i = 0; i < n; i++) {
        const a = ringPts[i]
        const b = ringPts[(i + 1) % n]
        const L = Math.hypot(b.x - a.x, b.y - a.y)
        if (L > bestLen) {
          bestLen = L
          best = i
        }
      }
      if (bestLen < 1e-6) return
      const a0 = ringPts[best]
      const b0 = ringPts[(best + 1) % n]
      const ex = (b0.x - a0.x) / bestLen
      const ey = (b0.y - a0.y) / bestLen
      const probe = { x: (a0.x + b0.x) / 2 - ey * 0.002, y: (a0.y + b0.y) / 2 + ex * 0.002 }
      // left of the edge is inside this ring: for the outline that is inside the patch, for a hole it is outside it
      const leftInRing = pointInPoly(probe, ringPts)
      const outIsLeft = ri === 0 ? !leftInRing : leftInRing
      for (let i = 0; i < n; i++) {
        const a = ringPts[i]
        const b = ringPts[(i + 1) % n]
        const L = Math.hypot(b.x - a.x, b.y - a.y)
        if (L < 1e-6) continue
        const ya = height(a)
        const yb = height(b)
        if (ya <= floor + 1e-6 && yb <= floor + 1e-6) continue
        let nx = -(b.y - a.y) / L
        let nz = (b.x - a.x) / L
        if (!outIsLeft) {
          nx = -nx
          nz = -nz
        }
        // two triangles, wound so that they face the way the normal points
        const A = [a.x, ya, a.y]
        const B = [b.x, yb, b.y]
        const C = [b.x, floor, b.y]
        const D = [a.x, floor, a.y]
        // the way triangle A-B-C faces: (B−A)×(C−A), of which only the level part matters here
        const ux = B[0] - A[0]
        const uy = B[1] - A[1]
        const uz = B[2] - A[2]
        const wx = C[0] - A[0]
        const wy = C[1] - A[1]
        const wz = C[2] - A[2]
        const fx = uy * wz - uz * wy
        const fz = ux * wy - uy * wx
        const tri = fx * nx + fz * nz > 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]
        for (const q of tri) {
          verts.push(q[0], q[1], q[2])
          norms.push(nx, 0, nz)
        }
      }
    })
    if (verts.length) {
      const sg = new THREE.BufferGeometry()
      sg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
      sg.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3))
      const sm = new THREE.Mesh(sg, side)
      sm.userData = { t: 'ground' }
      group.add(sm)
    }
  }

  for (const piece of pieces) {
    const g = piece.g
    const h = piece.tread !== undefined ? () => piece.tread! - SINK : (at: Vec2) => heightIn(g, at) - SINK
    for (const patch of piece.patches) lay(patch, h, topMat(g.kind), sideMat(SIDE[g.kind]))
    if (g.kind === 'bed') plant(group, piece.patches, (at) => heightIn(g, at) - SINK)
  }
  // the rough grass left around what has been laid
  const openMat = new THREE.MeshLambertMaterial({ map: openMap })
  for (const patch of open) lay(patch, () => -0.03, openMat, sideMat(0x7a6046))

  for (const g of list) if (isLine(g) && g.pts.length >= 2) stand(group, p, g)
  return { group, tops }
}

/** The strip of ground a road or path covers, or the shape of a yard. */
export function roadArea(r: Road): Region[] {
  if (r.kind === 'parking') return merge([r.pts])
  const parts: Vec2[][] = []
  const w = r.width / 2
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1]
    const b = r.pts[i]
    const L = Math.hypot(b.x - a.x, b.y - a.y)
    if (L < 0.01) continue
    const n = { x: (-(b.y - a.y) / L) * w, y: ((b.x - a.x) / L) * w }
    parts.push([
      { x: a.x + n.x, y: a.y + n.y },
      { x: b.x + n.x, y: b.y + n.y },
      { x: b.x - n.x, y: b.y - n.y },
      { x: a.x - n.x, y: a.y - n.y },
    ])
    // round the corners off
    if (i < r.pts.length - 1) parts.push(Array.from({ length: 20 }, (_, k) => ({ x: b.x + Math.cos((k * Math.PI) / 10) * w, y: b.y + Math.sin((k * Math.PI) / 10) * w })))
  }
  return merge(parts)
}

/**
 * A road, or a mark on one, laid over ground that has been raised, sunk or sloped: cut up along
 * the edges of what it crosses, each piece at the height of the ground there.
 * Null where it is all on the level, and can simply be laid flat.
 */
export function drape(area: Region[], pieces: GroundPiece[]): { patch: Patch; height: (at: Vec2) => number }[] | null {
  const out: { patch: Patch; height: (at: Vec2) => number }[] = []
  let left = area
  for (const x of pieces) {
    const g = x.g
    if (!slopes(g) && Math.abs(g.level) < 1e-6) continue
    const on = overlap(left, x.patches)
    if (!on.length) continue
    const height = x.tread !== undefined ? () => x.tread! : (at: Vec2) => heightIn(g, at)
    for (const patch of on) out.push({ patch, height })
    left = subtract(left, x.patches)
  }
  if (!out.length) return null
  for (const patch of left) out.push({ patch, height: () => 0 })
  return out
}

/** One draped piece as a shape in the scene, `lift` above the ground it lies on. */
export function drapedShape(patch: Patch, height: (at: Vec2) => number, lift: number): THREE.BufferGeometry {
  const [outer, ...holes] = patch
  const sh = new THREE.Shape(outer.map((q) => new THREE.Vector2(q.x, -q.y)))
  for (const h of holes) sh.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(q.x, -q.y))))
  const geo = new THREE.ShapeGeometry(sh)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) pos.setZ(i, height({ x: pos.getX(i), y: -pos.getY(i) }) + lift)
  geo.computeVertexNormals()
  return geo
}

/** Shrubs and a few flowers scattered over a bed: always in the same places for the same bed. */
function plant(group: THREE.Group, patches: Patch[], height: (at: Vec2) => number) {
  const greens: THREE.BufferGeometry[] = []
  const blooms: THREE.BufferGeometry[] = []
  let seed = 97
  for (const patch of patches) {
    const outer = patch[0]
    const xs = outer.map((q) => q.x)
    const ys = outer.map((q) => q.y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const area = (maxX - minX) * (maxY - minY)
    const want = Math.max(2, Math.min(60, Math.round(area * 1.6)))
    const rnd = rng((seed += 13))
    let made = 0
    for (let tries = 0; tries < want * 6 && made < want; tries++) {
      const at = { x: minX + rnd() * (maxX - minX), y: minY + rnd() * (maxY - minY) }
      if (!pointInPoly(at, outer) || patch.slice(1).some((h) => pointInPoly(at, h))) continue
      const r = 0.12 + rnd() * 0.22
      const y = height(at)
      const s = new THREE.IcosahedronGeometry(r, 1)
      s.scale(1, 0.8 + rnd() * 0.5, 1)
      s.translate(at.x, y + r * 0.7, at.y)
      greens.push(s)
      if (rnd() > 0.45) {
        const f = new THREE.IcosahedronGeometry(0.035 + rnd() * 0.03, 0)
        f.translate(at.x + (rnd() - 0.5) * r, y + r * 1.5, at.y + (rnd() - 0.5) * r)
        blooms.push(f)
      }
      made++
    }
  }
  const add = (parts: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (!parts.length) return
    const merged = mergeGeometries(parts, false)
    parts.forEach((q) => q.dispose())
    if (merged) group.add(new THREE.Mesh(merged, mat))
  }
  add(greens, new THREE.MeshLambertMaterial({ color: 0x4d8a42 }))
  add(blooms, new THREE.MeshLambertMaterial({ color: 0xe8679a, emissive: 0x4a1028, emissiveIntensity: 0.4 }))
}

/** A fence, hedge or garden wall, stood on whatever ground it runs over. */
function stand(group: THREE.Group, p: Project, g: Ground) {
  const info = GROUND_KIND[g.kind]
  const thick = info.thick ?? 0.1
  const tall = Math.max(0.05, g.level)
  const mat =
    g.kind === 'fence'
      ? new THREE.MeshLambertMaterial({ map: texture('panel') })
      : g.kind === 'hedge'
        ? new THREE.MeshLambertMaterial({ map: texture('leaf') })
        : new THREE.MeshLambertMaterial({ map: texture('brick') })
  const dark = new THREE.MeshLambertMaterial({ color: g.kind === 'fence' ? 0x5f4628 : 0xb9b2a6 })
  const bodies: THREE.BufferGeometry[] = []
  const trims: THREE.BufferGeometry[] = []
  for (let i = 1; i < g.pts.length; i++) {
    const a = g.pts[i - 1]
    const b = g.pts[i]
    const L = Math.hypot(b.x - a.x, b.y - a.y)
    if (L < 0.02) continue
    // in bays, so that a run over sloping or stepped ground follows it
    const bays = Math.max(1, Math.round(L / 1.8))
    const rot = -Math.atan2(b.y - a.y, b.x - a.x)
    for (let k = 0; k < bays; k++) {
      const t0 = k / bays
      const t1 = (k + 1) / bays
      const s0 = { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 }
      const s1 = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }
      const mid = { x: (s0.x + s1.x) / 2, y: (s0.y + s1.y) / 2 }
      const y0 = groundHeight(p, s0)
      const y1 = groundHeight(p, s1)
      const ym = groundHeight(p, mid)
      const base = Math.min(y0, y1, ym) - 0.05
      const top = Math.max(y0, y1, ym) + tall
      const len = L / bays
      const box = new THREE.BoxGeometry(len + (g.kind === 'fence' ? 0 : 0.001), top - base, thick)
      // the pattern runs at its true size along the length and up the height
      const uv = box.attributes.uv as THREE.BufferAttribute
      for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * len, uv.getY(q) * (top - base))
      box.rotateY(rot)
      box.translate(mid.x, (top + base) / 2, mid.y)
      bodies.push(box)
      if (g.kind === 'fence') {
        const post = new THREE.BoxGeometry(0.1, top - base + 0.06, 0.1)
        post.translate(s0.x, (top + base) / 2 + 0.03, s0.y)
        trims.push(post)
        if (k === bays - 1) {
          const end = new THREE.BoxGeometry(0.1, top - base + 0.06, 0.1)
          end.translate(s1.x, (top + base) / 2 + 0.03, s1.y)
          trims.push(end)
        }
      } else if (g.kind === 'gwall') {
        const cope = new THREE.BoxGeometry(len + 0.02, 0.05, thick + 0.06)
        cope.rotateY(rot)
        cope.translate(mid.x, top + 0.025, mid.y)
        trims.push(cope)
      }
    }
  }
  const add = (parts: THREE.BufferGeometry[], m: THREE.Material) => {
    if (!parts.length) return
    const merged = mergeGeometries(parts, false)
    parts.forEach((q) => q.dispose())
    if (merged) group.add(new THREE.Mesh(merged, m))
  }
  add(bodies, mat)
  add(trims, dark)
}
