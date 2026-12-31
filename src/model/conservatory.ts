// Rooms of glass. A conservatory is put up against a wall of the house in one go: its low wall and its glass, the doors out of it and the
// roof over it. After that it is a room like any other, with walls that happen to be glass and a roof of its own, and all of it can be altered.

import { closestOnSeg, dist, dot, fromSite, levelAbove, levelWalls, norm, sub, toSite, v, type WallSeg } from '../geom/geom'
import { inRegions, levelFootprint, overlap, regionArea, type Region } from '../geom/regions'
import { clearRoof } from '../geom/oneroof'
import { reshapeRoom, takeHold } from './carry'
import type { ConservatoryPart } from './library'
import { fitOpening, keepOpenings } from './openings'
import { asStyle } from './openstyles'
import { addOpening, addRoom, getLevel, syncSpaces, uid, uniqueRoomName } from './ops'
import type { Building, DoorStyle, ID, Level, Opening, Project, Roof, Room, Vec2, Wall, WallMake } from './types'

export type Conservatory = Omit<ConservatoryPart, 'of'>
export type GlassStyle = Conservatory['style']

/** The four that are sold, as they are asked for. */
export const CONSERVATORIES: { id: GlassStyle; label: string; sub: string }[] = [
  { id: 'leanto', label: 'Lean-to', sub: 'One slope, down from the house' },
  { id: 'edwardian', label: 'Edwardian', sub: 'Square, with a slope to each side' },
  { id: 'gable', label: 'Gable', sub: 'The ridge runs out to a glass end' },
  { id: 'victorian', label: 'Victorian', sub: 'A bay at the front' },
]
export const DOORS_OUT: { id: Conservatory['doors']; label: string }[] = [
  { id: 'french', label: 'French doors' },
  { id: 'bifold', label: 'Bi-fold doors' },
  { id: 'sliding', label: 'Sliding doors' },
  { id: 'single', label: 'One door' },
  { id: 'none', label: 'No doors' },
]
export const GLASS_ROOFS: { id: Conservatory['roof']; label: string }[] = [
  { id: 'glass', label: 'Glass' },
  { id: 'poly', label: 'Polycarbonate' },
  { id: 'solid', label: 'Tiles' },
]
/** How high the wall is under the glass. */
export const LOW_WALLS: { value: number; label: string }[] = [
  { value: 0, label: 'Glass to the floor' },
  { value: 0.3, label: '300 mm low wall' },
  { value: 0.6, label: '600 mm low wall' },
  { value: 0.9, label: '900 mm low wall' },
]
export const USUAL: Conservatory = { style: 'edwardian', width: 4, depth: 3, dwarf: 0.6, top: 2.1, doors: 'french', roof: 'glass' }

const mm = (n: number) => Math.round(n * 1000) / 1000
const cm = (n: number) => Math.round(n * 100) / 100

/** The least that is worth building, and how near to a wall a tap is meant for it. */
const LEAST = { width: 1.2, depth: 0.8 }
const REACH = 3
/** A slope less than this lets the rain in. */
const FALL = Math.tan((5 * Math.PI) / 180)

/** Its outline, along the wall from one end and out from it: the side that is against the house comes first. The front of a small Victorian has three sides, and that of a bigger one five. */
export function outlineOf(style: GlassStyle, width: number, depth: number, wide = width >= 4.5): Vec2[] {
  if (style !== 'victorian') return [v(0, 0), v(width, 0), v(width, depth), v(0, depth)]
  const w = width
  const bay = Math.min(w * (wide ? 0.425 : 0.293), depth - 0.3)
  const from = depth - bay
  if (!wide) return [v(0, 0), v(w, 0), v(w, from), v(w * 0.707, depth), v(w * 0.293, depth), v(0, from)]
  const k = from + bay * 0.647
  return [v(0, 0), v(w, 0), v(w, from), v(w * 0.9, k), v(w * 0.675, depth), v(w * 0.325, depth), v(w * 0.1, k), v(0, from)]
}

/** The roof that goes with a style. */
export function roofOf(style: GlassStyle, cover: Conservatory['roof']): Roof {
  const kind = ({ leanto: 'mono', edwardian: 'hip', victorian: 'hip', gable: 'gable' } as const)[style]
  return { kind, pitch: kind === 'mono' ? 15 : 25, overhang: 0.06, facets: true, ...(cover === 'solid' ? {} : { cover: cover === 'poly' ? 'poly' : 'glass-clear' }) }
}

// ───────────────────────── Where it goes ─────────────────────────

/** A straight length of outside wall, and the way out from it. */
export interface Face {
  /** One end of it, the way along it from there, and the way out. */
  from: Vec2
  along: Vec2
  out: Vec2
  length: number
  /** How far along it the place that was asked for is. */
  at: number
}

const near = (q: Vec2, w: WallSeg) => closestOnSeg(q, w.a, w.b).d

/** The outside wall that is nearest to a place, all the way along it. Turned so that a shape set out along it and out from it goes the right way round. */
export function faceNear(l: Level, at: Vec2, reach = REACH): Face | undefined {
  const walls = levelWalls(l).filter((w) => w.out && !w.make)
  const first = walls.reduce<WallSeg | undefined>((m, w) => (near(at, w) <= reach && (!m || near(at, w) < near(at, m) - 1e-6) ? w : m), undefined)
  if (!first) return undefined
  const way = (w: WallSeg) => {
    const d = norm(sub(w.b, w.a))
    return w.out === 1 ? d : v(-d.x, -d.y)
  }
  const along = way(first)
  const out = v(-along.y, along.x)
  const s = (q: Vec2) => dot(sub(q, first.a), along)
  // it may be made up of several stretches, each beside another room
  const spans = walls
    .filter((w) => dot(way(w), along) > 0.9999 && [w.a, w.b].every((q) => Math.abs(dot(sub(q, first.a), out)) < 0.02))
    .map((w) => [Math.min(s(w.a), s(w.b)), Math.max(s(w.a), s(w.b))] as [number, number])
    .sort((p, q) => p[0] - q[0])
  let run: [number, number] | undefined
  const here = s(closestOnSeg(at, first.a, first.b).pt)
  for (const x of spans) {
    if (run && x[0] <= run[1] + 0.02) run[1] = Math.max(run[1], x[1])
    else if (run && here <= run[1] + 0.02) break
    else run = [...x]
  }
  if (!run) return undefined
  return { from: v(first.a.x + along.x * run[0], first.a.y + along.y * run[0]), along, out, length: run[1] - run[0], at: here - run[0] }
}

/** A place that is so far along a face and so far out from it. On a wall that lies square to the drawing it is a whole number of millimetres. */
export function onFace(f: Pick<Face, 'from' | 'along' | 'out'>, s: number, t: number): Vec2 {
  const fine = Math.min(Math.abs(f.along.x), Math.abs(f.along.y)) < 1e-6 ? 1e3 : 1e5
  return v(Math.round((f.from.x + f.along.x * s + f.out.x * t) * fine) / fine, Math.round((f.from.y + f.along.y * s + f.out.y * t) * fine) / fine)
}

/** The lowest storey of a building that stands on the ground. */
export const groundOf = (b: Building): Level | undefined => b.levels.filter((l) => !l.attic && l.elevation > -0.6).sort((x, y) => x.elevation - y.elevation)[0]
/** Where every building stands on the site, as it is on the ground. */
export const standingOn = (list: Building[]): Region[] =>
  list.flatMap((b) => {
    const l = b.grounds ? undefined : groundOf(b)
    return l ? levelFootprint(l).map((r) => r.map((ring) => ring.map((q) => toSite(b, q)))) : []
  })
/** The other buildings that something against a wall of this one could run into, as they lie on its own plan. */
export const besides = (p: Project, b: Building, l: Level): Region[] => (l.elevation > 1 ? [] : standingOn(p.buildings.filter((x) => x !== b)).map((r) => r.map((ring) => ring.map((q) => fromSite(b, q)))))

/** How far out from a stretch of a face there is before something is in the way: a wall, a roof on posts, or another building. A patio or a deck is only stood on. */
export function roomInFront(l: Level, f: Face, s0: number, s1: number, others: Region[] = []): number {
  let most = Infinity
  const strip = [[v(s0 + 0.02, 0.05), v(s1 - 0.02, 0.05), v(s1 - 0.02, 60), v(s0 + 0.02, 60)].map((q) => onFace(f, q.x, q.y))]
  for (const r of overlap([strip], [...l.rooms.filter((x) => x.open && x.roof).map((x) => [x.poly]), ...others])) for (const q of r[0]) most = Math.min(most, dot(sub(q, f.from), f.out))
  for (const w of levelWalls(l)) {
    const [p, q] = [w.a, w.b].map((x) => ({ s: dot(sub(x, f.from), f.along), t: dot(sub(x, f.from), f.out) }))
    const [lo, hi] = [Math.max(s0 + 0.02, Math.min(p.s, q.s)), Math.min(s1 - 0.02, Math.max(p.s, q.s))]
    if (hi < lo) continue
    for (const s of [lo, hi]) {
      const t = Math.abs(q.s - p.s) < 1e-6 ? Math.min(...[p.t, q.t].filter((x) => x > 0.05), Infinity) : p.t + ((q.t - p.t) * (s - p.s)) / (q.s - p.s)
      if (t > 0.05) most = Math.min(most, t)
    }
  }
  return most
}

/** Where something so wide starts along a face, so that neither of its sides comes down on a door or a window there: as near as can be to the middle of it being where it was asked for. */
export function startOn(l: Level, f: Face, width: number): number {
  const most = f.length - width
  const shut = l.openings.flatMap((o) => {
    const [s, t] = [dot(sub(o, f.from), f.along), dot(sub(o, f.from), f.out)]
    return Math.abs(t) < 0.15 && s > -o.width / 2 && s < f.length + o.width / 2 ? [[s - o.width / 2 - 0.08, s + o.width / 2 + 0.08]] : []
  })
  const want = Math.max(0, Math.min(most, f.at - width / 2))
  // all but at the end of the wall is at the end of it
  const near = want < 0.25 ? 0 : most - want < 0.25 ? most : Math.round(want * 20) / 20
  const clear = (s: number) => !shut.some(([a, b]) => [s, s + width].some((e) => e > a && e < b))
  for (let by = 0; by <= 2; by += 0.05) for (const s of [near + by, near - by]) if (s >= -1e-6 && s <= most + 1e-6 && clear(s)) return s
  return near
}

export interface Spot {
  face: Face
  start: number
  width: number
  depth: number
  poly: Vec2[]
}

/** Whether a ground floor has nothing on it yet, so that there is no wall for anything to go against. */
export const isBare = (l: Level): boolean => !l.rooms.length && !l.walls?.length && !l.attic && Math.abs(l.elevation) < 0.6
/** There a conservatory stands by itself, with its back up the drawing: the house can be drawn on to that afterwards. */
const byItself = (l: Level, at: Vec2, o: Pick<Conservatory, 'width' | 'depth'>): Face | undefined =>
  isBare(l) ? { from: v(Math.round((at.x - o.width / 2) * 10) / 10, Math.round((at.y - o.depth / 2) * 10) / 10), along: v(1, 0), out: v(0, 1), length: o.width, at: o.width / 2 } : undefined

/** Where a conservatory goes that is asked for at a place, cut down to the wall and the room that there is for it; or what to say instead. */
export function spotFor(l: Level, at: Vec2, o: Pick<Conservatory, 'style' | 'width' | 'depth'>, others?: Region[]): Spot | string {
  const face = faceNear(l, at) ?? byItself(l, at, o)
  if (!face) return 'Tap an outside wall of the building'
  if (face.length < LEAST.width) return 'That wall is too short for one'
  const width = Math.min(o.width, mm(face.length))
  const start = startOn(l, face, width)
  const depth = Math.min(o.depth, mm(roomInFront(l, face, start, start + width, others)))
  if (depth < LEAST.depth) return 'There is not the room for one there'
  return { face, start, width, depth, poly: outlineOf(o.style, width, depth).map((q) => onFace(face, start + q.x, q.y)) }
}

/** The storey it stands on: the one that was tapped, or the lowest that has the same wall under it above ground. */
export function footOf(b: Building, l: Level, at: Vec2): Level {
  const down = b.levels.filter((x) => !x.attic && x.elevation < l.elevation - 0.01 && x.elevation > -0.6 && !!faceNear(x, at, 0.5)).sort((p, q) => p.elevation - q.elevation)
  return down[0] ?? l
}

// ───────────────────────── Putting one up ─────────────────────────

const STYLE_OF: Record<Exclude<Conservatory['doors'], 'none'>, DoorStyle> = { french: 'french', bifold: 'bifold', sliding: 'sliding', single: 'glazed' }

/** How high the glass goes. Beside a house with nothing on top of that wall the roof has to start low enough to get in under the eaves with a slope to it. */
function topFor(b: Building, l: Level, behind: Vec2, depth: number, o: Pick<Conservatory, 'style' | 'top'>): number {
  const up = levelAbove(b, l)
  if (o.style !== 'leanto' || (up && inRegions(behind, levelFootprint(up)))) return o.top
  return Math.max(1.8, Math.min(o.top, cm(l.height - 0.055 - depth * FALL)))
}

/** Put a conservatory up against the outside wall nearest to a place. Everything in that wall stays: the old back door is the way into it. */
export function addConservatory(p: Project, where: { buildingId: ID; levelId: ID; at: Vec2 }, o: Conservatory, built?: ID): Room | string {
  const b = p.buildings.find((x) => x.id === where.buildingId)
  const l = getLevel(p, where.buildingId, where.levelId)
  if (!b || !l || b.grounds || l.attic) return 'Tap an outside wall of the building'
  const s = spotFor(l, where.at, o, besides(p, b, l))
  if (typeof s === 'string') return s
  const top = topFor(b, l, onFace(s.face, s.start + s.width / 2, -0.4), s.depth, o)
  const room = addRoom(p, b.id, l.id, s.poly, 'conservatory', uniqueRoomName(l, 'Conservatory'))!
  room.make = { glass: true, ...(o.dwarf > 0 ? { dwarf: o.dwarf } : {}), tall: top, ...(o.colour ? { colour: o.colour } : {}) }
  room.roof = roofOf(o.style, o.roof)
  if (built) room.built = built
  syncSpaces(l)
  if (o.doors !== 'none') doorOut(p, b, l, room, STYLE_OF[o.doors])
  return room
}

/** The side of a room that looks the way out from the house: the one that is the furthest from it, or the longest of those that are. Of those that will do, or else none but the one against the house. */
const frontOf = (poly: Vec2[], base: number, will: (side: number) => boolean = () => true): number => {
  const a = poly[base]
  const d = norm(sub(poly[(base + 1) % poly.length], a))
  const far = (i: number) => {
    const q = poly[(i + 1) % poly.length]
    return Math.abs((poly[i].x + q.x - 2 * a.x) * -d.y + (poly[i].y + q.y - 2 * a.y) * d.x) / 2
  }
  return poly.reduce((m, q, i) => (i !== base && will(i) && (m === base || far(i) > far(m) + 0.01 || (far(i) > far(m) - 0.01 && dist(q, poly[(i + 1) % poly.length]) > dist(poly[m], poly[(m + 1) % poly.length]))) ? i : m), base)
}

/** Doors out of it: in the middle of the front, or where there were some before. */
function doorOut(p: Project, b: Building, l: Level, r: Room, style: DoorStyle, before?: Opening) {
  const side = (i: number) => ({ a: r.poly[i], b: r.poly[(i + 1) % r.poly.length] }) as WallSeg
  const was = before ? r.poly.findIndex((_, i) => near(before, side(i)) < 0.06) : -1
  // with a garage or a wing of the house in front of it, it is out of one of the sides that they go, and not into that
  const glass = levelWalls(l).filter((w) => w.make)
  const [base, middle] = [baseOf(l, r), (i: number) => v((side(i).a.x + side(i).b.x) / 2, (side(i).a.y + side(i).b.y) / 2)]
  const front = was >= 0 ? was : frontOf(r.poly, base, (i) => glass.some((w) => near(middle(i), w) < 0.03))
  if (was < 0 && front === base) return
  const { a, b: c } = side(front)
  const of = asStyle(style, (r.make?.tall ?? l.height) - 0.03)
  const width = Math.max(0.6, Math.min(of.width, cm(dist(a, c) - 0.2)))
  // as many leaves as there is the width for
  if (width < of.width - 0.01) delete of.panels
  const at = { x: was >= 0 ? before!.x : (a.x + c.x) / 2, y: was >= 0 ? before!.y : (a.y + c.y) / 2, angle: Math.atan2(c.y - a.y, c.x - a.x), width, height: of.height, sill: 0 }
  addOpening(p, b.id, l.id, { kind: 'door', ...of, ...at, ...fitOpening(l, at), swing: 'other' })
}

// ───────────────────────── One that is there ─────────────────────────

/** Whether another storey stands on top of a room, so that it can have no roof. */
export function builtOver(b: Building, l: Level, r: Room): boolean {
  const up = levelAbove(b, l)
  return !!up && regionArea(overlap([[r.poly]], levelFootprint(up))) > 0.5
}

/** The side of a room that is against the house: the one with the most of its length along a wall with a room behind it. For one that stands by itself, the first. */
export function baseOf(l: Level, r: Room): number {
  const walls = levelWalls(l).filter((w) => w.shared === 2 && !w.make)
  const on = (i: number) => {
    const [a, c] = [r.poly[i], r.poly[(i + 1) % r.poly.length]]
    return dist(a, c) * [0.1, 0.3, 0.5, 0.7, 0.9].filter((k) => walls.some((w) => near(v(a.x + (c.x - a.x) * k, a.y + (c.y - a.y) * k), w) < 0.03)).length
  }
  return r.poly.reduce((m, _, i) => (on(i) > on(m) + 1e-6 ? i : m), 0)
}

/** Whether an opening is in a wall, and not in one that it only comes to the end of. */
const isIn = (o: Opening, w: Pick<WallSeg, 'a' | 'b'>) => near(o, w as WallSeg) < 0.06 && Math.abs(Math.cos(o.angle) * (w.b.y - w.a.y) - Math.sin(o.angle) * (w.b.x - w.a.x)) < 0.1 * dist(w.a, w.b)

/** The doors in the glass of a room, those at the front of it first. */
export function doorsIn(l: Level, r: Room): Opening[] {
  const round = r.poly.map((a, i) => ({ a, b: r.poly[(i + 1) % r.poly.length] }) as WallSeg)
  const front = round[frontOf(r.poly, baseOf(l, r))]
  const glass = levelWalls(l).filter((w) => w.make && round.some((e) => near(v((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2), e) < 0.02))
  return l.openings.filter((o) => o.kind === 'door' && glass.some((w) => isIn(o, w))).sort((p, q) => near(p, front) - near(q, front))
}
const sortOf = (o: Opening | undefined): Conservatory['doors'] => (!o ? 'none' : o.style === 'french' || o.style === 'bifold' || o.style === 'sliding' ? o.style : 'single')

/** Another sort of door in place of the one at the front of a room of glass, or none. One that is there keeps its number, and what is said about it. */
export function setDoors(p: Project, b: Building, l: Level, r: Room, to: Conservatory['doors']) {
  const was = doorsIn(l, r)[0]
  if (sortOf(was) === to) return
  if (was) l.openings = l.openings.filter((o) => o !== was)
  if (to === 'none') return
  doorOut(p, b, l, r, STYLE_OF[to], was)
  const now = l.openings[l.openings.length - 1]
  if (was) Object.assign(now, { id: was.id, ...(was.colour ? { colour: was.colour } : {}) })
}

/** What a room is as a conservatory: near enough to choose from, for one that has been pulled about since. */
export function conservatoryOf(l: Level, r: Room): Conservatory & { base: number } {
  const base = baseOf(l, r)
  const a = r.poly[base]
  const c = r.poly[(base + 1) % r.poly.length]
  const d = norm(sub(c, a))
  const [ss, ts] = [r.poly.map((q) => dot(sub(q, a), d)), r.poly.map((q) => Math.abs((q.x - a.x) * -d.y + (q.y - a.y) * d.x))]
  const kind = r.roof?.kind
  return {
    base,
    style: kind === 'mono' ? 'leanto' : kind === 'gable' ? 'gable' : r.poly.length > 4 ? 'victorian' : 'edwardian',
    width: mm(Math.max(...ss) - Math.min(...ss)),
    depth: mm(Math.max(...ts)),
    dwarf: r.make?.dwarf ?? 0,
    top: r.make?.tall ?? l.height,
    doors: sortOf(doorsIn(l, r)[0]),
    roof: !r.roof?.cover ? 'solid' : /^poly/.test(r.roof.cover) ? 'poly' : clearRoof(r.roof) ? 'glass' : 'solid',
    ...(r.make?.colour ? { colour: r.make.colour } : {}),
  }
}

/** How a conservatory is set out: from the corner it starts at, along the house and out from it. */
function settingOut(r: Room, base: number): Pick<Face, 'from' | 'along' | 'out'> {
  const at = (k: number) => r.poly[(base + k) % r.poly.length]
  const along = norm(sub(at(1), at(0)))
  const out = v(-along.y, along.x)
  return { from: at(0), along, out: dot(sub(at(2), at(0)), out) < 0 ? v(along.y, -along.x) : out }
}

/**
 * What a conservatory is made wider and deeper by, its front and its two ends, while it is still one of the four. None for a
 * room of glass that is a shape of its own: that has every side and corner to be moved by, as any other room has.
 */
export function endsOf(l: Level, r: Room): { base: number; sides: number[] } | undefined {
  const n = r.poly.length
  if (!r.make || r.source || n < 4 || n % 2) return undefined
  const { base, style, width, depth } = conservatoryOf(l, r)
  const face = settingOut(r, base)
  const plain = outlineOf(style, width, depth, n > 6)
  if (plain.length !== n || plain.some((q, k) => dist(onFace(face, q.x, q.y), r.poly[(base + k) % n]) > 0.02)) return undefined
  return { base, sides: [(base + n / 2) % n, (base + 1) % n, (base + n - 1) % n] }
}

/** The outline of one of those with its front moved by so much, or one of its ends. The other end stays where it is. */
export function pulled(l: Level, r: Room, side: number, by: Vec2): Vec2[] {
  const n = r.poly.length
  const { base, style, width, depth } = conservatoryOf(l, r)
  const face = settingOut(r, base)
  const k = (side - base + n) % n
  const [s, t] = [dot(by, face.along), dot(by, face.out)]
  const w = Math.max(LEAST.width, mm(width + (k === 1 ? s : k === n - 1 ? -s : 0)))
  const poly = outlineOf(style, w, Math.max(LEAST.depth, mm(depth + (k === n / 2 ? t : 0))), n > 6).map((q) => onFace(face, q.x + (k === n - 1 ? width - w : 0), q.y))
  return poly.map((_, i) => poly[(i - base + n) % n])
}

/** Give a conservatory another shape, or another size: out from the house, and to both sides of its middle or as far as the wall goes. */
export function reshape(p: Project, b: Building, l: Level, r: Room, to: Partial<Pick<Conservatory, 'style' | 'width' | 'depth'>>) {
  const was = conservatoryOf(l, r)
  const [a, c] = [r.poly[was.base], r.poly[(was.base + 1) % r.poly.length]]
  const face = settingOut(r, was.base)
  const { along } = face
  const [style, width, depth] = [to.style ?? was.style, Math.max(LEAST.width, to.width ?? was.width), Math.max(LEAST.depth, to.depth ?? was.depth)]
  // it stays on the wall that it is against: nothing of it goes past the end of that
  let start = (dist(a, c) - width) / 2
  if (Math.abs(width - was.width) > 1e-6) {
    const line = houseSpan(l, a, along)
    start = Math.max(line[0], Math.min(line[1] - width, start))
    if (width > line[1] - line[0] + 1e-6) start = Math.max(0, line[0])
  } else start = 0
  const poly = outlineOf(style, width, depth, style === was.style && r.poly.length > 4 ? r.poly.length > 6 : undefined).map((q) => onFace(face, start + q.x, q.y))
  const turned = [...poly.slice(poly.length - was.base), ...poly.slice(0, poly.length - was.base)]
  if (poly.length === r.poly.length && r.source !== 'walls') {
    const went = reshapeRoom(p, l, takeHold(p, b, l, r, turned.flatMap((_, i) => (i === was.base ? [] : [i]))), turned)
    syncSpaces(l, went)
    return
  }
  // a side more or a side fewer: what was so far round it from the house still is
  const old = r.poly.map((_, i) => r.poly[(was.base + 1 + i) % r.poly.length])
  const now = poly.map((_, i) => poly[(1 + i) % poly.length])
  const moved = l.openings.flatMap((o) => {
    const k = share(old, o)
    return k === undefined ? [] : [{ o, k }]
  })
  const fixed = [...p.points, ...p.boards].filter((x) => x.levelId === l.id && x.buildingId === b.id).flatMap((x) => {
    const k = share(old, x)
    return k === undefined || dot(v(Math.cos(x.angle), Math.sin(x.angle)), k.n) < 0.5 ? [] : [{ x, k }]
  })
  r.poly = poly
  for (const { o, k } of moved) {
    const q = sharedOut(now, k.s)
    const width = Math.min(o.width, cm(q.L - 0.1))
    Object.assign(o, { x: q.at.x, y: q.at.y, angle: Math.atan2(q.d.y, q.d.x) + (k.flip ? Math.PI : 0), width })
  }
  for (const { x, k } of fixed) {
    const q = sharedOut(now, k.s)
    Object.assign(x, { x: q.at.x, y: q.at.y, angle: Math.atan2(q.d.x, -q.d.y) })
  }
  syncSpaces(l)
}

/** Make it another of the four: the shape of it on the ground where that is not the same, and the roof that goes with it, covered as the last one was. */
export function restyle(p: Project, b: Building, l: Level, r: Room, style: GlassStyle) {
  const was = conservatoryOf(l, r)
  if (was.style === style) return
  if ((style === 'victorian') !== r.poly.length > 4) reshape(p, b, l, r, { style })
  const roof = roofOf(style, was.roof)
  if (r.roof) r.roof = { ...roof, ...(r.roof.cover ? { cover: r.roof.cover } : {}), ...(r.roof.clear ? { clear: true } : {}) }
  if (r.roof && r.make) r.make.tall = underEaves(b, l, r, was)
}
/** The height of the glass, less where it would leave no slope for the roof of a lean-to under the eaves. */
function underEaves(b: Building, l: Level, r: Room, of: Conservatory & { base: number }): number {
  const [a, c] = [r.poly[of.base], r.poly[(of.base + 1) % r.poly.length]]
  const d = norm(sub(c, a))
  const side = Math.sign((r.poly[(of.base + 2) % r.poly.length].x - a.x) * -d.y + (r.poly[(of.base + 2) % r.poly.length].y - a.y) * d.x) || 1
  return topFor(b, l, v((a.x + c.x) / 2 + d.y * side * 0.4, (a.y + c.y) / 2 - d.x * side * 0.4), of.depth, { ...of, style: r.roof?.kind === 'mono' ? 'leanto' : 'edwardian' })
}

/** What the roof is covered in: glass, sheets of polycarbonate, or tiles like those of the house. */
export function coverRoof(r: Room, cover: Conservatory['roof']) {
  if (!r.roof) return
  const next = roofOf('leanto', cover).cover
  if (next) r.roof.cover = next
  else delete r.roof.cover
  delete r.roof.clear
}

/** How far along the line of a wall there is house behind it, measured from a place on it. */
function houseSpan(l: Level, from: Vec2, along: Vec2): [number, number] {
  const spans = levelWalls(l)
    .filter((w) => !w.make && [w.a, w.b].every((q) => Math.abs((q.x - from.x) * -along.y + (q.y - from.y) * along.x) < 0.02))
    .map((w) => [w.a, w.b].map((q) => dot(sub(q, from), along)).sort((x, y) => x - y) as [number, number])
    .sort((x, y) => x[0] - y[0])
  let run: [number, number] | undefined
  for (const x of spans) {
    if (run && x[0] <= run[1] + 0.02) run[1] = Math.max(run[1], x[1])
    else if (run && run[1] > 0.02) break
    else run = [...x]
  }
  return run ?? [-Infinity, Infinity]
}

/** How far round the open sides of an outline a place on them is, out of 1; `flip`: it was drawn running the other way. Nothing, for what is not on them. */
function share(way: Vec2[], q: Vec2 & { angle: number }): { s: number; flip: boolean; n: Vec2 } | undefined {
  const all = way.slice(0, -1).map((a, i) => dist(a, way[i + 1]))
  const total = all.reduce((x, y) => x + y, 0)
  let before = 0
  for (let i = 0; i + 1 < way.length; i++) {
    const [a, c] = [way[i], way[i + 1]]
    const on = closestOnSeg(q, a, c)
    const d = norm(sub(c, a))
    if (on.d < 0.06) return { s: (before + on.t * all[i]) / total, flip: Math.cos(q.angle) * d.x + Math.sin(q.angle) * d.y < 0, n: v(-d.y, d.x) }
    before += all[i]
  }
  return undefined
}
function sharedOut(way: Vec2[], s: number): { at: Vec2; d: Vec2; L: number } {
  const all = way.slice(0, -1).map((a, i) => dist(a, way[i + 1]))
  let left = s * all.reduce((x, y) => x + y, 0)
  for (let i = 0; i < all.length; i++) {
    if (left > all[i] && i < all.length - 1) {
      left -= all[i]
      continue
    }
    const d = norm(sub(way[i + 1], way[i]))
    return { at: v(mm(way[i].x + d.x * left), mm(way[i].y + d.y * left)), d, L: all[i] }
  }
  return { at: way[0], d: v(1, 0), L: 1 }
}

// ───────────────────────── What its walls are made of ─────────────────────────

/** Say what the outside walls of a room are made of. Those that were drawn one by one each say so for themselves, and one that runs on past the room is cut there. */
export function setMake(l: Level, r: Room, make: WallMake | undefined) {
  if (r.source === 'walls') {
    const segs = levelWalls(l).filter((w) => w.out)
    const mine = segs.filter((w) => r.poly.some((a, i) => {
      const c = r.poly[(i + 1) % r.poly.length]
      return near(v((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2), { a, b: c } as WallSeg) < 0.02
    }))
    for (const seg of mine)
      for (const w of [...l.walls]) {
        const L = dist(w.a, w.b)
        const d = norm(sub(w.b, w.a))
        const on = [seg.a, seg.b].map((q) => ({ s: dot(sub(q, w.a), d), off: Math.abs((q.x - w.a.x) * -d.y + (q.y - w.a.y) * d.x) }))
        if (on.some((x) => x.off > 0.02)) continue
        const [s0, s1] = [Math.max(0, Math.min(on[0].s, on[1].s)), Math.min(L, Math.max(on[0].s, on[1].s))]
        if (s1 - s0 < 0.05) continue
        const at = (s: number) => v(mm(w.a.x + d.x * s), mm(w.a.y + d.y * s))
        const rest: [number, number][] = [[0, s0], [s1, L]]
        for (const [x, y] of rest) if (y - x > 0.05) l.walls.push({ ...w, id: uid(), a: x ? at(x) : { ...w.a }, b: y < L ? at(y) : { ...w.b } })
        if (s0 > 0.05) w.a = at(s0)
        if (L - s1 > 0.05) w.b = at(s1)
        if (make) w.make = { ...make }
        else delete w.make
      }
  }
  if (make) r.make = make
  else delete r.make
}

/** Say what one wall is made of that was drawn by itself. A window in it goes when it is glass: it is all window then. */
export function setWallMake(l: Level, w: Wall, make: WallMake | undefined) {
  if (!make) return void delete w.make
  w.make = make
  l.openings = l.openings.filter((o) => o.kind !== 'window' || closestOnSeg(o, w.a, w.b).d > 0.06)
}

/** Make a room that is there already one of glass, with a roof of glass if there is nothing on top of it. The windows that were in the walls go: it is all window now. */
export function makeGlass(b: Building, l: Level, r: Room, o: Pick<Conservatory, 'dwarf' | 'top' | 'roof' | 'colour'> = USUAL) {
  const under = builtOver(b, l, r)
  const make: WallMake = { glass: true, ...(o.dwarf > 0 ? { dwarf: o.dwarf } : {}), ...(under ? {} : { tall: Math.min(o.top, l.height) }), ...(o.colour ? { colour: o.colour } : {}) }
  keepOpenings(l, () => {
    setMake(l, r, make)
    if (!under) r.roof ??= roofOf(r.poly.length > 4 ? 'victorian' : 'edwardian', o.roof)
    syncSpaces(l)
  })
  const glass = levelWalls(l).filter((w) => w.make)
  const round = r.poly.map((a, i) => ({ a, b: r.poly[(i + 1) % r.poly.length] }) as WallSeg)
  const own = (q: Opening) => glass.some((w) => isIn(q, w)) && round.some((e) => isIn(q, e))
  const windows = l.openings.filter((q) => q.kind === 'window' && own(q))
  if (windows.length) r.had = { ...r.had, windows: [...(r.had?.windows ?? []), ...windows] }
  l.openings = l.openings.filter((q) => !windows.includes(q))
  for (const q of l.openings) if (own(q)) q.height = Math.max(0.3, Math.min(q.height, (make.tall ?? l.height) - q.sill - 0.03))
}

/** A room that has just been drawn as a conservatory, by whatever tool: as one is that is put up with a tap. It has doors out to the garden, since glass all round is no way in or out. */
export function glassRoom(p: Project, b: Building, l: Level, r: Room) {
  makeGlass(b, l, r)
  setDoors(p, b, l, r, USUAL.doors)
}

/** A room that has been there for a while made into one: with the doors out that it has, or some that are put in for it. */
export function turnToGlass(p: Project, b: Building, l: Level, r: Room, o?: Parameters<typeof makeGlass>[3]) {
  makeGlass(b, l, r, o)
  if (doorsIn(l, r).length) return
  const before = new Set(l.openings.map((x) => x.id))
  setDoors(p, b, l, r, USUAL.doors)
  const door = l.openings.find((x) => !before.has(x.id))
  if (door) r.had = { windows: [], ...r.had, door: { ...door } }
}

/** And back to a room of brick, under the roof that the rest of the house has. What was glass for a while is as it was before that, but for what has been altered since. */
export function makeSolid(l: Level, r: Room) {
  const { had } = r
  setMake(l, r, undefined)
  delete r.roof
  delete r.had
  syncSpaces(l)
  if (!had) return
  l.openings = l.openings.filter((o) => o.id !== had.door?.id || (['style', 'x', 'y', 'width', 'colour'] as const).some((k) => o[k] !== had.door![k]))
  const round = r.poly.map((a, i) => ({ a, b: r.poly[(i + 1) % r.poly.length] }))
  const walls = levelWalls(l).filter((w) => w.out && !w.make)
  for (const o of had.windows) {
    // a wall of brick may go on past the room as that of the next one, so it is the place of the window itself that is to be on a side of this
    const wall = round.some((e) => isIn(o, e)) && walls.find((w) => isIn(o, w))
    // the wall may have been moved, or have something else in it now
    if (wall && !l.openings.some((q) => q.id === o.id || (isIn(q, wall) && dist(q, o) < (q.width + o.width) / 2))) l.openings.push(o)
  }
}
