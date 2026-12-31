// Conservatories, and pieces of building out of the library, for the AI: each goes where it was said to, or where one of those goes as a rule,
// by the same code as the tools on the screen. What became of it is given back in words, with where it is, and so is what could not be done.

import { bbox, dist, dot, fromSite, roomAt, toSite, v } from '../geom/geom'
import { clearRoof } from '../geom/oneroof'
import { addConservatory, builtOver, conservatoryOf, coverRoof, endsOf, makeSolid, reshape, restyle, roofOf, setDoors, turnToGlass, USUAL } from '../model/conservatory'
import { fromFace, toFace } from '../model/faces'
import { isGarageDoor } from '../model/openstyles'
import { inWords, uniqueRoomName } from '../model/ops'
import { addPiece, type Piece } from '../model/pieces'
import { bring, leafOf, partsFor, refit, type Part } from '../model/putup'
import { findThings } from '../model/thingsearch'
import type { Building, DoorStyle, Level, Opening, Project, Room, RoomType, Vec2, WindowStyle } from '../model/types'
import type { GlassSaid } from './glass'
import type { PlanDoor, PlanFloor, PlanGlass, PlanPart, PlanSpot, PlanWindow, Side } from './plan'
import { nameKey, onWall, openingsIn, outsideOf, roomNamed, sideOfRoom, type Stretch } from './where'

type Out = { made: string[]; look: string[] }
/** How a door and a window are put in: see build.ts. */
export interface Fitters {
  door: (p: Project, b: Building, l: Level, d: PlanDoor, out: Out) => void
  window: (p: Project, b: Building, l: Level, w: PlanWindow, out: Out) => void
}

const m = (n: number) => (Math.round(n * 100) / 100).toString()
const boxAt = (pts: Vec2[]) => {
  const b = bbox(pts)
  return `[${m(b.minX)}, ${m(b.minY)}, ${m(b.maxX - b.minX)}, ${m(b.maxY - b.minY)}]`
}
/** What stops something, as it is said to somebody with a finger on the plan, put for one who has none. */
const why = (said: string) => (said.startsWith('Tap') ? 'there is no outside wall there' : said[0].toLowerCase() + said.slice(1))

// ───────────────────────── Where it goes ─────────────────────────

/** A length of outside wall, with the room that is behind it. */
type Length = Stretch & { r: Room }
interface Place {
  at: Vec2
  /** The way out from the wall there. */
  out: Vec2
  r: Room
  side: Side
}
/** What a front door opens into. */
const WAY_IN = new Set<RoomType>(['hall', 'porch', 'corridor', 'stairs'])
/** Doors that somebody has for the sake of the garden. */
const TO_GARDEN = new Set(['french', 'bifold', 'sliding', 'glazed'])

const housed = (l: Level) => l.rooms.filter((r) => !r.open && r.source !== 'zone' && !r.make)
const sidesOf = (l: Level, rooms: Room[]): Length[] => rooms.flatMap((r) => outsideOf(l, r).map((x) => ({ ...x, r })))
const within = (l: Level, list: Length[], is: (o: Opening) => boolean) => list.flatMap((x) => openingsIn(l, x.f).flatMap(({ o, s }) => (is(o) && s > x.s0 && s < x.s1 ? [{ o, s, x }] : [])))
const isDoor = (o: Opening) => o.kind === 'door' && !isGarageDoor(o)
const placeOn = (x: Length, s: number): Place => ({ at: fromFace(x.f, s), out: v(-x.f.n.x, -x.f.n.y), r: x.r, side: sideOfRoom(x.f) })
/** The wall with the front door in it. */
const frontOf = (l: Level): Length | undefined => within(l, sidesOf(l, housed(l).filter((r) => WAY_IN.has(r.type))), isDoor)[0]?.x

/** The outside walls that are meant: of the room that was named, or of the whole floor, along one side or all of them. In words, where there is none. */
function wallsFor(l: Level, s: PlanSpot): Length[] | string {
  const named = s.room ? roomNamed(l, s.room) : undefined
  if (s.room && !named && !s.at) return `there is no room called "${s.room}" on the ${l.name} (it has ${inWords(l.rooms.map((r) => r.name)) || 'none'})`
  const all = sidesOf(l, named ? [named] : housed(l))
  if (!all.length) return named ? `${named.name} has no outside wall` : `there is no building on the ${l.name} for it to go against`
  const on = s.wall && !s.at ? all.filter((x) => sideOfRoom(x.f) === s.wall) : all
  if (on.length) return on
  const has = inWords([...new Set(all.map((x) => sideOfRoom(x.f)))])
  return `the ${s.wall} wall of ${named ? named.name : `the ${l.name}`} is not an outside wall (its outside walls: ${has})`
}

/** The places along those walls that something could go, the likeliest first: where it was said and nowhere else, or over the door or the window that it is for, or in the middle of a long one, round the back of the house if it can be. */
function placesFor(l: Level, s: PlanSpot, list: Length[], want: 'garden' | 'front' | 'side' | 'window'): Place[] {
  const r = s.room && roomNamed(l, s.room)
  const far = r && s.along !== undefined ? onWall(r, { wall: s.wall, along: s.along }) : undefined
  const to = s.at ?? (far && fromFace(far.f, far.s))
  if (to) {
    const near = list.map((x) => {
      const t = Math.max(x.s0, Math.min(x.s1, toFace(x.f, to).s))
      return { x, t, d: dist(fromFace(x.f, t), to) }
    })
    const best = near.reduce((a, c) => (c.d < a.d - 1e-6 ? c : a))
    return [placeOn(best.x, best.t)]
  }
  const doors = within(l, list, isDoor)
  const [front, back] = [doors.filter((d) => WAY_IN.has(d.x.r.type)), doors.filter((d) => !WAY_IN.has(d.x.r.type))]
  const windows = want === 'window' ? within(l, list, (o) => o.kind === 'window').sort((a, c) => c.o.width - a.o.width) : []
  const isGlass = (d: { o: Opening }) => TO_GARDEN.has(d.o.style ?? '')
  const over = want === 'window' ? windows : want === 'front' ? [...front, ...back] : want === 'garden' ? [...back.filter(isGlass), ...back.filter((d) => !isGlass(d))] : []
  const way = frontOf(l)?.f.n
  const facing = (x: Length) => (way ? dot(x.f.n, way) : 0)
  const rank = (x: Length) => (want === 'garden' ? facing(x) < -0.9 : want === 'side' && Math.abs(facing(x)) < 0.1) ? 0 : facing(x) < 0.9 ? 1 : 2
  const long = [...list].sort((a, c) => rank(a) - rank(c) || (Math.abs(a.s1 - a.s0 - (c.s1 - c.s0)) < 1e-6 ? 0 : c.s1 - c.s0 - (a.s1 - a.s0)))
  return [...over.map((d) => placeOn(d.x, d.s)), ...long.map((x) => placeOn(x, (x.s0 + x.s1) / 2))]
}
/** The first of some places that something can be put up at, or why it cannot go in the likeliest of them. */
function firstOf<T>(places: Place[], put: (to: Place) => T | string): { to: Place; got: T | string } {
  const all: { to: Place; got: T | string }[] = []
  for (const to of places) {
    const got = put(to)
    if (typeof got !== 'string') return { to, got }
    all.push({ to, got })
  }
  return all[0]
}

// ───────────────────────── A conservatory ─────────────────────────

const STYLE = { leanto: 'lean-to', edwardian: 'edwardian', gable: 'gable', victorian: 'victorian' } as const
const COVER = { glass: 'glass', poly: 'polycarbonate', solid: 'tiles' } as const
const DOORS = { french: 'french doors', bifold: 'bi-fold doors', sliding: 'sliding doors', single: 'one door', none: 'no doors' } as const

/** What a room has that most have not, in words: walls of glass, and a roof of its own. Nothing, for the rest. */
export function madeOf(l: Level, r: Room): string {
  if (r.make && !r.open) {
    const c = conservatoryOf(l, r)
    return [
      `glass walls ${r.make.dwarf ? `on a low wall ${m(r.make.dwarf)} m high` : 'down to the floor'}`,
      ...(r.roof ? [`${STYLE[c.style]} roof of ${COVER[c.roof]}`] : []),
      ...(c.doors === 'none' ? [] : [DOORS[c.doors]]),
      ...(c.colour ? [`frames ${c.colour}`] : []),
    ].join(', ')
  }
  if (!r.roof) return ''
  const kind = r.roof.kind === 'mono' ? 'lean-to' : r.roof.kind
  return `${r.open ? 'on posts, under' : 'with'} a ${kind} roof of its own${r.roof.lantern ? ' that has a glass lantern in it' : clearRoof(r.roof) ? ' that is seen through' : ''}`
}

/** Make a room of glass, change the one that it is, or give it its brick walls back. What was done to it, and what could not be. */
export function glassTo(p: Project, b: Building, l: Level, r: Room, to: GlassSaid | false): { said: string[]; no?: string } {
  if (to === false) {
    if (!r.make) return { said: [], no: 'its walls are not glass' }
    makeSolid(l, r)
    return { said: ['its walls are solid again, under the roof that the rest of the building has'] }
  }
  if (b.grounds || l.attic || r.open || r.source === 'zone') return { said: [], no: 'only a room that has walls can be made of glass' }
  let no: string | undefined
  const over = builtOver(b, l, r)
  if (!r.make) {
    turnToGlass(p, b, l, r, { ...USUAL, ...to })
    if (!over && to.style && to.style !== 'victorian') r.roof = roofOf(to.style, to.roof ?? USUAL.roof)
  } else {
    if (to.dwarf) r.make.dwarf = to.dwarf
    else if (to.dwarf === 0) delete r.make.dwarf
    if (to.top) r.make.tall = Math.min(to.top, l.height + 3)
    if (to.colour) r.make.colour = to.colour
    if (to.roof && !over) coverRoof(r, to.roof)
  }
  const own = endsOf(l, r)
  if (to.width || to.depth) {
    if (own) reshape(p, b, l, r, { ...(to.width && { width: to.width }), ...(to.depth && { depth: to.depth }) })
    else no = 'it has a shape of its own: give it a box or corners for its size'
  }
  if (to.style && !over && r.roof) {
    // the shape on the ground goes with the style only while it is one of the four
    if (own || to.style !== 'victorian') restyle(p, b, l, r, to.style)
    else r.roof = roofOf('victorian', conservatoryOf(l, r).roof)
  }
  if (to.doors) setDoors(p, b, l, r, to.doors)
  if (over && (to.style || to.roof)) no = 'there is a floor on top of it, so it has no roof of its own'
  return { said: [madeOf(l, r)], ...(no && { no }) }
}

/** What comes back says whether anybody can get into it from the house, for when the last of the doors has been hung. */
function putGlass(p: Project, b: Building, l: Level, x: PlanGlass, out: Out, of?: Part): (() => string[]) | undefined {
  const { name, room: _room, wall: _wall, along: _along, at: _at, h: _h, outside: _outside, ...said } = x
  // one that is down among the rooms as well is that room, and not another beside it
  const there = (name && l.rooms.find((r) => nameKey(r.name) === nameKey(name))) || (!of && !name && l.rooms.find((r) => r.type === 'conservatory' && !r.make && !r.open && r.source !== 'zone')) || undefined
  if (there) {
    const got = glassTo(p, b, l, there, said)
    if (got.said.length) out.made.push(`${there.name} ${boxAt(there.poly)}: ${got.said.join(', ')}`)
    if (got.no) out.look.push(`${there.name}: ${got.no}.`)
    return undefined
  }
  const list = wallsFor(l, x)
  const not = (said: string) => void out.look.push(`The conservatory was not put up${said}.`)
  if (typeof list === 'string') return not(`: ${list}`)
  const o = { ...USUAL, ...(of?.spec.of === 'conservatory' && of.spec), ...said }
  const { to, got: r } = firstOf(placesFor(l, x, list, 'garden'), (q) => addConservatory(p, { buildingId: b.id, levelId: l.id, at: q.at }, o, of?.id))
  if (typeof r === 'string') return not(` against the ${to.side} wall of ${to.r.name}: ${why(r)}`)
  if (name) Object.assign(r, { name: uniqueRoomName(l, name, r.id), named: true })
  if (of) bring(p, of)
  const is = conservatoryOf(l, r)
  out.made.push(`${r.name} ${boxAt(r.poly)}, ${m(is.width)} m along the ${to.side} wall of ${to.r.name} and ${m(is.depth)} m out from it: ${madeOf(l, r)}`)
  if (is.width < o.width - 0.05 || is.depth < o.depth - 0.05) out.look.push(`${r.name} is ${m(is.width)} m by ${m(is.depth)} m, and not ${m(o.width)} m by ${m(o.depth)} m: that is all the room there is for it there.`)
  return () => (wayIn(l, r) ? [] : [`There is no door from the house into ${r.name} yet: put one in with doors, between: ["${to.r.name}", "${r.name}"].`])
}
/** Whether there is a way through to a room from the one that it is built against. */
const wayIn = (l: Level, r: Room) => within(l, sidesOf({ ...l, rooms: l.rooms.filter((x) => x !== r) }, housed(l)), (o) => o.kind !== 'window').some(({ o }) => r.poly.some((a, i) => nearLine(o, a, r.poly[(i + 1) % r.poly.length]) < 0.15))
const nearLine = (q: Vec2, a: Vec2, c: Vec2) => {
  const [dx, dy] = [c.x - a.x, c.y - a.y]
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / Math.max(1e-9, dx * dx + dy * dy)))
  return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t)
}

// ───────────────────────── Out of the library ─────────────────────────

/** The one that goes by a name: that very name, or the likeliest that has all of those words. Where there is none, the names of a few that come near. */
export function partNamed(all: Part[], said: string): Part | string[] {
  const key = nameKey(said)
  const hit = all.find((t) => t.id === said || nameKey(t.name) === key) ?? findThings(all, said)[0]
  if (hit) return hit
  // the last word is what it is, and those before it what is said of it
  for (const w of key.split(' ').reverse()) {
    const some = w.length > 2 ? findThings(all, w) : []
    if (some.length) return some.slice(0, 4).map((t) => t.name)
  }
  return []
}
/** What there is by some words, a line of names. */
export const partsFound = (p: Project | null, words: string, mine: unknown, most = 12): string[] => findThings(partsFor(p ?? undefined, mine), words).slice(0, most).map((t) => t.name)
const lost = (said: string, near: string[]) => `there is nothing ready-made called "${said}"${near.length ? ` (the nearest are ${inWords(near)})` : ''}: find { words } says what there is`

/** Make a door or a window into one out of the library. In words, why it could not be. */
export function partTo(p: Project, l: Level, o: Opening, said: string, mine: unknown): { name?: string; no?: string } {
  const t = partNamed(partsFor(p, mine), said)
  if (Array.isArray(t)) return { no: lost(said, t) }
  const leaf = leafOf(t)
  if (!leaf) return { no: `${t.name} is no door or window: it is put up with build, under parts` }
  refit(l, o, leaf)
  bring(p, t)
  return { name: t.name }
}

/** What sort of place a door is for, by what it is and where it is kept on the shelf: the front of a house, the garden, or between two rooms. */
const doorFor = (t: Part): 'front' | 'garden' | 'inside' => (/\b(inside|internal)\b/i.test(t.group) ? 'inside' : /\b(back|patio|garden)\b/i.test(`${t.group} ${t.name}`) ? 'garden' : 'front')

/** Put in with the code that puts in every other one, and then made into the one that was asked for. */
function fresh(l: Level, leaf: NonNullable<ReturnType<typeof leafOf>>, put: () => void): Opening | undefined {
  const n = l.openings.length
  put()
  const o = l.openings.length > n ? l.openings[l.openings.length - 1] : undefined
  if (o) refit(l, o, leaf)
  return o
}
const sized = (o: Opening) => `${m(o.width)} × ${m(o.height)}`
const placed = (o: Vec2) => `at [${m(o.x)}, ${m(o.y)}]`

/** The doors between the rooms of a floor: the one between two of them, those of one room, or every one there is, since they are all alike in most houses. */
function putInside(p: Project, b: Building, l: Level, x: PlanPart, t: Part, out: Out, put: Fitters) {
  const leaf = leafOf(t)!
  const not = (said: string) => void out.look.push(`${t.name} was not put in: ${said}.`)
  const named = x.between ?? (x.room ? [x.room] : [])
  const rooms = named.map((n) => roomNamed(l, n))
  if (rooms.includes(undefined)) return not(`there is no room called "${named[rooms.indexOf(undefined)]}" on the ${l.name} (it has ${inWords(l.rooms.map((r) => r.name)) || 'none'})`)
  const some = l.openings.filter((o) => {
    if (!isDoor(o) || (x.at && dist(o, x.at) > 0.8)) return false
    const two = [0.3, -0.3].map((k) => roomAt(l, v(o.x - Math.sin(o.angle) * k, o.y + Math.cos(o.angle) * k)))
    return two[0] && two[1] && two[0] !== two[1] && rooms.every((r) => two.includes(r)) && (rooms.length > 1 || !two.some((r) => r!.make || r!.open))
  })
  for (const o of some) {
    const { width, height } = o
    refit(l, o, leaf)
    // the one to a cupboard stays as narrow as it is, when they are all changed together
    if (some.length > 1 && (leaf.made.width ?? 0) < 1) Object.assign(o, { width, height })
  }
  const whose = rooms.length > 1 ? `between ${rooms[0]!.name} and ${rooms[1]!.name}` : rooms.length ? `of ${rooms[0]!.name}` : `on the ${l.name}`
  if (some.length) out.made.push(some.length > 1 ? `${some.length} inside doors ${whose} are now ${t.name}` : `The inside door ${whose} ${placed(some[0])} is now ${t.name}, ${sized(some[0])}`)
  else if (rooms.length < 2) return not(`there is no inside door ${whose} yet: say which two rooms it goes between`)
  else {
    const o = fresh(l, leaf, () => put.door(p, b, l, { a: rooms[0]!.name, b: rooms[1]!.name, kind: 'door', width: leaf.made.width, height: leaf.made.height, look: { style: leaf.style as DoorStyle }, ...(x.at && { at: x.at }) }, out))
    if (!o) return
    out.made.push(`${t.name} put in ${whose} ${placed(o)}, ${sized(o)}`)
  }
  bring(p, t)
}

function putLeaf(p: Project, b: Building, l: Level, x: PlanPart, t: Part, out: Out, put: Fitters) {
  const leaf = leafOf(t)!
  const garage = isGarageDoor({ kind: leaf.kind, style: leaf.style })
  const sort = garage ? 'garage' : leaf.kind === 'window' ? 'window' : doorFor(t)
  if (x.between || (sort === 'inside' && !x.wall)) return putInside(p, b, l, x, t, out, put)
  const not = (said: string) => void out.look.push(`${t.name} was not put in: ${said}.`)
  const said = !!x.at || x.along !== undefined
  // where nobody says, a garage door is for the garage, and a window could be for any room there is
  const home = x.room || said || sort !== 'garage' ? undefined : l.rooms.find((r) => r.type === 'garage' && outsideOf(l, r).length)?.name
  const spot = home ? { ...x, room: home } : x
  const list = wallsFor(l, spot)
  if (typeof list === 'string') return not(list)
  const all = within(l, list, (o) => o.kind === leaf.kind && isGarageDoor(o) === garage)
  if (!spot.room && !spot.wall && !said && (sort === 'window' || (garage && !all.length))) return not('say which room it goes in')
  const [to] = placesFor(l, spot, list, sort === 'garden' ? 'garden' : sort === 'window' ? 'window' : 'front')
  const there = sort === 'window' || garage ? all.filter(({ o }) => !said || dist(o, to.at) < Math.max(0.6, o.width / 2)) : all.filter(({ o }) => dist(o, to.at) < Math.max(0.6, o.width / 2)).slice(0, 1)
  for (const { o, x: on } of there) {
    refit(l, o, leaf)
    out.made.push(`The ${garage ? 'garage door' : leaf.kind} in the ${sideOfRoom(on.f)} wall of ${on.r.name} ${placed(o)} is now ${t.name}, ${sized(o)}`)
  }
  if (there.length) return bring(p, t)
  const { width, height, sill } = leaf.made
  const where = said ? { at: to.at } : spot.wall || !spot.room ? { wall: to.side } : {}
  const o = fresh(l, leaf, () =>
    leaf.kind === 'door' ? put.door(p, b, l, { a: to.r.name, kind: garage ? 'garage' : 'door', width, height, look: { style: leaf.style as DoorStyle }, ...where }, out) : put.window(p, b, l, { room: to.r.name, width, height, sill, look: { style: leaf.style as WindowStyle }, ...where }, out),
  )
  if (!o) return
  bring(p, t)
  out.made.push(`${t.name} put into an outside wall of ${to.r.name} ${placed(o)}, ${sized(o)}`)
}

/** Where something stands by itself that nobody has said a place for: a garage beside the house, level with the front of it, and anything else down the garden, in a row with what is there already. */
function standsAt(p: Project, b: Building, l: Level, x: PlanSpot, o: Piece): Vec2 | string {
  if (x.at) return x.at
  const size = bbox(o.rooms.flatMap((r) => r.poly))
  const [wide, deep] = [size.maxX - size.minX, size.maxY - size.minY]
  const drive = !!o.openings?.some(isGarageDoor)
  const gap = drive ? 1 : 4
  if (x.room || x.wall) {
    const list = wallsFor(l, x)
    if (typeof list === 'string') return list
    const [to] = placesFor(l, x, list, drive ? 'side' : 'garden')
    return v(to.at.x + to.out.x * (gap + deep / 2), to.at.y + to.out.y * (gap + deep / 2))
  }
  const pts = l.rooms.filter((r) => r.source !== 'zone').flatMap((r) => r.poly)
  // a building with nothing in it yet is to be this one, where it has been put
  if (!pts.length) return v(wide / 2, deep / 2)
  const n = frontOf(l)?.f.n ?? v(0, 1)
  const back = pts.map((q) => dot(q, n))
  const side = pts.map((q) => q.x * -n.y + q.y * n.x)
  const place = (u: number): Vec2 => {
    const t = drive ? Math.min(...back) + deep / 2 : Math.max(...back) + gap + deep / 2
    return v(n.x * t - n.y * u, n.y * t + n.x * u)
  }
  const [hx, hy] = [Math.abs(n.y) * (wide / 2) + Math.abs(n.x) * (deep / 2), Math.abs(n.x) * (wide / 2) + Math.abs(n.y) * (deep / 2)]
  const others = p.buildings.filter((q) => q !== b && !q.grounds && q.levels.some((y) => y.rooms.length)).map((q) => bbox(q.levels.flatMap((y) => y.rooms.flatMap((r) => r.poly.map((c) => fromSite(b, toSite(q, c)))))))
  const free = (c: Vec2) => others.every((k) => c.x - hx > k.maxX + 0.6 || c.x + hx < k.minX - 0.6 || c.y - hy > k.maxY + 0.6 || c.y + hy < k.minY - 0.6)
  const from = drive ? Math.max(...side) + gap + wide / 2 : (Math.min(...side) + Math.max(...side)) / 2
  for (let k = 0; k < 80; k++) {
    // a drive goes further along the road, and what is in a garden to one side or the other of the middle of it
    const c = place(from + (drive ? k : k % 2 ? (k + 1) / 2 : -k / 2))
    if (free(c)) return c
  }
  return place(from)
}

function putPiece(p: Project, b: Building, l: Level, x: PlanPart, t: Part, o: Piece, out: Out) {
  const list = o.against === 'open' ? [] : wallsFor(l, x)
  if (typeof list === 'string') return void out.look.push(`${t.name} was not put up: ${list}.`)
  const types = o.rooms.map((r) => r.type)
  const want = types.includes('porch') ? 'front' : o.openings?.some((q) => Math.abs(q.y) < 0.01) ? 'window' : types.includes('garage') || /car ?port/i.test(t.name) ? 'side' : 'garden'
  // a building that was given a name and nothing else is what this is
  const own = b.levels.every((q) => !q.rooms.length) && !/^(building|house)( \d+)?$/i.test(b.name) ? b.name : undefined
  const put = (at: Vec2) => addPiece(p, { buildingId: b.id, levelId: l.id, at, site: toSite(b, at) }, o, (o.against === 'open' && (x.name ?? own)) || t.name, t.id)
  const clear = list.length ? undefined : standsAt(p, b, l, x, o)
  if (typeof clear === 'string') return void out.look.push(`${t.name} was not put up: ${clear}.`)
  const { to, got: up } = clear ? { to: undefined, got: put(clear) } : firstOf(placesFor(l, x, list, want), (q) => put(q.at))
  if (typeof up === 'string') return void out.look.push(`${t.name} was not put up${to ? ` against the ${to.side} wall of ${to.r.name}` : ''}: ${why(up)}.`)
  bring(p, t)
  if (up.t === 'building') {
    const made = p.buildings.find((q) => q.id === up.id)!
    out.made.push(`${made.name}: a building of its own, ${boxAt(made.levels[0].rooms.flatMap((r) => r.poly.map((q) => toSite(made, q))))} on the site${made.rotation ? `, turned ${m(made.rotation)}°` : ''}`)
    return
  }
  const r = l.rooms.find((q) => q.id === up.id)!
  if (x.name) Object.assign(r, { name: uniqueRoomName(l, x.name, r.id), named: true })
  const does = madeOf(l, r)
  out.made.push(`${r.name} ${boxAt(r.poly)}, ${t.name.toLowerCase()} against the ${to!.side} wall of ${to!.r.name}${does ? `, ${does}` : ''}`)
}

/** The conservatories of a floor and its pieces out of the library, once its walls, its doors and its windows are there. What comes back is to be asked at the end which of them cannot be got into. */
export function readyMade(p: Project, b: Building, l: Level, f: Pick<PlanFloor, 'glass' | 'parts'>, out: Out, mine: unknown, put: Fitters): () => string[] {
  const ways = f.glass.map((x) => putGlass(p, b, l, x, out))
  const all = f.parts.length ? partsFor(p, mine) : []
  for (const x of f.parts) {
    const t = all.length ? partNamed(all, x.part) : undefined
    if (!t) out.look.push(`${x.part} was not put in: the library could not be fetched. Everything else is there.`)
    else if (Array.isArray(t)) out.look.push(`${x.part} was not put in: ${lost(x.part, t)}.`)
    else if (t.spec.of === 'conservatory') ways.push(putGlass(p, b, l, x, out, t))
    else if (t.spec.of === 'piece') putPiece(p, b, l, x, t, t.spec, out)
    else if (t.spec.of === 'wall') out.look.push(`${t.name} was not put in: a wall is drawn from one place to another, with inside_walls.`)
    else putLeaf(p, b, l, x, t, out, put)
  }
  return () => ways.flatMap((w) => w?.() ?? [])
}
