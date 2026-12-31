// Furniture, appliances and whatever else stands about: in a doorway, through a wall, in front of the board, or with nothing near it to
// plug it into. What a thing is, is known by the letters of its number, so that one that somebody has made is judged like one of the
// app's own.

import { headAt } from '../../geom/attic'
import { CORNER, roomBehind } from '../../geom/doors'
import { bbox, dist, dot, pointInPoly, roomAt, throughWall, v, type WallSeg } from '../../geom/geom'
import { isLuminaire } from '../../model/catalog'
import { shelfNow } from '../../model/library'
import { isGarageDoor, STYLE } from '../../model/openstyles'
import type { Asset, Board, Building, ID, Level, Opening, Point, Room, RoomType, Vec2 } from '../../model/types'
import { held, inOpening, look, metres, mm, nameOf, outOf, some, the, thingsOf, whole, type Look, type Storey, type Things } from './kit'
import {
  ahead,
  asIn,
  asThing,
  called,
  cornersOf,
  covered,
  facing,
  inThing,
  leavesAt,
  listed,
  meetsLine,
  nearThings,
  ofBuilding,
  ofItem,
  ofOpening,
  ofRoom,
  ofStorey,
  offThing,
  openingsIn,
  opensTo,
  pointsIn,
  roomUnder,
  SOCKETS,
  SWITCHES,
  swings,
  thingsOn,
  wallBy,
  within,
  type Thing,
} from './places'

export const thingLooks = held(
  (p) => [p.buildings, p.points, p.boards, p.assets, p.premises, p.lib, shelfNow()],
  (p): Look[] => {
    const t = thingsOf(p)
    const yards = p.buildings.filter((b) => b.grounds).flatMap((b) => b.levels.map((l): Yard => ({ b, l, things: p.assets.filter((a) => a.levelId === l.id && !a.pointId && !a.boardId).map((a) => asThing(p, a)) })))
    // what has been said of one thing at a door is not said again of the wall beside it
    const said = new Set<ID>()
    return [
      ...t.storeys.flatMap((s) => {
        const things = thingsOn(t, s)
        const near = [...things, ...outsideTheDoors(t, s, yards)]
        const doors = near.length ? inDoorways(t, s, near) : []
        for (const x of doors) for (const id of x.mark?.of ?? []) said.add(id)
        const rest = things.filter((x) => !said.has(x.a.id))
        return [
          ...inFrontOfBoards(t, s, things),
          ...doors,
          ...(things.length ? [...inFrontOf(t, s, things), ...throughWalls(t, s, rest), ...offTheWall(t, s, things), ...inOneAnother(t, s, things), ...nothingToPlugInto(t, s, things), ...lowRoof(t, s, things), ...tooTall(t, s, things)] : []),
          ...outdoorThings(t, s, things),
          ...garageDoors(t, s, rest, yards),
        ]
      }),
      ...outInTheWeather(t, yards),
      ...yards.flatMap((y) => onTheGrounds(t, y, said)),
    ]
  },
)

/** The open ground of a site, and what stands on it. */
interface Yard {
  b: Building
  l: Level
  things: Thing[]
}

const set = (codes: string) => new Set(codes.split(' '))
/** As heavy as what is walked round, though not put down as that: a chair or a lamp is moved with one hand by whoever wants to get past. */
const HEAVY = set('SOF ARM CHD CBD SHF TBL DSK BEN MUS GAM')
const bulky = (x: Thing): boolean => x.solid || (HEAVY.has(x.code) && x.a.w * x.a.d > 0.3)
/** Fixed to a wall, to the floor or to a pipe. */
const PLUMBED = set('WC BSN SNK RAD URN SHR BTH KUN FIR TNK')
const stays = (x: Thing): boolean => bulky(x) || PLUMBED.has(x.code)
/** It lies flat, or hangs flat on something: nothing is stopped by it. */
const FLAT = set('RUG CUR')
const namesOf = (list: readonly Thing[]) => listed(list.map((x) => x.a))
const top = (x: Thing) => x.a.h + x.a.ht
const areBe = (list: readonly unknown[], many = 'are', one = 'is') => (list.length > 1 ? many : one)

// ───────────────────────── In front of things on the wall ─────────────────────────

/** A straight line through a place, going one way: from how far on it is inside something to how far, if it is at all. `out`: with that much more all round it. */
function passes(a: Asset, q: Vec2, way: Vec2, out = 0): [number, number] | undefined {
  const at = inThing(a, q)
  const to = inThing({ ...a, x: 0, y: 0 }, way)
  let [near, far] = [-Infinity, Infinity]
  for (const [p, d, half] of [
    [at.u, to.u, a.w / 2 + out],
    [at.w, to.w, a.d / 2 + out],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) > half) return undefined
      continue
    }
    const [m, n] = [(-half - p) / d, (half - p) / d]
    near = Math.max(near, Math.min(m, n))
    far = Math.min(far, Math.max(m, n))
  }
  return near <= far ? [near, far] : undefined
}
/** How far it is from a place to something, going one way: 0 inside it, and nothing where that way misses it. */
function reach(a: Asset, q: Vec2, way: Vec2): number | undefined {
  const on = passes(a, q, way)
  return on && on[1] >= 0 ? Math.max(0, on[0]) : undefined
}

/** The room that somebody needs to stand in front of a board and work on it. */
const TO_STAND = 0.8
/** What a board may be inside of. */
const HOUSES = set('CBD KUN STG')

function inFrontOfBoards(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const boards: (Point | Board)[] = [...s.boards.filter((x) => x.kind === 'consumer-unit' || x.kind === 'distribution-board'), ...s.points.filter((x) => x.kind === 'fire-panel')]
  return boards.flatMap((x) => {
    const wall = wallBy(s.walls, x, 0.3)?.wall
    // a board comes out about so far from the face of its wall
    const face = ahead(x, (wall?.thickness ?? 0) / 2 + 0.1)
    const side = v(-Math.sin(x.angle), Math.cos(x.angle))
    const way = facing(x)
    const [first] = nearThings(things, x, 1.4)
      .flatMap((y) => {
        const { a, code } = y
        if (!bulky(y) || code === 'VEH' || !y.sized || y.stands === 'top' || y.stands === 'ceiling' || a.h > x.h + 0.2 || top(y) < 0.3) return []
        // one can reach over it
        if (top(y) < Math.min(1.05, x.h - 0.2) && Math.min(a.w, a.d) < 0.85) return []
        if (HOUSES.has(code) && within(a, face, 0.03)) return []
        const off = [-0.25, 0, 0.25].flatMap((k) => reach(a, v(face.x + side.x * k, face.y + side.y * k), way) ?? [])
        const least = Math.min(...off)
        return least < TO_STAND ? [{ y, off: least }] : []
      })
      .sort((m, n) => m.off - n.off)
    if (!first) return []
    const name = called(first.y.a)
    const how = first.off < 0.03 ? `${name} stands right in front of this.` : `${name} stands in front of this, ${mm(first.off)} away.`
    return [look('bf', x.id, { level: 'warn', ...ofItem(t, x), text: `${how} It has to be possible to get at it.`, reg: '132.12', measured: true, mark: { of: [first.y.a.id], n: [whole(first.off * 100) * 10] } })]
  })
}

/** Furniture that is stood against a wall and left there. */
const STAYS = set('WRD BED CBD SHF STG FIR')
/** What a socket is behind as often as not, for what is plugged into it to stand in front of it. */
const FOR_SCREENS = /\b(tv|television|telly|media|screen)\b/i
/** What somebody has to be able to put a hand on. What feeds an appliance is as a rule behind it, and has a switch of its own over the worktop. */
const TO_SWITCH = new Set([...SWITCHES, 'dp-switch', 'grid-switch', 'cooker-switch', 'fcu'])

/** One line for each thing that stands in front of sockets or switches. */
function inFrontOf(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const plates = s.points.filter((x) => (SOCKETS.has(x.kind) && x.kind !== 'socket-floor') || TO_SWITCH.has(x.kind))
  if (!plates.length) return []
  return things.flatMap((y) => {
    const { a, code } = y
    const rad = code === 'RAD'
    if (!rad && !(y.solid && code)) return []
    // what is low can be reached over, or was put there for what stands on it
    const tall = STAYS.has(code) && (code === 'BED' || top(y) > 1.2) && !FOR_SCREENS.test(a.name)
    const by = plates.filter((x) => x.x > y.x0 - 0.3 && x.x < y.x1 + 0.3 && x.y > y.y0 - 0.3 && x.y < y.y1 + 0.3)
    const behind = by.filter((x) => {
      if (x.h > top(y) || x.h < a.h - 0.05 || !(SOCKETS.has(x.kind) ? rad || tall : x.h > 0.85)) return false
      return [0.05, 0.12, 0.2].some((k) => within(a, ahead(x, k)))
    })
    const names = listed(behind)
    const [many, target] = [behind.length > 1, { t: 'asset', id: a.id } as const]
    if (behind.length)
      return [
        look('bo', a.id, {
          level: rad ? 'warn' : 'info',
          ...ofItem(t, a),
          target,
          text: rad ? `This is in front of ${names}: the heat is bad for ${many ? 'them' : 'it'}, and a plug will not go in.` : `This stands in front of ${names}, which cannot be reached without moving it.`,
          mark: { of: behind.map((x) => x.id) },
        }),
      ]
    const over = rad ? by.filter((x) => SOCKETS.has(x.kind) && x.h > top(y) && x.h < top(y) + 0.3 && offThing(a, x, 0.2) === 0) : []
    if (!over.length) return []
    return [look('bo', a.id, { level: 'info', ...ofItem(t, a), text: `${listed(over)} ${areBe(over)} just over this: the leads plugged in there will hang on the hot metal.`, mark: { of: over.map((x) => x.id) } })]
  })
}

// ───────────────────────── In the way of a door ─────────────────────────

/** How much of the width of a doorway something takes up, within so far of the middle of its wall: from here to there across it. */
function across(o: Opening, a: Asset, from: number, to: number): [number, number] | undefined {
  let ring = cornersOf(a).map((q) => inOpening(o, q))
  for (const [edge, way] of [
    [from, 1],
    [to, -1],
  ]) {
    const cut: typeof ring = []
    ring.forEach((q, i) => {
      const n = ring[(i + 1) % ring.length]
      const [d, e] = [(q.w - edge) * way, (n.w - edge) * way]
      if (d >= 0) cut.push(q)
      if ((d >= 0) !== (e >= 0)) cut.push({ u: q.u + ((n.u - q.u) * d) / (d - e), w: edge })
    })
    ring = cut
  }
  if (!ring.length) return undefined
  const [u0, u1] = [Math.max(-o.width / 2, Math.min(...ring.map((q) => q.u))), Math.min(o.width / 2, Math.max(...ring.map((q) => q.u)))]
  return u1 - u0 > 0.05 ? [u0, u1] : undefined
}
/** The widest way that is left between them. */
function wayLeft(o: Opening, taken: [number, number][]): number {
  let [at, most] = [-o.width / 2, 0]
  for (const [from, to] of taken.sort((a, b) => a[0] - b[0])) {
    most = Math.max(most, from - at)
    at = Math.max(at, to)
  }
  return Math.max(most, o.width / 2 - at)
}

/** Put in a doorway for the sake of it: to close it off, to count people through it, or to get over the step. */
const FOR_A_DOORWAY = /\b(gates?|ramp|dock leveller|cones?|barrier|turnstiles?)\b|^pass\b/i

const TURNED = ['', 'This door hardly opens', 'This door hardly opens', 'This door opens about a third of the way', 'This door opens about half way', 'This door opens about two thirds of the way']

/** A tree is as wide as its trunk where people go by, and its branches are over their heads. */
const atTheFoot = (t: Things, x: Thing): Thing => (x.code === 'TRE' && x.a.ht > 2 ? asThing(t.p, { ...x.a, w: Math.min(x.a.w, 0.5), d: Math.min(x.a.d, 0.5) }) : x)

/** One line for a door: what stands in it, or else what it comes up against as it opens. */
function inDoorways(t: Things, s: Storey, all: readonly Thing[]): Look[] {
  const things = all.map((x) => atTheFoot(t, x))
  return s.l.openings.flatMap((o) => {
    if (o.kind === 'window') return []
    // a car stands behind the way in that was made for it
    const forCars = !isGarageDoor(o) && o.width > 1.8
    const by = nearThings(things, o, o.width + 0.5).filter((x) => x.sized && !(forCars && x.code === 'VEH') && !FLAT.has(x.code) && !FOR_A_DOORWAY.test(x.a.name) && x.stands !== 'top' && x.stands !== 'ceiling' && x.a.ht >= 0.05 && x.a.h < o.sill + o.height - 0.1 && top(x) > o.sill)
    if (!by.length) return []
    const what = o.kind === 'gap' ? 'archway' : 'doorway'
    const say = (level: Look['level'], who: Thing[], text: string) => [look('fd', [o.id, who[0].a.id], { level, ...ofOpening(t, s, o), target: { t: 'asset', id: who[0].a.id }, text, measured: true, mark: { of: who.map((x) => x.a.id) } })]
    const inIt = by.filter((x) => across(o, x.a, -0.08, 0.08))
    // one that comes down has to come down on nothing
    if (isGarageDoor(o)) return inIt.length ? say('warn', inIt, `${namesOf(inIt)} ${areBe(inIt, 'stand', 'stands')} in this doorway, so the door cannot shut.`) : []
    // each side of it by itself: one goes round what stands before it and then what stands beyond
    const deep = Math.max(0.3, (wallBy(s.walls, o, 0.15)?.wall.thickness ?? 0) / 2 + 0.15)
    const sides = [
      [-deep, 0.08],
      [-0.08, deep],
    ].map(([from, to]) => {
      const there = by.flatMap((x) => {
        const u = across(o, x.a, from, to)
        return u ? [{ x, u }] : []
      })
      return { who: there.map((y) => y.x), left: wayLeft(o, there.map((y) => y.u)) }
    })
    const tight = sides.filter((x) => x.who.length && x.left < Math.min(0.6, o.width - 0.08)).sort((a, b) => a.left - b.left)[0]
    if (tight) {
      const { who, left } = tight
      const how = who.some((x) => inIt.includes(x)) ? `in this ${what}` : `right in front of this ${what}`
      return say('warn', who, `${namesOf(who)} ${areBe(who, 'stand', 'stands')} ${how}${left < 0.1 ? '' : `, with about ${mm(left)} left to get through`}.`)
    }
    if (!swings(o)) return []
    // the first that it comes to is what stops it; one that it only meets once it is as good as open is in nobody's way
    const heavy = by.filter(stays)
    for (let k = 1; k < 6; k++) {
      const leaves = leavesAt(o, k)
      const met = heavy.find((x) => leaves.some((leaf) => meetsLine(x.a, leaf, 0.04)))
      if (met) return say(k < 4 ? 'warn' : 'info', [met], `${TURNED[k]}: it meets ${the(called(met.a))}.`)
    }
    return []
  })
}

// ───────────────────────── Through a wall, and in one another ─────────────────────────

/** What is built into a wall, or has no edge that would knock against one. */
const LET_IN = set('RUG CUR FIR GRB MIR PIC ORN PLT TRE')
const SUNK = /\b(meter box|cash machine)\b/i
const letIn = (x: Thing): boolean => LET_IN.has(x.code) || SUNK.test(x.a.name)

/** How far in from its edge a wall has to be for something to be through it, and not only pushed up hard against it. */
const WELL_IN = 0.1
/** Whether some of the length of a wall runs inside something. A doorway is no wall. */
function goesThrough(a: Asset, walls: readonly WallSeg[], openings: readonly Opening[]): boolean {
  const ways = openings.filter((o) => o.kind !== 'window' && a.h + a.ht < o.sill + o.height)
  return walls.some((w) => {
    const long = dist(w.a, w.b)
    if (!long) return false
    const along = v((w.b.x - w.a.x) / long, (w.b.y - w.a.y) / long)
    const run = passes(a, w.a, along, -WELL_IN)
    if (!run) return false
    const [from, to] = [Math.max(0, run[0]), Math.min(long, run[1])]
    const gaps = ways.reduce((sum, o) => {
      const off = v(o.x - w.a.x, o.y - w.a.y)
      if (Math.abs(off.x * along.y - off.y * along.x) > 0.2) return sum
      const at = dot(off, along)
      return sum + Math.max(0, Math.min(to, at + o.width / 2) - Math.max(from, at - o.width / 2))
    }, 0)
    return to - from - gaps > 0.15
  })
}
const nearWalls = (walls: readonly WallSeg[], x: Thing): WallSeg[] => walls.filter((w) => Math.min(w.a.x, w.b.x) < x.x1 && Math.max(w.a.x, w.b.x) > x.x0 && Math.min(w.a.y, w.b.y) < x.y1 && Math.max(w.a.y, w.b.y) > x.y0)

/** One line for a room. */
function throughWalls(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const by = new Map<Room | undefined, Thing[]>()
  for (const x of things) {
    if (letIn(x) || !x.sized || x.a.d < 0.2 || x.stands === 'ceiling') continue
    const walls = nearWalls(s.walls, x)
    if (!walls.length || !goesThrough(x.a, walls, s.l.openings)) continue
    const room = roomUnder(s.l, x.a)
    by.set(room, [...(by.get(room) ?? []), x])
  }
  return [...by].map(([room, all]) =>
    look('tw', room?.id ?? s.l.id, {
      level: 'warn',
      ...(room ? ofRoom(t, s, room) : ofStorey(t, s)),
      target: { t: 'asset', id: all[0].a.id },
      text: `${namesOf(all)} ${areBe(all, 'go', 'goes')} through a wall${room ? ' of this room' : ''}.`,
      mark: { of: all.map((x) => x.a.id) },
    }),
  )
}

/** Lights on a string are hung across a room as often as along the wall of it. */
const STRUNG = /\b(string|festoon|bunting|garland)\b/i
/** What was hung on a wall that has been taken away since. One line for a room, in the words that are said of a socket. */
function offTheWall(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  if (!s.walls.length) return []
  const by = new Map<Room, Thing[]>()
  for (const x of things) {
    const { a } = x
    // what is down on the floor stands on that
    if (x.stands !== 'wall' || !x.sized || a.h < 0.3 || STRUNG.test(a.name)) continue
    const back = ahead({ x: a.x, y: a.y, angle: a.angle + Math.PI / 2 }, -a.d / 2)
    if (wallBy(s.walls, back, 0.35)) continue
    const room = roomUnder(s.l, a)
    // out of doors it is on a post or a fence
    if (!room || room.open) continue
    // on the back of a cupboard, a screen or a counter that stands in the middle of the floor
    if (things.some((y) => y !== x && y.stands !== 'wall' && within(y.a, back, -0.1) && top(y) > a.h - 0.1)) continue
    by.set(room, [...(by.get(room) ?? []), x])
  }
  return [...by].map(([room, all]) =>
    look('if', room.id, {
      level: 'info',
      ...ofRoom(t, s, room),
      target: ofItem(t, all[0].a).target,
      text: `${namesOf(all)} ${areBe(all)} meant for a wall, and there is none near ${areBe(all, 'them', 'it')}.`,
      mark: { of: all.map((x) => x.a.id) },
    }),
  )
}

/** What is as much a part of what it is with as not, or has no edge to speak of. */
const LOOSE = set('RUG CUR MIR PIC ORN PLT TRE GRB TOY SIT LDR SAF')
const SEATS = set('SOF ARM CHR OCH STL BEN')
/** Something is always pushed in under it, or up to it. */
const TABLES = set('TBL DSK CTR BAR SCH WKB MUS GAM MED SAL SST')
const FITTED = set('KUN SNK APP CBD BSN SHF STG FIR TNK SST')
/** What comes in lengths that are set end to end, with a corner where they turn, or in parts that go together. */
const RUNS = set('CTR BAR DSP RCK CON SCN SCH WKB GDN SAL TBL BEN FIR SHR RAD BIK')
const PAIRS = ['BTH SHR', 'PAL RCK', 'PAL TRL', 'PAL VEH', 'VEH LFT', 'VEH GDN', 'VEH TRL', 'BIK RCK', 'KUN TBL', 'KUN BAR', 'DSP CTR', 'APP CTR', 'WKB TLS', 'CON PAL', 'APP RCK', 'APP TRL', 'TNK WC']
const TOGETHER = new Set(PAIRS.flatMap((x) => [x, x.split(' ').reverse().join(' ')]))

/** What has room in it, or under it, for something else, and keeps the rain off that. */
const ROOFED = /\b(shed|greenhouse|gazebo|pergola|parasol|canopy|summer ?house|cabin|store|tent|marquee|container|shelter|car ?port|porch|booth|pod|cubicles?)\b/i
const isRoof = (x: Thing): boolean => x.code === 'SHD' || (x.code !== 'BED' && x.code !== 'STG' && ROOFED.test(x.a.name))
/** It is hitched to what pulls it. */
const TOWED = /\b(trailer|caravan)\b/i

/** Whether two of them are often in one place. */
function belong(x: Thing, y: Thing): boolean {
  if (x.code === y.code ? RUNS.has(x.code) || (x.code !== 'APP' && FITTED.has(x.code)) || (x.code === 'VEH' && (TOWED.test(x.a.name) || TOWED.test(y.a.name))) : TOGETHER.has(`${x.code} ${y.code}`) || (FITTED.has(x.code) && FITTED.has(y.code))) return true
  for (const [a, b] of [
    [x, y],
    [y, x],
  ]) {
    if (TABLES.has(b.code) && (SEATS.has(a.code) || top(a) < top(b) + 0.02)) return true
    // a box under a bed, a rack of shoes under a rail of clothes, and whatever is kept in a shed or under a canopy
    if ((b.code === 'BED' && top(a) < 0.45) || (b.code === 'WRD' && !b.solid) || isRoof(b)) return true
  }
  return false
}

interface Body {
  x: number
  y: number
  /** Half of it each way, and which ways those are. */
  half: [number, number]
  ways: [Vec2, Vec2]
}
/** The box that it fills. The end of a corner sofa leaves most of its square empty, so that only the back of it is gone by. */
function bodyOf(x: Thing): Body {
  const { a } = x
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)]
  const d = x.code === 'SOF' && a.d > 1.4 && !x.solid ? 0.9 : a.d
  const back = (a.d - d) / 2
  return { x: a.x + s * back, y: a.y - c * back, half: [a.w / 2, d / 2], ways: [v(c, s), v(-s, c)] }
}
/** How far one would have to be moved to be clear of the other, metres: less than nothing where there is that much between them. */
function overlap(a: Body, b: Body): number {
  let least = Infinity
  for (const way of [...a.ways, ...b.ways]) {
    const span = (o: Body) => o.half[0] * Math.abs(dot(o.ways[0], way)) + o.half[1] * Math.abs(dot(o.ways[1], way))
    least = Math.min(least, span(a) + span(b) - Math.abs((a.x - b.x) * way.x + (a.y - b.y) * way.y))
    if (least <= SLACK) return least
  }
  return least
}
const SLACK = 0.05

/** Each two that stand in one another, once they have been set out from left to right, so that each is only held against those beside it. */
function clashes(things: readonly Thing[]): { x: Thing; y: Thing; by: number }[] {
  const all = things.filter((x) => x.sized && !LOOSE.has(x.code) && (x.stands === 'floor' || (x.stands === 'wall' && x.a.d >= 0.08))).sort((a, b) => a.x0 - b.x0)
  const out: { x: Thing; y: Thing; by: number }[] = []
  // the one that was put in first is spoken of first, wherever on the plan the two of them are
  const nth = new Map(things.map((x, i) => [x, i]))
  all.forEach((x, i) => {
    let body: Body | undefined
    for (let k = i + 1; k < all.length && all[k].x0 < x.x1 - SLACK; k++) {
      const y = all[k]
      if (y.y0 > x.y1 - SLACK || y.y1 < x.y0 + SLACK || Math.min(top(x), top(y)) - Math.max(x.a.h, y.a.h) < SLACK) continue
      // the same thing in the same place twice is never meant
      const twice = x.a.lib === y.a.lib && x.a.name === y.a.name && dist(x.a, y.a) < 0.04
      if (!twice && (!stays(x) || !stays(y) || belong(x, y))) continue
      const by = overlap((body ??= bodyOf(x)), bodyOf(y))
      if (by > SLACK) out.push({ ...(nth.get(x)! < nth.get(y)! ? { x, y } : { x: y, y: x }), by: twice ? 0 : by })
    }
  })
  return out.sort((p, q) => nth.get(p.x)! - nth.get(q.x)! || nth.get(p.y)! - nth.get(q.y)!)
}
function sayClashes(about: Omit<Look, 'key' | 'kind' | 'level' | 'text'>, id: ID, all: ReturnType<typeof clashes>): Look[] {
  if (!all.length) return []
  const [{ x, by }] = all
  const other = (p: (typeof all)[number]) => (called(p.x.a) === called(p.y.a) ? 'another' : called(p.y.a))
  const text =
    all.length > 1
      ? `${all.length} pairs of things here stand in one another: ${some(all.map((p) => `${called(p.x.a)} with ${other(p)}`), 3)}.`
      : by === 0
        ? `Two things called ${called(x.a)} are in the same place. One may have been put in twice.`
        : `${called(x.a)} and ${other(all[0])} stand in one another by about ${mm(by)}.`
  return [look('f2', id, { level: 'info', ...about, target: { t: 'asset', id: x.a.id }, text, measured: true, mark: { of: all.flatMap((p) => [p.x.a.id, p.y.a.id]), ...(all.length > 1 ? {} : { n: [whole(by * 100) * 10] }) } })]
}

/** One line for a room. */
function inOneAnother(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const by = new Map<Room | undefined, ReturnType<typeof clashes>>()
  for (const c of clashes(things)) {
    const room = roomUnder(s.l, c.x.a) ?? roomUnder(s.l, c.y.a)
    by.set(room, [...(by.get(room) ?? []), c])
  }
  return [...by].flatMap(([room, all]) => sayClashes(room ? ofRoom(t, s, room) : ofStorey(t, s), room?.id ?? s.l.id, all))
}

// ───────────────────────── Something to plug it into ─────────────────────────

/** Taken about by hand and plugged in wherever there is a socket. */
const TAKEN_ABOUT = new Set(['hand-held', 'portable', 'lead'])
/** Runs for a day without. */
const CHARGED = /\b(laptop|tablet)\b/i
/** What a lead can end in. */
const OUTLETS = new Set([...SOCKETS, 'fcu', 'fcu-unsw', 'flex-outlet', 'commando', 'cooker-outlet', 'shaver'])
/** Further than this from a socket, no lead that a thing comes with gets there. */
const LEAD = 3

/** One line for a room, once there is a socket in it. */
function nothingToPlugInto(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const out: Look[] = []
  const by = new Map<Room, Thing[]>()
  for (const x of things) {
    const e = x.elec
    if (!e || x.a.circuitId || !x.sized || (e.fuse === undefined && !e.plug) || TAKEN_ABOUT.has(e.sort ?? '') || CHARGED.test(x.a.name)) continue
    const room = roomUnder(s.l, x.a)
    if (room) by.set(room, [...(by.get(room) ?? []), x])
  }
  for (const [room, all] of by) {
    const inIt = pointsIn(t, s).get(room.id) ?? []
    if (!inIt.some((x) => SOCKETS.has(x.kind))) continue
    const ends: Vec2[] = [...inIt.filter((x) => OUTLETS.has(x.kind)), ...things.filter((x) => x.elec?.sort === 'lead').map((x) => x.a)]
    const far = all.filter((x) => !ends.some((q) => offThing(x.a, q) < LEAD))
    if (far.length) out.push(look('pl', room.id, { level: 'info', ...ofRoom(t, s, room), target: { t: 'asset', id: far[0].a.id }, text: `There is no socket within 3 m of ${namesOf(far)}. Most leads are no longer than 2 m.`, measured: true, mark: { of: far.map((x) => x.a.id) } }))
  }
  return out
}

// ───────────────────────── Where it was not made for ─────────────────────────

/** Appliances that are for indoors, by what they are filed under. Those of a caterer or a builder go out with him. */
const INDOORS = new Set(['Kitchen appliances', 'Laundry and cleaning', 'Heating and cooling', 'Personal care', 'Screens', 'Sound and games', 'Computers and office machines', 'Health and fitness', 'Lamps'])
const SOFT = set('SOF BED WRD CHD DSK OCH')
const MADE_FOR_IT = /\b(outdoors?|outside|garden|patio|weather|waterproof|rattan|site|stage|scooter|wheelchair|cash machine|scoreboard)\b/i
const forIndoors = (x: Thing) => (INDOORS.has(x.group) || SOFT.has(x.code) || (!x.a.lib && x.sized && (x.a.kind === 'appliance' || x.a.kind === 'comms-rack'))) && !MADE_FOR_IT.test(x.a.name)

/** One line for a building, of what is outside it, and one for the grounds. */
function outInTheWeather(t: Things, yards: readonly Yard[]): Look[] {
  const say = (b: Building, list: Thing[]) =>
    list.length ? [look('ao', b.id, { level: 'info', ...ofBuilding(b), target: { t: 'asset', id: list[0].a.id }, text: `${namesOf(list)} ${areBe(list)} out in the weather. Things made for indoors have to be kept dry.`, mark: { of: list.map((x) => x.a.id) } })] : []
  const out = (l: Level, things: readonly Thing[]) => {
    // behind the low walls of an attic it is still under the roof
    if (l.attic) return []
    const under = things.filter(isRoof)
    return things.filter((x) => {
      if (!forIndoors(x) || x.stands === 'ceiling') return false
      const room = roomAt(l, x.a)
      return (!room || (room.type === 'outdoor' && !covered(room))) && !under.some((y) => y !== x && within(y.a, x.a))
    })
  }
  return [
    ...[...new Set(t.storeys.map((s) => s.b))].flatMap((b) =>
      say(
        b,
        t.storeys.flatMap((s) => (s.b === b && s.rooms.length ? out(s.l, thingsOn(t, s)) : [])),
      ),
    ),
    // on the open ground, what is inside a building drawn round it is indoors
    ...yards.flatMap((y) => say(y.b, out(y.l, y.things).filter((x) => !t.storeys.some((s) => Math.abs(s.l.elevation) < 1 && s.rooms.some((r) => pointInPoly(asIn(y.b, x.a, s.b), r.poly)))))),
  ]
}

const OUT_OF_DOORS = set('GDN SHD VEH TRE')
/** Filed under the garden, and as often as not indoors. */
const EITHER = /\b(christmas|statue|hutch|kennel|storage box|log store)\b/i
/** Not of the garden, and never indoors. */
const KEPT_OUT = /\b(gas (cylinders?|bottles?)|oil tank|outside tap|patio heater|hedge(?! ?(trimmer|cutter))|motorbike|bike shelter|shipping container|site (cabin|toilet)|heap of earth)\b|^(wheelie )?skip\b/i
const STREET = new Set(['lighting-column', 'bollard-light', 'floodlight-mast', 'feeder-pillar', 'substation', 'ev-post', 'gate', 'cctv-column', 'generator', 'hook-up'])
const POSTS = new Set(['lamp-post', 'flood-mast', 'cctv-column', 'hook-up', 'spike-light', 'post-lantern', 'bollard-light', 'ev-post', 'pond-pump'])
const LIVED_IN = new Set<RoomType>(['living', 'kitchen', 'dining', 'bedroom', 'bathroom', 'ensuite', 'wc', 'hall', 'landing', 'utility', 'office', 'corridor', 'stairs'])

/** One line for a room. */
function outdoorThings(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const by = new Map<Room, (Asset | Point)[]>()
  const put = (x: Asset | Point, room: Room | undefined) => room && LIVED_IN.has(room.type) && by.set(room, [...(by.get(room) ?? []), x])
  for (const x of things) if ((OUT_OF_DOORS.has(x.code) && !EITHER.test(x.a.name)) || KEPT_OUT.test(x.a.name) || (!x.a.lib && STREET.has(x.a.kind ?? ''))) put(x.a, roomUnder(s.l, x.a))
  for (const x of s.points) if (POSTS.has(x.kind)) put(x, t.room(x))
  return [...by].map(([room, all]) =>
    look('oi', room.id, {
      level: 'info',
      ...ofRoom(t, s, room),
      target: ofItem(t, all[0]).target,
      text: `${listed(all)} ${areBe(all)} for out of doors, and ${areBe(all, 'are', 'is')} drawn in this room.`,
      mark: { of: all.map((x) => x.id) },
    }),
  )
}

/** Under the slope of a roof: where somebody stands up in a shower, in front of a toilet, or out of bed. */
function lowRoof(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  if (!s.l.attic) return []
  return things.flatMap((x) => {
    const { a, code } = x
    const head = (u: number, w: number) => headAt(s.b, s.l, v(a.x + Math.cos(a.angle) * u - Math.sin(a.angle) * w, a.y + Math.sin(a.angle) * u + Math.cos(a.angle) * w))
    const [spots, least, what] =
      code === 'SHR' && x.stands === 'floor' ? [[head(0, 0)], 1.9, 'in this shower'] : code === 'WC' ? [[head(0, a.d / 2 + 0.3)], 1.75, 'in front of this'] : code === 'BED' ? [[head(0, 0), head(a.w / 2, 0), head(-a.w / 2, 0)], 1.5, 'over this bed'] : [[], 0, '']
    const most = Math.max(...spots, 0)
    // off the edge of the roof there is none to hit
    if (!spots.length || most < 0.05 || most >= least) return []
    return [look('hd', a.id, { level: 'info', ...ofItem(t, a), text: `There is only about ${metres(most)} of headroom ${what}. Somebody would hit their head on the roof.`, measured: true })]
  })
}

/** Made to go up through it, or cut to it where it is fitted. */
const TO_THE_CEILING = set('FIR TNK SCN')
/** Higher than there is room for: it goes through the ceiling, or through the slope of the roof. One line for a room, and one for each in a loft or under a glass roof, where it is a step to one side that matters. */
function tooTall(t: Things, s: Storey, things: readonly Thing[]): Look[] {
  const by = new Map<Room, Thing[]>()
  const out: Look[] = []
  for (const x of things) {
    const { a } = x
    if (!x.sized || x.stands === 'ceiling' || TO_THE_CEILING.has(x.code) || (!s.l.attic && top(x) < 1.8)) continue
    const under = Math.min(...cornersOf(a).map((q) => headAt(s.b, s.l, q)).filter((h) => h > 0.05))
    // nothing is said of a finger's width, nor off the edge of the roof
    if (!Number.isFinite(under) || top(x) < under + 0.1) continue
    const room = roomUnder(s.l, a)
    if (s.l.attic || under !== s.l.height) out.push(look('ct', a.id, { level: 'info', ...ofItem(t, a), text: `This goes up to ${metres(top(x))}, and there is only about ${metres(under)} under the roof where it stands.`, measured: true }))
    else if (room && !room.open) by.set(room, [...(by.get(room) ?? []), x])
  }
  return [
    ...out,
    ...[...by].map(([room, all]) =>
      look('ct', room.id, {
        level: 'info',
        ...ofRoom(t, s, room),
        target: ofItem(t, all[0].a).target,
        text: `${namesOf(all)} ${areBe(all, 'go', 'goes')} up to ${metres(Math.max(...all.map(top)))}, and the ceiling here is at ${metres(s.l.height)}.`,
        measured: true,
        mark: { of: all.map((x) => x.a.id) },
      }),
    ),
  ]
}

// ───────────────────────── Garage doors ─────────────────────────

/** How far in front of it an up-and-over door swings out as it opens. */
const SWINGS_OUT = 0.9

function garageDoors(t: Things, s: Storey, things: readonly Thing[], yards: readonly Yard[]): Look[] {
  return s.l.openings.flatMap((o) => {
    if (!isGarageDoor(o) || !o.style) return []
    const [one, other] = openingsIn(s).sides(o)
    const indoors = one && other ? (other.type === 'garage' && one.type !== 'garage' ? -1 : 1) : one ? 1 : other ? -1 : 0
    if (!indoors) return []
    const head = o.sill + o.height
    const out: Look[] = []
    const inTheWay = (from: number, to: number, k: number, list: readonly Thing[], as: (q: Vec2) => Vec2) => {
      const spots: Vec2[] = []
      for (let u = -o.width / 2 + 0.1; u < o.width / 2; u += 0.2) for (let w = from; w <= to; w += 0.15) spots.push(as(outOf(o, u, k * w)))
      const box = bbox(spots)
      return list.filter((x) => x.sized && !FLAT.has(x.code) && x.stands !== 'ceiling' && x.a.ht > 0.15 && x.x1 > box.minX && x.x0 < box.maxX && x.y1 > box.minY && x.y0 < box.maxY && spots.some((q) => within(x.a, q, 0.05)))
    }
    // ── the way that it swings: from 0.25 on, since what is nearer stands in the doorway, and that has been said
    const swing = o.style === 'upover' ? SWINGS_OUT : STYLE[o.style].moves === 'swing' ? o.width / 2 : 0
    const way = o.style === 'sidehung' ? opensTo(o) : -indoors
    const by = swing ? [...inTheWay(0.25, swing, way, things, (q) => q), ...yards.flatMap((y) => (way === -indoors && s.l.elevation < 1 ? inTheWay(0.25, swing, way, y.things, (q) => asIn(s.b, q, y.b)) : []))] : []
    if (by.length)
      out.push(
        look('gw', [o.id, by[0].a.id], {
          level: 'info',
          ...ofOpening(t, s, o),
          target: { t: 'asset', id: by[0].a.id },
          text: `${namesOf(by)} ${areBe(by)} in the way of this door, which swings ${way === indoors ? 'in' : 'out'} as it opens. Leave about ${Math.round(Math.max(1, swing) * 10) / 10} m clear.`,
          measured: true,
          mark: { of: by.map((x) => x.a.id) },
        }),
      )
    // ── the way that it lies once it is up: along under the ceiling, as far in as it is high
    if (o.style !== 'upover' && o.style !== 'sectional') return out
    // one in sections has the corner to go round as well, and all of it is behind the wall
    const [there, needs] = o.style === 'sectional' ? [roomBehind(s.walls, o, throughWall(s.walls, o), indoors), o.height + CORNER] : [Infinity, 0]
    if (there < needs - 0.05)
      out.push(
        look('gs', o.id, {
          level: 'warn',
          ...ofOpening(t, s, o),
          text: `There is only about ${metres(there)} behind this door to the next wall, and its tracks need about ${metres(needs)}. It would not open all the way: a roller door needs next to no room behind it.`,
          measured: true,
        }),
      )
    const tall = inTheWay(0.25, o.height, indoors, things.filter((x) => !by.includes(x) && top(x) > head - 0.05 && x.a.h < head + 0.3), (q) => q)
    if (tall.length)
      out.push(
        look('gw', [o.id, tall[0].a.id], {
          level: 'warn',
          ...ofOpening(t, s, o),
          target: { t: 'asset', id: tall[0].a.id },
          text: `${namesOf(tall)} ${areBe(tall, 'stand', 'stands')} where this door goes when it is open: along under the ceiling, about ${Math.round(o.height * 10) / 10} m in.`,
          measured: true,
          mark: { of: tall.map((x) => x.a.id) },
        }),
      )
    const hidden = s.points.filter((x) => {
      if (!OVERHEAD(x) || x.h < head - 0.15 || /\b(door|opener)\b/i.test(x.label)) return false
      const at = inOpening(o, x)
      return Math.abs(at.u) < o.width / 2 + 0.1 && at.w * indoors > 0.1 && at.w * indoors < o.height
    })
    if (hidden.length)
      out.push(
        look('gt', o.id, {
          level: 'info',
          ...ofOpening(t, s, o),
          target: { t: 'point', id: hidden[0].id },
          text: `${listed(hidden)} ${areBe(hidden)} right over this door when it is open, so the door covers ${areBe(hidden, 'them', 'it')} or knocks ${areBe(hidden, 'them', 'it')}.`,
          measured: true,
          mark: { of: hidden.map((x) => x.id) },
        }),
      )
    return out
  })
}
/** What has to look down, or be reached from below. */
const OVERHEAD = (x: Point): boolean => isLuminaire(x.kind) || SOCKETS.has(x.kind) || ['smoke', 'heat', 'co', 'pir'].includes(x.kind)

// ───────────────────────── On the open ground ─────────────────────────

/** What stands on the grounds of a site close to the doors of a building, as the plan of the building has it. What has a roof is over the door, and not in the way of it. */
function outsideTheDoors(t: Things, s: Storey, yards: readonly Yard[]): Thing[] {
  if (Math.abs(s.l.elevation) > 1) return []
  const { sides } = openingsIn(s)
  const doors = s.l.openings.filter((o) => o.kind !== 'window' && sides(o).some((r) => !r))
  return yards.flatMap((y) => {
    if (!doors.length || !y.things.length) return []
    const at = doors.map((o) => asIn(s.b, o, y.b))
    const turn = ((y.b.rotation - s.b.rotation) * Math.PI) / 180
    return y.things.filter((x) => !isRoof(x) && at.some((q) => nearThings([x], q, 2).length)).map((x) => asThing(t.p, { ...x.a, ...asIn(y.b, x.a, s.b), angle: x.a.angle + turn }))
  })
}

/** What stands on a site: in one another, or through the wall of a building. */
function onTheGrounds(t: Things, y: Yard, said: ReadonlySet<ID>): Look[] {
  if (!y.things.length) return []
  // the walls of each building as the ground has them, with how far they go
  const low = t.storeys
    .filter((s) => Math.abs(s.l.elevation) < 1 && s.walls.length)
    .map((s) => {
      const on = (q: Vec2) => asIn(s.b, q, y.b)
      const walls = s.walls.map((w) => ({ ...w, a: on(w.a), b: on(w.b) }))
      return { walls, box: bbox(walls.flatMap((w) => [w.a, w.b])), doors: s.l.openings.map((o) => ({ ...o, ...on(o) })) }
    })
  const through = y.things.filter((x) => {
    if (letIn(x) || said.has(x.a.id) || !x.sized || x.a.d < 0.2) return false
    return low.some(({ walls, box, doors }) => {
      if (x.x1 < box.minX || x.x0 > box.maxX || x.y1 < box.minY || x.y0 > box.maxY) return false
      const by = nearWalls(walls, x)
      return by.length > 0 && goesThrough(x.a, by, doors)
    })
  })
  const about = { title: nameOf(y.b), where: '' }
  return [
    ...sayClashes({ ...about, target: { t: 'level', id: y.l.id } }, y.l.id, clashes(y.things)),
    ...(through.length ? [look('tw', y.l.id, { level: 'warn', ...about, target: { t: 'asset', id: through[0].a.id }, text: `${namesOf(through)} ${areBe(through, 'go', 'goes')} through the wall of a building.`, mark: { of: through.map((x) => x.a.id) } })] : []),
  ]
}
