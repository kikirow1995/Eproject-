// Building a property from a description of it (see plan.ts): the rooms and what is between them, the stairs, the roof,
// the garden, and then the electrics. It goes in with the same tools as anything drawn by hand, all of it as one change,
// so that one Undo takes it all out again. What could not be done as it was described is said in words, with what would
// put it right.

import { isPair } from '../geom/doors'
import { bbox, dist, pointInPoly, polyArea, rectPoly, shapeTurns, stairCount, stairLayout, stairRise, v } from '../geom/geom'
import { floorArea, merge, overlap, regionArea, subtract } from '../geom/regions'
import { defaultRoof, overhangAsBuilt, pitchAsBuilt } from '../geom/roof'
import { addAttic } from '../model/attic'
import { setLoose } from '../model/away'
import { ROOM_TYPE } from '../model/catalog'
import { reshapeRoom, takeHold } from '../model/carry'
import { fromFace, toFace } from '../model/faces'
import { addGround } from '../model/ground'
import { fitOpening, keepOpenings, sizeLike } from '../model/openings'
import { addArea, addBuilding, addLevel, addOpening, addRoom, addStair, addWall, inWords, plural, removeLevelItems, seatStair, syncSpaces, uniqueRoomName, usualGoing } from '../model/ops'
import { isGarageDoor, STYLE } from '../model/openstyles'
import { ofStyle } from '../model/setin'
import { addRoad, ensureGrounds, realBuildings } from '../model/site'
import { addBasement, setStoreyHeight } from '../model/storeys'
import type { Building, ID, Level, Project, Room, Settings, Stair, Vec2 } from '../model/types'
import { garageDoor, patioDoor } from './doors'
import { electrics, equip, type Site } from './electrics'
import { finishTo, finishUp } from './finishes'
import type { Plan, PlanBuilding, PlanDoor, PlanFloor, PlanGround, PlanStairs, PlanWindow, Side } from './plan'
import { readyMade } from './readymade'
import { snapTogether } from './snap'
import type { Wants } from './things'
import { between, nameKey, onWall, openingsIn, outsideOf, roomNamed, runOf, sideOfRoom, type Stretch } from './where'

export interface Built {
  /** What was made, a line for each floor and so on. */
  made: string[]
  /** What was not done as it was described, and what looks as if it was not meant. */
  look: string[]
  /** The storey to look at first. */
  at?: { buildingId: ID; levelId: ID }
  /** What is to come out of the library yet, and the rooms to be furnished: that goes by the walls, the doors and the boards that this has put in. */
  wants?: Wants
}

const m = (n: number) => (Math.round(n * 100) / 100).toString()
const at = (q: Vec2) => `[${m(q.x)}, ${m(q.y)}]`

/** `mine`: what whoever is asking has made for themselves in the library. */
export function buildPlan(p: Project, plan: Plan, usual?: Settings['usual'], mine?: Settings['myThings']): Built {
  const out: Built = { made: [], look: [] }
  if (plan.scale !== undefined) setLoose(p, !plan.scale)
  const sites: Site[] = []
  for (const x of plan.buildings) sites.push(...shell(p, x, out, mine))
  outside(p, plan.outside, out, mine)
  if (plan.wiring !== 'none') electrics(p, plan, sites, out, usual)
  // left out because it was asked for, and still said: what was seen in a photo and listed is not dropped without a word
  else if (plan.circuits.length || sites.some((s) => s.floor.items.length || s.floor.boards.length || s.floor.usual.length)) out.look.push('No boards, items or circuits were put in, since wiring is "none". With wiring: "items" they go in where they are, and nothing is wired.')
  equip(p, sites, out)
  const asked = sites.flatMap((s) => s.floor.assets.flatMap((x) => (x.said ? [{ b: s.b.id, l: s.l.id, x }] : [])))
  const furnish = sites.flatMap((s) => (s.floor.furnish.length ? [{ b: s.b.id, l: s.l.id, rooms: s.floor.furnish }] : []))
  if (asked.length || furnish.length) out.wants = { asked, furnish }
  for (const x of plan.buildings) {
    const b = sites.find((s) => s.of === x)?.b
    if (b) checkBuilding(b, out)
  }
  const first = sites.find((s) => !s.l.attic) ?? sites[0]
  if (first) out.at = { buildingId: first.b.id, levelId: first.l.id }
  return out
}

// ───────────────────────── The building ─────────────────────────

/** A floor by the name it goes by, whichever way that is put: Ground, GF, 1st floor, Upstairs. */
const floorKey = (s: string): string => {
  const k = nameKey(s)
    .replace(/\b(floor|level|storey|plan)\b/g, '')
    .replace(/\b1st\b/, 'first')
    .replace(/\b2nd\b/, 'second')
    .replace(/\b3rd\b/, 'third')
    .replace(/\s+/g, ' ')
    .trim()
  return ({ g: 'ground', gf: 'ground', downstairs: 'ground', upstairs: 'first', ff: 'first', loft: 'attic', 'roof space': 'attic', cellar: 'basement', 'lower ground': 'basement' } as Record<string, string>)[k] ?? k
}
const empty = (l: Level) => !l.rooms.length && !l.walls.length && !l.openings.length && !l.stairs.length

export function buildingNamed(p: Project, name?: string): Building | undefined {
  const all = realBuildings(p)
  if (!name) return all.length === 1 ? all[0] : undefined
  return all.find((b) => nameKey(b.name) === nameKey(name))
}
export function floorNamed(b: Building, name: string): Level | undefined {
  const k = floorKey(name)
  return b.levels.find((l) => nameKey(l.name) === nameKey(name)) ?? b.levels.find((l) => floorKey(l.name) === k)
}

function shell(p: Project, x: PlanBuilding, out: Built, mine?: Settings['myThings']): Site[] {
  const blank = realBuildings(p).find((b) => b.levels.every(empty))
  let b = buildingNamed(p, x.name)
  if (!b && blank) {
    b = blank
    if (x.name) b.name = x.name
  }
  b ??= addBuilding(p, x.name)
  if (x.at) b.origin = v(x.at.x, x.at.y)
  if (x.turn !== undefined) b.rotation = ((x.turn % 360) + 360) % 360
  const sites: Site[] = []
  const lofts: PlanFloor[] = []
  const started = b.levels.some((l) => !empty(l))
  for (const f of x.floors) {
    const key = floorKey(f.name)
    if (key === 'attic' && !floorNamed(b, f.name)) {
      lofts.push(f)
      continue
    }
    let l = floorNamed(b, f.name)
    if (!l && !started && !sites.length && b.levels.length === 1 && empty(b.levels[0]) && key !== 'basement') {
      l = b.levels[0]
      l.name = f.name
    }
    if (!l) l = key === 'basement' ? addBasement(b) : addLevel(p, b.id, f.name)!
    if (key === 'basement') l.name = f.name
    sites.push({ of: x, b, l, floor: f })
  }
  for (const s of sites) {
    if (s.floor.again) clearFloor(p, s.l)
    if (s.floor.height && Math.abs(s.floor.height - s.l.height) > 1e-6) setStoreyHeight(p, b, s.l, s.floor.height)
    putRooms(p, b, s.l, s.floor, out)
  }
  if (x.roof?.kind === 'none') delete b.roof
  else if (x.roof || (lofts.length && !b.roof)) {
    const r = defaultRoof((x.roof?.kind as 'gable' | undefined) ?? 'gable')
    if (x.roof?.pitch) r.pitch = pitchAsBuilt(x.roof.pitch)
    if (x.roof?.overhang !== undefined) r.overhang = overhangAsBuilt(x.roof.overhang)
    b.roof = r
    const top = [...b.levels].filter((l) => !l.attic).sort((a, c) => c.elevation - a.elevation)[0]
    const bb = bbox(top?.rooms.flatMap((q) => q.poly) ?? [])
    // left to itself the ridge runs along the longer way of the building
    if (x.roof?.ridge && (x.roof.ridge === 'across') !== bb.maxX - bb.minX >= bb.maxY - bb.minY) r.turn = 1
  }
  for (const f of lofts) {
    const l = b.levels.find((q) => q.attic && !q.attic.over) ?? addAttic(b)
    if (!l) {
      out.look.push(`The ${f.name} was not built: there is not the room for one under this roof. Give the building a pitched roof, or a steeper one.`)
      continue
    }
    putRooms(p, b, l, f, out)
    // what is left of the space it was before there were rooms in it is the eaves on either side of them
    const asked = new Set(f.rooms.map((r) => nameKey(r.name)))
    if (asked.size)
      for (const r of l.rooms) {
        if (asked.has(nameKey(r.name)) || r.named || r.notes) continue
        r.name = uniqueRoomName(l, 'Eaves', r.id)
        r.type = 'loft'
      }
    sites.push({ of: x, b, l, floor: f })
  }
  // everything between the floors once they are all there: how far a flight climbs goes by the one above
  for (const s of sites) {
    putWalls(p, b, s, out)
    for (const st of s.floor.stairs) putStairs(p, b, s.l, st, out)
    // a conservatory goes over the door to the garden, and what leads into it from the house can only be hung once it is there
    const later = s.floor.doors.filter((d) => (s.floor.glass.length || s.floor.parts.length) && [d.a, d.b].some((n) => n && !roomNamed(s.l, n)))
    for (const d of s.floor.doors) if (!later.includes(d)) putDoor(p, b, s.l, d, out)
    for (const w of s.floor.windows) putWindow(p, b, s.l, w, out)
    const shutOff = readyMade(p, b, s.l, s.floor, out, mine, { door: putDoor, window: putWindow })
    for (const d of later) putDoor(p, b, s.l, d, out)
    out.look.push(...shutOff())
  }
  for (const s of sites) out.made.push(floorLine(b, s.l, realBuildings(p).length > 1))
  finishUp(p, b, x, sites, out, mine)
  if (!sites.length && x.roof) out.made.push(`${b.name}: a ${b.roof ? `${b.roof.kind} roof` : 'roof taken off'}`)
  return sites
}

/** Everything that is drawn on a floor taken out, and what is fixed to it. */
function clearFloor(p: Project, l: Level) {
  removeLevelItems(p, l.id, true)
  l.rooms = []
  l.walls = []
  l.openings = []
  l.stairs = []
}

/** What a floor has on it now, in a line. */
function floorLine(b: Building, l: Level, several: boolean): string {
  const rooms = l.rooms.filter((r) => !r.open && r.source !== 'zone')
  const one = (r: Room) => {
    const bb = bbox(r.poly)
    return `${r.name} ${boxOf(r)}${r.poly.length > 4 ? ` in ${r.poly.length} corners` : ''} ${m(floorArea(l, r))} m²${bb.maxX - bb.minX < 0.5 || bb.maxY - bb.minY < 0.5 ? ' (very narrow)' : ''}`
  }
  const [doors, windows] = [l.openings.filter((o) => o.kind !== 'window').length, l.openings.filter((o) => o.kind === 'window').length]
  const whole = regionArea(merge(rooms.map((r) => r.poly)))
  return `${several ? `${b.name}, ` : ''}${l.name}: ${plural(rooms.length, 'room')}, ${plural(doors, 'door')}, ${plural(windows, 'window')}${l.stairs.length ? `, ${plural(l.stairs.length, 'staircase')}` : ''}, ${m(whole)} m² in all, ceiling ${m(l.height)} m. ${l.rooms.map(one).join('; ')}`
}
/** Where a room is and how big, as it is given in a plan. */
export function boxOf(r: Pick<Room, 'poly'>): string {
  const bb = bbox(r.poly)
  return `[${m(bb.minX)}, ${m(bb.minY)}, ${m(bb.maxX - bb.minX)}, ${m(bb.maxY - bb.minY)}]`
}

// ───────────────────────── Rooms ─────────────────────────

function putRooms(p: Project, b: Building, l: Level, f: PlanFloor, out: Built) {
  const there = f.rooms.map((r) => l.rooms.find((x) => nameKey(x.name) === nameKey(r.name)))
  f.rooms.forEach((r, i) => {
    const was = there[i]
    if (!was) return
    if (r.type !== 'other') was.type = r.type
    if (r.notes) was.notes = r.notes
    if (r.poly && !reshape(p, b, l, was, r.poly)) out.look.push(`${was.name} on the ${l.name} keeps the shape it has: it is closed in by walls that were drawn one by one. Send the floor again with replace: true to start it afresh.`)
  })
  const fresh = f.rooms.filter((r, i) => !there[i] && r.poly)
  if (!fresh.length) return
  const solid = l.rooms.filter((r) => !r.open && r.source !== 'zone')
  // two drawn one over the other are told before they are brought together: there is no knowing which is right
  const laid = snapTogether([...fresh.map((r) => r.poly!), ...solid.map((r) => r.poly)], solid.length)
  fresh.forEach((r, i) => {
    const poly = laid[i]
    const name = uniqueRoomName(l, r.name)
    if (r.area) {
      const a = addArea(p, b.id, l.id, poly)
      if (a) Object.assign(a, { name, type: r.type, named: true, ...(r.notes ? { notes: r.notes } : {}) })
      return
    }
    const made = addRoom(p, b.id, l.id, poly, r.type, name)
    if (made) {
      made.named = true
      if (r.notes) made.notes = r.notes
    }
  })
  syncSpaces(l)
}

/** Gives a room that is there already another outline. What is on its walls goes with them where it has as many corners as before. */
export function reshape(p: Project, b: Building, l: Level, r: Room, poly: Vec2[]): boolean {
  if (r.source === 'walls') return false
  if (r.poly.length === poly.length) {
    const n = poly.length
    // going round the same way, and from the corner that is nearest to where it started
    const way = Math.sign(polyArea(poly)) === Math.sign(polyArea(r.poly)) ? poly : [...poly].reverse()
    const from = (k: number) => r.poly.reduce((sum, q, i) => sum + dist(q, way[(i + k) % n]), 0)
    const k = Array.from({ length: n }, (_, i) => i).reduce((x, y) => (from(y) < from(x) - 1e-9 ? y : x), 0)
    const went = reshapeRoom(p, l, takeHold(p, b, l, r, r.poly.map((_, i) => i)), way.map((_, i) => v(way[(i + k) % n].x, way[(i + k) % n].y)))
    if (!r.source) syncSpaces(l, went)
    return true
  }
  keepOpenings(l, () => {
    r.poly = poly
    syncSpaces(l)
  })
  return true
}

function putWalls(p: Project, b: Building, s: Site, out: Built) {
  let n = 0
  for (const [a, c] of s.floor.walls) if (addWall(p, b.id, s.l.id, a, c)) n++
  if (n) out.made.push(`${s.l.name}: ${plural(n, 'wall')} drawn inside`)
}

// ───────────────────────── Doors, windows and stairs ─────────────────────────

/** Rooms that others are got to through: a door is hung to open out of them. */
const WAYS = new Set(['hall', 'landing', 'corridor', 'stairs', 'porch'])
const DOOR = {
  door: { width: 0.76, height: 2.0 },
  double: { width: 1.5, height: 2.05 },
  opening: { width: 1.0, height: 2.1 },
  garage: { width: 2.134, height: 2.134 },
  patio: { width: 1.8, height: 2.1 },
}
const NIB = 0.1

const missing = (l: Level, name: string) => `there is no room called "${name}" on the ${l.name} (it has ${inWords(l.rooms.map((r) => r.name)) || 'none'})`

/** Where along these lengths of wall something of a width goes: nearest to where it was asked for, or at an end of the longest, clear of what is there. */
function along(l: Level, list: Stretch[], width: number, want?: Vec2): { f: Stretch['f']; s: number } | undefined {
  if (!list.length) return undefined
  if (want) {
    const near = list.map((x) => {
      const t = toFace(x.f, want).s
      const [lo, hi] = [x.s0 + width / 2, x.s1 - width / 2]
      const s = lo <= hi ? Math.max(lo, Math.min(hi, t)) : (x.s0 + x.s1) / 2
      return { f: x.f, s, d: dist(fromFace(x.f, s), want) }
    })
    return near.reduce((a, c) => (c.d < a.d - 1e-6 ? c : a))
  }
  const flights = l.stairs.map((s) => ({ s, lay: stairLayout(s, stairCount(s, l.height + 0.3)) }))
  let best: { f: Stretch['f']; s: number; cost: number } | undefined
  for (const x of list) {
    const [lo, hi] = [x.s0 + width / 2 + NIB, x.s1 - width / 2 - NIB]
    const shut = openingsIn(l, x.f)
    for (let s = Math.min(lo, (x.s0 + x.s1) / 2); s <= Math.max(hi, (x.s0 + x.s1) / 2) + 1e-6; s += 0.1) {
      const q = fromFace(x.f, s)
      const clash = shut.some((o) => Math.abs(o.s - s) < (o.o.width + width) / 2 + 0.05)
      const stairs = flights.some(({ lay }) => [0.35, -0.35].some((k) => pointInPoly(v(q.x + x.f.n.x * k, q.y + x.f.n.y * k), lay.outline)))
      const cost = (clash ? 100 : 0) + (stairs ? 50 : 0) + Math.min(s - x.s0, x.s1 - s) - Math.min(4, x.s1 - x.s0)
      if (!best || cost < best.cost - 1e-6) best = { f: x.f, s, cost }
    }
  }
  return best
}

function putDoor(p: Project, b: Building, l: Level, d: PlanDoor, out: Pick<Built, 'look'>) {
  const [ra, rb] = [roomNamed(l, d.a), d.b ? roomNamed(l, d.b) : undefined]
  const what = d.kind === 'opening' ? 'opening' : d.kind === 'garage' ? 'garage door' : 'door'
  const said = `The ${what} between ${d.a} and ${d.b ?? 'outside'}`
  if (!ra || (d.b && !rb)) return void out.look.push(`${said} was not put in: ${missing(l, ra ? d.b! : d.a)}.`)
  const areas = [ra, rb].filter((r) => r?.source === 'zone')
  if (areas.length) return void out.look.push(`${said} was not needed: ${areas[0]!.name} is an area with no walls round it.`)
  // a garage door is of some sort, and so are glazed doors out to a garden, whether or not anybody said which
  const { style = d.kind === 'garage' ? garageDoor(d.width) : d.kind === 'patio' ? patioDoor(d.width) : undefined, ...look } = d.look
  const size = d.look.style && d.kind !== 'double' ? { width: STYLE[d.look.style].w, height: STYLE[d.look.style].h } : DOOR[d.kind]
  let lengths = rb ? between(l, ra, rb) : outsideOf(l, ra)
  if (d.wall && !rb) {
    const there = lengths.filter((x) => sideOfRoom(x.f) === d.wall)
    if (!there.length) return void out.look.push(`${said} was not put in: the ${d.wall} wall of ${ra.name} is not an outside wall.`)
    lengths = there
  }
  if (!lengths.length) {
    const [x, y] = [bbox(ra.poly), rb && bbox(rb.poly)]
    const gap = y ? Math.max(0, Math.max(x.minX, y.minX) - Math.min(x.maxX, y.maxX), Math.max(x.minY, y.minY) - Math.min(x.maxY, y.maxY)) : 0
    return void out.look.push(rb ? `${said} was not put in: they have no wall between them (${ra.name} ${boxOf(ra)}, ${rb.name} ${boxOf(rb)}${gap > 0.01 ? `, ${m(gap)} m apart` : ''}).` : `${said} was not put in: ${ra.name} has no outside wall.`)
  }
  const small = [ra, rb].some((r) => r && (r.type === 'cupboard' || r.type === 'wc'))
  const width = d.width ?? (d.kind === 'door' && !style ? (rb ? (small ? 0.69 : size.width) : 0.9) : size.width)
  const to = along(l, lengths, width, d.at)!
  if (d.at) {
    const off = dist(fromFace(to.f, to.s), d.at)
    if (off > 0.75) out.look.push(`${said} was asked for at ${at(d.at)}, which is ${m(off)} m from the wall they share: it is at ${at(fromFace(to.f, to.s))}.`)
  }
  const q = fromFace(to.f, to.s)
  const angle = runOf(to.f)
  // a garage door can be had right up to the ceiling, where that is how high it was asked for
  const height = Math.min(d.height ?? size.height, l.height - (d.height && style && isGarageDoor({ kind: 'door', style }) ? 0 : 0.02))
  const fit = fitOpening(l, { x: q.x, y: q.y, angle, width, height, sill: 0 })
  if (fit.width < width - 0.01) out.look.push(`${said} is ${m(fit.width)} m wide: that is all the wall there is for it.`)
  const made = { width: fit.width, height, sill: 0, ...look }
  const door = addOpening(p, b.id, l.id, d.kind === 'opening' ? { kind: 'gap', ...fit, height, sill: 0 } : style ? ofStyle(l, { x: q.x, y: q.y, angle }, style, made) : { kind: 'door', ...fit, ...made })
  if (!door || door.kind === 'gap') return
  // hung to open into the room and not out into the hall, flat against the nearest corner
  const into = (d.into && roomNamed(l, d.into)) || (!rb ? ra : small && Math.abs(polyArea((ra.type === 'cupboard' || ra.type === 'wc' ? ra : rb).poly)) < 1.6 ? (ra.type === 'cupboard' || ra.type === 'wc' ? rb : ra) : WAYS.has(ra.type) || !WAYS.has(rb.type) ? rb : ra)
  const [u, w] = [v(Math.cos(door.angle), Math.sin(door.angle)), v(-Math.sin(door.angle), Math.cos(door.angle))]
  const opens = (k: number) => pointInPoly(v(door.x + w.x * k, door.y + w.y * k), into.poly)
  const moves = style ? STYLE[style].moves : 'swing'
  // one that goes up or slides opens to neither side, and one of a sort that is in an outside wall has been hung to open as those do
  if (!style || ((moves === 'swing' || moves === 'fold') && (rb || d.into))) {
    delete door.swing
    if (!opens(0.25) && opens(-0.25)) door.swing = 'other'
  }
  if (moves === 'swing' ? isPair(door) : !d.hinge) return
  const hung = d.hinge && ({ left: v(-1, 0), right: v(1, 0), top: v(0, -1), bottom: v(0, 1) } as Record<Side, Vec2>)[d.hinge]
  const corner = to.f.L / 2 - to.s
  // which end of the doorway is nearest to a corner: the one the wall starts from, or the one it ends at
  const toStart = v(-to.f.d.x, -to.f.d.y)
  const side = hung ?? (corner >= 0 ? toStart : to.f.d)
  if (side.x * u.x + side.y * u.y > 0) door.hinge = 'other'
}

const WET = new Set(['bathroom', 'ensuite', 'wc'])

function putWindow(p: Project, b: Building, l: Level, w: PlanWindow, out: Pick<Built, 'look'>) {
  const r = roomNamed(l, w.room)
  if (!r) return void out.look.push(`A window was not put in: ${missing(l, w.room)}.`)
  const lengths = outsideOf(l, r)
  const wall = w.wall ? lengths.filter((x) => sideOfRoom(x.f) === w.wall) : lengths
  const pos = w.at || w.along !== undefined ? onWall(r, { wall: w.wall, along: w.along, at: w.at }) : undefined
  if (!wall.length) return void out.look.push(`The window in ${r.name} was not put in: ${w.wall ? `its ${w.wall} wall is not an outside wall` : 'it has no outside wall'}${lengths.length && w.wall ? ` (outside walls: ${inWords([...new Set(lengths.map((x) => sideOfRoom(x.f)))])})` : ''}.`)
  const probe = pos ? fromFace(pos.f, pos.s) : fromFace(wall[0].f, (wall[0].s0 + wall[0].s1) / 2)
  const { style, ...look } = w.look
  const own = style && STYLE[style]
  const like = own ? { width: own.w, height: own.h, sill: own.sill } : sizeLike(p, l, { kind: 'window', x: probe.x, y: probe.y, angle: runOf((pos ?? wall[0]).f) })
  const wet = !own && WET.has(r.type)
  const width = w.width ?? (wet ? 0.6 : like.width)
  const long = wall.reduce((a, c) => (c.s1 - c.s0 > a.s1 - a.s0 ? c : a))
  // with nowhere said it goes in the middle of the longest outside wall, or the next clear place along
  const to = pos ? along(l, wall, width, probe)! : { f: long.f, s: (long.s0 + long.s1) / 2 }
  const q = fromFace(to.f, to.s)
  if (pos && dist(q, probe) > 0.75) out.look.push(`The window in ${r.name} was asked for at ${at(probe)}: the nearest outside wall it goes in is at ${at(q)}.`)
  const sill = w.sill ?? (w.height && w.height > 1.6 ? Math.max(0, 2.1 - w.height) : wet ? 1.1 : like.sill)
  const height = Math.max(0.2, Math.min(w.height ?? (wet ? 0.9 : like.height), l.height - sill - 0.05))
  const fit = fitOpening(l, { x: q.x, y: q.y, angle: runOf(to.f), width, height, sill })
  if (fit.width < width - 0.01) out.look.push(`The window in ${r.name} is ${m(fit.width)} m wide: that is all the wall there is for it.`)
  const made = { width: fit.width, height, sill, ...look }
  addOpening(p, b.id, l.id, style ? ofStyle(l, { x: q.x, y: q.y, angle: runOf(to.f) }, style, made) : { kind: 'window', ...fit, ...made })
}

const WAY: Record<Side, number> = { top: -Math.PI / 2, bottom: Math.PI / 2, left: Math.PI, right: 0 }

function putStairs(p: Project, b: Building, l: Level, s: PlanStairs, out: Built) {
  const r = s.room ? roomNamed(l, s.room) : s.at ? l.rooms.find((x) => pointInPoly(s.at!, x.poly)) : l.rooms.find((x) => x.type === 'hall' || x.type === 'stairs' || x.type === 'landing')
  if (!r) return void out.look.push(`The stairs on the ${l.name} were not put in: ${s.room ? missing(l, s.room) : 'say which room they are in'}.`)
  const n = Math.max(2, Math.round(s.steps ?? stairCount({ steps: undefined } as Stair, stairRise(b, l))))
  const width = s.width ?? 0.85
  const deep = usualGoing(p)
  const make = (x: number, y: number, angle: number, shape: NonNullable<PlanStairs['shape']>, going: number): Stair => ({ id: '', name: '', x, y, angle, width, going, turns: shapeTurns(shape, n), ...(s.steps ? { steps: n } : {}) })
  const inside = (st: Stair) => stairLayout(st, n).outline.every((q) => pointInPoly(q, r.poly) || r.poly.some((a, i) => near(q, a, r.poly[(i + 1) % r.poly.length]) < 0.13))
  if (s.at && s.towards) {
    const st = addStair(p, b.id, l.id, { x: s.at.x, y: s.at.y, angle: WAY[s.towards], width, going: deep, turns: shapeTurns(s.shape ?? 'straight', n), ...(s.steps ? { steps: n } : {}) })
    if (!st) return
    seatStair(l, st, n)
    // a steeper flight before one that goes through the wall at the end of it
    for (const going of [deep, deep - 0.01, deep - 0.02]) {
      st.going = going
      if (inside(st)) return
    }
    st.going = deep
    const bb = bbox(stairLayout(st, n).outline)
    out.look.push(`The stairs in ${r.name} do not fit inside it: ${n - 1} steps take up ${boxOf({ poly: rectPoly(v(bb.minX, bb.minY), v(bb.maxX, bb.maxY)) })}, and the room is ${boxOf(r)}. Move them, turn them, or give them another shape.`)
    return
  }
  // nobody has said just where: against a wall, straight if they will go, and clear of the doors
  const shapes = s.shape ? [s.shape] : (['straight', 'l-left', 'l-right', 'u-left', 'u-right'] as const)
  const ways = s.towards ? [s.towards] : (['top', 'bottom', 'left', 'right'] as const)
  const bb = bbox(r.poly)
  for (const shape of shapes)
    for (const going of [deep, deep - 0.02])
      for (const way of ways) {
        const d = v(Math.cos(WAY[way]), Math.sin(WAY[way]))
        const upright = Math.abs(d.y) > 0.5
        const [lo, hi] = upright ? [bb.minX, bb.maxX] : [bb.minY, bb.maxY]
        const [from, to] = upright ? [bb.minY, bb.maxY] : [bb.minX, bb.maxX]
        for (const side of [lo + width / 2 + 0.05, hi - width / 2 - 0.05])
          for (let k = 0.9; k >= -0.01; k -= 0.15) {
            const foot = d.x + d.y > 0 ? from + 0.05 + k : to - 0.05 - k
            const st = upright ? make(side, foot, WAY[way], shape, going) : make(foot, side, WAY[way], shape, going)
            if (!inside(st)) continue
            const { id: _, name: __, ...rest } = st
            addStair(p, b.id, l.id, rest)
            return
          }
      }
  out.look.push(`The stairs were not put in: no flight of ${n - 1} steps goes in ${r.name} ${boxOf(r)}. A straight one needs about ${m((n - 1) * deep)} m by ${m(width)} m, and one that turns back on itself about ${m(width * 2 + 0.1)} m by ${m(((n - 2) / 2) * deep + width)} m.`)
}
const near = (q: Vec2, a: Vec2, c: Vec2) => {
  const [dx, dy] = [c.x - a.x, c.y - a.y]
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / Math.max(1e-9, dx * dx + dy * dy)))
  return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t)
}

// ───────────────────────── The garden ─────────────────────────

function outside(p: Project, list: PlanGround[], out: Built, mine?: Settings['myThings']) {
  if (!list.length) return
  ensureGrounds(p)
  const lay = (g: PlanGround, on: { t: 'ground' | 'road'; id: ID }, name: string) => {
    const got = g.finish ? finishTo(p, on, g.finish, mine) : {}
    if (got.no) out.look.push(`${name}: ${got.no}.`)
    return `${name}${got.said ? ` ${got.said}` : ''}`
  }
  const names = list.map((g) => {
    if (g.kind === 'road' || g.kind === 'path' || g.kind === 'parking') {
      const r = addRoad(p, g.kind, g.pts)
      if (g.width) r.width = g.width
      if (g.name) r.name = g.name
      return lay(g, { t: 'road', id: r.id }, r.name)
    }
    const made = addGround(p, g.kind, g.pts, { ...(g.level !== undefined ? { level: g.level } : {}), ...(g.name ? { name: g.name } : {}) })
    return lay(g, { t: 'ground', id: made.id }, made.name)
  })
  out.made.push(`Outside: ${inWords(names)}`)
}

// ───────────────────────── Looking it over ─────────────────────────

/** What anybody would see was wrong with it on walking round: rooms one on top of another, gaps, and rooms with no way in. */
export function checkBuilding(b: Building, out: { look: string[] }) {
  const floors = [...b.levels].filter((l) => !l.attic).sort((x, y) => x.elevation - y.elevation)
  floors.forEach((l, k) => {
    const rooms = l.rooms.filter((r) => !r.open && r.source !== 'zone' && r.poly.length >= 3)
    if (!rooms.length) return
    for (let i = 0; i < rooms.length; i++)
      for (let j = i + 1; j < rooms.length; j++) {
        const [r, q] = [rooms[i], rooms[j]]
        const [x, y] = [bbox(r.poly), bbox(q.poly)]
        if (x.maxX <= y.minX + 0.01 || y.maxX <= x.minX + 0.01 || x.maxY <= y.minY + 0.01 || y.maxY <= x.minY + 0.01) continue
        const both = regionArea(overlap([[r.poly]], [[q.poly]]))
        // one that is wholly inside another is meant: a cupboard in the corner of a bedroom
        if (both > 0.05 && both < Math.min(Math.abs(polyArea(r.poly)), Math.abs(polyArea(q.poly))) * 0.98) out.look.push(`${r.name} ${boxOf(r)} and ${q.name} ${boxOf(q)} on the ${l.name} lie over each other by ${m(both)} m².`)
      }
    const whole = merge(rooms.map((r) => r.poly))
    for (const hole of whole.flatMap((reg) => reg.slice(1))) if (Math.abs(polyArea(hole)) > 0.15) out.look.push(`There is a gap of ${m(Math.abs(polyArea(hole)))} m² closed in between rooms on the ${l.name}, ${boxOf({ poly: hole })}, that is no room.`)
    if (whole.length > 1) out.look.push(`The ${l.name} is in ${whole.length} parts that do not touch.`)
    const lines = new Set(l.openings.filter((o) => o.kind !== 'window').flatMap((o) => rooms.filter((r) => r.poly.some((a, i) => near(v(o.x, o.y), a, r.poly[(i + 1) % r.poly.length]) < 0.15)).map((r) => r.id)))
    const up = k > 0 ? floors[k - 1].stairs.map((s) => stairLayout(s, stairCount(s, stairRise(b, floors[k - 1], s))).head) : []
    const shut = rooms.filter((r) => !lines.has(r.id) && !up.some((q) => pointInPoly(q, r.poly)) && ROOM_TYPE[r.type].id !== 'loft')
    if (shut.length) out.look.push(`There is no door to ${inWords(shut.map((r) => r.name))} on the ${l.name}.`)
    if (k > 0) {
      const below = merge(floors[k - 1].rooms.filter((r) => !r.open && r.source !== 'zone').map((r) => r.poly))
      const past = subtract(whole, below).filter((reg) => Math.abs(polyArea(reg[0])) > 0.5)
      if (below.length && past.length) out.look.push(`The ${l.name} goes past the ${floors[k - 1].name} below it by ${inWords(past.map((reg) => `${m(regionArea([reg]))} m² at ${boxOf({ poly: reg[0] })}`))}: right only if it is over an open space.`)
      if (below.length && !floors[k - 1].stairs.length) out.look.push(`There are no stairs from the ${floors[k - 1].name} up to the ${l.name}.`)
      for (const [i, s] of floors[k - 1].stairs.entries()) if (up[i] && !rooms.some((r) => pointInPoly(up[i], r.poly) || r.poly.some((a, n) => near(up[i], a, r.poly[(n + 1) % r.poly.length]) < 0.3))) out.look.push(`${s.name} from the ${floors[k - 1].name} come up at ${at(up[i])}, where there is no room on the ${l.name}.`)
    }
  })
}
