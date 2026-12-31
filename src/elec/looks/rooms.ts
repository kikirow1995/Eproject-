// Rooms, doors, stairs and glass: a room that nobody can get into, a door that opens over the stairs, stairs that are too steep, and
// what the building regulations ask of a home that can be seen from the drawing of it.

import { bbox, closestOnSeg, dist, levelBelow, lerp, norm, pointInPoly, polyArea, roomAt, roomsAt, stairRise, sub, toSite, v } from '../../geom/geom'
import { floorArea, inRegions, merge, moved, overlap, regionArea, roomFloor, subtract } from '../../geom/regions'
import { SHORT } from '../../geom/joins'
import { roofForm } from '../../geom/roof'
import { banisterOf, guardOf } from '../../geom/banisters'
import { wellOf } from '../../geom/stairs'
import { groundAt } from '../../model/ground'
import { shelfNow } from '../../model/library'
import { findOpening, findStair, findWall, syncSpaces } from '../../model/ops'
import type { Building, ID, Opening, Point, Project, Room, RoomType, Stair, Vec2 } from '../../model/types'
import { isIndoors } from '../routes'
import { DOOR, floorSpots, fromEdge, held, look, metres, mm, nameOf, near, outOf, some, tenth, thingsOf, whole, type Look, type Storey, type Things } from './kit'
import { aDoor, arrivals, asIn, buildingsOf, byOpening, closedIn, CLOSETS, flightOf, flightsOf, isDwelling, isWay, leavesAt, lightsUp, ofBuilding, ofOpening, ofRoom, ofStairs, ofStorey, openingsIn, pointsIn, roomOf, roomUnder, swings, thingsOn, TURNS, VOID, wallBy, type Flight } from './places'

const K = 'Approved Document K'
const B = 'Approved Document B'

/** What follows from the walls, the doors and the stairs alone, and is as it was when an item is moved. */
const built = held(
  (p) => [p.buildings, p.premises, p.ground],
  (p): Look[] => {
    const t = thingsOf(p)
    return buildingsOf(t).flatMap(({ b, storeys }) => {
      const lives = isDwelling(t, b)
      return [
        ...storeys.flatMap((s) => [
          ...noWayIn(t, s),
          ...doorsAndWindows(t, s, lives),
          ...doorsOverStairs(t, s),
          ...flightsOf(s).flatMap((f) => ofFlight(t, f, lives)),
          ...doorsIntoTheAir(t, s),
          ...(lives ? [...bedrooms(t, s), ...garageDoors(t, s)] : []),
          ...nothingUnder(t, s),
          ...wallsThatStop(t, s),
          ...overEachOther(t, s),
          ...noRoomInTheRoof(t, s),
        ]),
        ...noStairs(b, storeys),
        ...(lives ? highUp(b, storeys) : []),
        ...lowGlass(t, b, storeys, lives),
      ]
    })
  },
)
/** What goes by the lights as well, once the wiring of a building has been started. */
const lit = held(
  (p) => [p.buildings, p.points, p.assets, p.switching, p.lib, shelfNow()],
  (p): Look[] => {
    const t = thingsOf(p)
    return buildingsOf(t).flatMap(({ b, storeys }) => {
      if (!t.begun(b)) return []
      const stairs = storeys.flatMap((s) => flightsOf(s).flatMap((f) => lightOver(t, f) ?? []))
      const dark = new Set(stairs.flatMap((x) => x.dark))
      return [...storeys.flatMap((s) => noLight(t, s, dark)), ...stairs.map((x) => x.look)]
    })
  },
)
export const roomLooks = held(
  (p) => [built(p), lit(p)],
  (p): Look[] => [...built(p), ...lit(p)],
)

// ───────────────────────── Ways in ─────────────────────────

/** What makes rooms of an attic: until somebody lives in it, it is only a loft. */
const LIVED_IN = new Set<RoomType>(['living', 'kitchen', 'dining', 'bedroom', 'bathroom', 'ensuite', 'office'])

/** One line for a storey, once there is a door on it: until then nobody has started on them. */
function noWayIn(t: Things, s: Storey): Look[] {
  if (s.l.attic || !s.l.openings.some((o) => o.kind !== 'window')) return []
  const { ways } = openingsIn(s)
  const steps = [...flightsOf(s).flatMap((f) => [f.lay.path[0], f.foot]), ...arrivals(t, s).flatMap((f) => [f.lay.head, f.head])]
  const shut = s.rooms.filter((r) => !ways.has(r.id) && !VOID.test(r.name) && floorArea(s.l, r) > 0.5 && !steps.some((q) => pointInPoly(q, r.poly) || fromEdge(r.poly, q) < 0.05))
  if (!shut.length) return []
  return [look('rd', s.l.id, { level: 'warn', ...ofStorey(t, s), target: { t: 'room', id: shut[0].id }, text: `No door or way in is drawn to ${some(shut.map((r) => nameOf(r)))}.`, mark: { of: shut.map((r) => r.id) } })]
}

/** Storeys with rooms on them that no stairs go to: one line for a building, once there is a door up there or a flight of stairs anywhere in it. */
function noStairs(b: Building, storeys: Storey[]): Look[] {
  const full = storeys.filter((s) => (s.l.attic ? s.rooms.some((r) => LIVED_IN.has(r.type)) : s.rooms.length > 0))
  const reached = new Set(storeys.flatMap((s) => flightsOf(s).flatMap((f) => (f.up ? [s.l.id, f.up.id] : []))))
  const begun = storeys.some((s) => flightsOf(s).length)
  const [up, down] = [1, -1].map((way) => full.filter((s) => s.l.elevation * way > 0.6 && !reached.has(s.l.id) && full.some((x) => x.l.elevation * way < s.l.elevation * way - 0.6) && (begun || s.l.openings.some((o) => o.kind !== 'window'))))
  const all = [...up, ...down]
  if (!all.length) return []
  const names = (list: Storey[]) => some(list.map((s) => nameOf(s.l)))
  const text = [up.length && `No stairs are drawn up to ${names(up)}.`, down.length && `No stairs are drawn down to ${names(down)}.`].filter(Boolean).join(' ')
  return [look('lv', b.id, { level: 'info', ...ofBuilding(b), target: { t: 'level', id: all[0].l.id }, text, mark: { of: all.map((s) => s.l.id) } })]
}

// ───────────────────────── Doors and windows ─────────────────────────

function doorsAndWindows(t: Things, s: Storey, lives: boolean): Look[] {
  const out: Look[] = []
  const all = s.l.openings
  if (!s.l.attic && s.rooms.length && (s.l.height < 1.99 || (lives && s.l.height > 4.5))) out.push(look('sz', s.l.id, { level: 'warn', ...ofStorey(t, s), text: `This storey is ${s.l.height.toFixed(2)} m from floor to ceiling. Check the height.` }))
  const over = all.filter((o) => o.sill + o.height > s.l.height + 0.02)
  const lid = `${s.l.height.toFixed(2)} m`
  // with that many of them it is the storey that has been made lower
  const low = over.length > 3
  if (low) out.push(look('ot', s.l.id, { level: 'warn', ...ofStorey(t, s), target: { t: 'opening', id: over[0].id }, text: `The tops of ${over.length} doors and windows on this floor are higher than the ceiling, which is at ${lid}.`, mark: { of: over.map((o) => o.id) } }))
  all.forEach((o, i) => {
    const what = DOOR[o.kind]
    if (!wallBy(s.walls, o, 0.15)) out.push(look('ow', o.id, { level: 'warn', ...ofOpening(t, s, o), text: `This ${what} is not in a wall.` }))
    const top = o.sill + o.height
    if (!low && over.includes(o)) out.push(look('ot', o.id, { level: 'warn', ...ofOpening(t, s, o), text: `The top of this ${what} is at ${top.toFixed(2)} m, and the ceiling is at ${lid}.` }))
    // a door to a cupboard, or in under the slope of a roof, is as small as it has to be
    const small = o.kind === 'door' && !o.style && !s.l.attic && (o.width < 0.5 || o.height < 1.85)
    if (small && !openingsIn(s).sides(o).some((r) => r && (CLOSETS.has(r.type) || r.type === 'loft' || VOID.test(r.name)))) out.push(look('sz', o.id, { level: 'warn', ...ofOpening(t, s, o), text: `This door is ${metres(o.width)} wide and ${metres(o.height)} high. Check the size.` }))
    for (const d of all.slice(i + 1)) {
      const at = byOpening(o, d, d.width / 2)
      if (!at || Math.abs(at.w) >= 0.15 || Math.abs(Math.cos(o.angle - d.angle)) < 0.98 || Math.abs(at.u) >= (o.width + d.width) / 2 - 0.05) continue
      if (Math.min(top, d.sill + d.height) - Math.max(o.sill, d.sill) > 0.05) out.push(look('oo', [o.id, d.id], { level: 'warn', ...ofOpening(t, s, o), text: `This ${what} and ${aDoor(d, o)} overlap in the same wall.` }))
    }
  })
  return out
}

/** A door has to stay so far off the first step and the last. */
const CLEAR = 0.4
/** Steps higher up than this are over the door, and not in front of it: a cupboard under the stairs opens in under them. */
const OVERHEAD = 1.3

/** Whether a door gets to the floor straight in front of a flight as it opens, right across it and so far out: `at` is the middle of its first edge or its last, and `way` the way that somebody steps off it. */
function before(leaves: readonly [Vec2, Vec2][], at: Vec2, way: Vec2, wide: number): boolean {
  const as = (q: Vec2) => ({ off: (q.x - at.x) * way.x + (q.y - at.y) * way.y, side: (q.y - at.y) * way.x - (q.x - at.x) * way.y })
  return leaves.some(([a, b]) => {
    const [p, q] = [as(a), as(b)]
    return [0.2, 0.4, 0.6, 0.7, 0.8, 0.9, 1].some((k) => {
      const [off, side] = [p.off + (q.off - p.off) * k, p.side + (q.side - p.side) * k]
      return off > 0 && off < CLEAR - 0.005 && Math.abs(side) < wide / 2 - 0.02
    })
  })
}

/** What a door comes to as it opens, of the stairs that start on its storey and those that come up to it. */
function meets(o: Opening, here: Flight[], up: Flight[]): 'over' | 'foot' | 'top' | undefined {
  const leaves = TURNS.flatMap((k) => leavesAt(o, k))
  const spots = leaves.flatMap(([a, b]) => [lerp(a, b, 0.6), lerp(a, b, 0.95)])
  // most stairs are nowhere near. As far as the whole of the door goes, hinges and all, or one drawn askew would be passed over
  const box = bbox(leaves.flat())
  const beside = (f: Flight) => {
    const b = bbox(f.lay.outline)
    return b.minX < box.maxX + CLEAR && b.maxX > box.minX - CLEAR && b.minY < box.maxY + CLEAR && b.maxY > box.minY - CLEAR
  }
  const [low, high] = [here.filter(beside), up.filter(beside)]
  if (low.some((f) => f.lay.treads.some((x) => x.i * f.each < OVERHEAD && spots.some((q) => pointInPoly(q, x.poly))))) return 'over'
  // what is cut out of this floor for the stairs that come up through it
  if (high.some((f) => overWell(f, spots))) return 'over'
  if (low.some((f) => before(leaves, f.st, v(-Math.cos(f.st.angle), -Math.sin(f.st.angle)), f.st.width))) return 'foot'
  return high.some((f) => before(leaves, f.lay.head, f.lay.headDir, f.st.width)) ? 'top' : undefined
}
function overWell(f: Flight, spots: readonly Vec2[]): boolean {
  // the opening that the app makes for them goes no further than they do
  if (!f.st.cut && !spots.some((q) => pointInPoly(q, f.lay.outline))) return false
  const well = wellOf(f.on.b, f.on.l, f.st)
  return !!well && spots.some((q) => pointInPoly(q, well))
}

function doorsOverStairs(t: Things, s: Storey): Look[] {
  const [here, up] = [flightsOf(s), arrivals(t, s)]
  if (!here.length && !up.length) return []
  return s.l.openings.filter(swings).flatMap((o) => {
    const it = meets(o, here, up)
    if (!it) return []
    // the front door is not made to open out into the street for it
    const inside = openingsIn(s).sides(o).every((r) => r)
    const better = inside && !meets({ ...o, swing: o.swing ? undefined : 'other' }, here, up)
    return [
      look('ds', o.id, {
        level: 'warn',
        ...ofOpening(t, s, o),
        text: `This door opens ${it === 'over' ? 'over the stairs' : `across the ${it} of the stairs, less than 400 mm from the ${it === 'foot' ? 'first' : 'last'} step`}. 400 mm has to be left clear${better ? ', so it would be better opening the other way' : ''}.`,
        reg: K,
        mark: { of: [...here, ...up].map((f) => f.st.id) },
        ...(better
          ? {
              fix: {
                label: 'Open it the other way',
                do: (d: Project) => {
                  const x = findOpening(d, o.id)?.o
                  if (x?.swing) delete x.swing
                  else if (x) x.swing = 'other'
                },
              },
            }
          : {}),
      }),
    ]
  })
}

/** A door in an outside wall upstairs. What is there to step on to may be an area, a roof, raised ground, stairs from outside, or the building beside it. */
function doorsIntoTheAir(t: Things, s: Storey): Look[] {
  const { b, l } = s
  if (l.attic || l.elevation <= 0.6) return []
  return l.openings.flatMap((o) => {
    if (o.kind === 'window') return []
    const [one, other] = openingsIn(s).sides(o)
    if (!one === !other) return []
    const out = outOf(o, 0, one ? -0.6 : 0.6)
    const wall = wallBy(s.walls, o, 0.15)
    if (!wall || wall.wall.shared > 1 || roomsAt(l, out).length) return []
    const ground = groundAt(t.p, toSite(b, out))
    if (ground && Math.abs(ground.y - l.elevation) < 0.6) return []
    if (arrivals(t, s).some((f) => near(f.lay.head, out, 1.5)) || roofForm(b)?.flats.some((f) => f.levelId !== l.id && inRegions(out, [f.region]))) return []
    if (t.storeys.some((x) => x.b !== b && x.rooms.length && Math.abs(x.l.elevation - l.elevation) < 0.6 && isIndoors(x.l, asIn(b, out, x.b)))) return []
    return [look('dd', o.id, { level: 'warn', ...ofOpening(t, s, o), text: `This ${DOOR[o.kind]} opens to the outside with nothing to step on to. It needs a balcony, steps or a guard.`, reg: K })]
  })
}

/** The door from a garage into a home. */
function garageDoors(t: Things, s: Storey): Look[] {
  return s.l.openings.flatMap((o) => {
    if (o.kind === 'window' || !isWay(o)) return []
    const by = openingsIn(s).sides(o)
    const [garage, house] = by[0]?.type === 'garage' ? by : [by[1], by[0]]
    if (garage?.type !== 'garage' || !house || house.type === 'garage' || house.type === 'plant' || CLOSETS.has(house.type)) return []
    const text = o.kind === 'door' ? `The door between ${nameOf(house)} and ${nameOf(garage)} has to be a fire door that closes by itself, with a step down of 100 mm into the garage or a floor that falls away.` : `There is no door between ${nameOf(house)} and ${nameOf(garage)}. It has to be a fire door that closes by itself, with a step down of 100 mm into the garage.`
    return [look('gd', o.id, { level: o.kind === 'door' ? 'info' : 'warn', ...ofOpening(t, s, o), text, reg: B })]
  })
}

/** Glass that comes down lower than people are safe with. One line for a building: they are nearly always all of one size. */
function lowGlass(t: Things, b: Building, storeys: Storey[], lives: boolean): Look[] {
  // with its foot on the floor it is a door in all but name, and the glass of a shop front is made for where it is
  const low = storeys.flatMap((s) => s.l.openings.filter((o) => o.kind === 'window' && o.sill > 0.02 && o.sill < 0.795 && o.style !== 'shopfront').map((o) => ({ s, o })))
  const up = low.filter((x) => lives && x.s.l.elevation > 0.6)
  const down = low.filter((x) => !up.includes(x))
  const say = (kind: 'gl' | 'mw', list: typeof low, one: (name: string) => string, many: string): Look[] =>
    list.length ? [look(kind, b.id, { level: 'info', ...ofBuilding(b), target: { t: 'opening', id: list[0].o.id }, text: list.length > 1 ? many : one(ofOpening(t, list[0].s, list[0].o).title), reg: K, mark: { of: list.map((x) => x.o.id) } })] : []
  return [
    ...say('gl', down, (name) => `${name} comes lower than 800 mm from the floor. The glass down there has to be safety glass.`, `${down.length} windows come lower than 800 mm from the floor. The glass down there has to be safety glass.`),
    ...say('mw', up, (name) => `${name} starts lower than 800 mm from the floor. It needs a guard, or a catch and safety glass, so that nobody can fall out.`, `${up.length} windows upstairs start lower than 800 mm from the floor. They need a guard, or a catch and safety glass, so that nobody can fall out.`),
  ]
}

// ───────────────────────── Getting out of a bedroom ─────────────────────────

/** Rooms that a fire can start in, and that somebody would have to go through. */
const THROUGH = new Set<RoomType>(['kitchen', 'living', 'dining', 'utility', 'garage', 'conservatory'])
/** Big enough and low enough to climb out of, and one that opens. */
const climbable = (o: Opening): boolean => o.sill <= 1.1 && o.width * o.height >= 0.33 && Math.min(o.width, o.height) >= 0.45 && o.style !== 'fixed' && o.style !== 'shopfront'

function bedrooms(t: Things, s: Storey): Look[] {
  const { ways, windows, sides } = openingsIn(s)
  const inRoof = s.l.roofWindows ?? []
  // with no window anywhere on the storey they have not been started on
  if (!inRoof.length && !s.l.openings.some((o) => o.kind === 'window')) return []
  return s.rooms.flatMap((r) => {
    if (r.type !== 'bedroom') return []
    // one that looks into the next room is no way out of the building
    const [doors, panes] = [ways.get(r.id) ?? [], windows.get(r.id) ?? []]
    const glass = panes.filter((o) => sides(o).some((x) => !x))
    const beyond = doors.map((o) => sides(o).find((x) => x?.id !== r.id))
    const roof = inRoof.some((w) => pointInPoly(w, r.poly) || fromEdge(r.poly, w) < 0.4)
    // one with a door to the outside is got out of by that
    if (beyond.some((x) => !x)) return []
    const out = s.l.elevation < 4.5 && glass.some(climbable)
    if (!s.l.attic && doors.length && beyond.every((x) => x && THROUGH.has(x.type)) && !out) {
      const why = glass.length ? 'its window is too small or too high up to get out of' : 'it has no window to get out of'
      return [look('ir', r.id, { level: 'warn', ...ofRoom(t, s, r), text: `The only way out of ${nameOf(r)} is through ${some(beyond.map((x) => nameOf(x!)))}, and ${why}.`, reg: B, mark: { of: [...beyond.map((x) => x!.id), ...glass.map((o) => o.id)] } })]
    }
    if (glass.length || roof) return []
    return [look('rw', r.id, { level: 'warn', ...ofRoom(t, s, r), text: `${nameOf(r)} has no window${panes.length ? ' to the outside' : ''}. A bedroom needs one to get out of in a fire, or a protected way out.`, reg: B })]
  })
}

/** A floor so high up that nobody can jump from it. */
function highUp(b: Building, storeys: Storey[]): Look[] {
  if (!storeys.some((s) => s.l.elevation > 4.5 && s.rooms.some((r) => !s.l.attic || LIVED_IN.has(r.type)))) return []
  return [look('ps', b.id, { level: 'info', ...ofBuilding(b), text: 'There is a floor more than 4.5 m up. The stairs down from it have to be a way out that fire is kept from: fire doors and walls all the way to an outside door.', reg: B, measured: true })]
}

// ───────────────────────── Stairs ─────────────────────────

function ofFlight(t: Things, f: Flight, lives: boolean): Look[] {
  const { st, lay, on } = f
  const out: Look[] = []
  const say = (kind: 'st' | 'hr' | 'sg' | 'tn', more: Pick<Look, 'level' | 'text'> & Partial<Look>) => out.push(look(kind, st.id, { ...ofStairs(t, on, st), ...more }))
  const change = (to: (x: Stair) => unknown) => (d: Project) => {
    const x = findStair(d, st.id)?.s
    if (x) to(x)
  }
  // a ladder up into the roof is what it is
  if (!on.l.attic && !f.up?.attic) {
    const steep = steepness(f, lives)
    if (steep) say('st', { level: 'warn', text: steep.text, reg: K, ...(steep.going && roomFor(t, f, steep.going) ? { fix: { label: 'Make the treads deeper', do: change((x) => (x.going = steep.going!)) } } : {}) })
    const head = headroom(f)
    if (head) say('hr', { level: 'warn', text: head, reg: K, measured: true, fix: { label: 'Make the opening it needs', do: change((x) => delete x.cut) } })
  }
  const dropped = st.turns.length - lay.turns.length
  if (dropped > 0) say('tn', { level: 'warn', text: `${dropped > 1 ? `${dropped} of the turns of these stairs do` : `${st.turns.length > 1 ? 'One of the turns' : 'The turn'} of these stairs does`} not fit, and ${dropped > 1 ? 'are' : 'is'} left out. Use fewer steps before a turn, or add steps.` })
  if (lay.n > 4) {
    // between two walls there was never one to take off
    const banister = st.noBanister && banisterOf(on.b, on.l, { ...st, noBanister: undefined }).rails.length > 0
    const guard = st.noGuard && guardOf(on.b, on.l, { ...st, noGuard: undefined }).rails.length > 0
    if (banister || guard) {
      const what = banister && guard ? 'The banister and the rail round the opening upstairs have' : banister ? 'The banister has' : 'The rail round the opening upstairs has'
      say('sg', { level: 'info', text: `${what} been taken off these stairs. Where there is a drop${lives ? ' of 600 mm or more' : ''} at the side, something has to guard it.`, reg: K, mark: { of: [banister && 'banister', guard && 'rail'].filter((x): x is string => !!x) } })
    }
  }
  return out
}

/** What is steep about a flight, and how deep a tread would put it right where that is all that it takes. */
function steepness({ st, each }: Flight, lives: boolean): { text: string; going?: number } | undefined {
  const [rise, going, most] = lives ? [0.2205, 0.2195, 42.05] : [0.1905, 0.2495, 90]
  // the number of steps that the app gives a flight comes out a little over on some heights, and it is not to find fault with itself
  const own = st.steps === undefined
  const angle = (Math.atan2(each, st.going) * 180) / Math.PI
  const [high, shallow, steep] = [each > rise + (own ? 0.007 : 0), st.going < going, angle > most && !(own && !(st.going < going))]
  if (!high && !shallow && !steep) return undefined
  const bits = [
    high && `each step is ${Math.round(each * 1000)} mm high (${lives ? 220 : 190} mm at most)`,
    shallow && `each tread is ${Math.round(st.going * 1000)} mm deep (${lives ? 220 : 250} mm at least)`,
    steep && `they climb at ${Math.round(angle)}° (42° at most)`,
  ].filter((x): x is string => !!x)
  const need = Math.max(lives ? 0.22 : 0.25, lives && !own ? each / Math.tan((42 * Math.PI) / 180) : 0)
  return { text: `These stairs are steep: ${some(bits)}.`, ...(high ? {} : { going: Math.ceil(need * 200) / 200 }) }
}

/** Whether a flight still goes where it is with deeper treads: inside the building, through no wall that it does not go through now, up into a room, and into the way of no door that is clear of it now. */
function roomFor(t: Things, f: Flight, going: number): boolean {
  const { st, lay, on, up } = f
  const deeper = flightOf(on, { ...st, going })
  const longer = deeper.lay
  const through = (outline: Vec2[]) => on.walls.reduce((n, w) => n + [0.1, 0.3, 0.5, 0.7, 0.9].filter((k) => { const q = lerp(w.a, w.b, k); return pointInPoly(q, outline) && fromEdge(outline, q) > w.thickness / 2 + 0.03 }).length, 0)
  const end = v(longer.head.x + longer.headDir.x * 0.4, longer.head.y + longer.headDir.y * 0.4)
  const indoors = (q: Vec2) => {
    const r = roomAt(on.l, q)
    return !!r && closedIn(r)
  }
  // one that is in their way as they are is no reason to leave them steep
  const gets = (o: Opening, x: Flight, s: Storey) => !!(s === on ? meets(o, [x], []) : meets(o, [], [x]))
  const clear = (s: Storey | undefined) => !s || s.l.openings.every((o) => !swings(o) || !gets(o, deeper, s) || gets(o, f, s))
  return longer.outline.every(indoors) && through(longer.outline) <= through(lay.outline) && (!up || !!roomOf(up, end)) && clear(on) && clear(up && t.storey(up.id))
}

/** How little there is over the steps that are not under the opening for them, or what to say where there is none. The opening that the app makes by itself is taken as it is. */
function headroom(f: Flight): string | undefined {
  const { st, lay, each, up, on } = f
  if (st.cut === undefined || !up) return undefined
  const under = Math.min(on.l.height, stairRise(on.b, on.l, st) - 0.1)
  const steps = lay.treads.map((x) => ({ over: under - x.i * each, mid: x.poly.reduce((m, q) => v(m.x + q.x / x.poly.length, m.y + q.y / x.poly.length), v(0, 0)) }))
  // stairs up the outside of a building have nothing over them to cut
  const least = (cut: Stair['cut']) => {
    const well = wellOf(on.b, on.l, { ...st, cut })
    return Math.min(...steps.filter((x) => !(well && pointInPoly(x.mid, well)) && roomsAt(up, x.mid).some((r) => !r.open)).map((x) => x.over))
  }
  const now = least(st.cut)
  if (now > 1.995 || now > least(undefined) - 0.005) return undefined
  if (st.cut === 'none') return 'There is no opening in the floor above for these stairs to come up through.'
  return `There is only ${Math.max(0, now).toFixed(2)} m of headroom over part of these stairs. 2 m is wanted: make the opening above them longer.`
}

/** What works a light by itself, so that nobody has to go and switch it. */
const BY_ITSELF = new Set(['pir', 'photocell', 'timer', 'contactor'])

/** Stairs that nothing lights, or that are switched from one end only. `dark`: the rooms that this has been said of by saying it. */
function lightOver(t: Things, f: Flight): { look: Look; dark: ID[] } | undefined {
  const { on, st, lay, up } = f
  const over = up && t.storey(up.id)
  if (lay.n < 4 || !over) return undefined
  const foot = roomOf(on.l, f.foot) ?? roomOf(on.l, lay.path[0])
  const head = roomOf(up, f.head) ?? roomOf(up, lay.head)
  if ((!foot && !head) || ![on, over].some((s) => s.points.some((x) => lightsUp(x.kind)))) return undefined
  const by = (s: Storey, r: Room | undefined, q: Vec2): Point[] => [...((r && pointsIn(t, s).get(r.id)) ?? []), ...s.points.filter((x) => near(x, q, 2.5) || pointInPoly(x, lay.outline))].filter((x) => lightsUp(x.kind))
  const lamps = new Set([...by(on, foot, f.foot), ...by(over, head, f.head)].map((x) => x.id))
  if (!lamps.size) return { look: look('sl', st.id, { level: 'warn', ...ofStairs(t, on, st), text: 'No light is drawn at the top or the bottom of these stairs.' }), dark: [foot, head].flatMap((r) => r?.id ?? []) }
  if (up.attic) return undefined
  const sets = (t.p.switching ?? []).filter((g) => g.lights.some((id) => lamps.has(id)))
  if (!sets.length || sets.some((g) => g.switches.length !== 1 || BY_ITSELF.has(t.point(g.switches[0])?.kind ?? ''))) return undefined
  return { look: look('s2', st.id, { level: 'info', ...ofStairs(t, on, st), text: 'The light over these stairs has one switch. One at the top and one at the bottom is usual.', mark: { of: sets.map((g) => g.id) } }), dark: [] }
}

// ───────────────────────── The rooms themselves ─────────────────────────

/** One line for a storey, once there is a light on it. */
function noLight(t: Things, s: Storey, said: ReadonlySet<ID>): Look[] {
  if (!s.points.some((x) => lightsUp(x.kind))) return []
  const lit = new Set([...pointsIn(t, s)].filter(([, all]) => all.some((x) => lightsUp(x.kind))).map(([id]) => id))
  for (const x of thingsOn(t, s)) if (x.group === 'Lamps') lit.add(roomUnder(s.l, x.a)?.id ?? '')
  const dark = s.rooms.filter((r) => !lit.has(r.id) && !said.has(r.id) && !CLOSETS.has(r.type) && r.type !== 'loft' && !VOID.test(r.name) && floorArea(s.l, r) > 1)
  if (!dark.length) return []
  return [look('rl', s.l.id, { level: 'info', ...ofStorey(t, s), target: { t: 'room', id: dark[0].id }, text: `No light is drawn in ${some(dark.map((r) => nameOf(r)))}.`, mark: { of: dark.map((r) => r.id) } })]
}

/** What holds up an open side of the storey above: a carport, a porch, a way through. A lawn or a patio does not. */
const HOLDS = (r: Room): boolean => closedIn(r) || (!!r.open && r.type !== 'outdoor')

/** Rooms upstairs that stick out over nothing: one line for a storey. Where most of it does, it is the storey below that is not finished. */
function nothingUnder(t: Things, s: Storey): Look[] {
  const below = s.l.elevation > 0.6 && !s.l.attic ? levelBelow(s.b, s.l) : undefined
  if (!below?.rooms.some(closedIn)) return []
  // a floor goes a little way past the wall that carries it, and two storeys are seldom drawn to the millimetre
  const by = 0.4
  const under = below.rooms.filter(HOLDS).map((r) => ({ r, box: bbox(r.poly) }))
  const bare = (q: Vec2) => !under.some(({ r, box }) => q.x > box.minX - by && q.x < box.maxX + by && q.y > box.minY - by && q.y < box.maxY + by && (pointInPoly(q, r.poly) || fromEdge(r.poly, q) < by))
  // most of them lie on the rooms below from corner to corner, and for those the long sum is spared
  const loose = s.rooms.filter((r) => r.poly.some(bare) || floorSpots(r).some(bare))
  if (!loose.length) return []
  const held = merge(under.map((x) => x.r.poly))
  const past = moved(held, by)
  const over = loose.flatMap((r) => {
    const floor = roomFloor(s.l, r)
    return regionArea(subtract(floor, past)) > 0.15 * regionArea(floor) ? [{ r, area: regionArea(subtract(floor, held)) }] : []
  })
  const area = over.reduce((m, x) => m + x.area, 0)
  if (!over.length || area > 0.5 * s.rooms.reduce((m, r) => m + floorArea(s.l, r), 0)) return []
  const names = some(over.map((x) => nameOf(x.r)))
  return [look('oh', s.l.id, { level: 'info', ...ofStorey(t, s), target: { t: 'room', id: over[0].r.id }, text: `About ${Math.max(1, whole(area))} m² of ${names} has no room under it to hold it up. Check what carries it.`, measured: true, mark: { of: over.map((x) => x.r.id), n: [whole(area)] } })]
}

/** Nobody walks through less than this. */
const NO_WAY = 0.55

/** Walls that were meant to meet the one in front of them, so that the space beside them is not known for a room. One that is only a hand's breadth short is taken to reach it, by the whole app. */
function wallsThatStop(t: Things, s: Storey): Look[] {
  const drawn = (s.l.walls ?? []).filter((w) => dist(w.a, w.b) > 0.05)
  const sides = [...drawn, ...s.rooms.filter((r) => !r.source).flatMap((r) => r.poly.map((a, i) => ({ id: '', a, b: r.poly[(i + 1) % r.poly.length] })))]
  const all = drawn.flatMap((w) => {
    const ends = (['a', 'b'] as const).flatMap((end) => {
      const to = shortOf(s, w, end, sides)
      return to ? [{ end, ...to }] : []
    })
    return ends.length ? [{ w, ends }] : []
  })
  if (all.length > 3)
    return [look('wg', s.l.id, { level: 'info', ...ofStorey(t, s), target: { t: 'wall', id: all[0].w.id }, text: `${all.length} walls on this floor stop short of the next one, with too little left to walk through. That leaves the rooms open.`, measured: true, mark: { of: all.map((x) => x.w.id) } })]
  return all.map(({ w, ends }) =>
    look('wg', w.id, {
      level: 'info',
      ...ofStorey(t, s),
      target: { t: 'wall', id: w.id },
      text: `A wall stops ${mm(ends[0].gap)} short of the next one. That is too little to walk through, and it leaves the room open.`,
      measured: true,
      fix: {
        label: 'Carry it on to the next',
        do: (d: Project) => {
          const x = findWall(d, w.id)
          if (!x) return
          for (const { end, at } of ends) x.w[end] = { ...at }
          syncSpaces(x.l)
        },
      },
    }),
  )
}
/** Where an end of a wall would meet the next one, and how much is left open between them, if that is a gap that nobody would leave. */
function shortOf(s: Storey, w: { a: Vec2; b: Vec2 }, end: 'a' | 'b', sides: readonly { a: Vec2; b: Vec2 }[]): { at: Vec2; gap: number } | undefined {
  const [from, way] = [w[end], norm(sub(w[end], w[end === 'a' ? 'b' : 'a']))]
  const by = sides.filter((x) => x !== w && Math.min(x.a.x, x.b.x) < from.x + 1 && Math.max(x.a.x, x.b.x) > from.x - 1 && Math.min(x.a.y, x.b.y) < from.y + 1 && Math.max(x.a.y, x.b.y) > from.y - 1)
  if (by.some((x) => closestOnSeg(from, x.a, x.b).d < 0.02)) return undefined
  const off = Math.min(...by.map((x) => ahead(from, way, x) ?? Infinity))
  if (off <= SHORT || off > 1) return undefined
  const at = v(from.x + way.x * off, from.y + way.y * off)
  const gap = off - (wallBy(s.walls, at, 0.1)?.wall.thickness ?? 0.1) / 2
  if (gap >= NO_WAY) return undefined
  // where there is a room to each side of it, it does what it is there for
  const back = v(from.x - way.x * 0.3, from.y - way.y * 0.3)
  const [one, other] = [0.25, -0.25].map((k) => roomOf(s.l, v(back.x - way.y * k, back.y + way.x * k)))
  return one && other && one !== other ? undefined : { at, gap }
}
/** How far on in front of the end of a wall another one runs across, if it does. */
function ahead(from: Vec2, way: Vec2, x: { a: Vec2; b: Vec2 }): number | undefined {
  const [along, to] = [sub(x.b, x.a), sub(x.a, from)]
  const den = way.x * along.y - way.y * along.x
  // one that runs along beside it stops nothing
  if (Math.abs(den) < 0.26 * dist(x.a, x.b)) return undefined
  const [off, on] = [(to.x * along.y - to.y * along.x) / den, (to.x * way.y - to.y * way.x) / den]
  return off > 0 && on > -0.02 && on < 1.02 ? off : undefined
}

/** Two rooms drawn partly over each other. One that is inside another is meant to be. */
function overEachOther(t: Things, s: Storey): Look[] {
  const boxes = s.rooms.map((r) => ({ r, ...bbox(r.poly) }))
  return boxes.flatMap((x, i) =>
    boxes.slice(i + 1).flatMap((y) => {
      const [x0, y0] = [Math.max(x.minX, y.minX), Math.max(x.minY, y.minY)]
      const [wide, deep] = [Math.min(x.maxX, y.maxX) - x0, Math.min(x.maxY, y.maxY) - y0]
      if (wide < 0.1 || deep < 0.1) return []
      // most are only side by side, with a corner of the one round the other. Places all over the box that they both reach into tell
      // that, and only for the rest is the piece that they share cut out, which takes a good while longer
      const shared = Array.from({ length: 100 }, (_, k) => v(x0 + (wide * ((k % 10) + 0.5)) / 10, y0 + (deep * (Math.floor(k / 10) + 0.5)) / 10)).some((q) => pointInPoly(q, x.r.poly) && pointInPoly(q, y.r.poly))
      const area = shared ? regionArea(overlap([[x.r.poly]], [[y.r.poly]])) : 0
      if (area <= 0.5 || area > 0.95 * Math.min(Math.abs(polyArea(x.r.poly)), Math.abs(polyArea(y.r.poly)))) return []
      return [look('po', [x.r.id, y.r.id], { level: 'info', ...ofRoom(t, s, x.r), text: `${nameOf(x.r)} and ${nameOf(y.r)} are drawn over each other, by about ${tenth(area).toFixed(1)} m².`, measured: true })]
    }),
  )
}

/** A roof window or a dormer that the roof has no room for is kept, but it is not there to see. */
function noRoomInTheRoof(t: Things, s: Storey): Look[] {
  const list = s.l.roofWindows ?? []
  if (!list.length) return []
  const holes = roofForm(s.b)?.holes ?? []
  return list
    .filter((w) => !holes.some((h) => h.id === w.id))
    .map((w) => look('rv', w.id, { level: 'warn', title: w.kind === 'dormer' ? 'Dormer' : 'Roof window', where: t.whereIn(s, roomAt(s.l, w)), target: { t: 'roofwin', id: w.id }, text: `The roof has no room for this ${w.kind === 'dormer' ? 'dormer' : 'window'} where it is, so it is left out. Move it along the slope, make it smaller, or make the roof steeper.` }))
}
