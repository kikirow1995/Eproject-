// What the rules about places have in common: which room something is really in, how a door goes as it opens, where the stairs of a
// storey start and arrive, and what stands about on it.

import { hungOn } from '../../geom/doors'
import { closestOnSeg, fromSite, lerp, nearestWall, roomsAt, stairCount, stairLayout, stairRise, stairTo, toSite, v, type StairLayout, type WallSeg } from '../../geom/geom'
import { isLuminaire, pointKind } from '../../model/catalog'
import { lettersOf, libOf, shelfNow } from '../../model/library'
import { placeWords, subjectOf } from '../../model/notes'
import { isGarageDoor, STYLE } from '../../model/openstyles'
import { ASSET_TYPE, recordType } from '../../model/site'
import type { Asset, Board, Building, Elec, ID, Level, Opening, Point, Project, Room, RoomType, Stair, Vec2 } from '../../model/types'
import { DOOR, inOpening, nameOf, near, outOf, some, type Look, type Storey, type Things } from './kit'

export const SOCKETS = new Set(['socket1', 'socket2', 'socket-usb', 'socket-appliance', 'socket-floor', 'socket-out'])
export const SWITCHES = new Set(['switch1', 'switch2', 'switch3', 'switch4', 'switch-2way', 'switch-int', 'dimmer', 'fan-control'])
/** Everything with a plate that somebody has to get at: to plug into, or to switch. */
export const PLATES = new Set([...SOCKETS, ...SWITCHES, 'fcu', 'fcu-unsw', 'dp-switch', 'grid-switch', 'cooker-switch'])
/** A light that a room is lit by. A sign over a door, or one that only comes on when the rest have failed, is not. */
export const lightsUp = (kind: string): boolean => isLuminaire(kind) && kind !== 'exit-sign' && kind !== 'emergency-light'

/** The way out of a building in a fire. */
export const WAY_OUT = new Set<RoomType>(['hall', 'landing', 'stairs', 'corridor'])
/** Nobody stays in one, and it is as often as not lit from outside it. */
export const CLOSETS = new Set<RoomType>(['cupboard', 'store'])
/** A space that is part of the building and no room: it has no door, no light and nobody in it. */
export const VOID = /\b(void|duct|riser|shaft|chimney|fireplace|light ?well|boxing|lift)\b/i
/** An area out of doors with something over it, by what it has been called. */
const COVER = /\b(porch|canopy|car ?port|veranda|verandah|pergola|gazebo|covered|shelter|undercroft|loggia|marquee|tent|container|cabin)\b/i
export const covered = (r: Pick<Room, 'name' | 'type'>): boolean => r.type === 'porch' || COVER.test(r.name)
/** Out in the weather: an area that is out of doors, with nothing said of a roof over it. */
export const exposed = (r: Room): boolean => r.type === 'outdoor' && !covered(r)
/** It has walls round it. */
export const closedIn = (r: Room): boolean => !r.open && r.source !== 'zone' && r.type !== 'outdoor'

/** Somebody lives in it, whatever the job is down as: a plot on a site is a house like any other. */
export const isDwelling = (t: Things, b: Building): boolean => t.p.premises === 'domestic' || b.levels.some((l) => l.rooms.some((r) => r.type === 'bedroom'))

export const buildingsOf = (t: Things): { b: Building; storeys: Storey[] }[] =>
  [...new Set(t.storeys.map((s) => s.b))].map((b) => ({ b, storeys: t.storeys.filter((s) => s.b === b) }))

// ───────────────────────── What a look is about ─────────────────────────

type About = Pick<Look, 'title' | 'where' | 'target'>
export const ofItem = (t: Things, x: Item | Asset): About => ({ title: nameOf(x), where: t.where(x), target: { t: isBoard(x) ? 'board' : 'category' in x ? 'asset' : 'point', id: x.id } })
export const ofRoom = (t: Things, s: Storey, r: Room): About => ({ title: nameOf(r), where: t.whereIn(s), target: { t: 'room', id: r.id } })
export const ofStairs = (t: Things, s: Storey, st: Stair): About => ({ title: nameOf(st), where: t.whereIn(s), target: { t: 'stair', id: st.id } })
/** What it is called in the middle of a line, as short as it goes: "Wardrobe" of "Wardrobe, sliding doors, wide", and "Double socket" of "Socket-outlet, 2 gang". */
export const called = (x: Item | Asset): string => ('category' in x && x.lib && x.name.split(', ')[0].trim()) || nameOf(x)
/** Some of them in a line, those of one name counted: "Wardrobe and 2 × Dining chair". */
export function listed(xs: readonly (Item | Asset)[], most?: number): string {
  const n = new Map<string, number>()
  for (const x of xs) n.set(called(x), (n.get(called(x)) ?? 0) + 1)
  return some([...n].map(([name, k]) => (k > 1 ? `${k} × ${name}` : name)), most)
}
/** All of a storey, or of a building. Its own name is what it is about, and is not said again for where it is. */
export const ofStorey = (t: Things, s: Storey): About => ({ title: nameOf(s.l), where: placeWords(t.p, s.b, undefined), target: { t: 'level', id: s.l.id } })
export const ofBuilding = (b: Building): About => ({ title: nameOf(b), where: '', target: { t: 'building', id: b.id } })
/** A door or a window goes by the rooms that it is between: "Door between Hall and Kitchen". */
export const ofOpening = (t: Things, s: Storey, o: Opening): About => ({ title: betweenRooms(t, s, o), where: t.whereIn(s), target: { t: 'opening', id: o.id } })
function betweenRooms(t: Things, s: Storey, o: Opening): string {
  const by = [1, -1].flatMap((side) => roomsAt(s.l, outOf(o, 0, 0.3 * side))[0] ?? [])
  if (by.every((r) => r.name?.trim())) return subjectOf(t.p, { t: 'opening', id: o.id })?.name ?? nameOf(s.l)
  // the name of one of them has been rubbed out: that one goes by what sort of room it is
  const [names, what] = [[...new Set(by.map(nameOf))], DOOR[o.kind]]
  return names.length > 1 ? `${what[0].toUpperCase()}${what.slice(1)} between ${names.join(' and ')}` : `${names[0]} ${what}`
}
/** What it is, in the middle of a sentence: "a door", "an archway". */
export const aDoor = (o: Opening, like?: Opening): string => `${like?.kind === o.kind ? 'another' : o.kind === 'gap' ? 'an' : 'a'} ${DOOR[o.kind]}`

// ───────────────────────── Items ─────────────────────────

export type Item = Point | Board
export const isBoard = (x: Item | Asset): x is Board => 'ways' in x
/** Fixed to a wall, and so turned to look out from it. */
export const onWall = (x: Item): boolean => (isBoard(x) ? x.kind !== 'feeder-pillar' : pointKind(x.kind).mount === 'wall')
export const facing = (x: { angle: number }): Vec2 => v(Math.cos(x.angle), Math.sin(x.angle))
export const ahead = (x: Vec2 & { angle: number }, by: number): Vec2 => v(x.x + Math.cos(x.angle) * by, x.y + Math.sin(x.angle) * by)

/** The nearest wall within so far of a place. Most walls are nowhere near, and are passed over by their ends alone. */
export function wallBy(walls: readonly WallSeg[], q: Vec2, by: number): ReturnType<typeof nearestWall> {
  const at = walls.filter((w) => q.x > Math.min(w.a.x, w.b.x) - by && q.x < Math.max(w.a.x, w.b.x) + by && q.y > Math.min(w.a.y, w.b.y) - by && q.y < Math.max(w.a.y, w.b.y) + by)
  return at.length ? nearestWall(at, q, by) : null
}

const inside = new WeakMap<Storey, Map<ID, Point[]>>()
/**
 * The items of a storey by the room with walls that each is in. An area that is only marked out within it, the dining end of a
 * kitchen say, is part of that room: what is in the one is in the other.
 */
export function pointsIn(t: Things, s: Storey): Map<ID, Point[]> {
  const was = inside.get(s)
  if (was) return was
  const out = new Map<ID, Point[]>()
  for (const x of s.points) {
    const own = t.room(x)
    const r = own && !closedIn(own) ? roomsAt(s.l, onWall(x) ? ahead(x, 0.15) : x).find(closedIn) : own
    if (r) out.set(r.id, [...(out.get(r.id) ?? []), x])
  }
  inside.set(s, out)
  return out
}

// ───────────────────────── Doors ─────────────────────────

/** A door that is hung, and so needs the floor in front of it to open over. One that slides, folds or rolls up does not, and a garage door has rules of its own. */
export const swings = (o: Opening): boolean => o.kind === 'door' && !isGarageDoor(o) && (!o.style || STYLE[o.style]?.of !== 'door' || STYLE[o.style].moves === 'swing')

/** Which side of its wall a door opens to. */
export const opensTo = (o: Opening): 1 | -1 => (o.swing ? -1 : 1)

/** Where each leaf of a door is once it has been opened by so many times fifteen degrees: from its hinges to its far edge. */
export const leavesAt = (o: Opening, times: number): [Vec2, Vec2][] => {
  const turn = (times * Math.PI) / 12
  return hungOn(o).map(({ end, long }) => [outOf(o, (end * o.width) / 2, 0), outOf(o, end * (o.width / 2 - Math.cos(turn) * long), Math.sin(turn) * long * opensTo(o))])
}
/** As many turns as it takes to be square to its wall, where it stands open. */
export const TURNS = [1, 2, 3, 4, 5, 6]

/** Whether something can be walked through: a hatch cannot, and glass that comes down to the floor and is as high as a door is one. */
export const isWay = (o: Opening): boolean => (o.kind === 'window' ? o.sill < 0.1 && o.height > 1.85 : o.sill < 0.45)

type Sides = [Room | undefined, Room | undefined]
interface Openings {
  /** The rooms with walls on each side of a door or a window, the one that it faces first. */
  sides: (o: Opening) => Sides
  /** The ways in to each room, and its windows. */
  ways: Map<ID, Opening[]>
  windows: Map<ID, Opening[]>
}
const openings = new WeakMap<Storey, Openings>()
/** The doors and windows of a storey by the rooms that they are between. */
export function openingsIn(s: Storey): Openings {
  const was = openings.get(s)
  if (was) return was
  const sides = new Map(s.l.openings.map((o): [Opening, Sides] => [o, [roomOf(s.l, outOf(o, 0, 0.35)), roomOf(s.l, outOf(o, 0, -0.35))]]))
  const [ways, windows] = [new Map<ID, Opening[]>(), new Map<ID, Opening[]>()]
  const put = (to: Map<ID, Opening[]>, r: Room, o: Opening) => to.set(r.id, [...(to.get(r.id) ?? []), o])
  for (const [o, by] of sides)
    for (const r of new Set(by)) {
      if (r && isWay(o)) put(ways, r, o)
      if (r && o.kind === 'window') put(windows, r, o)
    }
  const out: Openings = { sides: (o) => sides.get(o) ?? [undefined, undefined], ways, windows }
  openings.set(s, out)
  return out
}

/** How far to the side of the middle of a doorway a place is, and how far in front of it, if that is anywhere near. */
export const byOpening = (o: Opening, q: Vec2, by: number): { u: number; w: number } | undefined => {
  const reach = o.width / 2 + by
  return Math.abs(q.x - o.x) < reach && Math.abs(q.y - o.y) < reach ? inOpening(o, q) : undefined
}

// ───────────────────────── Stairs ─────────────────────────

export interface Flight {
  /** The storey that it starts on. */
  on: Storey
  st: Stair
  lay: StairLayout
  /** How high each step is. */
  each: number
  up?: Level
  /** A little way before the first step, and a little way on from the last: where somebody stands to go up, and to come down. */
  foot: Vec2
  head: Vec2
}

/** How stairs go from a storey, whether they are there or are only being thought of. */
export function flightOf(s: Storey, st: Stair): Flight {
  const rise = stairRise(s.b, s.l, st)
  const lay = stairLayout(st, stairCount(st, rise))
  const off = 0.3
  return { on: s, st, lay, each: rise / lay.n, up: stairTo(s.b, s.l, st), foot: v(st.x - Math.cos(st.angle) * off, st.y - Math.sin(st.angle) * off), head: v(lay.head.x + lay.headDir.x * off, lay.head.y + lay.headDir.y * off) }
}
const flights = new WeakMap<Storey, Flight[]>()
/** The stairs that start on a storey. */
export function flightsOf(s: Storey): Flight[] {
  const was = flights.get(s)
  if (was) return was
  const out = (s.l.stairs ?? []).map((st) => flightOf(s, st))
  flights.set(s, out)
  return out
}
/** The stairs that come up to a storey from below. */
export const arrivals = (t: Things, s: Storey): Flight[] => t.storeys.filter((x) => x.b === s.b && x !== s).flatMap((x) => flightsOf(x).filter((f) => f.up?.id === s.l.id))
/** The room at a place on a storey, if it is one with walls. */
export const roomOf = (l: Level | undefined, q: Vec2): Room | undefined => (l ? roomsAt(l, q).find(closedIn) : undefined)

// ───────────────────────── What stands about ─────────────────────────

export interface Thing {
  a: Asset
  /** The letters of its number, which say what it is: BED, WRD, SNK. None for a plain box. */
  code: string
  group: string
  stands: 'floor' | 'wall' | 'ceiling' | 'top'
  solid: boolean
  /** It is as big as it is drawn, and where it is drawn. Something that was only ever put down as "Appliance" is a box of no particular size, and one hung on a wall by hand is a mark for where it is. */
  sized: boolean
  elec?: Elec
  /** Of what is wired and not plugged in: the kind of item that it is one of. */
  like?: string
  /** How far it goes each way on the plan, however it is turned. */
  x0: number
  x1: number
  y0: number
  y1: number
}

/** A place as a thing has it: across from its middle, and out of its front. Its `angle` is the way that its width runs. */
export const inThing = (a: Asset, q: Vec2): { u: number; w: number } => {
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  const [dx, dy] = [q.x - a.x, q.y - a.y]
  return { u: dx * c + dy * s, w: dy * c - dx * s }
}
/** Whether a place is inside the outline of a thing, by at least so much. */
export const within = (a: Asset, q: Vec2, by = 0): boolean => {
  const { u, w } = inThing(a, q)
  return Math.abs(u) < a.w / 2 - by && Math.abs(w) < a.d / 2 - by
}
/** How far off it a place is, on the plan. `back`: one that stands a little off its wall is against it all the same, so that the distance is the one along the wall. */
export const offThing = (a: Asset, q: Vec2, back = 0): number => {
  const { u, w } = inThing(a, q)
  return Math.hypot(Math.max(0, Math.abs(u) - a.w / 2), Math.max(0, Math.abs(w) - a.d / 2 - back))
}
/** Whether a line on the plan goes in under the outline of it, so many metres in from its edge. */
export const meetsLine = (a: Asset, [from, to]: [Vec2, Vec2], by = 0): boolean => [0.3, 0.45, 0.6, 0.7, 0.8, 0.9, 1].some((k) => within(a, lerp(from, to, k), by))
/** The four corners of it, going round. */
export const cornersOf = (a: Asset): Vec2[] => {
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => v(a.x + (c * i * a.w - s * j * a.d) / 2, a.y + (s * i * a.w + c * j * a.d) / 2))
}

/** What there is to know of something that stands about, from its entry in the library, or from the sort of equipment that it is. */
export function asThing(p: Project, a: Asset): Thing {
  const lib = libOf(p, a.lib)
  const spec = lib?.spec.t === 'model' ? lib.spec : undefined
  const type = ASSET_TYPE[a.kind ?? ''] ?? ASSET_TYPE.other
  const [c, s] = [Math.abs(Math.cos(a.angle)), Math.abs(Math.sin(a.angle))]
  const [x, y] = [(a.w * c + a.d * s) / 2, (a.w * s + a.d * c) / 2]
  return {
    a,
    code: spec?.code ?? lettersOf(a, p) ?? '',
    group: lib?.group ?? '',
    stands: spec?.stands ?? (a.h > 0.3 ? 'wall' : 'floor'),
    solid: spec ? !!spec.solid : a.h < 0.3 && a.ht > 0.5,
    sized: !!a.lib || (a.h <= 0.3 && (!(type.id === 'other' || type.id === 'appliance') || a.w !== type.w || a.d !== type.d || a.ht !== type.ht)),
    elec: a.elec ?? spec?.elec,
    like: spec?.like,
    x0: a.x - x,
    x1: a.x + x,
    y0: a.y - y,
    y1: a.y + y,
  }
}

const standing = new WeakMap<Storey, { shelf: unknown; things: Thing[] }>()
/** Whether something put on the register by hand is a thing that is drawn beside it as well: the boiler, and what feeds the boiler. */
const isDrawn = (t: Things, s: Storey, a: Asset): boolean => {
  const code = !a.lib && a.kind && a.kind !== 'other' && ASSET_TYPE[a.kind]?.code
  return !!code && s.points.some((x) => near(x, a, 0.6) && ASSET_TYPE[recordType(t.p, x.kind) ?? '']?.code === code)
}
/** What stands about on a storey. The record of something that is drawn already, a board or a charge point, is that and not another. */
export function thingsOn(t: Things, s: Storey): Thing[] {
  const was = standing.get(s)
  if (was && was.shelf === shelfNow()) return was.things
  const things = s.assets.filter((a) => !a.pointId && !a.boardId && !isDrawn(t, s, a)).map((a) => asThing(t.p, a))
  standing.set(s, { shelf: shelfNow(), things })
  return things
}
/** Those near enough to a place to have to do with it. */
export const nearThings = (things: readonly Thing[], q: Vec2, by: number): Thing[] => things.filter((x) => q.x > x.x0 - by && q.x < x.x1 + by && q.y > x.y0 - by && q.y < x.y1 + by)

/** The room that something stands in: the one its middle is in, or else the one in front of it. */
export const roomUnder = (l: Level, a: Asset): Room | undefined => roomOf(l, a) ?? roomOf(l, v(a.x - Math.sin(a.angle) * a.d * 0.4, a.y + Math.cos(a.angle) * a.d * 0.4))

// ───────────────────────── Out of doors ─────────────────────────

/** Whether a fence, a hedge or a garden wall runs by a place on the plan of a building: something can be fixed to that as well. */
export const byFence = (t: Things, b: Building, q: Vec2, by = 0.4): boolean => {
  const at = toSite(b, q)
  return (t.p.ground ?? []).some((g) => (g.kind === 'fence' || g.kind === 'hedge' || g.kind === 'gwall') && g.pts.some((c, i) => i > 0 && closestOnSeg(at, g.pts[i - 1], c).d < by))
}
/** A place on the plan of one building as another has it. */
export const asIn = (b: Building, q: Vec2, to: Building): Vec2 => (b === to ? q : fromSite(to, toSite(b, q)))
