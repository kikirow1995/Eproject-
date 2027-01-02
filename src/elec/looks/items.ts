// What is fixed to walls and ceilings, and whether it can be where the drawing has it: in a doorway, over the ceiling, out in the
// rain, or where nobody can reach it.

import { hungOn } from '../../geom/doors'
import { headAt } from '../../geom/attic'
import { closestOnSeg, dot, pointInPoly, roomAt, v } from '../../geom/geom'
import { hasBath, isLuminaire, pointKind } from '../../model/catalog'
import { clearOfOpenings, onGlass } from '../../model/openings'
import { findOpening } from '../../model/ops'
import { swapKind } from '../../model/place'
import type { Board, Building, ID, Opening, Point, Project, RoomType } from '../../model/types'
import { isIndoors } from '../routes'
import { held, look, metres, nameOf, near, OPENING, some, thingsOf, type Look, type Storey, type Things } from './kit'
import { ahead, buildingsOf, byFence, byOpening, called, closedIn, CLOSETS, covered, exposed, facing, flightsOf, isBoard, isDwelling, listed, ofBuilding, ofItem, ofStorey, onWall, openingsIn, opensTo, SOCKETS, SWITCHES, swings, wallBy, WAY_OUT, within, type Item } from './places'

export const itemLooks = held(
  (p) => [p.buildings, p.points, p.boards, p.assets, p.premises, p.ground],
  (p): Look[] => {
    const t = thingsOf(p)
    return [...t.storeys.flatMap((s) => onStorey(t, s)), ...buildingsOf(t).flatMap(({ b, storeys }) => heights(t, b, storeys)), ...inTheWet(t)]
  },
)

function onStorey(t: Things, s: Storey): Look[] {
  const out: Look[] = []
  const items: Item[] = [...s.points, ...s.boards]
  const high: { x: Item; head: number }[] = []
  for (const x of items) {
    const room = t.room(x)
    if (onWall(x)) out.push(...onItsWall(t, s, x))
    else if (!isBoard(x) && outOfTheBuilding(t, s, x)) out.push(look('iu', x.id, { level: 'warn', ...ofItem(t, x), text: 'This is outside the building, with no ceiling or floor there to fix it to.' }))
    if (x.h < -0.02 && !UNDER_FLOOR.has(x.kind)) out.push(look('ih', x.id, { level: 'warn', ...ofItem(t, x), text: 'This is below the floor.' }))
    // out of doors there is no ceiling, and what is on the outer face of a wall goes as high as the wall does
    else if ((room ? !exposed(room) : !onWall(x) && isIndoors(s.l, x)) && !OVER_CEILING.has(x.kind)) {
      const head = headAt(s.b, s.l, onWall(x) ? ahead(x, 0.1) : x)
      if (head > 0.05 && x.h > head + 0.06) high.push({ x, head })
    }
    if (isBoard(x)) out.push(...ofBoard(t, s, x, high.at(-1)?.x === x))
    if (x.kind === 'battery' && t.p.premises === 'domestic') out.push(...ofBattery(t, s, x))
  }
  out.push(...overTheCeiling(t, s, high), ...twice(t, s, items), ...behindDoors(t, s))
  return out
}

// ───────────────────────── On a wall ─────────────────────────

/** What is let into the glass, or belongs on the frame. */
const IN_WINDOWS = new Set(['extractor', 'door-contact'])
/** What goes on the glass itself as often as not. */
const ON_GLASS = new Set([...IN_WINDOWS, 'exit-sign', 'photocell', 'alarm-pir', 'doorbell'])
/** What stands on the floor or on what it is part of, hangs from the ceiling or is fixed to a pipe, as well as being hung on a wall. */
const NEEDS_NO_WALL = new Set(['hob', 'cooker-hood', 'co', 'boiler', 'battery', 'data-cabinet', 'immersion', 'cylinder-stat', 'motor-valve', 'heating-pump', 'water-heater', 'strip-light', 'bond', 'exit-sign', 'photocell', 'cctv', 'commando'])

/** The doorway or the window that something is in. */
const openingOf = (s: Storey, x: Item): Opening | undefined =>
  s.l.openings.find((o) => {
    const at = byOpening(o, x, 0.2)
    if (!at || Math.abs(at.w) >= 0.2 || Math.abs(at.u) >= o.width / 2 - 0.03 || x.h <= o.sill || x.h >= o.sill + o.height) return false
    if (x.kind === 'door-contact' || x.kind === 'doorbell' || (o.kind === 'window' && x.kind === 'extractor')) return false
    // on the wall that comes up to it from the side, it is on that and not in the doorway
    const along = v(Math.cos(o.angle), Math.sin(o.angle))
    return Math.abs(dot(facing(x), along)) < 0.7 || !s.walls.some((w) => closestOnSeg(x, w.a, w.b).d < 0.1 && Math.abs(dot(along, v(w.b.x - w.a.x, w.b.y - w.a.y))) < 0.7 * Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y))
  })

function onItsWall(t: Things, s: Storey, x: Item): Look[] {
  // what is on a pillar in a doorway is on the pillar
  const o = x.fixed ? undefined : openingOf(s, x)
  if (o) {
    const there = { ...x, ...clearOfOpenings(s.l, x, x.h, x.kind) }
    // further along the wall it may be in the next room, or out in the garden, where it is no use
    const clear = Math.hypot(there.x - x.x, there.y - x.y) > 0.01 && !openingOf(s, there) && t.room(there) === t.room(x)
    return [
      look('io', x.id, {
        level: 'warn',
        ...ofItem(t, x),
        text: `This is in ${whichOne(s, o)}, where there is no wall to fix it to.`,
        mark: { of: [o.id] },
        ...(clear ? { fix: { label: 'Move it clear', do: (d: Project) => moveClear(d, x) } } : {}),
      }),
    ]
  }
  if (!ON_GLASS.has(x.kind) && onGlass(s.l, x, x.h)) return [look('io', x.id, { level: 'warn', ...ofItem(t, x), text: `This is on glass, ${metres(x.h)} up, where there is nothing to fix it to.` })]
  // what is down on the floor is on that
  if (x.fixed || x.h <= 0.06 || !s.walls.length || NEEDS_NO_WALL.has(x.kind) || wallBy(s.walls, x, 0.3)) return []
  const room = t.room(x)
  const outside = !room || !!room.open
  // out of doors it is on a post or a fence, unless it is so near a wall that it was meant for that
  if (outside && (!wallBy(s.walls, x, 1) || byFence(t, s.b, x))) return []
  // on the side of a worktop, a machine or a desk that stands in the middle of the floor
  if (s.assets.some((a) => within(a, x, -0.15) && x.h > a.h - 0.1 && x.h < a.h + a.ht + 0.1)) return []
  if (s.points.some((y) => y.kind === 'hob' && near(y, x, 1.6) && !wallBy(s.walls, y, 0.4))) return []
  return [look('if', x.id, { level: 'warn', ...ofItem(t, x), text: 'This is meant for a wall, and there is none near it.' })]
}

/** "the doorway between Hall and Kitchen", "a window of Kitchen". */
function whichOne(s: Storey, o: Opening): string {
  const [one, other] = openingsIn(s).sides(o)
  return one && other && one !== other ? `the ${OPENING[o.kind]} between ${nameOf(one)} and ${nameOf(other)}` : `${o.kind === 'gap' ? 'an' : 'a'} ${OPENING[o.kind]} of ${nameOf(one ?? other ?? s.l)}`
}
function moveClear(d: Project, was: Item) {
  const x = (isBoard(was) ? d.boards : d.points).find((y) => y.id === was.id)
  const l = d.buildings.find((b) => b.id === x?.buildingId)?.levels.find((y) => y.id === x?.levelId)
  if (x && l) Object.assign(x, clearOfOpenings(l, v(x.x, x.y), x.h, x.kind))
}

/** Something on a ceiling with no building under it. Out in the garden, what stands on the ground needs nothing else. */
function outOfTheBuilding(t: Things, s: Storey, x: Point): boolean {
  if (!s.rooms.length) return false
  const room = roomAt(s.l, x)
  // most of them are in a room, and for those nothing has to be worked out
  if ((room && closedIn(room)) || isIndoors(s.l, x)) return false
  // one of the indoor kind is spoken of as that
  if (room && (covered(room) || (room.type === 'outdoor' && INDOOR.has(x.kind)))) return false
  if (pointKind(x.kind).mount === 'floor') return s.l.elevation > 0.6 && !room && !t.storeys.some((y) => y.b === s.b && y.l.elevation < s.l.elevation && isIndoors(y.l, x))
  // under the eaves, or fixed to the wall itself
  if (wallBy(s.walls, x, 0.75)) return false
  return !t.storeys.some((y) => y.b === s.b && y.l.elevation > s.l.elevation && y.rooms.length && isIndoors(y.l, x))
}

// ───────────────────────── Too high, too low, twice ─────────────────────────

/** What goes in the floor or in the ground under it. */
const UNDER_FLOOR = new Set(['jb', 'bond', 'earth-rod', 'pump', 'pond-pump', 'ufh', 'motor', 'socket-floor', 'deck-light'])
/** What goes in the space over a ceiling. */
const OVER_CEILING = new Set(['jb', 'extractor', 'contactor', 'motor-valve', 'heating-pump', 'air-con', 'speaker', 'wap'])

function overTheCeiling(t: Things, s: Storey, high: { x: Item; head: number }[]): Look[] {
  const lid = s.l.attic ? 'roof' : 'ceiling'
  if (high.length < 4) return high.map(({ x, head }) => look('ih', x.id, { level: 'warn', ...ofItem(t, x), text: `This is ${x.h.toFixed(2)} m up, and the ${lid} here is at ${head.toFixed(2)} m.` }))
  const { x } = high[0]
  return [look('ih', s.l.id, { level: 'warn', ...ofStorey(t, s), target: ofItem(t, x).target, text: `${high.length} things on this floor are higher than the ${lid}: ${listed(high.map((y) => y.x))}.`, mark: { of: high.map((y) => y.x.id) } })]
}

const DETECTORS = new Set(['smoke', 'heat', 'co'])
/** What goes side by side in the one plate. */
const OUTLETS = new Set(['tv', 'hdmi', 'satellite', 'data', 'phone'])
/** Whether one place is too few for the two of them. A light with a sensor or an alarm on it is one thing that does two jobs, and so is an alarm for smoke and for gas. What is on the two sides of one wall is as far apart as the wall is thick. */
function clash(x: Item, y: Item): boolean {
  if (onWall(x) && onWall(y) && dot(facing(x), facing(y)) < 0.7) return false
  if (x.kind !== y.kind && [OUTLETS, DETECTORS].some((s) => s.has(x.kind) && s.has(y.kind))) return false
  const either = (f: (kind: string) => boolean) => (f(x.kind) && !f(y.kind)) || (f(y.kind) && !f(x.kind))
  if (x.kind === 'jb' || y.kind === 'jb') return false
  if (either((k) => k === 'earth-bar' || k === 'bond')) return false
  if (either((k) => DETECTORS.has(k)) && [x.kind, y.kind].some((k) => k === 'sounder')) return false
  return !either((k) => isLuminaire(k) && k !== 'emergency-light') || ![x.kind, y.kind].some((k) => DETECTORS.has(k) || ['pir', 'photocell', 'emergency-light', 'speaker'].includes(k))
}

function twice(t: Things, s: Storey, items: Item[]): Look[] {
  const by = [...items].sort((a, b) => a.x - b.x)
  const done = new Set<Item>()
  const sets: Item[][] = []
  by.forEach((x, i) => {
    if (done.has(x)) return
    const set = [x]
    for (let j = i + 1; j < by.length && by[j].x - x.x < 0.04; j++) {
      const y = by[j]
      if (Math.abs(y.y - x.y) < 0.04 && Math.abs(y.h - x.h) < 0.04 && !done.has(y) && clash(x, y)) set.push(y)
    }
    if (set.length < 2) return
    for (const y of set) done.add(y)
    // the one that was there first goes first, so that the answer to it is found again
    sets.push(items.filter((y) => set.includes(y)))
  })
  if (sets.length > 3) {
    const all = sets.flat()
    return [look('m2', s.l.id, { level: 'warn', ...ofStorey(t, s), target: ofItem(t, all[0]).target, text: `There are ${sets.length} places on this floor with more than one thing in them: ${some(all.map(called))}. They may have been put in twice.`, mark: { of: all.map((x) => x.id) } })]
  }
  return sets.map((set) => {
    const names = [...new Set(set.map(called))]
    const alike = set.every((x) => x.kind === set[0].kind)
    const what = names.length > 1 ? `${some(names)} are in the same place.` : `There are ${set.length} of these in the same place.`
    return look('m2', [set[0].id, set[1].id], { level: 'warn', ...ofItem(t, set[0]), text: `${what} ${alike ? 'One may have been put in twice.' : 'One of them has to move.'}`, mark: { of: set.map((x) => x.id) } })
  })
}

// ───────────────────────── Behind a door ─────────────────────────

/** Where somebody comes from who has no use for the light of the room that they go out into. */
const NOT_FROM = new Set<RoomType>([...CLOSETS, 'wc', 'ensuite', 'bathroom'])

/** How a switch is hidden by a door when that is open: by standing on the hinge side of it, or on the wall that it opens against. */
function hidden(o: Opening, x: Point): 'hinge' | 'behind' | undefined {
  const at = byOpening(o, x, o.width)
  if (!at) return undefined
  const [f, along] = [facing(x), v(Math.cos(o.angle), Math.sin(o.angle))]
  const opens = dot(f, v(-along.y * opensTo(o), along.x * opensTo(o)))
  const leaves = hungOn(o)
  for (const { end, long } of leaves) {
    // from the hinges: `away` on past the door along its own wall, `into` the way that it opens
    const [away, into] = [at.u * end - o.width / 2, at.w * opensTo(o)]
    if (leaves.length === 1 && Math.abs(into) < 0.2 && opens > 0.7 && away > 0 && away < long) return 'hinge'
    if (into > 0.05 && into < long && away >= 0 && away < 0.3 && dot(f, along) * end < -0.7) return 'behind'
  }
  return undefined
}
/** Whether a switch is where one would look for it on coming in by another door: on the side that opens. */
const handy = (o: Opening, x: Point): boolean => {
  const at = o.kind !== 'window' && byOpening(o, x, 0.6)
  if (!at || Math.abs(at.w) > 0.2) return false
  const leaves = o.kind === 'door' ? hungOn(o) : []
  return leaves.length === 1 ? -at.u * leaves[0].end - o.width / 2 > 0 : Math.abs(at.u) > o.width / 2
}

function behindDoors(t: Things, s: Storey): Look[] {
  const doors = s.l.openings.filter(swings)
  const switches = doors.length ? s.points.filter((x) => SWITCHES.has(x.kind) && x.kind !== 'fan-control') : []
  const { sides, ways } = openingsIn(s)
  return switches.flatMap((x) => {
    const room = t.room(x)
    // the light of a hall is put on from the front door, from the stairs or from another hall, and not from each of the rooms along it
    const hall = !!room && WAY_OUT.has(room.type)
    const o = doors.find((d) => {
      if (!hidden(d, x)) return false
      const [one, other] = sides(d)
      const from = d.swing ? one : other
      return !from || !(NOT_FROM.has(from.type) || (hall && !WAY_OUT.has(from.type)))
    })
    if (!o || s.l.openings.some((d) => d !== o && handy(d, x))) return []
    const beyond = sides(o).find((r) => r && r !== room)
    const which = room && (ways.get(room.id)?.length ?? 0) < 2 ? 'the door' : beyond ? `the door to ${nameOf(beyond)}` : 'the outside door'
    // turned the other way about it must not hide another switch in its turn
    const turned: Opening = { ...o, hinge: o.hinge ? undefined : 'other' }
    const better = hungOn(o).length === 1 && !switches.some((y) => hidden(turned, y))
    return [
      look('ib', x.id, {
        level: 'info',
        ...ofItem(t, x),
        text: hidden(o, x) === 'behind' ? `This is behind ${which} when it is open.` : `This is on the hinge side of ${which}: the open door is between it and whoever comes in.`,
        mark: { of: [o.id] },
        ...(better ? { fix: { label: 'Hang the door the other way', do: (d: Project) => hangTheOtherWay(d, o.id) } } : {}),
      }),
    ]
  })
}
function hangTheOtherWay(d: Project, id: ID) {
  const o = findOpening(d, id)?.o
  if (o?.hinge) delete o.hinge
  else if (o) o.hinge = 'other'
}

// ───────────────────────── Boards and batteries ─────────────────────────

/** Whether something is under a flight of stairs. */
const underStairs = (s: Storey, x: Item): boolean => flightsOf(s).some((f) => pointInPoly(ahead(x, 0.12), f.lay.outline))

function ofBoard(t: Things, s: Storey, x: Board, tooHigh: boolean): Look[] {
  const out: Look[] = []
  const room = t.room(x)
  // over the ceiling it has a line for that
  if (x.h > 1.95 && !tooHigh && x.kind !== 'meter') out.push(look('bh', x.id, { level: 'warn', ...ofItem(t, x), text: `The middle of this board is ${x.h.toFixed(2)} m up. Somebody has to be able to reach the switches.`, reg: '132.12' }))
  if (room && hasBath(room.type)) out.push(look('bb', x.id, { level: 'warn', ...ofItem(t, x), text: `This board is in ${nameOf(room)}. It has to be outside zones 0, 1 and 2, and is better out of the room.`, reg: '701.512.3', mark: { of: [room.id] } }))
  // one that has been put down as metal is what is asked for
  if (t.home(s.b) && x.kind === 'consumer-unit' && !/\b(metal|steel)/i.test(`${x.make} ${x.notes}`)) {
    const beneath = underStairs(s, x)
    if (beneath || (room && WAY_OUT.has(room.type)))
      out.push(
        look('bc', x.id, {
          level: 'info',
          ...ofItem(t, x),
          text: `This board is ${beneath ? 'under the stairs' : `in ${nameOf(room!)}`}, which is the way out in a fire. If its case is plastic, note it down: one that does not burn is asked for in a home.`,
          reg: '421.1.201',
          mark: { of: [beneath ? 'stairs' : room!.id] },
        }),
      )
  }
  return out
}

const NO_BATTERY = new Set<RoomType>([...WAY_OUT, 'bedroom', 'loft'])
function ofBattery(t: Things, s: Storey, x: Item): Look[] {
  const room = t.room(x)
  const beneath = underStairs(s, x)
  if (!beneath && !(room && (NO_BATTERY.has(room.type) || s.l.attic))) return []
  return [
    look('mb', x.id, {
      level: 'warn',
      ...ofItem(t, x),
      text: `This battery is ${beneath ? 'under the stairs' : `in ${nameOf(room!)}`}. Batteries for the house are kept out of bedrooms, lofts, stairs and the way out: a garage or an outside wall is usual.`,
      reg: 'PAS 63100',
      mark: { of: [beneath ? 'stairs' : room!.id] },
    }),
  ]
}

// ───────────────────────── Heights ─────────────────────────

const LIVED_IN = new Set<RoomType>(['living', 'bedroom', 'dining', 'office', 'hall', 'landing', 'conservatory'])
/** Up on the wall, or down by the floor, for a reason. */
const FOR_SOMETHING = /\b(tv|television|telly|aerial|screen|projector|fridge|freezer|hood|boiler|alarm|clock|sign|loft|shaver|fire|fireplace|floor|plinth|cctv|router)\b/i

/** The heights that sockets and switches go between in a new building: one line for all of it, since they are nearly always all as they were first put in. */
function heights(t: Things, b: Building, storeys: Storey[]): Look[] {
  const home = isDwelling(t, b)
  const least = home ? '450 mm' : '400 mm'
  const [low, high] = [home ? 0.42 : 0.37, 1.23]
  const odd = storeys.flatMap((s) =>
    s.points.filter((x) => {
      if (x.h < 0 || (x.h >= low && x.h <= high) || !((SOCKETS.has(x.kind) && x.kind !== 'socket-floor' && x.kind !== 'socket-out' && x.kind !== 'socket-appliance') || (SWITCHES.has(x.kind) && x.kind !== 'fan-control'))) return false
      const room = t.room(x)
      if (!room || !LIVED_IN.has(room.type) || FOR_SOMETHING.test(x.label)) return false
      return !s.points.some((y) => OUTLETS.has(y.kind) && near(y, x, 0.4)) && !s.assets.some((a) => within(a, ahead(x, 0.15), -0.1) && x.h < a.h + a.ht + 0.1 && x.h > a.h - 0.1)
    }),
  )
  if (!odd.length) return []
  const rooms = some(odd.map((x) => nameOf(t.room(x)!)), 3)
  return [
    look('mh', b.id, {
      level: 'info',
      ...ofBuilding(b),
      target: ofItem(t, odd[0]).target,
      text:
        odd.length > 1
          ? `${odd.length} sockets or switches in ${rooms} are lower than ${least} or higher than 1.2 m. In a new ${home ? 'home' : 'building'} they all go between the two.`
          : `${called(odd[0])} in ${rooms} is ${metres(odd[0].h)} up. In a new ${home ? 'home' : 'building'} sockets and switches go between ${least} and 1.2 m.`,
      reg: 'Approved Document M',
      mark: { of: odd.map((x) => x.id) },
    }),
  ]
}

// ───────────────────────── Out in the wet ─────────────────────────

/** What has no business in the rain: the outdoor kinds are others. */
const INDOOR = new Set(['socket1', 'socket2', 'socket-usb', 'socket-appliance', 'socket-floor', 'fcu', 'fcu-unsw', 'dp-switch', 'grid-switch', 'cooker-switch', 'switch1', 'switch2', 'switch3', 'switch4', 'switch-2way', 'switch-int', 'dimmer', 'light', 'downlight', 'panel-light', 'batten', 'wall-light', 'shaver', 'thermostat', 'timer'])
const OUTDOOR_ONE: Record<string, { kind: string; label: string }> = Object.fromEntries([
  ...['socket1', 'socket2', 'socket-usb', 'socket-appliance'].map((k) => [k, { kind: 'socket-out', label: 'Make it an outdoor socket' }]),
  ['wall-light', { kind: 'outside-light', label: 'Make it an outside light' }],
])

function inTheWet(t: Things): Look[] {
  const wet = new Map<ID, Point[]>()
  const put = (id: ID, x: Point) => wet.set(id, [...(wet.get(id) ?? []), x])
  for (const s of t.storeys) for (const x of s.points) if (INDOOR.has(x.kind) && inTheRain(t, s, x)) put(s.b.id, x)
  for (const b of t.p.buildings)
    if (b.grounds)
      for (const l of b.levels)
        for (const x of t.p.points) {
          if (x.levelId !== l.id || !INDOOR.has(x.kind)) continue
          const area = roomAt(l, x)
          if (!area || !covered(area)) put(b.id, x)
        }
  return [...wet].flatMap(([id, all]) => {
    if (all.length > 3)
      return [look('wet', id, { level: 'warn', ...ofBuilding(t.building(id)!), target: ofItem(t, all[0]).target, text: `${all.length} things out of doors are the indoor kind: ${listed(all, 2)}. Use the outdoor ones, or ones rated to keep the rain out.`, reg: '512.2', mark: { of: all.map((x) => x.id) } })]
    return all.map((x) => {
      const to = OUTDOOR_ONE[x.kind]
      return look('wet', x.id, {
        level: 'warn',
        ...ofItem(t, x),
        text: 'This is out of doors, and it is the indoor kind. Use the outdoor one, or one rated to keep the rain out.',
        reg: '512.2',
        ...(to
          ? {
              fix: {
                label: to.label,
                do: (d: Project) => {
                  const pt = d.points.find((y) => y.id === x.id)
                  if (pt) swapKind(d, pt, to.kind)
                },
              },
            }
          : {}),
      })
    })
  })
}

/** On the outer face of an outside wall, or in an area that is out in the open. */
function inTheRain(t: Things, s: Storey, x: Point): boolean {
  const room = t.room(x)
  if (room) return exposed(room)
  return onWall(x) && !!s.rooms.length && !!roomAt(s.l, x) && !!wallBy(s.walls, x, 0.3)?.wall.out && !openingOf(s, x)
}
