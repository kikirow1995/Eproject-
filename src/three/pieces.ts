// The parts of a building that were put in one at a time (see ../model/fabric.ts): pillars, beams, sections of a wall that are faced
// otherwise or stand out from it, and ceilings left open to the joists. They are in real brick, stone, render, steel and wood, with the
// pattern running on from the wall that they are on: each is made in the building's own plan, and not turned into place after.
//
// A storey has all of its own in here. They are put up again when one of them changes, which is never many.

import * as THREE from 'three'
import { worldPos } from '../elec/routes'
import { fromSite, levelAbove, norm, v } from '../geom/geom'
import { inRegions, levelFootprint } from '../geom/regions'
import { sectionFace } from '../geom/section'
import { roomJoists } from '../geom/voids'
import { fabricOf, FLUSH, OWN_TONE, takesFixings, type Fabric } from '../model/fabric'
import { colour } from '../model/fields'
import { shelfNow } from '../model/library'
import { footprint } from '../model/stand'
import type { Asset, Building, ID, Level, Project, Vec3 } from '../model/types'
import { finder } from './coverings'
import type { Grip } from './grip'
import { rgb, type Rgb } from './heap'
import { mergedMesh } from './mesh'
import type { Paint } from './paint'
import { BOARD, CEIL_DROP, joistBoxes, mapped, placed, sheet, toShape } from './solid'

/** How deep there is to look up into where there is only a roof over the ceiling. */
const LOFT = 0.15

const toned = (g: THREE.BufferGeometry, c: Rgb): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g
  if (flat !== g) g.dispose()
  flat.deleteAttribute('uv')
  const n = flat.getAttribute('position').count
  const tone = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) tone.set(c, i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(tone, 3))
  return flat
}

/** A length of rolled steel, stood on its end: two flanges with a web between them. `w` is how broad the flanges are and `d` how deep it is from one to the other. */
function rolled(w: number, d: number, long: number): THREE.BufferGeometry {
  const f = Math.max(0.006, Math.min(0.03, d * 0.07))
  const t = Math.max(0.005, Math.min(0.02, w * 0.05)) / 2
  const [x, y] = [w / 2, d / 2]
  const s = new THREE.Shape([[-x, -y], [x, -y], [x, f - y], [t, f - y], [t, y - f], [x, y - f], [x, y], [-x, y], [-x, y - f], [-t, y - f], [-t, f - y], [-x, f - y]].map(([a, b]) => new THREE.Vector2(a, b)))
  const g = new THREE.ExtrudeGeometry(s, { depth: long, bevelEnabled: false })
  return g.rotateX(-Math.PI / 2)
}
/** What stands on its end laid down: its length goes along, and from one flange to the other is up. */
const LAID = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))
/** Sawn wood, with the sharp edges off. */
function sawn(w: number, ht: number, d: number): THREE.BufferGeometry {
  const r = Math.min(0.008, w / 8, ht / 8, d / 8)
  const [x, y] = [w / 2 - r, ht / 2 - r]
  const s = new THREE.Shape([[-x, -y - r], [x, -y - r], [x + r, -y], [x + r, y], [x, y + r], [-x, y + r], [-x - r, y], [-x - r, -y]].map(([a, b]) => new THREE.Vector2(a, b)))
  return new THREE.ExtrudeGeometry(s, { depth: d - r * 2, bevelEnabled: true, bevelSize: 0, bevelThickness: r, bevelSegments: 1 }).translate(0, 0, r - d / 2)
}
/** Something round, with its pattern measured out round it. */
function drum(r: number, ht: number, lift: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, ht, 48, 1)
  const [at, uv] = [g.getAttribute('position'), g.getAttribute('uv')]
  for (let i = 0; i < at.count; i++) {
    const side = i < 49 * 2
    uv.setXY(i, side ? uv.getX(i) * 2 * Math.PI * r : at.getX(i), side ? at.getY(i) + ht / 2 + lift : at.getZ(i))
  }
  const flat = g.toNonIndexed()
  g.dispose()
  return flat
}

interface Put {
  p: Project
  b: Building
  l: Level
  things: readonly Asset[]
}

export class Pieces {
  readonly group = new THREE.Group()
  /** What is only there when the ceilings are. */
  private overhead = new THREE.Group()
  /** What hides what is behind it, and can have something fixed to it. */
  solid: THREE.Object3D[] = []
  grips: Grip[] = []
  readonly rings = new Map<string, { at: Vec3; r: number }>()
  private sig = ''
  /** How often they have been put up. */
  built = 0

  constructor(private paint: Paint) {
    this.group.add(this.overhead)
  }

  /** Put up what there is. Says whether any of it is any different. */
  lay({ p, b, l, things }: Put): boolean {
    const find = finder(p)
    const up = levelAbove(b, l)
    const base = b.grounds ? p.ground : undefined
    const sig = JSON.stringify([
      things.map((a) => [a.id, a.lib, a.x, a.y, a.h, a.w, a.d, a.ht, a.angle, a.faced, a.frame, a.tints, find(a.faced)?.base]),
      b.origin, b.rotation, b.clad, find(b.clad)?.base, b.finish, l.elevation, l.height, up?.elevation,
      things.some((a) => fabricOf(a)?.built === 'section') && l.openings.map((o) => [o.x, o.y, o.angle, o.width, o.height, o.sill, o.arch]),
      things.length && base,
      things.length ? shelfNow().size : 0,
    ])
    if (sig === this.sig) return false
    this.sig = sig
    this.clear()
    this.group.position.set(b.origin.x, l.elevation, b.origin.y)
    this.group.rotation.y = -(b.rotation * Math.PI) / 180
    for (const a of things) {
      const f = fabricOf(a)
      if (!f) continue
      // out in the grounds it stands on the ground as that is there
      const lift = b.grounds ? worldPos(p, a).y - l.elevation - a.h : 0
      const meshes = f.built === 'open' ? this.opened(b, l, a, up) : this.made(p, b, l, a, f, lift)
      for (const m of meshes) {
        m.userData = { t: 'fabric', id: a.id, buildingId: b.id, levelId: l.id, fix: takesFixings(a) }
        ;(f.built === 'open' ? this.overhead : this.group).add(m)
        if (f.built !== 'open') this.solid.push(m)
      }
      this.hold(p, b, a, f)
    }
    this.group.updateMatrixWorld(true)
    this.built++
    return true
  }

  /** Have what is in the ceiling seen, or not. */
  over(on: boolean) {
    this.overhead.visible = on
  }

  private made(p: Project, b: Building, l: Level, a: Asset, f: Fabric, lift: number): THREE.Mesh[] {
    const { w, d, ht } = a
    const s = finder(p)(a.faced)
    const indoors = !b.grounds && inRegions(f.built === 'section' ? ((q) => v(q.x, q.y))(footprint({ ...a, d: a.d + 0.1 })[2]) : a, levelFootprint(l))
    const at = placed(a, v(Math.cos(a.angle), Math.sin(a.angle)), a.h + lift)
    const shapes: THREE.BufferGeometry[] =
      f.built === 'section'
        ? sectionFace(l, a).map((reg) => new THREE.ExtrudeGeometry(toShape(reg), { depth: Math.max(FLUSH, d), bevelEnabled: false }).translate(0, 0, -d / 2))
        : f.built === 'beam'
          ? [f.form === 'steel' ? rolled(d, ht, w).applyMatrix4(LAID).translate(-w / 2, ht / 2, 0) : f.form === 'wood' ? sawn(d, ht, w).rotateY(Math.PI / 2).translate(0, ht / 2, 0) : new THREE.BoxGeometry(w, ht, d).translate(0, ht / 2, 0)]
          : f.form === 'round'
            ? [drum(w / 2, ht, l.elevation + a.h).translate(0, ht / 2, 0)]
            : f.form === 'steel'
              ? [rolled(w, d, ht)]
              : [f.form === 'wood' ? sawn(w, ht, d).translate(0, ht / 2, 0) : new THREE.BoxGeometry(w, ht, d).translate(0, ht / 2, 0)]
    for (const g of shapes) g.applyMatrix4(at)
    const plain = OWN_TONE[a.lib!]
    const own = colour(a.tints?.[0]) ?? (plain && !s ? plain : undefined)
    if (!s && own) return list(mergedMesh(shapes.map((g) => toned(g, rgb(own))), this.paint.joinery))
    const faced = shapes.map((g) => (f.form === 'round' ? g : mapped(stripped(g), l.elevation + lift)))
    if (s) return list(mergedMesh(faced, this.paint.cover(s, 'outside')))
    // as what it is part of: plaster indoors, and the bricks or the render of the house out of doors
    if (indoors || f.built === 'beam') return list(mergedMesh(faced, this.paint.wall))
    const house = finder(p)(b.clad)
    return list(mergedMesh(faced, house ? this.paint.cover(house, 'outside') : this.paint.clad(b.finish ?? 'brick')))
  }

  /** The joists over a piece of ceiling that is left open, with the boards on top of them and a trimmed edge all round. */
  private opened(b: Building, l: Level, a: Asset, up: Level | undefined): THREE.Mesh[] {
    const poly = footprint(a)
    const y0 = l.height - CEIL_DROP
    const top = up && inRegions(a, levelFootprint(up)) ? up.elevation - l.elevation - BOARD - 0.006 : l.height + LOFT
    const tone = rgb(colour(a.tints?.[0]) ?? OWN_TONE['open-ceiling']!)
    const room = up?.rooms.find((r) => inRegions(a, [[r.poly]]))
    const dir = up && room ? roomJoists(up, room) : Math.abs(Math.cos(a.angle)) > 0.7 === a.w > a.d ? 'y' : 'x'
    const wood = joistBoxes([[poly]], dir, l.height + 0.012, top)
    const pale: THREE.BufferGeometry[] = []
    poly.forEach((q, i) => {
      const n = poly[(i + 1) % poly.length]
      const L = Math.hypot(n.x - q.x, n.y - q.y)
      const at = placed(v((q.x + n.x) / 2, (q.y + n.y) / 2), norm(v(n.x - q.x, n.y - q.y)))
      // what the joists are trimmed into, and the edge of the plaster below that
      wood.push(new THREE.BoxGeometry(L + 0.09, top - l.height - 0.012, 0.047).translate(0, (top + l.height + 0.012) / 2, -0.0235).applyMatrix4(at))
      pale.push(new THREE.BoxGeometry(L, 0.024, 0.008).translate(0, y0 + 0.012, 0.004).applyMatrix4(at))
    })
    this.paint.boards()
    const boards = sheet([[poly]])
    boards?.translate(0, top, 0)
    return [
      ...list(mergedMesh([...wood.map((g) => toned(g, tone)), ...pale.map((g) => toned(g, rgb(0xf3f1ec)))], this.paint.joinery)),
      ...(boards ? [new THREE.Mesh(boards, this.paint.planks[dir === 'y' ? 'x' : 'y'])] : []),
    ]
  }

  /** What it is tapped by, and the ring that goes round it. */
  private hold(p: Project, b: Building, a: Asset, f: Fabric) {
    const w = worldPos(p, a)
    const turn = -(b.rotation * Math.PI) / 180 - a.angle
    const grip = (x: number, y: number, half: Vec3) => {
      const q = { x: a.x + x * Math.cos(a.angle), y: a.y + x * Math.sin(a.angle) }
      const at = worldPos(p, { ...a, x: q.x, y: q.y })
      this.grips.push({ t: 'asset', id: a.id, at: { x: at.x, y: w.y + y, z: at.z }, r: Math.max(0.12, Math.min(half.x, half.y)), half, turn })
    }
    const deep = Math.max(0.02, a.d / 2)
    if (a.frame && f.built === 'section') {
      const e = a.frame / 2
      for (const k of [-1, 1]) grip(k * (a.w / 2 - e), a.ht / 2, { x: e, y: a.ht / 2, z: deep })
      grip(0, a.ht - e, { x: a.w / 2, y: e, z: deep })
      if (a.h >= 0.1) grip(0, e, { x: a.w / 2, y: e, z: deep })
    } else grip(0, f.built === 'open' ? 0.03 : a.ht / 2, { x: a.w / 2, y: f.built === 'open' ? 0.04 : a.ht / 2, z: deep })
    this.rings.set(`asset:${a.id}`, { at: { x: w.x, y: w.y + (f.built === 'open' ? 0 : a.ht / 2), z: w.z }, r: Math.max(0.2, Math.min(1.6, Math.max(a.w, a.ht) * 0.6)) })
  }
  /** Those that can be tapped as things are. */
  *held(p: Project): Generator<Grip> {
    const open = new Set(this.overhead.visible ? [] : p.assets.filter((a) => fabricOf(a)?.built === 'open').map((a) => a.id))
    for (const g of this.grips) if (!open.has(g.id)) yield g
  }

  private clear() {
    for (const g of [this.group, this.overhead])
      for (const m of [...g.children]) {
        if (m === this.overhead) continue
        ;(m as THREE.Mesh).geometry?.dispose()
        g.remove(m)
      }
    this.solid = []
    this.grips = []
    this.rings.clear()
  }
  dispose() {
    this.clear()
  }
}

const list = (m: THREE.Mesh | undefined): THREE.Mesh[] => (m ? [m] : [])
/** Without the pattern that a shape comes with: it is measured out afresh. */
const stripped = (g: THREE.BufferGeometry) => {
  g.deleteAttribute('uv')
  return g
}
