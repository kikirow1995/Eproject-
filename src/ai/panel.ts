// The panel of each kind of thing, as the AI sees it: every box that is on it, what is in it now and what can go in it. What the chat is
// told of a change names only the main ones, for every word of that is paid for at each question. The rest are looked up here, for the one
// thing that is to be changed, so there is no box in the app that the AI has no way to get at. `put` fills one in. Those without are
// filled in by what has always done it (change.ts). That none is left out is checked in panel.test.ts, against what the job can hold.

import { isStartingBs, MAIN_BS } from '../certs/mainDevice'
import { mergeSpec } from '../elec/cables'
import { putReading, reworkZs } from '../elec/readings'
import { add, bbox, centroid, interiorPoint, mul, norm, pointInPoly, reverseStair, round, stairCount, stairLayout, stairRise, stairShape, sub, v } from '../geom/geom'
import { ARCHES } from '../geom/arch'
import { defaultRoof, overhangAsBuilt, pitchAsBuilt, roofChoices, roofForm, setPartRoof, setRoofEach, type RoofPart } from '../geom/roof'
import { newRoofWindow } from '../geom/roofwindows'
import { cutMirrored } from '../geom/stairs'
import { ceilingJoists, floorJoists, floorType, roomJoists } from '../geom/voids'
import { addAttic, addRoofWindow, addSideAttic, canHaveAttic, canHaveSideAttic, drawnLoft, findRoofWindow, makeAttic, placeInSlope } from '../model/attic'
import { atticOf } from '../geom/attic'
import { readOff } from '../model/assets'
import { holdWalls, moveWalls } from '../model/carry'
import { AREA_COLORS, kindName, ROOM_TYPE } from '../model/catalog'
import { setWallMake } from '../model/conservatory'
import { copyBuilding, copyFloor, copyRoom } from '../model/copying'
import { fitsOf } from '../model/fabricplace'
import { fabricOf } from '../model/fabric'
import { clearRoute, ROUTE_NAME } from '../model/legs'
import { cableMakeup, clearCores, CORE_FN, isLighting, JOINTS, layAgain, relay, setCore, setCores, setJoint, wiringOf } from '../model/lighting'
import { circuitRef, drawCable, findRoom, findStair, findWall, inWords, keepCable, rotateStair, seatStair, setCircuitKind, syncSpaces } from '../model/ops'
import { GROUND_KINDS } from '../model/ground'
import { setRoomSize } from '../model/rooms'
import { setBuildingCode } from '../model/site'
import { say } from '../model/supply'
import type { Asset, AssetCategory, Board, Building, Cable, Circuit, CircuitKind, CoreFn, Ground, ID, JoinType, Leg, Level, NodeRef, Note, Observation, OutsideRun, Point, Project, ReadingKey, ReadingMark, Road, Roof, RoofKind, RoofWindow, Room, RouteMode, Stair, StairTurn, Supply, Wall } from '../model/types'
import { OUTSIDE_RUNS } from '../elec/routes'
import { CABLE_TYPE } from '../elec/bs7671'
import { obj, yes, type Boxes, type Told } from './boxes'
import { colourSaid } from './doors'
import { finishTo } from './finishes'
import { num, sideOf, spotOf, text } from './plan'
import { refsOf, refTo, type Ref } from './refs'
import { nameKey } from './where'

/** What is said of a change, and why one was not made. */
interface Say {
  said: string[]
  no: (why: string) => void
  mine?: unknown
}
/** The thing, and what it is in. */
interface In {
  p: Project
  b?: Building
  l?: Level
}
interface Box<T> {
  k: string
  now: (x: T, c: In) => unknown
  /** What can go in it. */
  can: string
  put?: (x: T, set: Boxes, c: In, s: Say) => void
}

const m = (n: number) => round(n, 0.001)
const bags = (list: unknown): Told[] => (Array.isArray(list) ? list : [list]).flatMap((q): Told[] => (obj(q) ? [obj(q)!] : []))
const JOISTS = { x: 'across', y: 'down' } as const
const WAY = 'across or down the page'
const joist = (said: unknown) => (/across|left|right|^x$/i.test(String(said)) ? 'x' : /down|up|top|front|back|^y$/i.test(String(said)) ? 'y' : undefined)

// The plain sorts of box: most of them are one of these.
const words = <T>(k: string, now: (x: T) => string | undefined, put: (x: T, v: string) => void, can = 'words'): Box<T> => ({ k, now, can, put: (x, set) => set.text(k, (q) => put(x, q)) })
const figure = <T>(k: string, now: (x: T, c: In) => number | undefined, put: (x: T, v: number) => void, can: string, least = 0, most = 1e5): Box<T> => ({ k, now, can, put: (x, set) => set.num(k, (q) => put(x, q), least, most) })
const tick = <T>(k: string, now: (x: T) => boolean | undefined, put: (x: T, v: boolean) => void, can = 'true or false'): Box<T> => ({ k, now: (x) => !!now(x), can, put: (x, set) => set.bool(k, (q) => put(x, q)) })
const pick = <T, O extends string>(k: string, of: readonly O[], now: (x: T) => string | undefined, put: (x: T, v: O, c: In) => void, can = of.join(', ')): Box<T> => ({ k, now, can, put: (x, set, c) => set.one(k, of, (q) => put(x, q, c)) })
/** One that change.ts fills in. */
const known = <T>(k: string, now: (x: T, c: In) => unknown, can: string): Box<T> => ({ k, now, can })
/** Joists go across the page or down it. */
const joists = <T>(k: string, now: (x: T, c: In) => 'x' | 'y', put: (x: T, v: 'x' | 'y') => void, can = WAY): Box<T> => ({
  k, now: (x, c) => JOISTS[now(x, c)], can,
  put: (x, set, _c, s) => {
    if (!set.has(k)) return
    const way = joist(set.take(k))
    if (way) put(x, way)
    else s.no(`${k} is ${can}`)
  },
})
const COPY = 'true, or { mirror: true, wiring: "same" | "new" | "none", name }'
/** Another the same, with what is in it. */
const copies = <T extends { id: ID }>(make: (x: T, c: In, o: { mirror?: boolean; wiring: 'same' | 'new' | 'none' }) => ID | undefined, t: 'room' | 'floor' | 'building', what: string, find: (p: Project, id: ID) => { name: string } | undefined): Box<T> => ({
  k: 'copy', now: () => undefined, can: `${COPY}: ${what}`,
  put: (x, set, c, s) => {
    if (!set.has('copy')) return
    const said = set.take('copy')
    const o = obj(said)
    if (!o && !yes(said)) return
    const wiring = (['same', 'new', 'none'] as const).find((q) => q === text(o?.wiring)) ?? 'new'
    const id = make(x, c, { wiring, ...(yes(o?.mirror) && { mirror: true }) })
    const made = id ? find(c.p, id) : undefined
    if (!id || !made) return s.no('it cannot be copied')
    if (text(o?.name)) made.name = text(o?.name)!
    s.said.push(`copied: the new one is ${made.name} ${refsOf(c.p)(t, id)}`)
  },
})

// ───────────────────────── Roofs ─────────────────────────

const ROOFS: Record<string, RoofKind> = { gable: 'gable', hip: 'hip', hipped: 'hip', mono: 'mono', 'lean-to': 'mono', leanto: 'mono', flat: 'flat' }
const roofSaid = (x: Told, now: Roof | undefined): Roof => {
  const kind = ROOFS[text(x.kind)?.toLowerCase() ?? ''] ?? now?.kind ?? 'gable'
  const r: Roof = now?.kind === kind ? { ...now } : { ...defaultRoof(kind), ...(now?.cover ? { cover: now.cover } : {}), ...(now?.clear ? { clear: true } : {}) }
  if (num(x.pitch)) r.pitch = pitchAsBuilt(num(x.pitch)!)
  if (num(x.overhang) !== undefined) r.overhang = overhangAsBuilt(num(x.overhang)!)
  const turn = num(x.turn) ?? (yes(x.turned) === undefined ? undefined : yes(x.turned) ? 1 : 0)
  if (turn !== undefined) r.turn = ((Math.round(turn) % 4) + 4) % 4
  return r
}
const roofNow = (r: Roof) => ({ kind: r.kind, ...(r.kind !== 'flat' && { pitch: Math.round(r.pitch) }), overhang: m(r.overhang), ...(r.turn && { turn: r.turn }) })
const partsOfRoof = (b: Building): RoofPart[] => roofForm(b)?.parts.filter((x) => x.lantern === undefined) ?? []
/** One of the roofs of a building, by what it is over or a place under it. */
function roofOver(b: Building, x: Told): RoofPart | undefined {
  const at = spotOf(x.at)
  const over = nameKey(text(x.over) ?? '')
  const all = partsOfRoof(b)
  if (at) return all.find((q) => q.area.length > 0 && pointInPoly(at, q.area[0]))
  return all.find((q) => [q.name, q.title].some((n) => nameKey(n) === over)) ?? all.find((q) => over && nameKey(`${q.over} ${q.title}`).includes(over))
}
function roofsTo(b: Building, list: unknown, c: In, s: Say) {
  for (const x of bags(list)) {
    let part = roofOver(b, x)
    // a part of a house has a roof of its own once there is one for each part
    if (!part || (part.all && part.several && text(x.over) && nameKey(part.name) !== nameKey(text(x.over)!))) {
      const l = b.levels.find((q) => q.rooms.some((r) => nameKey(r.name) === nameKey(text(x.over) ?? '') || (spotOf(x.at) && pointInPoly(spotOf(x.at)!, r.poly))))
      if (l && roofChoices(b).some((q) => q.level.id === l.id)) {
        setRoofEach(b, l.id, true)
        part = roofOver(b, x) ?? part
      }
    }
    if (!part) {
      s.no(`there is no roof over "${text(x.over) ?? String(x.at)}": there is ${inWords(partsOfRoof(b).map((q) => q.name)) || 'none yet, so choose the main one first with roof'}`)
      continue
    }
    if (/^(auto|automatic|none|usual)$/i.test(text(x.kind) ?? '')) setPartRoof(b, part, null)
    else if (part.main && !part.room && !part.own && !part.several) b.roof = roofSaid(x, b.roof)
    else setPartRoof(b, part, roofSaid(x, part.roof))
    if (text(x.cover)) {
      const [id, at] = [part.room, part.at]
      const i = roofForm(b)?.parts.findIndex((q) => (id ? q.room === id : q.levelId === part.levelId && pointInPoly(at, q.area[0] ?? []))) ?? -1
      const got = i < 0 ? { no: 'its covering was left: the roof is not built' } : finishTo(c.p, { t: 'roof', id: b.id, part: i }, text(x.cover)!, s.mine)
      if (got.no) s.no(got.no)
    }
    s.said.push(`the roof over ${part.name}`)
  }
}
const ROOF_CAN = '{ kind: gable, hip, mono or flat, pitch, overhang, turn: quarter turns 0 to 3, cover }'

// ───────────────────────── The panels ─────────────────────────

const building: Box<Building>[] = [
  known('name', (b) => b.name, 'words'),
  { k: 'code', now: (b) => b.code, can: 'letters and numbers at the front of its asset numbers', put: (b, set, c) => set.text('code', (q) => setBuildingCode(c.p, b.id, q)) },
  words('notes', (b) => b.notes, (b, q) => (b.notes = q)),
  known('turn', (b) => b.rotation, 'degrees on the site. move: { at: [x, y] } moves it'),
  known('walls', (b) => b.clad ?? b.finish, 'a finish for all its outside walls, or { top, right, bottom, left }'),
  known('roof', (b) => (b.roof ? roofNow(b.roof) : 'none'), '{ kind: gable hip mono flat none, pitch, overhang, turned, cover } for the main roof'),
  { k: 'roofs', now: (b) => partsOfRoof(b).map((x) => ({ over: x.name, ...roofNow(x.roof) })), can: `a list, each one { over: a room or at: [x, y] } and ${ROOF_CAN}, or kind: "auto"`, put: (b, set, c, s) => set.has('roofs') && roofsTo(b, set.take('roofs'), c, s) },
  {
    k: 'attic', now: (b) => !!atticOf(b), can: 'true puts a floor under the roof. To take it out delete that floor',
    put: (b, set, _c, s) => set.bool('attic', (on) => {
      if (!on || atticOf(b)) return
      const loft = drawnLoft(b)
      if (!canHaveAttic(b) || !(loft ? makeAttic(b, loft.id) : addAttic(b))) s.no('there is no room for an attic under this roof: make it steeper, or pitched')
      else s.said.push('an attic under the roof')
    }),
  },
  copies<Building>((b, c, o) => copyBuilding(c.p, b.id, o), 'building', 'another the same beside it', (p, id) => p.buildings.find((x) => x.id === id)),
]

const floor: Box<Level>[] = [
  known('name', (l) => l.name, 'words'),
  { k: 'level', now: (l) => m(l.elevation), can: 'metres its floor is above the ground, minus for below', put: (l, set, _c, s) => set.num('level', (q) => (l.attic ? s.no('an attic is where the roof has it') : (l.elevation = m(q))), -200, 1000) },
  known('height', (l) => m(l.height), 'metres, floor to ceiling'),
  pick('floor', ['timber', 'solid'], (l) => l.floor ?? 'the usual', (l, q) => (l.floor = q)),
  joists('joists', (l) => floorJoists(l), (l, q) => (l.joists = q)),
  joists('ceiling_joists', (l) => ceilingJoists(l), (l, q) => (l.ceilingJoists = q), `${WAY}, where no floor is above`),
  known('outside_walls', (l) => (l.facings?.length ? `${l.facings.length} stretches of their own` : 'as the building'), 'a finish, or { top, right, bottom, left }'),
  {
    k: 'roof_each', now: (l, c) => c.b && roofChoices(c.b).find((x) => x.level.id === l.id)?.each, can: 'true: a roof for each part of its outline, false: one over all of it',
    put: (l, set, c, s) => set.bool('roof_each', (on) => (c.b && roofChoices(c.b).some((x) => x.level.id === l.id) ? setRoofEach(c.b, l.id, on) : s.no('its outline takes only one roof'))),
  },
  {
    k: 'attic', now: (l, c) => !!c.b?.levels.some((x) => x.attic?.over === l.id), can: 'true puts a floor under the lower roof over this storey',
    put: (l, set, c, s) => set.bool('attic', (on) => {
      if (!on) return
      if (c.b && canHaveSideAttic(c.b, l.id) && addSideAttic(c.b, l.id)) s.said.push('an attic under its roof')
      else s.no('there is no lower roof over this floor with room under it')
    }),
  },
  {
    k: 'roof_windows', now: (l) => l.roofWindows?.length || undefined, can: 'for an attic, a list of new ones: [{ kind: "window" or "dormer", at: [x, y], width, height, roof: "flat" or "gable" }]',
    put: (l, set, c, s) => {
      if (!set.has('roof_windows')) return
      const list = set.take('roof_windows')
      if (!l.attic || !c.b) return s.no('roof windows go in the attic: put them on that floor')
      for (const x of bags(list)) {
        const at = spotOf(x.at)
        const r = l.rooms[0]
        const w = addRoofWindow(c.b, l, /dorm/i.test(text(x.kind) ?? '') ? 'dormer' : 'window', at ?? (r ? interiorPoint(r.poly) : v(0, 0)))
        if (!w) {
          s.no('there is no room in the slope for it there')
          continue
        }
        const now = findRoofWindow(c.p, w.id)!.w
        for (const k of ['width', 'height'] as const) if (num(x[k])) now[k] = num(x[k])!
        if (now.kind === 'dormer' && /gable|pitch/i.test(text(x.roof) ?? '')) now.roof = 'gable'
        const to = placeInSlope(c.b, l, { ...now })
        if (to) Object.assign(now, to)
        s.said.push(`a ${w.kind === 'dormer' ? 'dormer' : 'roof window'} ${refsOf(c.p)('roofwindow', w.id)}`)
      }
    },
  },
  copies<Level>((l, c, o) => copyFloor(c.p, c.b!.id, l.id, o), 'floor', 'another storey the same on top', (p, id) => p.buildings.flatMap((b) => b.levels).find((x) => x.id === id)),
]

const size = (k: 'width' | 'depth', axis: 'x' | 'y'): Box<Room> => ({
  k, now: (r) => ((bb) => m(k === 'width' ? bb.maxX - bb.minX : bb.maxY - bb.minY))(bbox(r.poly)), can: `metres ${k === 'width' ? 'across' : 'down'} the page`,
  put: (r, set, c, s) => set.num(k, (q) => void (setRoomSize(c.p, c.b!, c.l!, r, axis, q) || s.no(`its ${k} cannot be that: give it corners`)), 0.3, 1000),
})
const room: Box<Room>[] = [
  known('name', (r) => r.name, 'words'),
  known('type', (r) => r.type, 'what it is used for'),
  known('notes', (r) => r.notes, 'words'),
  known('box', (r) => ((q) => [q.minX, q.minY, q.maxX - q.minX, q.maxY - q.minY].map(m))(bbox(r.poly)), '[x, y, width, depth], or corners: [[x, y], …]'),
  size('width', 'x'),
  size('depth', 'y'),
  {
    k: 'open', now: (r) => !!r.open || r.source === 'zone', can: 'true: an area with no walls, false: walls round it',
    put: (r, set, c, s) => set.bool('open', (on) => {
      if (r.source === 'walls') return s.no('it is closed in by walls that were drawn: take those out')
      if (on && !ROOM_TYPE[r.type].open) {
        r.source = 'zone'
        r.tint ??= AREA_COLORS[0]
      } else {
        if (on) r.open = true
        else delete r.open
        delete r.source
      }
      syncSpaces(c.l!)
    }),
  },
  { k: 'tint', now: (r) => r.tint, can: 'the colour of an area on the plan, #rrggbb', put: (r, set, _c, s) => set.has('tint') && ((q) => (q ? (r.tint = q) : s.no('tint is a colour')))(colourSaid(set.take('tint'))) },
  joists('joists', (r, c) => roomJoists(c.l!, r), (r, q) => (r.joists = q)),
  known('floor', (r) => r.floor ?? 'the usual', 'a finish'),
  known('walls', (r) => r.walls ?? 'the usual', 'a finish, for the inside'),
  known('ceiling', (r) => r.ceiling ?? 'the usual', 'a finish'),
  known('conservatory', (r) => (r.make ? { ...r.make } : 'none'), '{ style, low_wall, roof, frame, doors } makes it one, "none" makes it a room'),
  {
    k: 'roof', now: (r) => (r.roof ? roofNow(r.roof) : 'none of its own'), can: `a roof of its own: ${ROOF_CAN}, or "none"`,
    put: (r, set, c, s) => {
      if (!set.has('roof')) return
      const x = set.take('roof')
      const o = obj(x) ?? { kind: x }
      if (/^(none|no|off)$/i.test(text(o.kind) ?? '')) return void delete r.roof
      r.roof = roofSaid(o, r.roof)
      if (!text(o.cover)) return
      const i = roofForm(c.b!)?.parts.findIndex((q) => q.room === r.id) ?? -1
      const got = i < 0 ? { no: 'a roof of its own is only built where nothing is over the room' } : finishTo(c.p, { t: 'roof', id: c.b!.id, part: i }, text(o.cover)!, s.mine)
      if (got.no) s.no(got.no)
    },
  },
  {
    k: 'look_from', now: (r) => (r.stand ? 'a place that was chosen' : 'its doorway'), can: 'where it is looked at from in Room by room: { at: [x, y], towards: a side }, or "doorway"',
    put: (r, set, _c, s) => {
      if (!set.has('look_from')) return
      const x = set.take('look_from')
      const at = spotOf(obj(x)?.at ?? x)
      if (!at) return void (/door|none|usual/i.test(String(x)) ? delete r.stand : s.no('look_from is { at: [x, y] } inside the room, or "doorway"'))
      if (!pointInPoly(at, r.poly)) return s.no('that is not inside the room')
      const mid = centroid(r.poly)
      const side = sideOf(obj(x)?.towards)
      const way = side ? { top: -Math.PI / 2, bottom: Math.PI / 2, left: Math.PI, right: 0 }[side] : Math.atan2(mid.y - at.y, mid.x - at.x)
      r.stand = { x: m(at.x - mid.x), y: m(at.y - mid.y), turn: m(way), tilt: 0 }
    },
  },
  copies<Room>((r, c, o) => copyRoom(c.p, r.id, o), 'room', 'another the same, with what is in it', (p, id) => findRoom(p, id)?.r),
]

const lineTo = (w: Wall, a: { x: number; y: number }, b: { x: number; y: number }, c: In) => syncSpaces(c.l!, moveWalls(c.p, c.l!, holdWalls(c.p, c.l!, [w.a, w.b]), [v(m(a.x), m(a.y)), v(m(b.x), m(b.y))]))
const wall: Box<Wall>[] = [
  {
    k: 'line', now: (w) => [[m(w.a.x), m(w.a.y)], [m(w.b.x), m(w.b.y)]], can: '[[x, y], [x, y]]: where it starts and ends. What is joined to it comes along',
    put: (w, set, c, s) => {
      if (!set.has('line')) return
      const x = set.take('line')
      const [a, b] = Array.isArray(x) ? (x.length === 4 ? [spotOf(x.slice(0, 2)), spotOf(x.slice(2))] : x.map(spotOf)) : []
      if (a && b && Math.hypot(a.x - b.x, a.y - b.y) > 0.1) lineTo(w, a, b, c)
      else s.no('line is [[x, y], [x, y]]')
    },
  },
  { k: 'length', now: (w) => m(Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)), can: 'metres, from its first end', put: (w, set, c) => set.num('length', (q) => lineTo(w, w.a, add(w.a, mul(norm(sub(w.b, w.a)), q)), c), 0.1, 1000) },
  { k: 'thickness', now: (w) => w.thickness ?? 'the usual', can: 'metres, 0 for the usual', put: (w, set) => set.num('thickness', (q) => (q ? (w.thickness = q) : delete w.thickness), 0, 2) },
  known('outside', (w) => w.clad ?? 'as the building', 'a finish'),
  {
    k: 'glass', now: (w) => w.make ?? false, can: 'true, false, or { low_wall, height, pane, colour }',
    put: (w, set, c, s) => {
      if (!set.has('glass')) return
      const x = set.take('glass')
      if (yes(x) === false || /^(none|solid)$/i.test(String(x))) return setWallMake(c.l!, w, undefined)
      const o = obj(x)
      if (!o && !yes(x)) return s.no('glass is true, false or { low_wall, height, pane, colour }')
      const [dwarf, tall, pane, colour] = [num(o?.low_wall), num(o?.height), num(o?.pane), colourSaid(o?.colour)]
      setWallMake(c.l!, w, { ...w.make, glass: true, ...(dwarf !== undefined && { dwarf }), ...(tall && { tall }), ...(pane && { pane }), ...(colour && { colour }) })
    },
  },
]

const opening: Box<Level['openings'][number]>[] = [
  known('kind', (o) => o.kind, 'door, window or gap. A way through with nothing in it is a gap'),
  known('style', (o) => o.style ?? 'plain', 'for a door panel flush half glazed french stable bifold sliding steel shopdoor roller upover sectional sidehung, for a window casement sash fixed tilt louvre shopfront bay bow'),
  known('width', (o) => m(o.width), 'metres'),
  known('height', (o) => m(o.height), 'metres, arch and all'),
  known('sill', (o) => m(o.sill), 'metres from the floor to the bottom of it'),
  known('arch', (o) => o.arch?.as ?? 'none', `${ARCHES.map((x) => x.id).join(', ')} or none`),
  known('rise', (o) => o.arch?.rise, 'metres: how high the arch of it is'),
  known('open', (o) => o.open, 'how far it is open, 0 to 1'),
  known('colour', (o) => o.colour ?? 'the usual', '#rrggbb or a colour'),
  known('panels', (o) => o.panels, '1 to 8'),
  known('bars', (o) => o.bars, '0 to 6'),
  known('out', (o) => o.out, 'metres a bay stands out'),
  known('frosted', (o) => !!o.frosted, 'true or false'),
  known('hung_other_side', (o) => o.hinge === 'other', 'true or false'),
  known('opens_other_way', (o) => o.swing === 'other', 'true or false'),
  known('part', (o) => o.lib, 'a door or window out of the library, by its name'),
]

const again = (s: Stair, c: In) => stairCount(s, stairRise(c.b!, c.l!, s))
const stairs: Box<Stair>[] = [
  words('name', (s) => s.name, (s, q) => (s.name = q)),
  known('shape', (s) => stairShape(s), 'straight, l-left, l-right, u-left, u-right'),
  {
    k: 'turns', now: (s) => s.turns, can: 'up to 3, going up: [{ after: steps before it, dir: "left" or "right", steps: 1 for a landing, 2 or 3 for winders, 0 to carry on the landing before }]',
    put: (s, set, c, say) => {
      if (!set.has('turns')) return
      const list = set.take('turns')
      const all = (Array.isArray(list) ? bags(list) : []).slice(0, 3)
      const turns = all.map((x, i): StairTurn => ({ after: Math.max(0, Math.round(num(x.after) ?? 3)), dir: text(x.dir)?.toLowerCase() === 'right' ? 'right' : 'left', steps: Math.max(i && !num(x.after) ? 0 : 1, Math.min(3, Math.round(num(x.steps) ?? 1))) as StairTurn['steps'] }))
      if (!Array.isArray(list)) return say.no('turns is a list')
      s.turns = turns
      if (stairLayout(s, again(s, c)).turns.length < turns.length) say.no('there are not the steps for every one of those turns')
      seatStair(c.l!, s, again(s, c))
    },
  },
  known('steps', (s, c) => again(s, c), 'how many, counting the last one onto the floor above'),
  known('width', (s) => m(s.width), 'metres'),
  known('going', (s) => m(s.going), 'metres, the depth of each step'),
  pick('do', ['rotate', 'mirror', 'swap_ends'], () => undefined, (s, q, c) => {
    if (q === 'rotate') rotateStair(s, again(s, c))
    else if (q === 'swap_ends') Object.assign(s, reverseStair(s, again(s, c)))
    else {
      for (const t of s.turns) t.dir = t.dir === 'left' ? 'right' : 'left'
      if (s.cut) s.cut = cutMirrored(s.cut)
    }
  }),
  {
    k: 'opening', now: (s) => (typeof s.cut === 'object' ? ('shape' in s.cut ? 'a shape of its own' : `from step ${s.cut.from}`) : (s.cut ?? 'where it is needed')), can: 'the hole in the floor above: "usual", "all" of the stairs, "none", or the number of the step that it starts over',
    put: (s, set, _c, say) => {
      if (!set.has('opening')) return
      const x = set.take('opening')
      const n = num(x)
      if (/^(usual|auto|needed)/i.test(String(x))) delete s.cut
      else if (/^(all|none)$/i.test(String(x))) s.cut = String(x).toLowerCase() as 'all' | 'none'
      else if (n) s.cut = { from: Math.round(n) }
      else say.no('opening is usual, all, none or the number of a step')
    },
  },
  tick('banister', (s) => !s.noBanister, (s, on) => (on ? delete s.noBanister : (s.noBanister = true))),
  tick('guard', (s) => !s.noGuard, (s, on) => (on ? delete s.noGuard : (s.noGuard = true)), 'true or false: the rail round the hole upstairs'),
  words('notes', (s) => s.notes, (s, q) => (s.notes = q)),
]

const roofwindow: Box<RoofWindow>[] = [
  pick('kind', ['window', 'dormer'], (w) => w.kind, (w, q, c) => q !== w.kind && Object.assign(w, newRoofWindow(q, c.l!))),
  figure('width', (w) => m(w.width), (w, q) => (w.width = q), 'metres', 0.3, 50),
  figure('height', (w) => m(w.height), (w, q) => (w.height = q), 'metres: up the slope, or the headroom at the front of a dormer', 0.3, 50),
  pick('roof', ['flat', 'gable'], (w) => w.roof ?? 'flat', (w, q) => (w.roof = q), 'flat or gable, for a dormer'),
]

const MARKS: readonly ReadingMark[] = ['N/A', 'LIM']
const readings = <T extends Point['test'] | Circuit['test']>(t: T, given: unknown, of: Record<string, ReadingKey>, s: Say): string[] => {
  const x = obj(given) ?? {}
  return Object.keys(x).filter((k) => {
    const key = of[k.toLowerCase()]
    const [n, mark] = [num(x[k]), MARKS.find((q) => q === String(x[k]).toUpperCase().replace(/^NA$/, 'N/A'))]
    if (!key || (n === undefined && !mark && x[k] !== null)) return true
    putReading(t as Parameters<typeof putReading>[0], key, n ?? mark)
    s.said.push(`${k} ${n ?? mark ?? 'blank'}`)
    return false
  })
}
const ITEM_READS: Record<string, ReadingKey> = { r1r2: 'r1r2', zs: 'zs', ring_ln: 'ringLN', ring_le: 'ringLE' }
const item: Box<Point>[] = [
  known('kind', (x) => `${x.kind} (${kindName(x.kind)})`, 'another kind of item'),
  known('label', (x) => x.label, 'words'),
  known('kw', (x) => x.kw, 'what it takes, kilowatts'),
  known('amps', (x) => x.amps, 'or amps'),
  known('notes', (x) => x.notes, 'words'),
  known('works', () => undefined, 'for a switch, the references of the lights it works'),
  { k: 'faces', now: (x) => Math.round((x.angle * 180) / Math.PI), can: 'the way it looks, top right bottom left, or degrees', put: (x, set, _c, s) => set.has('faces') && ((q) => ((a) => (a === undefined ? s.no('faces is a side of the page or degrees') : (x.angle = a)))(facing(q)))(set.take('faces')) },
  {
    k: 'readings', now: (x) => Object.fromEntries(Object.entries(ITEM_READS).flatMap(([k, q]) => ((n) => (n === undefined ? [] : [[k, n]]))(x.test.marks?.[q] ?? (x.test as Record<string, unknown>)[q]))), can: 'what they measured here: { r1r2, zs, ring_ln, ring_le, polarity, note }, a figure, "N/A" or "LIM"',
    put: (x, set, _c, s) => {
      if (!set.has('readings')) return
      const { polarity, note, ...rest } = obj(set.take('readings')) ?? {}
      if (yes(polarity) !== undefined) x.test.polarity = yes(polarity)
      if (text(note)) x.test.note = text(note)
      const not = readings(x.test, rest, ITEM_READS, s)
      if (not.length) s.no(`these readings were not understood: ${inWords(not)}`)
    },
  },
  {
    k: 'joins', now: (x) => x.joins && Object.fromEntries(Object.entries(x.joins).map(([k, j]) => [k, j.type])), can: `how conductors are joined here: { N: ${JOINTS.map((j) => j.id).join(' ')} or "usual", note }, for ${CORE_FN.filter((q) => q.id !== 'spare').map((q) => q.id).join(' ')}`,
    put: (x, set, c, s) => {
      const list = set.has('joins') ? obj(set.take('joins')) : undefined
      for (const [k, q] of Object.entries(list ?? {})) {
        if (k === 'note') continue
        const fn = coreSaid(k)
        const type = JOINTS.find((j) => j.id === String(q).toLowerCase())?.id as JoinType | undefined
        if (!fn || (!type && !/^(usual|none)$/i.test(String(q)))) s.no(`joins: ${k} was not understood`)
        else setJoint(c.p, x.id, fn, type && { type, ...(text(list?.note) && { note: text(list?.note) }) })
      }
    },
  },
]
const facing = (q: unknown): number | undefined => ((side, n) => (side ? { top: -Math.PI / 2, bottom: Math.PI / 2, left: Math.PI, right: 0 }[side] : n === undefined ? undefined : (n * Math.PI) / 180))(sideOf(q), num(q))

const main = <T extends Board>(x: Box<T>): Box<T> => ({ ...x, put: (b, set, c, s) => (set.has(x.k) ? (x.put!(b, set, c, s), (b.said = true)) : undefined) })
const board: Box<Board>[] = [
  known('name', (b) => b.name, 'words'),
  pick('kind', ['consumer-unit', 'distribution-board', 'switch-fuse', 'isolator', 'meter', 'feeder-pillar'], (b) => b.kind, (b, q) => (b.kind = q)),
  known('phases', (b) => b.phases, '1 or 3'),
  known('ways', (b) => b.ways, 'how many'),
  known('make', (b) => b.make, 'words'),
  known('fed_by', (b) => b.fedBy, 'a circuit, a board or "supply"'),
  known('main_type', (b) => b.mainType, 'switch rcd mcb mccb fuse'),
  known('main', (b) => b.mainRating, 'amps'),
  main(words('main_bs', (b) => b.mainBs, (b, q) => (b.mainBs = q), 'its BS (EN) number')),
  main(figure('main_poles', (b) => b.mainPoles, (b, q) => (q ? (b.mainPoles = Math.round(q)) : delete b.mainPoles), '1 to 4, 0 for the usual', 0, 4)),
  main(figure('main_fuse', (b) => b.mainFuse, (b, q) => (b.mainFuse = q), 'amps: the fuse in it, or what it is set to')),
  known('main_rcd_ma', (b) => b.mainIdn, 'mA'),
  main(pick('main_rcd_type', ['AC', 'A', 'F', 'B'], (b) => b.mainRcdType, (b, q) => (b.mainRcdType = q))),
  main(figure('main_rcd_delay', (b) => b.mainDelay, (b, q) => (b.mainDelay = q), 'ms')),
  known('spd', (b) => b.spd, 'true or false: surge protection'),
  main(pick('spd_type', ['T1', 'T2', 'T3', 'T1+2', 'T2+3'], (b) => b.spdType, (b, q) => (b.spdType = q))),
  main(tick('spd_ok', (b) => b.spdOk, (b, on) => (b.spdOk = on || undefined), 'true once they have seen that it shows it is working')),
  known('zdb', (b) => b.zdb, 'Ω, measured'),
  known('ipf', (b) => b.ipf, 'kA, measured'),
  tick('polarity', (b) => b.polarity, (b, on) => (b.polarity = on || undefined), 'true once they have checked it'),
  tick('phase_sequence', (b) => b.phaseSeq, (b, on) => (b.phaseSeq = on || undefined), 'true once they have checked it'),
  known('notes', (b) => b.notes, 'words'),
]

const KINDS: readonly CircuitKind[] = ['ring', 'radial', 'lighting', 'cooker', 'shower', 'immersion', 'heating', 'ev', 'fire', 'distribution', 'motor', 'solar', 'other']
const ROUTE = Object.keys(ROUTE_NAME) as RouteMode[]
const node = (p: Project, x: unknown): NodeRef | undefined => ((r) => r && { t: r.t === 'board' ? ('b' as const) : ('p' as const), id: r.id })(refTo(p, x, ['board', 'item']))
const own = (k: string, now: (c: Circuit) => boolean | undefined, put: (c: Circuit, on: boolean) => void, can?: string) => tick<Circuit>(k, now, put, can)
const circuit: Box<Circuit>[] = [
  known('name', (c) => c.name, 'words'),
  { k: 'kind', now: (c) => c.kind, can: KINDS.join(', '), put: (c, set, i) => set.one('kind', KINDS, (q) => setCircuitKind(i.p, c.id, q)) },
  known('board', (c, i) => i.p.boards.find((b) => b.id === c.boardId)?.name, 'another board'),
  known('way', (c) => c.way, 'its number'),
  pick('phase', ['L1', 'L2', 'L3', '3P'], (c) => c.phase, (c, q) => (c.phase = q)),
  { k: 'colour', now: (c) => c.color, can: '#rrggbb, on the drawings', put: (c, set, _i, s) => set.has('colour') && ((q) => (q ? (c.color = q) : s.no('colour is a colour')))(colourSaid(set.take('colour'))) },
  known('device', (c) => c.ocpd.type, 'MCB RCBO MCCB BS88-2 BS88-3 BS3036 BS1362 BS3871 BS1361'),
  known('curve', (c) => c.ocpd.curve, 'B C D, or 1 to 4'),
  known('rating', (c) => c.ocpd.rating, 'amps'),
  known('ka', (c) => c.ocpd.ka || undefined, 'its breaking capacity'),
  figure('max_zs', (c) => c.ocpd.maxZs, (c, q) => (q ? (c.ocpd.maxZs = q) : delete c.ocpd.maxZs), 'Ω, from the maker, where the tables have none'),
  known('rcd', (c) => c.rcd, 'true or false'),
  known('rcd_type', (c) => c.rcdType, 'AC A F B'),
  known('rcd_ma', (c) => c.rcdIdn, 'mA'),
  known('afdd', (c) => c.afdd, 'true or false'),
  own('load_managed', (c) => c.loadManaged, (c, on) => (on ? (c.loadManaged = true) : delete c.loadManaged), 'true or false, for a car charger'),
  own('cooker_socket', (c) => c.cookerSocket, (c, on) => (on ? (c.cookerSocket = true) : delete c.cookerSocket), 'true or false: a socket on the cooker switch'),
  known('cable', (c) => c.cable, 'te singles70 singles90 multi70 multi90 swa70 swa90 fp flex'),
  known('csa', (c) => c.csa, 'mm²'),
  known('cpc', (c) => c.cpc, 'mm²'),
  known('method', (c) => c.method, 'A B C D1 D2 E F G 100 101 102 103'),
  known('ib', (c) => c.ib, 'amps it is designed for'),
  known('ambient', (c) => c.ambient, '°C'),
  figure('ground_temp', (c) => c.groundTemp, (c, q) => (c.groundTemp = q), '°C of the soil round a buried cable', -20, 60),
  known('grouped', (c) => c.grouped, 'circuits run together'),
  known('insulation_mm', (c) => c.insulationMm, 'mm in thermal insulation'),
  pick('route', ROUTE, (c) => c.route, (c, q) => (c.route = q)),
  known('length', (c) => c.lengthOverride ?? 'as drawn', 'metres, 0 for as drawn'),
  figure('spur_length', (c) => c.spurLength, (c, q) => (q ? (c.spurLength = q) : delete c.spurLength), 'metres of the longest spur off a ring'),
  figure('max_volt_drop', (c) => c.maxVd, (c, q) => (q ? (c.maxVd = q) : delete c.maxVd), '%, 0 for the usual', 0, 100),
  known('close', () => undefined, 'true takes an open ring back to the board'),
  {
    k: 'light_wiring', now: (c) => (isLighting(c) ? wiringOf(c) : undefined), can: 'for lighting: light (loop-in at the lights), switch (loop-in at the switches) or hand (only what is drawn)',
    put: (c, set, i, s) => set.one('light_wiring', ['light', 'switch', 'hand'] as const, (q) => {
      if (!isLighting(c)) return s.no('that is for a lighting circuit')
      c.lightWiring = q
      if (q === 'hand') for (const k of i.p.cables) if (k.circuitId === c.id) k.drawn = true
      relay(i.p)
    }),
  },
  { k: 'wire_again', now: () => undefined, can: 'true lets the app lay out all its cables afresh, over what was drawn by hand', put: (c, set, i) => set.bool('wire_again', (on) => on && layAgain(i.p, c.id)) },
  {
    k: 'draw', now: (c, i) => i.p.cables.filter((k) => k.circuitId === c.id).map((k) => `${refsOf(i.p)('cable', k.id)} ${[k.a, k.b].map((n) => refsOf(i.p)(n.t === 'b' ? 'board' : 'item', n.id)).join(' to ')}`), can: 'new cables, each from one thing to another: [["b:…", "i:…"], …]. What is there now are its cables, which have a panel each and can be changed or deleted',
    put: (c, set, i, s) => {
      if (!set.has('draw')) return
      const list = set.take('draw')
      for (const x of Array.isArray(list) ? (Array.isArray(list[0]) ? list : [list]) : []) {
        const [a, b] = [node(i.p, x[0]), node(i.p, x[1])]
        const got = a && b ? drawCable(i.p, c.id, a, b) : undefined
        if (got?.cable) s.said.push(`cable ${refsOf(i.p)('cable', got.cable.id)} drawn`)
        else s.no(`no cable was drawn from ${String(x[0])} to ${String(x[1])}${got?.note ? `: ${got.note}` : ''}`)
      }
    },
  },
  known('readings', () => undefined, '{ r1, rn, r2, r1r2, r2_only, ir_ll, ir_le, ir_volts, zs, rcd_ms, polarity, rcd_button, afdd_button, remarks, date }, each what they measured, "N/A" or "LIM"'),
  known('notes', (c) => c.notes, 'words'),
]

const coreSaid = (x: unknown): CoreFn | undefined => ((q) => CORE_FN.find((f) => f.id.toLowerCase() === q || f.label.toLowerCase() === q)?.id ?? ({ live: 'L', line: 'L', earth: 'E', none: 'spare', parked: 'spare' } as Record<string, CoreFn>)[q])(String(x).trim().toLowerCase())
const legSaid = (p: Project, x: Told): Leg | undefined => {
  const where = (['ceiling', 'floor', 'wall', 'direct'] as const).find((q) => q === text(x.in)?.toLowerCase())
  const level = refTo(p, x.floor, ['floor'])?.id ?? p.buildings.flatMap((b) => b.levels).find((l) => nameKey(l.name) === nameKey(text(x.floor) ?? ''))?.id
  return where && { in: where, ...(level && { levelId: level }), ...(num(x.h) !== undefined && { h: num(x.h) }) }
}
const spec = (k: 'type' | 'csa' | 'cpc' | 'name', x: unknown, cb: Cable, c: In) => {
  const on = c.p.circuits.find((q) => q.id === cb.circuitId)
  const to = on && mergeSpec(on, cb.spec, { [k]: x })
  if (to) cb.spec = to
  else delete cb.spec
  keepCable(cb)
}
const TYPES = Object.keys(CABLE_TYPE) as (keyof typeof CABLE_TYPE)[]
const cable: Box<Cable>[] = [
  known('circuit', (k, c) => ((q) => q && `${circuitRef(c.p, q)} ${q.name}`)(c.p.circuits.find((q) => q.id === k.circuitId)), 'not changed here: draw it on the other circuit and delete this one'),
  { k: 'type', now: (k) => k.spec?.type ?? 'as its circuit', can: TYPES.join(', '), put: (k, set, c) => set.one('type', TYPES, (q) => spec('type', q, k, c)) },
  { k: 'csa', now: (k) => k.spec?.csa ?? 'as its circuit', can: 'mm²', put: (k, set, c) => set.num('csa', (q) => spec('csa', q, k, c), 0.5, 1000) },
  { k: 'cpc', now: (k) => k.spec?.cpc ?? 'as its circuit', can: 'mm²', put: (k, set, c) => set.num('cpc', (q) => spec('cpc', q, k, c), 0, 1000) },
  { k: 'cores', now: (k, c) => cableMakeup(c.p, k).cores, can: '1 to 7, without the earth', put: (k, set, c) => set.num('cores', (q) => (setCores(c.p, k, Math.round(q)), keepCable(k)), 1, 7) },
  { k: 'name', now: (k) => k.spec?.name, can: 'a name of its own, such as Cat 6', put: (k, set, c) => set.text('name', (q) => spec('name', q, k, c)) },
  tick('as_circuit', (k) => !k.spec, (k, on) => on && delete k.spec, 'true: the same cable as its circuit'),
  {
    k: 'uses', now: (k, c) => cableMakeup(c.p, k).conductors.map((x) => x.fn), can: `what each core is, brown first: a list of ${CORE_FN.map((q) => q.id).join(' ')}, or "usual"`,
    put: (k, set, c, s) => {
      if (!set.has('uses')) return
      const x = set.take('uses')
      if (!Array.isArray(x)) return void (/usual|auto/i.test(String(x)) ? clearCores(c.p, k.id) : s.no('uses is a list, or "usual"'))
      const all = x.map(coreSaid)
      if (all.some((q) => !q)) return s.no('uses: one of those is not anything that a core can be')
      all.forEach((q, i) => setCore(c.p, k.id, i, q!))
    },
  },
  pick('route', ROUTE, (k) => k.route, (k, q) => {
    clearRoute(k)
    k.route = q
  }),
  {
    k: 'corners', now: (k) => (k.manual ? k.via.map((q) => [m(q.x), m(q.y)]) : 'none'), can: 'goes straight from one to the next: [[x, y], …] or [{ at: [x, y], in: ceiling floor wall direct, h, floor }, …], "in" being where the stretch up to there is run. An empty list: as its route has it',
    put: (k, set, c, s) => {
      if (!set.has('corners')) return
      const x = set.take('corners')
      if (!Array.isArray(x)) return s.no('corners is a list')
      clearRoute(k)
      const all = x.map((q) => ({ at: spotOf(obj(q)?.at ?? q), leg: obj(q) ? legSaid(c.p, obj(q)!) : undefined }))
      if (all.some((q) => !q.at)) return s.no('a corner is [x, y]')
      if (!all.length) return
      Object.assign(k, { manual: true, via: all.map((q) => q.at!), drawn: true })
      if (all.some((q) => q.leg)) k.legs = [...all.map((q) => q.leg ?? null), null]
    },
  },
  { k: 'outdoors', now: (k) => k.outside, can: `for what is outside: ${OUTSIDE_RUNS.map((q) => q.id).join(', ')}`, put: (k, set) => set.one('outdoors', OUTSIDE_RUNS.map((q) => q.id) as OutsideRun[], (q) => Object.assign(k, { outside: q, outsideAt: OUTSIDE_RUNS.find((r) => r.id === q)!.at })) },
  figure('outdoors_at', (k) => k.outsideAt, (k, q) => (k.outsideAt = q), 'metres: how deep it is buried, or how high it is', 0, 100),
  { k: 'length', now: (k) => k.lengthOverride ?? 'as drawn', can: 'metres, 0 for as drawn', put: (k, set) => set.num('length', (q) => (q ? (k.lengthOverride = q) : delete k.lengthOverride), 0, 5000) },
  {
    k: 'readings', now: (k) => ({ ...(k.measured !== undefined && { end_to_end: k.measured }), ...k.test }), can: 'what they measured on this leg: { end_to_end, r1, rn, r2, ir, note }',
    put: (k, set, _c, s) => {
      const x = set.has('readings') ? obj(set.take('readings')) : undefined
      for (const [q, y] of Object.entries(x ?? {})) {
        if (q === 'end_to_end' && num(y) !== undefined) k.measured = num(y)
        else if (q === 'note' && text(y)) k.test = { ...k.test, note: text(y) }
        else if (['r1', 'rn', 'r2', 'ir'].includes(q) && num(y) !== undefined) k.test = { ...k.test, [q]: num(y) }
        else s.no(`readings: ${q} was not understood`)
      }
    },
  },
]

const elecTo = (a: Asset, x: Parameters<typeof readOff>[1]) => (a.elec = readOff(a.elec, x))
const CATEGORY: readonly AssetCategory[] = ['distribution', 'fire', 'emergency', 'hvac', 'plant', 'ev', 'renewables', 'security', 'it', 'appliance', 'lighting', 'other']
const asset: Box<Asset>[] = [
  known('name', (a) => a.name, 'words'),
  known('type', (a) => a.lib ?? a.kind, 'another thing, by its name in the library'),
  known('number', (a) => a.tag, 'its number'),
  known('size', (a) => [m(a.w), m(a.d), m(a.ht)], '[wide, deep, high] in metres. move moves it, and turns it with towards'),
  known('colours', (a) => a.tints, 'a list'),
  known('notes', (a) => a.notes, 'words'),
  known('make', (a) => a.make, 'words'),
  known('model', (a) => a.model, 'words'),
  known('serial', (a) => a.serial, 'words'),
  known('installed', (a) => a.installed, 'yyyy-mm-dd'),
  known('last_service', (a) => a.lastService, 'yyyy-mm-dd'),
  known('next_due', (a) => a.nextDue, 'yyyy-mm-dd'),
  known('condition', (a) => a.condition, 'good, fair, poor or defective'),
  pick('category', CATEGORY, (a) => a.category, (a, q) => (a.category = q)),
  {
    k: 'supplied_by', now: (a, c) => c.p.circuits.find((q) => q.id === a.circuitId)?.name, can: 'the circuit it is on, or "none"',
    put: (a, set, c, s) => {
      if (!set.has('supplied_by')) return
      const x = set.take('supplied_by')
      const on = c.p.circuits.find((q) => q.id === refTo(c.p, x, ['circuit'])?.id || nameKey(q.name) === nameKey(String(x)))
      if (on) a.circuitId = on.id
      else if (/^(none|no|nothing)$/i.test(String(x))) delete a.circuitId
      else s.no(`there is no circuit called "${String(x)}"`)
    },
  },
  {
    k: 'plate', now: (a) => a.elec, can: 'what is on its plate, as they read it: { class: "I" "II" or "III", fuse, watts, lead: metres }',
    put: (a, set, _c, s) => {
      const x = set.has('plate') ? obj(set.take('plate')) : undefined
      if (!x) return
      const cls = (['I', 'II', 'III'] as const).find((q) => q === String(x.class ?? x.cls).toUpperCase().replace('1', 'I').replace('2', 'II').replace('3', 'III'))
      if (cls) elecTo(a, { cls })
      for (const k of ['fuse', 'watts'] as const) if (num(x[k]) !== undefined) elecTo(a, { [k]: num(x[k]) })
      if (num(x.lead) !== undefined) elecTo(a, { lead: { ...a.elec?.lead, m: num(x.lead) } })
      if (!cls && ['fuse', 'watts', 'lead'].every((k) => num(x[k]) === undefined)) s.no('plate is { class, fuse, watts, lead }')
    },
  },
]
/** And those of what is a part of the building. */
const built: Box<Asset>[] = [
  known('finish', (a) => a.faced ?? 'as what it is part of', 'a finish'),
  known('fit', () => undefined, 'makes it fit'),
  known('frame', (a) => a.frame, 'metres: how wide the border is of a section that is only a frame, 0 to fill it in'),
]

const supplyText = (k: string, at: 'dno' | 'mpan' | 'electrodeType' | 'electrodeWhere' | 'bondOther' | 'fuseBs' | 'fuseType', can?: string): Box<Supply> => words(k, (s) => s[at], (s, q) => {
  s[at] = q
  if (at === 'fuseBs' || at === 'fuseType') say(s, 'fuse')
}, can)
const supplyTick = (k: string, at: 'bondWater' | 'bondGas' | 'bondOil' | 'bondSteel' | 'polarityConfirmed' | 'earthChecked' | 'bondChecked', can?: string): Box<Supply> => tick(k, (s) => s[at], (s, on) => (at.startsWith('bond') && at !== 'bondChecked') || at === 'polarityConfirmed' ? (s[at] = on) : on ? (s[at] = true) : delete (s as Partial<Supply>)[at], can)
const supply: Box<Supply>[] = [
  known('earthing', (s) => s.earthing, 'TN-S, TN-C-S (PME), TN-C-S (PNB), TT, TN-C, IT'),
  known('phases', (s) => s.phases, '1 or 3'),
  figure('volts', (s) => s.u0, (s, q) => (s.u0 = q), 'V to earth', 1, 1000),
  figure('hertz', (s) => s.frequency, (s, q) => (s.frequency = q), 'Hz', 1, 400),
  known('ze', (s) => s.ze, 'Ω'),
  known('ipf', (s) => s.pfc, 'kA'),
  pick('found_by', ['Measurement', 'Enquiry', 'Calculation'], (s) => s.how, (s, q) => (s.how = q), 'Measurement, Enquiry or Calculation: how Ze and Ipf were come by'),
  known('main_fuse', (s) => s.fuseRating, 'amps'),
  supplyText('fuse_bs', 'fuseBs', 'the BS number of the main fuse'),
  supplyText('fuse_type', 'fuseType'),
  known('tails', (s) => s.tailsCsa, 'mm²'),
  known('earthing_conductor', (s) => s.earthCsa, 'mm²'),
  known('bonding_conductor', (s) => s.bondCsa, 'mm²'),
  supplyTick('bonded_water', 'bondWater'),
  supplyTick('bonded_gas', 'bondGas'),
  supplyTick('bonded_oil', 'bondOil'),
  supplyTick('bonded_steel', 'bondSteel'),
  supplyText('bonded_other', 'bondOther'),
  supplyText('electrode', 'electrodeType', 'what sort of earth electrode'),
  supplyText('electrode_where', 'electrodeWhere'),
  { k: 'electrode_ra', now: (s) => s.electrodeRa, can: 'Ω', put: (s, set, c) => set.num('electrode_ra', (q) => ((s.electrodeRa = q), reworkZs(c.p)), 0, 1e5) },
  supplyText('distributor', 'dno'),
  supplyText('mpan', 'mpan'),
  supplyTick('polarity', 'polarityConfirmed', 'true once they have checked it'),
  supplyTick('earthing_checked', 'earthChecked', 'true once they have checked it'),
  supplyTick('bonding_checked', 'bondChecked', 'true once they have checked it'),
]

const HIGH = 'metres, minus for below the ground round about'
const DIRS = ['top', 'right', 'bottom', 'left']
const ground: Box<Ground>[] = [
  known('name', (g) => g.name, 'words'),
  known('kind', (g) => g.road ?? g.kind, GROUND_KINDS.map((k) => k.id).join(', ')),
  known('level', (g) => m(g.level), `${HIGH}. How tall, for a fence, a hedge or a wall`),
  known('slope_to', (g) => g.to ?? 'level all over', `the height it climbs or falls to: ${HIGH}, or "none"`),
  known('towards', (g) => (g.to === undefined ? undefined : DIRS[g.dir ?? 0]), 'the side of the page that slope_to is at'),
  known('order', () => undefined, 'top or bottom, where pieces lie over each other'),
  known('finish', (g) => g.look ?? 'the usual', 'a finish'),
  known('corners', (g) => g.pts.map((q) => [m(q.x), m(q.y)]), '[[x, y], …], or box: [x, y, width, depth]. line for what runs along a line'),
  known('notes', (g) => g.notes, 'words'),
]
const road: Box<Road>[] = [
  known('name', (r) => r.name, 'words'),
  known('code', (r) => r.code, 'such as R1'),
  known('kind', (r) => r.kind, `road, path, parking, or ${GROUND_KINDS.map((k) => k.id).join(', ')}`),
  known('level', () => 0, `${HIGH}. It is a piece of the ground from then on, and has all the boxes of one`),
  known('slope_to', () => 'level all over', 'as level'),
  known('towards', () => undefined, 'the side of the page that slope_to is at'),
  known('width', (r) => m(r.width), 'metres'),
  known('finish', (r) => r.look ?? 'the usual', 'a finish'),
  known('corners', (r) => r.pts.map((q) => [m(q.x), m(q.y)]), '[[x, y], …] round an area. line: along the middle of a road or a path'),
  known('notes', (r) => r.notes, 'words'),
]
const note: Box<Note>[] = [
  known('text', (n) => n.text, 'words'),
  known('kind', (n) => n.kind, 'note todo waiting snag'),
  known('who', (n) => n.who, 'who is being waited for'),
  known('due', (n) => n.due, 'yyyy-mm-dd'),
  known('done', (n) => !!n.done, 'true or false'),
]
const observation: Box<Observation>[] = [
  known('text', (o) => o.text, 'words'),
  known('code', (o) => o.code, 'C1 C2 C3 FI NOTE'),
  known('where', (o) => o.where, 'words'),
  known('done', (o) => o.resolved, 'true once it is put right'),
]
const build: Box<Project>[] = [
  known('name', (p) => p.name, 'words'),
  known('ref', (p) => p.ref, 'words'),
  known('premises', (p) => p.premises, 'domestic commercial industrial other'),
  known('site_address', (p) => p.siteAddress, 'words'),
  known('site_postcode', (p) => p.sitePostcode, 'words'),
  words('occupier', (p) => p.occupier, (p, q) => (p.occupier = q)),
  known('client', (p) => p.client, '{ name, address, postcode, phone, email }'),
  known('to_scale', () => undefined, 'true or false'),
  figure('slack', (p) => p.slackPct, (p, q) => (p.slackPct = q), '% added to the length of every cable for its ends', 0, 100),
  known('notes', (p) => p.notes, 'words'),
]

const PANELS = { building, floor, room, wall, opening, stairs, roofwindow, item, board, circuit, cable, asset, supply, ground, road, note, observation, build }
/** What there is only one of on a build. */
export type Whole = 'supply' | 'build'
export type PanelOf = keyof typeof PANELS
/** The names of the boxes of a kind of thing. */
export const boxesOf = (t: PanelOf): string[] => [...PANELS[t], ...(t === 'asset' ? built : [])].map((x) => x.k)

/** The thing that is meant, and what it is in. */
function found(p: Project, ref: Ref | Whole): { t: PanelOf; x: unknown; c: In } | undefined {
  if (ref === 'supply') return { t: 'supply', x: p.supply, c: { p } }
  if (ref === 'build') return { t: ref, x: p, c: { p } }
  const { t, id } = ref
  const at = (q: { b: Building; l: Level } | undefined) => ({ p, ...(q && { b: q.b, l: q.l }) })
  const list = { item: p.points, board: p.boards, circuit: p.circuits, cable: p.cables, asset: p.assets, building: p.buildings, ground: p.ground ?? [], road: p.roads ?? [], note: p.notebook ?? [], observation: p.observations }
  if (t in list) return { t: t as PanelOf, x: (list[t as keyof typeof list] as { id: ID }[]).find((q) => q.id === id), c: { p } }
  const b = p.buildings.find((q) => q.levels.some((l) => l.id === id))
  if (t === 'floor') return { t, x: b?.levels.find((l) => l.id === id), c: { p, b } }
  if (t === 'room') return { t, x: findRoom(p, id)?.r, c: at(findRoom(p, id)) }
  if (t === 'wall') return { t, x: findWall(p, id)?.w, c: at(findWall(p, id)) }
  if (t === 'stairs') return { t, x: findStair(p, id)?.s, c: at(findStair(p, id)) }
  if (t === 'roofwindow') return { t, x: findRoofWindow(p, id)?.w, c: at(findRoofWindow(p, id)) }
  if (t === 'opening') for (const q of p.buildings) for (const l of q.levels) for (const o of l.openings) if (o.id === id) return { t, x: o, c: { p, b: q, l } }
  return undefined
}

const shown = (x: unknown): string => (x === undefined || x === '' || (Array.isArray(x) && !x.length) ? 'blank' : typeof x === 'string' ? x : JSON.stringify(x))
/** Every box of the panel of one thing, with what is in it and what can be. */
export function panelOf(p: Project, ref: Ref | Whole): string | undefined {
  const f = found(p, ref)
  if (!f?.x) return undefined
  const part = f.t === 'asset' && !!fabricOf(f.x as Asset)
  const all = [...PANELS[f.t], ...(part ? built : [])] as Box<unknown>[]
  return all.map((b) => `${b.k}: ${shown(b.now(f.x, f.c))} (${part && b.k === 'fit' ? inWords(fitsOf(f.x as Asset).map((q) => `${q.id}: ${q.label.toLowerCase()}`)) : b.can})`).join('\n')
}

/** Fill in what was said of the boxes that are filled in from here. */
export function changePanel(p: Project, ref: Ref | Whole, set: Boxes, s: Say) {
  const f = found(p, ref)
  if (!f?.x) return
  for (const b of PANELS[f.t] as Box<unknown>[]) if (b.put && set.has(b.k)) b.put(f.x, set, f.c, s)
  if (f.t === 'board' && isStartingBs((f.x as Board).mainBs)) (f.x as Board).mainBs = MAIN_BS[(f.x as Board).mainType]
}

/** The marks that stand in place of a reading, for those of a circuit. */
export const markSaid = (x: unknown): ReadingMark | undefined => MARKS.find((q) => q === String(x).toUpperCase().replace(/^NA$/, 'N/A'))
