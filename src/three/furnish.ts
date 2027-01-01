// What stands about on one storey: its furniture, its appliances and whatever else came out of the library. It is kept apart from what is
// wired, so that a socket that is moved has none of it to put up again, and a chair that is moved is only set down somewhere else.
//
// A big floor is in several pieces, each drawn in one go: those behind whoever is walking about, and those too far off to matter, are left
// out, and none is put up before it is to be seen. Most storeys are one piece.

import * as THREE from 'three'
import { worldPos } from '../elec/routes'
import { bbox, levelPoints } from '../geom/geom'
import { libOf, shelfNow, type LibThing, type ModelSpec } from '../model/library'
import { bake, CLEAR, inLight, type Baked, type Look3 } from '../model/look3'
import { surfaceOf } from '../model/surfaces'
import type { Asset, Building, ID, Level, Project, Vec3 } from '../model/types'
import type { Grip } from './grip'
import { Heap, type Span, type Stand } from './heap'
import type { Paint } from './paint'

/** How big a piece of a storey is, metres each way: as near to this as a whole number of them comes. */
const PIECE = 13

// ───────────────────────── What a thing is made of ─────────────────────────

/** What stands in for a thing that is not here: a plain box of its size, in the first colour that was chosen for it. */
const BOX: Look3 = { parts: [{ s: 'box', at: [0, 0.5, 0], size: [1, 1, 1], tone: 't1', r: 0.012 }], tints: [{ name: '', tone: '#b9bfc6' }] }
const forms = new WeakMap<object, Map<string, Baked[]>>()

export const modelOf = (t: LibThing | undefined): ModelSpec | undefined => (t?.spec.t === 'model' ? t.spec : undefined)

/**
 * The shapes of a thing in its colours and at its size, worked out once however many of it there are: what comes back is the very same for
 * two that look the same. `size`: across, high and deep, where it has been given one of its own. `p`: the job, which may have the finishes with
 * it that a thing is covered with.
 */
export function shapesOf(t: LibThing | undefined, tints?: readonly string[], size?: { w: number; ht: number; d: number }, p?: Pick<Project, 'lib'>): Baked[] {
  const spec = modelOf(t)
  const by = (own: number | undefined, is: number | undefined) => (is && is > 0 && Number.isFinite(is) ? (own ? (Math.abs(is - own) < 0.001 ? 1 : is / own) : is) : 1)
  const times: [number, number, number] = [by(spec?.w, size?.w), by(spec?.ht, size?.ht), by(spec?.d, size?.d)]
  const of = spec ?? BOX
  let mine = forms.get(of)
  if (!mine) forms.set(of, (mine = new Map()))
  const finish = (id: ID) => surfaceOf(id, p)?.base
  const key = `${times.map((x) => x.toFixed(3)).join()}|${tints?.join() ?? ''}|${of.parts.flatMap((x) => (x.skin ? [finish(x.skin)] : [])).join()}`
  let f = mine.get(key)
  if (!f) mine.set(key, (f = bake(of, tints ?? [], times, finish)))
  return f
}

/** Whether it is seen through. */
export const isClear = (b: Baked) => b.tone === inLight(CLEAR)

// ───────────────────────── A storey of them ─────────────────────────

/** One of them, as it was put down. */
interface Down {
  a: Asset
  shapes: Baked[]
  at: Stand
  /** How far it reaches out from there, and up. */
  out: number
  up: number
  spans: Span[]
}
/** A piece of the storey: drawn in one go, or not at all. It is put up when it is first to be seen. */
export class Piece {
  readonly group = new THREE.Group()
  /** Round everything in it. */
  readonly round = new THREE.Sphere()
  readonly down = new Map<ID, Down>()
  /** How many corners it takes to draw. */
  corners = 0
  /** Something has come to it or gone from it since it was put up. */
  stale = true
  constructor() {
    this.group.visible = false
  }
}

const same = (a: Stand, b: Stand) => a.x === b.x && a.y === b.y && a.z === b.z && a.turn === b.turn
const [LOW, HIGH] = [new THREE.Vector3(), new THREE.Vector3()]

export class Furnished {
  readonly group = new THREE.Group()
  readonly grips = new Map<ID, Grip>()
  /** Where the ring round each goes when it is picked, and how big it is. */
  readonly rings = new Map<string, { at: Vec3; r: number }>()
  readonly pieces = new Map<string, Piece>()
  /** The piece that each is in: it stays in that one wherever it is moved to. */
  private of = new Map<ID, Piece>()
  /** Where the storey is, and what there was to know the looks of things by, the last time that they were put down. */
  private by: unknown[] = []
  /** How often a piece has been put up, and how often one thing has only been moved. */
  built = 0
  moved = 0

  constructor(private paint: Paint) {}

  /** Put down what there is, move what has moved and take away what has gone. Only the pieces of the storey that something came to or went from are put up again. Says whether anything is any different. */
  lay({ p, b, l, things }: { p: Project; b: Building; l: Level; things: readonly Asset[] }): boolean {
    const turned = (b.rotation * Math.PI) / 180
    const by = [b.origin.x, b.origin.y, b.rotation, l.elevation, b.grounds && p.ground, p.lib, shelfNow()]
    const still = by.every((x, i) => Object.is(x, this.by[i]))
    this.by = by
    const changed = new Set<Piece>()
    const gone = new Set(this.of.keys())
    let parts: ((a: Asset) => string) | undefined
    for (const a of things) {
      gone.delete(a.id)
      let piece = this.of.get(a.id)
      const had = piece?.down.get(a.id)
      // of three hundred only one is moved, and the rest are the very same as they were
      if (still && had?.a === a) continue
      const w = worldPos(p, a)
      const at: Stand = { ...w, turn: -turned - a.angle }
      const shapes = shapesOf(libOf(p, a.lib), a.tints, a, p)
      if (piece && had?.shapes === shapes) {
        had.a = a
        if (same(had.at, at)) continue
        had.at = at
        // with the piece of the storey that it is in to be put up again, it goes to its new place in that
        if (!piece.stale) {
          shapes.forEach((x, i) => had.spans[i].heap.set(had.spans[i], x.form, at))
          this.moved++
        }
      } else {
        piece ??= this.piece((parts ??= inPieces(l, b))(a))
        piece.down.set(a.id, { a, shapes, at, out: Math.hypot(a.w, a.d) / 2, up: a.ht, spans: [] })
        piece.stale = true
        this.of.set(a.id, piece)
      }
      changed.add(piece)
      this.hold(a, at)
    }
    for (const id of gone) {
      const piece = this.of.get(id)!
      piece.down.delete(id)
      piece.stale = true
      changed.add(piece)
      this.of.delete(id)
      this.grips.delete(id)
      this.rings.delete(`asset:${id}`)
    }
    for (const x of changed) this.measure(x)
    return changed.size > 0
  }

  /** What it is tapped by, and the ring that goes round it. */
  private hold(a: Asset, s: Stand) {
    const at = { x: s.x, y: s.y + a.ht / 2, z: s.z }
    const big = Math.max(a.w, a.ht, a.d)
    this.grips.set(a.id, { t: 'asset', id: a.id, at, r: Math.max(0.22, big * 0.6), half: { x: a.w / 2, y: a.ht / 2, z: a.d / 2 }, turn: s.turn })
    this.rings.set(`asset:${a.id}`, { at, r: Math.max(0.2, big * 0.75) })
  }
  /** Those that can be tapped: what is not drawn is not there to be. */
  *held(): Generator<Grip> {
    for (const x of this.pieces.values()) if (x.group.visible) for (const id of x.down.keys()) yield this.grips.get(id)!
  }

  private piece(key: string): Piece {
    let x = this.pieces.get(key)
    if (!x) this.pieces.set(key, (x = new Piece()))
    return x
  }
  /** Where a piece is has to be known again once anything in it has moved: it is left out of the picture by that. */
  private measure(x: Piece) {
    x.corners = 0
    LOW.setScalar(Infinity)
    HIGH.setScalar(-Infinity)
    for (const { shapes, at, out, up } of x.down.values()) {
      for (const f of shapes) x.corners += f.form.at.length / 3
      LOW.set(Math.min(LOW.x, at.x - out), Math.min(LOW.y, at.y), Math.min(LOW.z, at.z - out))
      HIGH.set(Math.max(HIGH.x, at.x + out), Math.max(HIGH.y, at.y + up), Math.max(HIGH.z, at.z + out))
    }
    if (x.down.size) {
      x.round.center.addVectors(LOW, HIGH).multiplyScalar(0.5)
      x.round.radius = LOW.distanceTo(HIGH) / 2
    } else x.round.makeEmpty()
  }

  /** Have a piece of it drawn or left out. It is put up only now, if it has not been yet or is no longer as it was. */
  show(x: Piece, on: boolean) {
    if (on && x.stale) this.build(x)
    x.group.visible = on
  }
  private build(x: Piece) {
    this.clear(x)
    // each heap is as big from the start as it is going to be: one that grew as things came would be copied from one to the next ten times over for a floor of an office
    const all = [...x.down.values()].flatMap((d) => d.shapes)
    const heap = (see: boolean) => new Heap(all.reduce((n, f) => (isClear(f) === see ? { corners: n.corners + f.form.at.length / 3, ix: n.ix + f.form.ix.length } : n), { corners: 0, ix: 0 }))
    const [solid, clear] = [heap(false), heap(true)]
    for (const d of x.down.values()) d.spans = d.shapes.map((f) => (isClear(f) ? clear : solid).add(f.form, d.at, f.tone, f.glow))
    for (const m of [solid.made(this.paint.things), clear.made(this.paint.glassware)])
      if (m) {
        m.geometry.boundingSphere = x.round
        x.group.add(m)
      }
    if (!x.group.parent) this.group.add(x.group)
    x.stale = false
    this.built++
  }
  private clear(x: Piece) {
    for (const m of [...x.group.children]) {
      x.group.remove(m)
      ;(m as THREE.Mesh).geometry.dispose()
    }
  }

  dispose() {
    for (const x of this.pieces.values()) {
      this.clear(x)
      this.group.remove(x.group)
    }
    this.pieces.clear()
  }
}

/** Which piece of a storey something is in. They are set out from the corner of it, so that a small one is not cut in four for being drawn round the middle of the sheet. */
function inPieces(l: Level, b: Building): (a: Asset) => string {
  const pts = levelPoints(l, b)
  const bb = pts.length ? bbox(pts) : { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  const across = (q: number, from: number, to: number) => {
    const n = Math.max(1, Math.round((to - from) / PIECE))
    return n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.floor(((q - from) / (to - from)) * n)))
  }
  return (a) => `${across(a.x, bb.minX, bb.maxX)},${across(a.y, bb.minY, bb.maxY)}`
}
