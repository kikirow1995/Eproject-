// What there is to be seen on the site: the buildings, what has been put in them, the cables between and the names over
// it all. Each building, each storey's worth of items and each building's cables are put up by themselves, and again only
// when something about that one has changed.

import * as THREE from 'three'
import { cablePath, findLevel, tailPath, worldPos } from '../elec/routes'
import { fromSite, levelAbove, levelBelow, pointInPoly, roomsAt, sideAttic, toSite, v } from '../geom/geom'
import { enclosedRooms, roomMiddle } from '../geom/regions'
import { pointKind } from '../model/catalog'
import { cableMakeup, groupOfFan, groupOfLight, groupsOfSwitch, worked } from '../model/lighting'
import { MARK_H, NOTE_KIND, noteAt } from '../model/notes'
import { libOf, shelfNow } from '../model/library'
import { placeSays, spotOfPlace, tagAt } from '../model/scenes'
import { fabricOf, isBuilt } from '../model/fabric'
import { isLinked, withFurniture } from '../model/site'
import type { Board, Building, Cable, Circuit, ID, NodeRef, Placed, Point, Project, Vec2, Vec3, Wish } from '../model/types'
import { OTHER, WISH_COLOR, wishesOf } from '../model/wishes'
import { build, shapeOf, type Built, type Storey } from './building'
import { wornBy } from './coverings'
import { ajar, Moving } from './doors'
import { Fitted, NO_CIRCUIT, facing, type Ways } from './fitted'
import { Furnished, type Piece } from './furnish'
import { Pieces } from './pieces'
import type { Grip, Ray } from './grip'
import type { LampSource } from './lamps'
import { Names, RANK, brief, type Name, POINTED_AT } from './names'
import type { Paint } from './paint'
import { doorwayOn, partOn, roofGlassOn, roofWindowOn, type Part } from './parts'
import { Runs, type Run } from './runs'
import { clipPath, sheet, upright } from './solid'
import type { ViewOpts } from './viewer'
import { assetLooks, boardThing } from './things'
import { fencesOf, solidsOf, wallsOf, type Barrier } from './walk'
import { hasSpot, placeOf } from './where'

/** A building as it stands. */
interface Stands {
  of: Building
  shape: string
  /** The finishes on it, as they were when it was put up. */
  worn: string
  built: Built
  walls: Barrier[]
  /** The middle of it on the site. */
  mid: Vec2
  /** Which of its storeys are close enough for the small things in them to be made out. */
  near: boolean[]
}

/** How far off a building the small things in it are still drawn, metres: walking about, and looked at from above. */
const FAR = { walk: 28, '3d': 60 }
/** And the furniture of a storey other than the one that is walked about on, or looked down into: it is only seen up the stairs, or through a window. */
const BEYOND = { walk: 12, '3d': 32 }
/** How many corners all of that is drawn with at most, the nearest first: a building of five storeys may have a million of them in it. */
const PLENTY = 200_000
/** How near the foot of the stairs somebody has to be to see anything of what stands at the other end of them, metres. */
const STAIRS = 9

/** What is known about each of these things but makes no difference to how they are drawn. */
const UNDRAWN = new Set(['name', 'label', 'test', 'notes', 'measured', 'pat', 'make', 'model', 'serial', 'installed', 'lastService', 'nextDue', 'condition', 'missed', 'joins', 'text', 'where', 'created', 'zdb', 'ipf', 'mainRating', 'mainBs', 'mainType', 'mainIdn', 'mainRcdType', 'mainDelay', 'mainPoles', 'mainFuse', 'spdType', 'spd', 'spdOk', 'phaseSeq', 'polarity', 'said', 'fedBy', 'ocpd', 'tag'])
/** Something out of the library as a number, for as long as it is the same: its looks are had later than its name, and may be changed. */
const numbers = new WeakMap<object, number>()
let last = 0
function numberOf(it: object | undefined): number {
  if (!it) return 0
  let n = numbers.get(it)
  if (!n) numbers.set(it, (n = ++last))
  return n
}
const tokens = new WeakMap<object, string>()
/** An item as far as it shows. */
function drawn(it: object): string {
  let t = tokens.get(it)
  if (t === undefined) tokens.set(it, (t = JSON.stringify(it, (k, val) => (UNDRAWN.has(k) ? undefined : val))))
  return t
}

/**
 * The buildings of a site that can wait until the one being looked at is there to be seen, the nearest to that one first. Nobody
 * is kept from a site of twenty houses until the last of them is up. A garage or a shed beside a house goes up with it.
 */
export function canWait(p: Project, at: ID): ID[] {
  const here = p.buildings.find((b) => b.id === at) ?? p.buildings[0]
  const far = (b: Building) => Math.hypot(b.origin.x - here.origin.x, b.origin.y - here.origin.y)
  const rooms = (b: Building) => b.levels.reduce((n, l) => n + l.rooms.length, 0)
  const rest = p.buildings.filter((b) => b !== here && !b.grounds && rooms(b))
  return rest.reduce((n, b) => n + rooms(b), 0) > 8 ? rest.sort((a, b) => far(a) - far(b)).map((b) => b.id) : []
}

/** What stands for a building that is still to be put up: nothing at all to look at or to tap. */
const notYet = (): Built => ({ group: new THREE.Group(), storeys: [], solid: [], stairs: [], doors: [], mid: v(0, 0), reach: 0, top: 0, dispose: () => undefined })

/** Whether every one of these is the very same thing as it was the last time. */
class Seen {
  private was: unknown[] = []
  same(...now: unknown[]): boolean {
    const same = now.length === this.was.length && now.every((x, i) => Object.is(x, this.was[i]))
    this.was = now
    return same
  }
}

/** The ceilings that are left open, as far as what is built goes by them: a place, a size and the storey for each. `of`: only those of one building. */
function openKey(p: Project, of?: ID): string {
  return p.assets.flatMap((a) => (isBuilt(a, 'open') && (!of || a.buildingId === of) ? [`${a.levelId}:${a.x}:${a.y}:${a.w}:${a.d}:${a.angle}`] : [])).join('|')
}

/** A ring to go round what has been picked. It faces whoever is looking. */
function ringPicture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.beginPath()
  g.arc(128, 128, 112, 0, Math.PI * 2)
  g.fillStyle = 'rgba(255,255,255,.1)'
  g.fill()
  g.lineWidth = 20
  g.strokeStyle = 'rgba(255,255,255,.3)'
  g.stroke()
  g.lineWidth = 9
  g.strokeStyle = '#fff'
  g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export class Scenery {
  readonly group = new THREE.Group()
  readonly names = new Names()
  private fabric = new THREE.Group()
  private items = new THREE.Group()
  private wires = new THREE.Group()
  private picked = new THREE.Group()
  /** What is pointed out in the scene of a job. */
  private lit = new THREE.Group()
  private p!: Project
  private o!: ViewOpts
  private stands = new Map<ID, Stands>()
  /** The buildings that are still to be put up, in that order, and every storey in them. Their walls are walked round already. */
  private later: ID[] = []
  private unbuilt = new Set<ID>()
  /** Every storey by its id, and what has been put in on it. */
  private storeys = new Map<ID, Storey>()
  private fits = new Map<ID, { sig: string; fitted: Fitted; shown: boolean }>()
  /** What stands about on each storey, which is nothing to do with what is wired there. */
  private stood = new Map<ID, { of: Furnished; shown: boolean }>()
  /** The pillars, the beams and the rest of what was put in a piece at a time, on each storey. */
  private built = new Map<ID, { of: Pieces; shown: boolean }>()
  private runs = new Map<ID, Runs>()

  /** What hides whatever is behind it, all of it and by its kinds. */
  solid: THREE.Object3D[] = []
  private walled: THREE.Object3D[] = []
  floors: THREE.Object3D[] = []
  ceilings: THREE.Object3D[] = []
  stairs: THREE.Object3D[] = []
  /** The walls, and then the fences and the things that stand on the floor as well: what is walked round. */
  walls: Barrier[] = []
  barriers: Barrier[] = []

  /** How often the buildings, and what is in them, have been put up anew. */
  shape = 0
  fitting = 0
  /** How often a door has been opened or shut, and all of them as they are just now. */
  private worked = 0
  private doors = new Moving()
  private wiring = 0
  /** The way each cable goes as it was last drawn: a little to one side, and only as high as the cut. */
  private aside = new WeakMap<Vec3[], { off: number; cut: number; run: (Vec3 | undefined)[] }>()
  private seen = { buildings: new Seen(), show: new Seen(), left: new Seen(), items: new Seen(), cables: new Seen(), fat: new Seen(), names: new Seen(), pick: new Seen(), lit: new Seen(), round: new Seen(), work: new Seen() }
  private showing = 0
  private lie = 0
  private fat = new Map<ID, boolean>()
  private named: Name[] = []
  private extra = new Map<string, Name>()
  private told: Name[] = []
  private ring?: THREE.CanvasTexture
  private turning: THREE.Object3D[] = []

  constructor(private paint: Paint) {
    this.group.add(this.fabric, this.wires, this.items, this.picked, this.lit, this.names.group)
  }

  /** Bring it up to date. `ground` changes when the lie of the land does. Says whether a building has changed. */
  update(p: Project, o: ViewOpts, ground: number): boolean {
    this.p = p
    this.o = o
    this.lie = ground
    const reshaped = this.raise()
    this.show()
    this.fit(ground)
    this.wire(ground)
    this.mark()
    this.light()
    // which names there is room for goes by all of them: they are written once everything they are on is there
    if (!this.unfinished) this.write(ground)
    if (!this.seen.round.same(p.points, p.boards, p.assets, p.lib, shelfNow(), p.ground, o.hidden, o.solo, o.layers.points, o.layers.assets, o.layers.furniture, this.shape, this.worked, ground))
      this.barriers = [...this.walls, ...fencesOf(p), ...solidsOf(p, o.layers, (_level, circuit) => !this.hides(circuit))]
    return reshaped
  }

  /** Whether there are buildings that are still to be put up. */
  get unfinished(): boolean {
    return this.later.length > 0
  }
  /** Put up the next of them, with what is in it. The cables in them come with the last, and so do the names. */
  more() {
    const s = this.stands.get(this.later.shift() ?? '')
    if (!s) return
    this.clear(s.built)
    this.put(s, build(s.of, this.paint, this.p))
    this.gather()
    this.update(this.p, this.o, this.lie)
  }
  /** All of them at once: for a picture, which has everything in it. */
  finish() {
    while (this.unfinished) this.more()
  }

  // ───────────────────────── The buildings ─────────────────────────

  private raise(): boolean {
    const { p } = this
    // the one that is picked is the next
    if (this.later.includes(this.o.buildingId)) this.later = [this.o.buildingId, ...this.later.filter((id) => id !== this.o.buildingId)]
    const opens = openKey(p)
    if (this.seen.buildings.same(p.buildings, p.lib, shelfNow(), opens)) return false
    if (!this.stands.size) this.later = canWait(p, this.o.buildingId)
    let [changed, worked] = [false, false]
    const gone = new Set(this.stands.keys())
    for (const b of p.buildings) {
      gone.delete(b.id)
      const had = this.stands.get(b.id)
      const worn = wornBy(b, p) + (opens && openKey(p, b.id))
      if (had?.of === b && had.worn === worn) continue
      const shape = shapeOf(b) + worn
      const moved = !had || had.of.origin.x !== b.origin.x || had.of.origin.y !== b.origin.y || had.of.rotation !== b.rotation
      if (had && had.shape === shape && !moved) {
        // with a door opened or shut there is another way to walk, and nothing to put up again
        if (ajar(had.of) !== ajar(b)) {
          had.walls = b.levels.flatMap((l) => wallsOf(b, l))
          worked = true
        }
        had.of = b
        continue
      }
      changed = true
      let built = had?.built
      if (!built || had!.shape !== shape) {
        if (built) this.clear(built)
        built = this.later.includes(b.id) ? notYet() : build(b, this.paint, p)
      }
      const s = { of: b, shape, worn, built, walls: b.levels.flatMap((l) => wallsOf(b, l)), mid: v(0, 0), near: [] }
      this.stands.set(b.id, s)
      this.put(s, built)
    }
    for (const id of gone) {
      changed = true
      this.clear(this.stands.get(id)!.built)
      this.stands.delete(id)
    }
    if (worked) this.worked++
    if (!changed) {
      if (worked) this.gather()
      return false
    }
    if (gone.size) this.later = this.later.filter((id) => !gone.has(id))
    this.shape++
    this.gather()
    return true
  }

  private put(s: Stands, built: Built) {
    const b = s.of
    if (!built.group.parent) this.fabric.add(built.group)
    built.group.position.set(b.origin.x, 0, b.origin.y)
    built.group.rotation.y = -(b.rotation * Math.PI) / 180
    built.group.updateMatrixWorld(true)
    s.built = built
    s.mid = toSite(b, built.mid)
    s.near = built.storeys.map(() => true)
  }
  private clear(b: Built) {
    this.fabric.remove(b.group)
    b.dispose()
  }
  private gather() {
    const all = [...this.stands.values()]
    this.storeys = new Map(all.flatMap((s) => s.built.storeys.map((l) => [l.id, l])))
    this.walled = all.flatMap((s) => s.built.solid)
    this.harden()
    this.stairs = all.flatMap((s) => s.built.stairs)
    this.floors = all.flatMap((s) => s.built.storeys.flatMap((l) => l.floors))
    this.ceilings = all.flatMap((s) => s.built.storeys.flatMap((l) => l.ceiling.filter((m) => m.userData.t === 'ceiling')))
    this.walls = all.flatMap((s) => s.walls)
    this.doors.set(all.flatMap((s) => s.built.doors), all.map((s) => s.of))
    this.unbuilt = new Set(this.later.flatMap((id) => this.stands.get(id)!.of.levels.map((l) => l.id)))
  }

  /** Everything that hides what is behind it: a pillar does as well as a wall. */
  private harden() {
    this.solid = [...this.walled, ...[...this.built.values()].flatMap((x) => x.of.solid)]
  }

  /** What of the buildings is on show. */
  private show() {
    const { p, o } = this
    const { xray, structure, ceilings, roof, allLevels, outside } = o.layers
    const same = this.seen.show.same(this.shape, this.unfinished, xray, structure, ceilings, roof, allLevels, outside, o.mode, o.buildingId, o.levelId, !!p.ground?.length)
    if (this.seen.left.same(this.later.length) && same) return
    if (!same) this.showing++
    this.paint.xray(xray)
    this.paint.structure(structure)
    // In the orbit view, cut the active building down to the current level.
    const whole = o.mode === 'walk' || allLevels
    for (const s of this.stands.values()) {
      const b = s.of
      const cur = b.id === o.buildingId ? b.levels.find((l) => l.id === o.levelId) : undefined
      // an attic over an extension has the wall of the house beside it for one of its own, and the storey that is part of stands with it
      const under = cur && sideAttic(cur) ? levelBelow(b, cur) : undefined
      const upTo = cur && Math.max(cur.elevation, (under && levelAbove(b, under)?.elevation) ?? -Infinity) + 0.01
      const attic = b.levels.find((l) => l.attic && !sideAttic(l))
      s.built.storeys.forEach((l, i) => {
        // the attic is over everything, whatever its floor is level with
        l.group.visible = whole || (cur ? l.elevation <= upTo! && (l.id === cur.id || l.id !== attic?.id) : i === 0)
        this.dress(l, s.near[i])
      })
      // a roof would hide the storey being worked on, so it only goes on when the whole building is on show
      if (s.built.roof) s.built.roof.visible = whole && roof
      if (s.built.foot) s.built.foot.visible = outside && !p.ground?.length && !xray
    }
  }

  /** Everything on a storey that is shown or not by itself. */
  private dress(l: Storey, near: boolean) {
    const { o } = this
    const { xray, structure } = o.layers
    const over = o.mode === 'walk' && !xray && o.layers.ceilings && !structure
    this.built.get(l.id)?.of.over(over)
    // in the cut-away view the ceiling of the storey being looked into stays off
    const into = o.mode === '3d' && !o.layers.allLevels && l.id === o.levelId
    for (const m of l.close) m.visible = near
    for (const m of l.shade) m.visible = near && !xray && !structure
    for (const m of l.over) m.visible = o.layers.roof || (o.mode === '3d' && !o.layers.allLevels)
    // With the structure on show a ceiling is looked down on from the floor above and seen through from the room below.
    for (const m of l.ceiling) m.visible = m.userData.t === 'ceiling' ? (structure ? !into && !xray : over) : over && near
    const under = structure || (o.mode === 'walk' && !over)
    if (under && l.under.length) this.paint.boards()
    for (const m of l.under) m.visible = under
    for (const m of l.floors) m.visible = !(structure && m.userData.lifts)
  }

  private storeyShown = (levelId: ID): boolean => !this.unbuilt.has(levelId) && (this.storeys.get(levelId)?.group.visible ?? true)

  /** There is furniture to be put up yet that is only seen in passing: a piece of it comes with each picture. */
  waiting = false

  /**
   * Leave out the small things that are too far from the camera to be made out, and those two storeys or more from whoever is walking.
   * What stands about is put up here as well, once it is to be seen. Says whether any of it was.
   */
  nearBy(eye: Vec3, on?: { buildingId: ID; levelId: ID }): boolean {
    const { mode, layers, buildingId, levelId } = this.o
    const passing: { of: Furnished; piece: Piece; off: number }[] = []
    const built = () => [...this.stood.values()].reduce((n, r) => n + r.of.built, 0)
    const before = built()
    for (const s of this.stands.values()) {
      const far = Math.hypot(eye.x - s.mid.x, eye.z - s.mid.y) - s.built.reach
      const mine = on?.buildingId === s.of.id ? s.built.storeys.findIndex((l) => l.id === on.levelId) : -1
      // indoors, the storeys over and under are only to be seen up and down the stairs
      const here = mine < 0 ? undefined : s.of.levels.find((l) => l.id === on!.levelId)
      const at = here && fromSite(s.of, v(eye.x, eye.z))
      const shut = !!at && roomsAt(here, at).some((r) => !r.open)
      const byStairs = (l: Storey) => !!s.of.levels.find((x) => x.id === (l.elevation > here!.elevation ? here! : l).id)?.stairs?.some((st) => Math.hypot(st.x - at!.x, st.y - at!.y) < STAIRS)
      s.built.storeys.forEach((l, i) => {
        // once they are drawn they stay for a few metres more: on the edge of it they would come and go
        const near = far < FAR[mode] + (s.near[i] ? 4 : 0) && (mine < 0 || Math.abs(mine - i) < 2)
        if (near !== s.near[i]) {
          s.near[i] = near
          this.dress(l, near)
        }
        // what stands out on the grounds is seen from as far off as there is anything to see
        const f = this.fits.get(l.id)
        if (f) f.fitted.group.visible = f.shown && (near || mode === '3d' || !!s.of.grounds)
        const r = this.stood.get(l.id)
        if (!r) return
        r.of.group.visible = r.shown && (near || mode === '3d' || !!s.of.grounds)
        const looked = !!s.of.grounds || (mode === 'walk' ? mine === i : layers.xray || (!layers.allLevels && s.of.id === buildingId && l.id === levelId))
        const reach = s.of.grounds ? Infinity : (looked ? FAR : BEYOND)[mode] + (mode === '3d' && looked ? s.built.reach * 2 : 0)
        const inSight = r.of.group.visible && (looked || !shut || byStairs(l))
        for (const piece of r.of.pieces.values()) {
          const { center: c, radius } = piece.round
          const off = Math.hypot(eye.x - c.x, eye.y - c.y, eye.z - c.z) - radius
          const seen = inSight && off < reach + (piece.group.visible ? 2 : 0)
          if (seen && !looked) passing.push({ of: r.of, piece, off })
          else r.of.show(piece, seen)
        }
      })
      const w = this.runs.get(s.of.id)
      if (w) w.group.visible = mode === '3d' || far < FAR.walk + 12
    }
    let room = PLENTY
    let more = 0
    for (const { of, piece } of passing.sort((a, b) => a.off - b.off)) {
      const seen = room > 0 && (!piece.stale || piece.group.visible || !more++)
      if (room > 0) room -= piece.corners
      of.show(piece, seen)
    }
    this.waiting = more > 1
    return built() > before
  }

  /** Height above which the orbit view is cut away for a building. */
  private cutHeight(buildingId: ID): number {
    const { o } = this
    if (o.mode === 'walk' || o.layers.allLevels) return Infinity
    const b = this.stands.get(buildingId)?.of
    if (!b) return Infinity
    const top = (b.id === o.buildingId ? b.levels.find((l) => l.id === o.levelId) : undefined) ?? b.levels[0]
    return top ? top.elevation + top.height + 0.4 : Infinity
  }

  // ───────────────────────── What has been put in ─────────────────────────

  /** Whether a circuit has been put out of sight. */
  hides(id?: ID): boolean {
    const { o } = this
    if (!id) return false
    return o.solo ? o.solo !== id : !!o.hidden[id]
  }

  /** Whether something fitted is to be seen: what is pointed out is, whatever has been put out of sight; and where there is only that to be seen, nothing else is. */
  private sees(t: 'points' | 'boards' | 'assets', id: ID, on: boolean): boolean {
    const { lights } = this.o
    return lights?.only ? lights.only[t].has(id) : on || !!lights?.[t].has(id)
  }

  private fit(ground: number) {
    const { p, o } = this
    const { points, assets, furniture, plain } = o.layers
    if (this.seen.items.same(p.points, p.boards, p.assets, p.wishes, p.wishes && p.notebook, p.circuits, p.lib, shelfNow(), o.hidden, o.solo, o.lights, points, assets, furniture, !!plain, this.shape, this.showing, this.later.length, ground)) return
    const colours = new Map(p.circuits.map((c) => [c.id, c.color]))
    const colourOf = (id?: ID) => (id && colours.get(id)) || NO_CIRCUIT
    const ways: Ways = new Map()
    for (const c of p.circuits) {
      const on = ways.get(c.boardId) ?? new Map<number, string>()
      if (!on.has(c.way)) on.set(c.way, c.color)
      ways.set(c.boardId, on)
    }
    const on = new Map<ID, { points: Project['points']; boards: Project['boards']; assets: Project['assets']; things: Project['assets']; fabric: Project['assets']; wishes: Wish[] }>()
    const of = (levelId: ID) => {
      let x = on.get(levelId)
      if (!x) on.set(levelId, (x = { points: [], boards: [], assets: [], things: [], fabric: [], wishes: [] }))
      return x
    }
    for (const x of p.points) if (this.sees('points', x.id, points && !this.hides(x.circuitId))) of(x.levelId).points.push(x)
    for (const x of p.boards) if (this.sees('boards', x.id, true)) of(x.levelId).boards.push(x)
    // the record of a column or a board is drawn as that column or board. What stands about in a room is not in the way of what is pointed out there
    for (const x of p.assets) if (fabricOf(x)) of(x.levelId).fabric.push(x)
      else if (!isLinked(x) && (withFurniture(x) ? furniture || !!o.lights?.assets.has(x.id) : this.sees('assets', x.id, assets))) of(x.levelId)[x.lib ? 'things' : 'assets'].push(x)
    for (const x of wishesOf(p)) of(x.levelId).wishes.push(x)
    const gone = new Set(this.fits.keys())
    for (const s of this.stands.values())
      for (const l of s.built.storeys) {
        gone.delete(l.id)
        const level = s.of.levels.find((x) => x.id === l.id)
        const had = this.fits.get(l.id)
        // a storey that is not on show is seen to when it is
        const shown = l.group.visible && !!level
        if (had) had.fitted.group.visible = had.shown = shown
        let room = this.stood.get(l.id)
        if (room) room.of.group.visible = room.shown = shown
        let pieces = this.built.get(l.id)
        if (pieces) pieces.of.group.visible = pieces.shown = shown
        if (!shown) continue
        const mine = of(l.id)
        if (!pieces && mine.fabric.length) {
          this.built.set(l.id, (pieces = { of: new Pieces(this.paint), shown: true }))
          this.items.add(pieces.of.group)
        }
        if (pieces?.of.lay({ p, b: s.of, l: level, things: mine.fabric })) {
          this.fitting++
          this.harden()
          pieces.of.over(o.mode === 'walk' && !o.layers.xray && o.layers.ceilings && !o.layers.structure)
        }
        if (!room && mine.things.length) {
          this.stood.set(l.id, (room = { of: new Furnished(this.paint), shown: true }))
          this.items.add(room.of.group)
        }
        if (room?.of.lay({ p, b: s.of, l: level, things: mine.things })) this.fitting++
        const sig = [
          plain ? 'plain' : '',
          s.shape,
          s.of.origin.x,
          s.of.origin.y,
          s.of.rotation,
          s.of.grounds ? ground : '',
          ...mine.points.map((x) => drawn(x) + (plain ? '' : colourOf(x.circuitId)) + (x.lib ? `~${numberOf(libOf(p, x.lib))}` : '')),
          ...mine.boards.map((x) => drawn(x) + JSON.stringify([...(ways.get(x.id) ?? [])])),
          // what an appliance is may be known only by what it is called
          ...mine.assets.map((x) => drawn(x) + assetLooks(x)),
          ...mine.wishes.map(drawn),
        ].join('|')
        if (had?.sig === sig) continue
        if (had) this.unfit(l.id)
        this.fitting++
        const fitted = new Fitted({ p, b: s.of, l: level, ...mine, colourOf, ways, plain: !!plain }, this.paint, had?.fitted)
        this.items.add(fitted.group)
        this.fits.set(l.id, { sig, fitted, shown: true })
      }
    for (const id of gone) {
      this.unfit(id)
      this.clearOut(id)
    }
  }
  /** Take away what stands about on a storey that is gone. */
  private clearOut(levelId: ID) {
    const pieces = this.built.get(levelId)
    if (pieces) {
      this.items.remove(pieces.of.group)
      pieces.of.dispose()
      this.built.delete(levelId)
      this.harden()
    }
    const room = this.stood.get(levelId)
    if (!room) return
    this.items.remove(room.of.group)
    room.of.dispose()
    this.stood.delete(levelId)
  }
  private unfit(levelId: ID) {
    const f = this.fits.get(levelId)
    if (!f) return
    this.items.remove(f.fitted.group)
    f.fitted.dispose()
    this.fits.delete(levelId)
  }

  /** Everything that can be tapped and is on show. */
  *grips(): Generator<Grip> {
    for (const { fitted } of this.fits.values()) if (fitted.group.visible) yield* fitted.grips
    for (const { of } of this.stood.values()) if (of.group.visible) yield* of.held()
    for (const { of } of this.built.values()) if (of.group.visible) yield* of.held(this.p)
    yield* this.marks
  }
  private marks: Grip[] = []

  private ringOf(key: string) {
    for (const { fitted, shown } of this.fits.values()) {
      const at = shown ? fitted.rings.get(key) : undefined
      if (at) return at
    }
    for (const { of, shown } of [...this.stood.values(), ...this.built.values()]) {
      const at = shown ? of.rings.get(key) : undefined
      if (at) return at
    }
    return undefined
  }

  // ───────────────────────── Cables ─────────────────────────

  private end(n: NodeRef): Point | Board | undefined {
    return n.t === 'b' ? this.p.boards.find((x) => x.id === n.id) : this.p.points.find((x) => x.id === n.id)
  }

  /** A cable's run as it is drawn: a hair to one side of its neighbours, and stopped at the cut where it climbs into a storey that is not on show. Nothing when none of it is. */
  private cableRun(c: Cable, circuit: Circuit, ci: number, a = this.end(c.a), b = this.end(c.b)): (Vec3 | undefined)[] | null {
    if (!a || !b || (!this.storeyShown(a.levelId) && !this.storeyShown(b.levelId))) return null
    const off = ((ci % 7) - 3) * 0.012
    // In the cut-away view a run that climbs into a hidden storey stops at the cut.
    const cut = Math.max(this.cutHeight(a.buildingId), this.cutHeight(b.buildingId))
    const path = cablePath(this.p, c, circuit, 0.07)
    const was = this.aside.get(path)
    if (was && was.off === off && was.cut === cut) return was.run
    const run = clipPath(
      path.map((q, i) => (i === 0 || i === path.length - 1 ? q : { x: q.x + off, y: q.y + off * 0.5, z: q.z + off })),
      cut,
    )
    this.aside.set(path, { off, cut, run })
    return run
  }

  private wire(ground: number) {
    const { p, o } = this
    const { cables, plain } = o.layers
    const one = o.selection?.t === 'cable' ? o.selection.id : o.target?.t === 'cable' ? o.target.id : undefined
    // with the cables off they are left as they were, to be put back just as quickly.
    // As the job will look there are none to be seen — but for one that has been asked for, or those of a circuit that has
    const { lights } = o
    this.wires.visible = !!lights?.cables.size || (cables && (!plain || !!o.solo || !!one || o.highlightCables.length > 0))
    if (!this.wires.visible) return
    if (this.seen.cables.same(p.cables, p.tails, p.switching, p.points, p.boards, p.circuits, p.roads, p.buildings, o.hidden, o.solo, o.highlightCables, lights, cables, !!plain, plain && one, this.showing, ground)) return
    const circuits = new Map(p.circuits.map((circuit, ci) => [circuit.id, { circuit, ci }]))
    const hot = new Set([...o.highlightCables, ...(lights?.cables ?? [])])
    const at = new Map<ID, Point | Board>([...p.points, ...p.boards].map((x) => [x.id, x]))
    const grounds = new Set(p.buildings.filter((b) => b.grounds).map((b) => b.id))
    // a 3-core & earth is drawn stouter than a twin & earth. How many cores it has hangs on what the switches do, not on where anything is
    if (!this.seen.fat.same(p.cables, p.switching, p.circuits)) this.fat.clear()
    const lists = new Map<ID, Run[]>()
    const add = (where: ID, run: Run) => {
      const had = lists.get(where)
      if (had) had.push(run)
      else lists.set(where, [run])
    }
    for (const c of p.cables) {
      const of = circuits.get(c.circuitId)
      if (!of || (!lights?.cables.has(c.id) && (!cables || lights?.only || this.hides(of.circuit.id)))) continue
      if (plain && c.id !== one && of.circuit.id !== o.solo && !hot.has(c.id)) continue
      const [a, b] = [at.get(c.a.id), at.get(c.b.id)]
      const path = this.cableRun(c, of.circuit, of.ci, a, b)
      if (!a || !b || !path) continue
      let fat = this.fat.get(c.id)
      if (fat === undefined) this.fat.set(c.id, (fat = cableMakeup(p, c).cores > 2))
      // one that goes from building to building belongs to none of them
      const home = a.buildingId === b.buildingId && !grounds.has(a.buildingId) ? a.buildingId : 'site'
      add(home, { hit: `cable:${c.id}`, path, r: fat ? 0.024 : 0.016, colour: of.circuit.color, through: 0.3 })
      if (hot.has(c.id)) add(home, { path, r: 0.045, colour: 0xff3b4e, through: 0.75 })
    }
    // Cables left as loose ends: drawn as far as they go, with a bead on the end still to be picked up.
    for (const t of (!plain && cables && !lights?.only && p.tails) || []) {
      const path = this.tailRun(t.id)
      if (path) add(this.end(t.from)!.buildingId, { hit: `tail:${t.id}`, path, r: 0.016, colour: 0xf5a524, through: 0.45, bead: true })
    }
    for (const id of new Set([...this.runs.keys(), ...lists.keys()])) {
      const had = this.runs.get(id)
      const list = lists.get(id)
      if (had && list && had.same(list)) continue
      this.wiring++
      if (had) {
        this.wires.remove(had.group)
        had.dispose()
        this.runs.delete(id)
      }
      if (!list) continue
      const runs = new Runs(list, this.paint)
      this.wires.add(runs.group)
      this.runs.set(id, runs)
    }
  }

  /** A loose end's run as it is drawn, or nothing when where it starts is not on show. */
  private tailRun(id: ID): (Vec3 | undefined)[] | null {
    const t = this.p.tails?.find((x) => x.id === id)
    const from = t && this.end(t.from)
    if (!t || !from || !this.storeyShown(from.levelId)) return null
    return clipPath(tailPath(this.p, t), this.cutHeight(from.buildingId))
  }

  /** The nearest cable, or loose end of one, that a tap lands on. */
  cableAt(r: Ray, tails?: boolean): Part | undefined {
    if (!this.wires.visible) return undefined
    let best: Part | undefined
    for (const w of this.runs.values()) {
      const m = w.group.visible ? w.tapped(r, tails) : undefined
      if (m && (!best || m.far < best.far)) best = m
    }
    return best
  }

  /**
   * The window, door, rail or window in a roof that a line comes to first, of those on show: none of them is a piece of its own, but
   * what is seen there is what is meant. The slopes of an attic are looked through from outside and from in it, but not from a storey below.
   */
  partAt(r: Ray): Part | undefined {
    let best: Part | undefined
    for (const { of, built } of this.stands.values()) {
      if (of.grounds) continue
      const on = new Set(built.storeys.filter((l) => l.group.visible).map((l) => l.id))
      for (const x of [partOn(of, r, (id) => on.has(id)), built.roof?.visible ? roofWindowOn(of, r) : undefined, roofGlassOn(of, r, (id, own) => (own ? on.has(id) : !!built.roof?.visible))]) if (x && (!best || x.far < best.far)) best = x
    }
    return best
  }

  /** The doorway that a line goes through, whatever there is to be seen beyond it. */
  doorwayAt(r: Ray): Part | undefined {
    const all = [...this.stands.values()].flatMap(({ of, built }) => {
      const on = new Set(built.storeys.filter((l) => l.group.visible).map((l) => l.id))
      return of.grounds ? [] : (doorwayOn(of, r, (id) => on.has(id)) ?? [])
    })
    return all.sort((x, y) => x.far - y.far)[0]
  }

  // ───────────────────────── What is picked ─────────────────────────

  /**
   * Mark what is selected: a ring round the item and round the lights and
   * switches that go with it, the name of an asset, a run of cable drawn stout.
   * Nothing else is built again for a change of selection.
   */
  private mark() {
    const { p, o } = this
    const sel = o.selection
    if (this.seen.pick.same(sel?.t, sel && 'id' in sel ? sel.id : '', this.fitting, this.wiring, p.switching, this.wires.visible, this.showing, o.layers.labels, o.mode)) return
    for (const m of this.picked.children) {
      if (m instanceof THREE.Sprite) m.material.dispose()
      else m.traverse((x) => (x as THREE.Mesh).geometry?.dispose())
    }
    this.picked.clear()
    if (this.extra.delete('picked')) this.spell()
    if (!sel || !('id' in sel)) return
    const ring = (key: string, color: number, r?: number) => {
      const at = this.ringOf(key)
      if (!at) return
      this.ring ??= ringPicture()
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ring, color, transparent: true, depthTest: false }))
      s.position.set(at.at.x, at.at.y, at.at.z)
      s.scale.setScalar((r ?? at.r) * 2.2)
      s.renderOrder = 15
      this.picked.add(s)
    }
    if (sel.t === 'point' || sel.t === 'board' || sel.t === 'asset' || sel.t === 'wish') ring(`${sel.t}:${sel.id}`, 0x4cc2ff)
    if (sel.t === 'point') {
      // the lights a selected switch works, and the switches that work a selected light
      const own = groupOfLight(p, sel.id) ?? groupOfFan(p, sel.id)
      const linked = new Set<ID>()
      for (const g of [...groupsOfSwitch(p, sel.id), ...(own ? [own] : [])]) for (const id of [...worked(g), ...g.switches]) if (id !== sel.id) linked.add(id)
      for (const id of linked) ring(`point:${id}`, 0xffc83d, 0.2)
    }
    const a = sel.t === 'asset' && o.layers.labels && !o.layers.plain && this.ringOf(`asset:${sel.id}`) ? p.assets.find((x) => x.id === sel.id) : undefined
    // there may be a hundred chairs, and none of them is named but the one that is picked: its number is what tells it from the rest
    if (a && (o.mode === 'walk' || withFurniture(a))) {
      this.extra.set('picked', this.nameOf(a, withFurniture(a) ? `${a.tag} ${a.name}`.trim() : a.name, a.ht + 0.16, RANK.tape, 0.13))
      this.spell()
    }
    if (!this.wires.visible) return
    let path: (Vec3 | undefined)[] | null = null
    if (sel.t === 'cable') {
      const c = p.cables.find((x) => x.id === sel.id)
      const ci = c ? p.circuits.findIndex((x) => x.id === c.circuitId) : -1
      if (c && ci >= 0 && !this.hides(c.circuitId)) path = this.cableRun(c, p.circuits[ci], ci)
    } else if (sel.t === 'tail') path = this.tailRun(sel.id)
    if (path) this.picked.add(new Runs([{ path, r: 0.04, colour: 0xffffff, through: 0.6 }], this.paint).group)
  }

  // ───────────────────────── Names ─────────────────────────

  /**
   * What is pointed out in the scene of a job: a ring round each thing, a wash over a room or a wall, a letter at a place, and what
   * is said of any of them written by it. It is there to be seen through whatever is in front of it. The cables are lit as they are drawn.
   */
  private light() {
    const { p, o } = this
    const { lights } = o
    if (this.seen.lit.same(lights, lights && p.cables, lights && p.boards, lights && p.points, this.fitting, this.shape, this.showing, this.lie, this.later.length)) return
    for (const m of this.lit.children) m.traverse((x) => (x as THREE.Mesh).geometry?.dispose())
    this.lit.clear()
    const had = this.told.length
    const list: Name[] = (this.told = [])
    if (!lights) {
      if (had) this.spell()
      return
    }
    const put = (look: Name['look'], key: string, at: Vec3, size: number, text = '', clear?: number) => list.push({ key, text, at, rank: 0, size, look, clear })
    const ring = (key: string, at: Vec3, r: number) => put('ring', key, at, r * 2.5)
    for (const [t, ids] of [['point', lights.points], ['board', lights.boards], ['asset', lights.assets]] as const)
      for (const id of ids) {
        const at = this.ringOf(`${t}:${id}`)
        if (at) ring(id, at.at, at.r)
      }
    // where a cable that is lit starts and ends, where there is no ring there already
    for (const n of lights.ends) {
      if ((n.t === 'b' ? lights.boards : lights.points).has(n.id)) continue
      const at = this.ringOf(`${n.t === 'b' ? 'board' : 'point'}:${n.id}`)
      if (at) put('dot', `end ${n.t}${n.id}`, at.at, 0.05)
    }
    for (const t of lights.marks) {
      const at = hasSpot(t) ? placeOf(p, t) : null
      if (at && (!at.levelId || this.storeyShown(at.levelId))) ring(`${t.t}:${t.id}`, at.pos, 0.5)
    }
    for (const x of lights.tags) {
      const t = tagAt(p, x.on)
      const at = t && placeOf(p, t)
      if (!t || !at || (at.levelId && !this.storeyShown(at.levelId))) continue
      const own = this.ringOf(`${t.t}:${t.id}`)
      const ringed = !!own && (t.t === 'point' ? lights.points : t.t === 'board' ? lights.boards : lights.assets).has(t.id)
      if (!ringed) put('dot', `at ${x.key}`, own?.at ?? at.pos, 0.05)
      put('said', `of ${x.key}`, own?.at ?? at.pos, 0.17 * x.say.length, x.say.map((s) => brief(s, 34)).join('\n'), ringed ? own.r * 1.25 : undefined)
    }
    for (const x of lights.places) {
      if (!this.storeyShown(x.at.levelId)) continue
      const at = worldPos(p, spotOfPlace(p, x))
      put('letter', x.id, at, 0.3, x.letter)
      const say = placeSays(x)
      if (say) put('said', `of ${x.id}`, at, 0.17, brief(say, 34), 0.16)
    }
    const edges: Run[] = []
    const wash = (g: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(g, this.paint.lit)
      m.renderOrder = 9
      this.lit.add(m)
    }
    const round = (pts: Vec3[]) => edges.push({ path: [...pts, pts[0]], r: 0.025, colour: 0xff2d2d, through: 0.75 })
    for (const b of p.buildings)
      for (const l of b.levels) {
        if (!this.storeyShown(l.id)) continue
        for (const r of l.rooms) {
          if (!lights.rooms.has(r.id)) continue
          const pts = r.poly.map((q) => toSite(b, q))
          const g = sheet([[pts]])!
          g.translate(0, l.elevation + 0.03, 0)
          wash(g)
          round(pts.map((q) => ({ x: q.x, y: l.elevation + 0.04, z: q.y })))
        }
        for (const w of l.walls) {
          if (!lights.walls.has(w.id)) continue
          // both sides of it, and right round
          const [a, c] = [toSite(b, w.a), toSite(b, w.b)]
          const far = Math.hypot(c.x - a.x, c.y - a.y)
          if (far < 0.05) continue
          const out = (w.thickness ?? 0.1) / 2 + 0.012
          const [nx, ny] = [(-(c.y - a.y) / far) * out, ((c.x - a.x) / far) * out]
          const top = Math.min(l.elevation + l.height, this.cutHeight(b.id))
          for (const k of [1, -1]) {
            const [s, e] = [v(a.x + nx * k, a.y + ny * k), v(c.x + nx * k, c.y + ny * k)]
            wash(upright(s, e, l.elevation, top))
            round([{ x: s.x, y: l.elevation + 0.02, z: s.y }, { x: e.x, y: l.elevation + 0.02, z: e.y }, { x: e.x, y: top, z: e.y }, { x: s.x, y: top, z: s.y }])
          }
        }
      }
    if (edges.length) this.lit.add(new Runs(edges, this.paint).group)
    this.spell()
  }

  private nameOf(it: Placed & { id: ID }, text: string, up: number, rank: number, size: number): Name {
    const w = worldPos(this.p, it)
    return { key: it.id, text, at: { ...w, y: w.y + up }, rank, size, look: 'tag', of: it.buildingId }
  }

  private write(ground: number) {
    const { p, o } = this
    const { labels, obs, points, assets, allLevels, plain } = o.layers
    const over = o.mode === '3d'
    // a note about a cable is marked on it, wherever that goes
    const runs = !!p.notebook?.some((n) => n.on.t === 'cable')
    if (this.seen.names.same(p.points, p.boards, p.assets, p.observations, p.notebook, p.wishes, runs && p.cables, runs && p.circuits, p.buildings, o.hidden, o.solo, o.lights?.only, labels, obs, points, assets, !!plain, o.theme, o.mode, this.showing, ground)) return
    // looking down into one storey, what is on the storeys under it is not named: it would seem to be on this one
    const named = (it: Placed) => this.storeyShown(it.levelId) && (!over || allLevels || it.buildingId !== o.buildingId || it.levelId === o.levelId)
    const list: Name[] = []
    const say = (n: Name) => n.text && list.push(n)
    if (labels && !plain) {
      if (points && over)
        for (const x of p.points) {
          const tall = pointKind(x.kind).tall
          if (tall && x.label && this.sees('points', x.id, !this.hides(x.circuitId)) && this.storeyShown(x.levelId)) say(this.nameOf(x, x.label, tall + 0.5 - x.h, RANK.post, 0.2))
        }
      for (const b of p.boards) if (this.sees('boards', b.id, true) && named(b)) say(b.kind === 'feeder-pillar' ? this.nameOf(b, b.name, 1.45 - b.h, RANK.board, over ? 0.2 : 0.13) : this.nameOf(b, b.name, boardThing(b, []).size![1] / 2 + 0.13, RANK.board, 0.13))
      // walking round, an asset is named only while it is the one picked
      if (assets && over) for (const a of p.assets) if (!withFurniture(a) && !isLinked(a) && this.sees('assets', a.id, true) && named(a)) say(this.nameOf(a, a.name, a.ht + 0.16, RANK.asset, 0.13))
      // on foot the walls say which room it is; only an area with none has its name on show
      for (const b of p.buildings)
        for (const l of b.levels) {
          if (!this.storeyShown(l.id) || (over && b.id === o.buildingId && l.id !== o.levelId)) continue
          for (const r of l.rooms) {
            // with the whole building on show the rooms are shut away behind its walls
            if (r.source !== 'zone' && (!over || (allLevels && !r.open))) continue
            const c = toSite(b, roomMiddle(l, r))
            // over the heads of what stands in it, for somebody on foot
            say({ key: r.id, text: r.name, at: { x: c.x, y: l.elevation + (over ? 0.3 : Math.min(2.1, l.height - 0.25)), z: c.y }, rank: RANK.room, size: 0.24, look: 'room', of: b.id })
          }
        }
      // seen from far enough off to take in several buildings, each is just named over its roof
      const stands = [...this.stands.values()].filter((s) => !s.of.grounds)
      if (over && stands.length > 1)
        for (const { of: b, mid, built } of stands) {
          const up = built.roof?.visible ? built.top : Math.max(0, ...b.levels.filter((l) => this.storeyShown(l.id)).map((l) => l.elevation + l.height))
          say({ key: b.id, text: b.name, at: { x: mid.x, y: up + 1.6, z: mid.y }, rank: RANK.building, size: 0.24, look: 'tag', whole: true })
        }
    }
    this.marks = []
    const wishes = wishesOf(p)
    if ((obs && !plain) || wishes.length) {
      const put = (t: 'obs' | 'note' | 'wish', id: ID, at: Placed, text: string, colour?: string) => {
        if (!this.storeyShown(at.levelId)) return
        const w = worldPos(p, at)
        const q = { x: w.x, y: w.y + 0.25, z: w.z }
        // over the name of what it is about, not over the top of it
        for (const n of list) if (n.look === 'tag' && Math.hypot(n.at.x - q.x, n.at.z - q.z) < 0.4 && Math.abs(n.at.y - q.y) < 0.28) q.y = n.at.y + 0.28
        list.push({ key: id, text, at: q, rank: RANK.mark, size: 0.34, look: t, colour })
        this.marks.push({ t, id, at: q, r: 0.2 })
      }
      // what a customer would like is there to be seen whatever else is
      for (const w of wishes) put('wish', w.id, { ...w, h: w.kind === OTHER ? w.h : Math.max(w.h, pointKind(w.kind).tall ?? 0) }, '', WISH_COLOR)
      if (obs && !plain) for (const x of p.observations) if (!x.resolved && x.buildingId && x.levelId && x.x !== undefined && x.y !== undefined) put('obs', x.id, { buildingId: x.buildingId, levelId: x.levelId, x: x.x, y: x.y, h: x.h ?? MARK_H, angle: 0 }, x.code)
      if (obs && !plain) for (const n of p.notebook ?? []) {
        const at = n.done ? undefined : noteAt(p, n)
        if (at) put('note', n.id, { ...at, h: at.h ?? MARK_H, angle: 0 }, '', NOTE_KIND[n.kind].color)
      }
    }
    this.named = list
    this.spell()
  }
  private spell() {
    // the name of something that is pointed out is as red as the ring round it
    const { lights } = this.o
    const lit = (n: Name) => !!lights && n.look === 'tag' && !n.whole && (lights.points.has(n.key) || lights.boards.has(n.key) || lights.assets.has(n.key))
    const named = lights ? this.named.map((n) => (lit(n) ? { ...n, colour: POINTED_AT } : n)) : this.named
    this.names.set([...named, ...this.extra.values(), ...this.told], this.o.theme === 'light')
  }
  /** What the tape measure says, written where it is held. Nothing takes it away again. */
  tape(n?: Name) {
    if (!n && !this.extra.has('tape')) return
    if (n) this.extra.set('tape', n)
    else this.extra.delete('tape')
    this.spell()
  }

  // ───────────────────────── The switches being worked ─────────────────────────

  private working = false
  /**
   * The lamps, fans and switches as they stand while the switches are being worked — and as they are drawn otherwise.
   * Gives the lamps that are lit, or nothing at all if they are as they were.
   */
  work(): LampSource[] | undefined {
    const { p, o } = this
    const w = o.work
    if (this.seen.work.same(w?.lit, w?.spin, w?.pressed, w?.day, w && this.fitting, w && this.wiring, w && this.shape)) return undefined
    if (!w && !this.working) return undefined
    this.working = !!w
    const lit: LampSource[] = []
    this.turning = []
    const byId = new Map(w ? p.points.map((x) => [x.id, x]) : [])
    for (const { fitted, shown } of this.fits.values()) {
      if (!shown) continue
      fitted.work(w)
      if (!w) continue
      for (const [id, hub] of fitted.hubs) if (w.spin.has(id)) this.turning.push(hub)
      for (const [id, lamp] of fitted.lamps) {
        const pt = w.lit.has(id) ? byId.get(id) : undefined
        const loc = pt && findLevel(p, pt.buildingId, pt.levelId)
        if (!pt || !loc) continue
        const k = pointKind(pt.kind)
        const wall = k.mount === 'wall'
        const inside = wall ? v(pt.x + Math.cos(pt.angle) * 0.3, pt.y + Math.sin(pt.angle) * 0.3) : v(pt.x, pt.y)
        const room = enclosedRooms(loc.l).find((r) => pointInPoly(inside, r.poly))
        const faces = !room && wall ? facing(p, pt).dir : undefined
        lit.push({
          at: new THREE.Vector3(lamp.at.x, lamp.at.y, lamp.at.z),
          big: !!k.tall || ['batten', 'panel-light', 'high-bay', 'floodlight'].includes(pt.kind),
          room: room && { id: room.id, poly: room.poly.map((q) => toSite(loc.b, q)), y0: loc.l.elevation - 0.04, y1: loc.l.elevation + (loc.l.attic ? 9 : loc.l.height + 0.06) },
          faces: faces && new THREE.Vector3(faces.x, 0, faces.z),
        })
      }
    }
    return lit
  }

  /** Turn the fans that are running, and move on the doors that have been opened or shut. Says whether there are any. */
  turn(dt: number): boolean {
    for (const h of this.turning) h.rotation.y -= dt * 9
    return this.doors.step(dt) || this.turning.length > 0
  }

  dispose() {
    for (const s of this.stands.values()) s.built.dispose()
    for (const f of this.fits.values()) f.fitted.dispose()
    for (const r of [...this.stood.values(), ...this.built.values()]) r.of.dispose()
    for (const r of this.runs.values()) r.dispose()
    this.names.dispose()
    this.ring?.dispose()
  }
}
