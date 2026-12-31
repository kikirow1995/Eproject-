// Everything that has been put in on one storey: its sockets, lights, boards and equipment, all in one piece, with what
// is needed to light a lamp, press a switch or tell what has been tapped without any of it being put up again.

import * as THREE from 'three'
import { findLevel, worldPos } from '../elec/routes'
import { closestOnSeg, levelWalls, nearestWall, roomsAt, v } from '../geom/geom'
import { kept } from '../geom/still'
import { ASSET_CATEGORY, pointKind } from '../model/catalog'
import { isLinked } from '../model/site'
import type { Asset, Board, Building, ID, Level, Placed, Point, Project, Vec3, Wish } from '../model/types'
import { OTHER, WISH_COLOR } from '../model/wishes'
import type { Grip } from './grip'
import { Heap, rgb, type Form, type Rgb, type Span, type Stand } from './heap'
import type { Paint } from './paint'
import { CEIL_DROP } from './solid'
import { assetThing, boardThing, thingOf, type Piece, type Thing } from './things'

/** The part of a lamp that is lit, as it is when it is on. */
interface Lit {
  span: Span
  tone: Rgb
  glow: Rgb
}
export interface LampOf {
  at: Vec3
  parts: Lit[]
  /** How brightly it is drawn now: as a matter of course, off, or on because somebody has put it on. */
  now?: 'off' | 'on'
}
interface Rocker {
  span: Span
  over?: boolean
  /** Which gang of the plate it is. */
  way: number
  off: Form
  on: Form
  stand: Stand
}

/** Which circuit is on each way of a board, by its colour. */
export type Ways = Map<ID, Map<number, string>>

export interface ToFit {
  p: Project
  b: Building
  l: Level
  points: Point[]
  boards: Board[]
  assets: Asset[]
  /** What a customer would like there. */
  wishes: Wish[]
  colourOf(circuit?: ID): string
  ways: Ways
  /** As it will look: nothing in the colours of the circuits. */
  plain: boolean
}

/** The colour of something that is on no circuit yet. */
export const NO_CIRCUIT = '#9aa7b8'
/** A lamp that is off. */
const UNLIT = rgb(0xb9b6ab)

/** Which way something looks, how it is turned for that, and how thick the wall is from where it is held to its face. */
export function facing(p: Project, it: Placed): { dir: Vec3; turn: number; half: number } {
  const loc = findLevel(p, it.buildingId, it.levelId)
  const a = it.angle + ((loc?.b.rotation ?? 0) * Math.PI) / 180
  let half = 0.11
  if (loc) {
    const nw = nearestWall(levelWalls(loc.l), v(it.x, it.y), 0.2)
    half = nw ? nw.wall.thickness / 2 : 0
  }
  return { dir: { x: Math.cos(a), y: 0, z: Math.sin(a) }, turn: Math.PI / 2 - a, half }
}

type Laid = Pick<Asset, 'x' | 'y' | 'w' | 'd' | 'angle'>
const fronts = new WeakMap<Level, WeakMap<Laid, number>>()
/**
 * Which way round an asset stands: its front away from the nearest wall, or else into the room. Only its footprint is
 * drawn on the plan, so it may be either way round in that; a square one can face any of four ways.
 */
export const frontOf = (l: Level, a: Laid): number => kept(kept(fronts, l, () => new WeakMap<Laid, number>()), a, () => front(l, a))
function front(l: Level, a: Laid): number {
  const square = Math.abs(a.w - a.d) < 0.15 * Math.max(a.w, a.d)
  const room = roomsAt(l, v(a.x, a.y))[0]
  const mid = room && room.poly.reduce((m, q) => v(m.x + q.x / room.poly.length, m.y + q.y / room.poly.length), v(0, 0))
  const walls = levelWalls(l)
  let best = { turn: 0, k: -Infinity }
  for (const quarter of square ? [0, 2, 1, 3] : [0, 2]) {
    // the way its front would look on plan: straight down the page before it is turned
    const at = a.angle + Math.PI / 2 - (quarter * Math.PI) / 2
    const n = v(Math.cos(at), Math.sin(at))
    const deep = (quarter % 2 ? a.w : a.d) / 2
    const near = (side: number) => walls.reduce((m, w) => Math.min(m, closestOnSeg(v(a.x + n.x * side * deep, a.y + n.y * side * deep), w.a, w.b).d - w.thickness / 2), 2)
    // a wall close at its back is a good sign, one in front of it a bad one; failing both, it looks to the middle of the room
    const inward = mid ? ((mid.x - a.x) * n.x + (mid.y - a.y) * n.y) / 20 : 0
    const k = Math.min(1, near(1)) - Math.min(1, near(-1)) + Math.max(-0.2, Math.min(0.2, inward))
    if (k > best.k + 1e-6) best = { turn: (quarter * Math.PI) / 2, k }
  }
  return best.turn
}

export class Fitted {
  group = new THREE.Group()
  grips: Grip[] = []
  /** Where the ring round each goes when it is picked, and how big it is. */
  rings = new Map<string, { at: Vec3; r: number }>()
  lamps = new Map<ID, LampOf>()
  /** The part of a fan that goes round. */
  hubs = new Map<ID, THREE.Object3D>()
  private rockers = new Map<ID, Rocker[]>()
  private heap: Heap

  /** `was`: what was put in there before this, most of which is there still. */
  constructor(
    of: ToFit,
    private paint: Paint,
    was?: Fitted,
  ) {
    this.heap = new Heap(was?.heap.size)
    for (const pt of of.points) this.point(of, pt)
    for (const b of of.boards) this.board(of, b)
    for (const w of of.wishes) if (w.kind !== OTHER) this.point(of, { ...w, label: '', notes: '', test: {} }, 'wish')
    for (const a of of.assets) if (!isLinked(a)) this.asset(of, a)
    const mesh = this.heap.made(paint.things)
    if (mesh) this.group.add(mesh)
  }

  /** Put a thing down, each piece of it in its own colour or its circuit's. */
  private put(t: Pick<Thing, 'pieces'>, s: Stand, colour: (way?: number) => string | undefined, id?: ID, heap = this.heap) {
    const lit: Lit[] = []
    for (const x of t.pieces) {
      const of = x.is === 'mark' ? colour(x.way) : undefined
      if (x.is === 'mark' && !of) continue
      const tone = of ? rgb(of) : x.tone
      const span = heap.add(x.form, s, tone, of ? rgb(of, 0.25) : x.glow)
      if (!id) continue
      if (x.is === 'lamp') lit.push({ span, tone, glow: x.glow ?? tone })
      else if (x.is === 'rocker') this.rocker(id, x, span, s)
    }
    return lit
  }
  private rocker(id: ID, x: Piece, span: Span, stand: Stand) {
    const list = this.rockers.get(id) ?? []
    list.push({ span, way: x.way ?? 0, off: x.form, on: x.on!, stand })
    this.rockers.set(id, list)
  }

  /** `wish`: something a customer would like there, and not there yet. It is drawn just the same, in a colour of its own. */
  private point(of: ToFit, pt: Point, as: 'point' | 'wish' = 'point') {
    const k = pointKind(pt.kind)
    const w = worldPos(of.p, pt)
    const t = thingOf(pt.kind, pt.h)
    const f = k.mount === 'wall' ? facing(of.p, pt) : undefined
    // What hangs from a ceiling or stands on a floor is square with its building, and what stands on a floor does so
    // whatever height it is wired at. A machine against a wall has its back to it.
    const down = k.mount === 'floor' || k.tall ? pt.h : CEIL_DROP
    const round = k.mount === 'floor' && !k.tall && t.size ? frontOf(of.l, { x: pt.x, y: pt.y, w: t.size[0], d: t.size[2], angle: pt.angle }) : 0
    const s: Stand = f
      ? { x: w.x + f.dir.x * f.half, y: w.y, z: w.z + f.dir.z * f.half, turn: f.turn }
      : { x: w.x, y: w.y - down, z: w.z, turn: -((of.b.rotation * Math.PI) / 180) - pt.angle + round }
    const colour = () => (as === 'wish' ? WISH_COLOR : of.plain ? undefined : of.colourOf(pt.circuitId))
    const lit = this.put(t, s, colour, pt.id)
    const at = (q: readonly [number, number, number]): Vec3 => ({ x: s.x + q[0] * Math.cos(s.turn) + q[2] * Math.sin(s.turn), y: s.y + q[1], z: s.z - q[0] * Math.sin(s.turn) + q[2] * Math.cos(s.turn) })
    if (t.turns) {
      // its blades are a piece of their own, so that they can go round
      const heap = new Heap()
      this.put({ pieces: t.turns.pieces }, { x: 0, y: 0, z: 0, turn: 0 }, colour, undefined, heap)
      const blades = heap.made(this.paint.things)
      if (blades) {
        blades.position.set(s.x, s.y + t.turns.y, s.z)
        this.group.add(blades)
        this.hubs.set(pt.id, blades)
      }
    }
    if (lit.length) this.lamps.set(pt.id, { at: at(t.lamp ?? [t.mid[0], t.mid[1], t.mid[2] + (f ? 0.2 : 0)]), parts: lit })
    const mid = at(t.mid)
    const half = t.size && { x: t.size[0] / 2, y: t.size[1] / 2, z: t.size[2] / 2 }
    // a lamp post can be tapped anywhere up its length
    if (k.tall && half) this.grips.push({ t: as, id: pt.id, at: { x: s.x, y: s.y + k.tall / 2, z: s.z }, r: 0.35, half, turn: s.turn })
    else this.grips.push({ t: as, id: pt.id, at: mid, r: k.mount === 'ceiling' ? 0.2 : 0.17, small: !half, mid: true, front: f?.dir, half, turn: s.turn })
    this.rings.set(`${as}:${pt.id}`, { at: mid, r: k.tall ? 0.6 : half ? Math.max(0.24, Math.max(half.x, half.y, half.z) * 1.15) : 0.24 })
  }

  private board(of: ToFit, b: Board) {
    const w = worldPos(of.p, b)
    const on = of.ways.get(b.id)
    const t = boardThing(b, Array.from({ length: b.ways }, (_, i) => !!on?.has(i + 1)))
    const colour = (way?: number) => (of.plain ? undefined : way === undefined ? undefined : on?.get(way + 1))
    const half = { x: t.size![0] / 2, y: t.size![1] / 2, z: t.size![2] / 2 }
    if (b.kind === 'feeder-pillar') {
      const s: Stand = { x: w.x, y: w.y - b.h, z: w.z, turn: -((of.b.rotation * Math.PI) / 180) - b.angle }
      this.put(t, s, colour)
      const mid = { x: s.x, y: s.y + t.mid[1], z: s.z }
      this.grips.push({ t: 'board', id: b.id, at: mid, r: 0.6, half, turn: s.turn })
      this.rings.set(`board:${b.id}`, { at: mid, r: 0.8 })
      return
    }
    const f = facing(of.p, b)
    const s: Stand = { x: w.x + f.dir.x * f.half, y: w.y, z: w.z + f.dir.z * f.half, turn: f.turn }
    this.put(t, s, colour)
    const mid = { x: s.x + f.dir.x * t.mid[2], y: s.y, z: s.z + f.dir.z * t.mid[2] }
    this.grips.push({ t: 'board', id: b.id, at: mid, r: 0.26, mid: true, front: f.dir, half, turn: s.turn })
    this.rings.set(`board:${b.id}`, { at: mid, r: Math.max(0.36, half.x * 1.15, half.y * 1.15) })
  }

  private asset(of: ToFit, a: Asset) {
    const w = worldPos(of.p, a)
    const turn = -((of.b.rotation * Math.PI) / 180) - a.angle
    const round = frontOf(of.l, a)
    // the other way round it is just as wide; a quarter turn round it is as wide as it was deep
    const quarter = Math.round(round / (Math.PI / 2)) % 2 === 1
    const t = assetThing(quarter ? { ...a, w: a.d, d: a.w } : a)
    this.put(t, { x: w.x, y: w.y, z: w.z, turn: turn + round }, () => (of.plain ? undefined : ASSET_CATEGORY[a.category].color), undefined)
    const at = { x: w.x, y: w.y + a.ht / 2, z: w.z }
    const big = Math.max(a.w, a.ht, a.d)
    // by its own shape: a ball round a long low thing would take in half the wall behind it
    this.grips.push({ t: 'asset', id: a.id, at, r: Math.max(0.22, big * 0.6), half: { x: a.w / 2, y: a.ht / 2, z: a.d / 2 }, turn })
    this.rings.set(`asset:${a.id}`, { at, r: Math.max(0.3, big * 0.75) })
  }

  /** Show what is lit and pressed while the switches are being worked; with nothing given, everything as it is drawn otherwise. */
  work(w?: { lit: ReadonlySet<ID>; pressed: ReadonlySet<string> }) {
    for (const [id, lamp] of this.lamps) {
      const now = w && (w.lit.has(id) ? 'on' : 'off')
      if (now === lamp.now) continue
      lamp.now = now
      const k = now === 'on' ? 1.5 : 1
      for (const { span, tone, glow } of lamp.parts) this.heap.paint(span, now === 'off' ? UNLIT : tone, now === 'off' ? undefined : [glow[0] * k, glow[1] * k, glow[2] * k])
    }
    for (const [id, list] of this.rockers)
      for (const r of list) {
        const over = !!w?.pressed.has(`${id}:${r.way}`)
        if (over === !!r.over) continue
        r.over = over
        this.heap.set(r.span, over ? r.on : r.off, r.stand)
      }
  }

  dispose() {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
  }
}
