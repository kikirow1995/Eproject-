// Pure operations on a (draft) project. Used by the store inside immer
// producers and by the demo builder.

import { type Put, BELOW_GROUND, acrossOf, bbox, clearMiddle, closestOnSeg, detectFaces, dist, hasOwnWalls, insetPoly, interiorPoint, lerp, levelBelow, levelPoints, levelWalls, nearestWall, norm, pointInPoly, polyArea, roomBehind, roomForItem, roomsAt, round, stairLayout, stairSteps, storeyName, sub, toSite, v } from '../geom/geom'
import { carriedOn, meets, type Run } from '../geom/joins'
import { enclosedRooms, levelFootprint, merge, moved, overlap } from '../geom/regions'
import { nowIso, today, uid } from './basics'
import { facedLike } from './facings'
import { keepOpenings } from './inwall'
import { CABLE_TYPE } from '../elec/bs7671'
import { AREA_COLORS, CIRCUIT_COLORS, CIRCUIT_TEMPLATES, ROOM_TYPE, pointKind } from './catalog'
import { mergeSpec, usualCpc } from '../elec/cables'
import { graphOf, ringInfo } from '../elec/network'
import { autoSwitch, isLighting, isSwitch, noteCut, rewireLighting, roleFor, tidySwitching, tieDrawn, unCut } from './lighting'
import { uniqueName, wayRef } from './ways'
import type {
  Asset,
  AssetCategory,
  Board,
  Building,
  Cable, CableSpec,
  CableTypeId,
  Circuit,
  CircuitKind,
  ID,
  Level,
  NodeRef,
  Observation,
  Opening,
  Placed,
  Point,
  Project,
  Room,
  RoomType,
  Stair,
  Supply,
  Vec2,
  Wall,
} from './types'

export { nowIso, today, uid }
/** "1 room", "3 rooms". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
/** "a, b and c". */
export const inWords = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''))
/** More than one building on the job, not counting its garden: only then is the building said along with the room. */
export const severalBuildings = (p: Project) => p.buildings.filter((b) => !b.grounds).length > 1

/**
 * The supply a new job starts with. The figures are assumptions for the
 * calculations to run on, not findings: nothing is confirmed, and certificates
 * leave them out until they have been entered or confirmed.
 */
export function defaultSupply(): Supply {
  return {
    earthing: 'TN-C-S (PME)',
    phases: 1,
    u0: 230,
    frequency: 50,
    ze: 0.35,
    pfc: 1.6,
    fuseBs: 'BS 88-3',
    fuseType: 'gG',
    fuseRating: 100,
    tailsCsa: 25,
    earthCsa: 16,
    bondCsa: 10,
    bondWater: false,
    bondGas: false,
    bondOil: false,
    bondSteel: false,
    bondOther: '',
    electrodeType: '',
    dno: '',
    mpan: '',
    polarityConfirmed: false,
    said: [],
  }
}

export function newLevel(name: string, elevation: number, height = 2.4): Level {
  return { id: uid(), name, elevation, height, rooms: [], openings: [], walls: [], stairs: [] }
}

export function newBuilding(name: string, origin: Vec2 = v(0, 0)): Building {
  return { id: uid(), name, origin, rotation: 0, levels: [newLevel('Ground floor', 0)] }
}

export function newProject(name: string): Project {
  const t = nowIso()
  return {
    id: uid(),
    name,
    ref: '',
    client: { name: '', address: '', postcode: '', phone: '', email: '' },
    siteAddress: '',
    sitePostcode: '',
    occupier: '',
    premises: 'domestic',
    created: t,
    updated: t,
    supply: defaultSupply(),
    buildings: [newBuilding('Main building')],
    boards: [],
    circuits: [],
    points: [],
    cables: [],
    switching: [],
    assets: [],
    observations: [],
    certificates: [],
    slackPct: 10,
    notes: '',
  }
}

export function getLevel(p: Project, buildingId: ID, levelId: ID): Level | undefined {
  return p.buildings.find((b) => b.id === buildingId)?.levels.find((l) => l.id === levelId)
}

export function addBuilding(p: Project, name?: string): Building {
  // Place new buildings to the right of everything already on the site.
  let maxX = 0
  for (const b of p.buildings) for (const l of b.levels) for (const q of levelPoints(l, b)) maxX = Math.max(maxX, toSite(b, q).x)
  const real = p.buildings.filter((x) => !x.grounds).length
  const b = newBuilding(name ?? `Building ${real + 1}`, v(Math.ceil(maxX + 4), 0))
  // the grounds of a site stay last in the list
  const at = p.buildings.findIndex((x) => x.grounds)
  if (at < 0) p.buildings.push(b)
  else p.buildings.splice(at, 0, b)
  return b
}

/** The code a building's assets are numbered under: its own if it has been given one, else B01, B02… in order, but for those that another goes by already. */
export function buildingCode(p: Pick<Project, 'buildings'>, b: Building | undefined): string {
  if (!b) return 'GEN'
  if (b.code) return b.code
  if (b.grounds) return 'EXT'
  const code = (n: number) => `B${String(n).padStart(2, '0')}`
  const taken = new Set(p.buildings.flatMap((x) => (x.code ? [x.code.toUpperCase()] : [])))
  let n = 0
  for (const [i, x] of p.buildings.filter((q) => !q.grounds).entries()) {
    if (x.code) continue
    n = Math.max(n, i) + 1
    while (taken.has(code(n))) n++
    if (x.id === b.id) return code(n)
  }
  return code(1)
}

export function addLevel(p: Project, buildingId: ID, name?: string): Level | undefined {
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return undefined
  // a new storey goes on top of the others; an attic moves up to stay over it
  const own = b.levels.filter((l) => !l.attic)
  const top = own.reduce((m, l) => (l.elevation > m.elevation ? l : m), own[0])
  const elevation = top ? Math.round((top.elevation + top.height + 0.3) * 1000) / 1000 : 0
  const l = newLevel(name ?? storeyName(b, elevation), elevation, top?.height ?? 2.4)
  b.levels.push(l)
  return l
}

export function addRoom(p: Project, buildingId: ID, levelId: ID, poly: Vec2[], type: RoomType = 'other', name?: string): Room | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l) return undefined
  const base = ROOM_TYPE[type].label
  let n = name
  if (!n) {
    const same = l.rooms.filter((r) => r.type === type).length
    n = type === 'other' ? `Room ${l.rooms.length + 1}` : same ? `${base} ${same + 1}` : base
  }
  const room: Room = { id: uid(), name: n, type, poly, open: ROOM_TYPE[type].open }
  l.rooms.push(room)
  return room
}

/** Mark out part of a storey with no walls of its own, in a colour that no other area there has while there is one left. */
export function addArea(p: Project, buildingId: ID, levelId: ID, poly: Vec2[]): Room | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l) return undefined
  const areas = l.rooms.filter((r) => r.source === 'zone')
  const tint = AREA_COLORS.find((c) => !areas.some((r) => r.tint === c)) ?? AREA_COLORS[areas.length % AREA_COLORS.length]
  const room: Room = { id: uid(), name: uniqueRoomName(l, 'Area'), type: 'other', poly, source: 'zone', tint }
  l.rooms.push(room)
  return room
}

// ───────────────────────── Walls and the spaces they enclose ─────────────────────────

const sameWall = (w: { a: Vec2; b: Vec2 }, a: Vec2, b: Vec2) => (dist(w.a, a) < 0.012 && dist(w.b, b) < 0.012) || (dist(w.a, b) < 0.012 && dist(w.b, a) < 0.012)

export function addWall(p: Project, buildingId: ID, levelId: ID, a: Vec2, b: Vec2, thickness?: number): Wall | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l || dist(a, b) < 0.05) return undefined
  l.walls ??= []
  // drawing over a wall that is already there adds nothing
  if (l.walls.some((w) => sameWall(w, a, b))) return undefined
  const id = uid()
  l.walls.push({ id, a: { ...a }, b: { ...b }, thickness })
  joinUp(l, id)
  const w = l.walls[l.walls.length - 1]
  if (l.walls.some((x) => x.id !== id && sameWall(x, w.a, w.b))) {
    l.walls.pop()
    return undefined
  }
  syncSpaces(l)
  return w
}

/** The walls of a storey as lines: the ones drawn one by one first, in their order, and then the sides of its hand-drawn rooms. */
const runsOf = (l: Level): Run[] => [...(l.walls ?? []).map((w) => ({ a: { x: w.a.x, y: w.a.y }, b: { x: w.b.x, y: w.b.y }, drawn: true })), ...outlinesOf(l.rooms.filter(hasOwnWalls))]

/** Bring the ends of a wall to the walls they were heading for, and to this one any loose end of another that was heading for it. */
export function joinUp(l: Level, id: ID) {
  const runs = runsOf(l)
  const k = l.walls.findIndex((w) => w.id === id)
  if (k < 0) return
  const put = (i: number, end: 'a' | 'b', at: Vec2) => {
    runs[i][end] = at
    l.walls[i][end] = { ...at }
  }
  for (const i of [k, ...l.walls.keys()])
    for (const end of ['a', 'b'] as const) {
      const m = meets(runs, i, end)
      if (!m || (i !== k && m.on !== k)) continue
      put(i, end, m.at)
      if (m.and) put(m.on, m.and, m.at)
    }
}

/** How near the line of the storey below a wall has to be to be on it. */
const ON_LINE = 0.06
/**
 * Walls drawn up to where the outside wall of the storey below runs, on a storey that has no wall there: that is what
 * they were drawn up to, so the stretch between them is built as well, and what they close in is a space. `id` is the
 * wall that has just been drawn. Only straight along one side, or round one corner of it: further round than that it
 * could as well be the other side that was meant. Gives back what was built.
 */
export function carryUp(p: Project, buildingId: ID, levelId: ID, id: ID): Wall[] {
  const b = p.buildings.find((x) => x.id === buildingId)
  const l = b?.levels.find((x) => x.id === levelId)
  const below = b && l && !l.attic ? levelBelow(b, l) : undefined
  const k = l?.walls.findIndex((w) => w.id === id) ?? -1
  if (!l || !below || k < 0) return []
  const runs = runsOf(l)
  const touching = (r: Run, q: Run) => [r.a, r.b].some((e) => closestOnSeg(e, q.a, q.b).d < 0.012) || [q.a, q.b].some((e) => closestOnSeg(e, r.a, r.b).d < 0.012)
  /** Everything joined on to a wall, itself included; with the one just drawn left out of it, or not. */
  const joined = (from: number, without = -1) => {
    const seen = new Set([from])
    for (const i of seen) runs.forEach((r, j) => j !== without && !seen.has(j) && touching(runs[i], r) && seen.add(j))
    return seen
  }
  const all = joined(k)
  const here = levelWalls(l)
  const bare = (a: Vec2, c: Vec2) => {
    const n = Math.max(2, Math.ceil(dist(a, c) / 0.2))
    for (let i = 0; i < n; i++) {
      const q = lerp(a, c, (i + 0.5) / n)
      if (here.some((w) => closestOnSeg(q, w.a, w.b).d < ON_LINE)) return false
    }
    return true
  }
  let best: { path: Vec2[]; long: number } | undefined
  for (const ring of levelFootprint(below).flat()) {
    const n = ring.length
    // where what has been drawn comes to this line, and which side of it that is
    const ends = [...all].flatMap((i) => [runs[i].a, runs[i].b].flatMap((q) => ring.flatMap((a, side) => (closestOnSeg(q, a, ring[(side + 1) % n]).d < ON_LINE ? [{ q, side, i }] : []))))
    const outside = [...all].some((i) => runs[i].drawn && ring.some((a, side) => [0.25, 0.5, 0.75].every((t) => closestOnSeg(lerp(runs[i].a, runs[i].b, t), a, ring[(side + 1) % n]).d < ON_LINE)))
    for (const x of ends)
      for (const y of ends) {
        // each way of taking two of them once: along one side, or on round the corner at the end of it
        const round = y.side === (x.side + 1) % n && y.side !== x.side
        if (!(x.side === y.side && ends.indexOf(x) < ends.indexOf(y)) && !(round && !outside)) continue
        if (x.i !== k && y.i !== k && joined(x.i, k).has(y.i)) continue
        const path = round ? [x.q, ring[y.side], y.q] : [x.q, y.q]
        const long = path.reduce((s, q, i) => (i ? s + dist(path[i - 1], q) : 0), 0)
        if (long < 0.3 || (best && best.path.length <= path.length && best.long <= long) || path.some((q, i) => i > 0 && (dist(path[i - 1], q) < 0.05 || !bare(path[i - 1], q)))) continue
        best = { path, long }
      }
  }
  if (!best) return []
  const made: Wall[] = best.path.slice(1).map((q, i) => ({ id: uid(), a: { ...best.path[i] }, b: { ...q } }))
  l.walls.push(...made)
  syncSpaces(l)
  return made
}

export function findWall(p: Project, id: ID): { b: Building; l: Level; w: Wall } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const w of l.walls ?? []) if (w.id === id) return { b, l, w }
  return undefined
}

export function findStair(p: Project, id: ID): { b: Building; l: Level; s: Stair } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const s of l.stairs ?? []) if (s.id === id) return { b, l, s }
  return undefined
}

/** How deep the treads of new stairs are: what is usual in a home, and at work the least that is asked for there. */
export const usualGoing = (p: Pick<Project, 'premises'>) => (p.premises === 'domestic' ? 0.22 : 0.25)

export function addStair(p: Project, buildingId: ID, levelId: ID, o: Partial<Stair> & { x: number; y: number }): Stair | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l) return undefined
  l.stairs ??= []
  const n = l.stairs.length
  const s: Stair = { id: uid(), name: n ? `Stairs ${n + 1}` : 'Stairs', angle: -Math.PI / 2, width: 0.9, going: usualGoing(p), turns: [], ...o }
  l.stairs.push(s)
  return s
}

/**
 * Slide a staircase sideways so its bottom steps sit against a wall they run
 * alongside, rather than through it. A staircase that doubles back towards
 * that wall is moved clear of it by the width of the returning flight.
 */
export function seatStair(l: Level, s: Stair, n?: number) {
  const d = v(Math.cos(s.angle), Math.sin(s.angle))
  // only a wall running the same way as the steps, and close enough to be the one they are fixed to
  const alongside = levelWalls(l).filter((w) => {
    const wd = norm(sub(w.b, w.a))
    return Math.abs(wd.x * d.y - wd.y * d.x) < 0.12
  })
  const nw = nearestWall(alongside, v(s.x + d.x * 0.15, s.y + d.y * 0.15), s.width / 2 + 0.4)
  if (!nw || nw.d > s.width / 2 + nw.wall.thickness / 2 + 0.12) return
  const off = s.width / 2 + nw.wall.thickness / 2
  const at = v(nw.pt.x + nw.normal.x * off, nw.pt.y + nw.normal.y * off)
  // keep the bottom step where it is along the wall; only move across
  const across = (at.x - s.x) * -d.y + (at.y - s.y) * d.x
  s.x = Math.round((s.x - d.y * across) * 100) / 100
  s.y = Math.round((s.y + d.x * across) * 100) / 100
  if (!n || !s.turns.length) return
  let over = 0
  for (const q of stairLayout(s, n).outline) over = Math.min(over, (q.x - nw.pt.x) * nw.normal.x + (q.y - nw.pt.y) * nw.normal.y - nw.wall.thickness / 2)
  if (over < -0.01 && -over <= s.width + 0.05) {
    s.x = Math.round((s.x - nw.normal.x * over) * 100) / 100
    s.y = Math.round((s.y - nw.normal.y * over) * 100) / 100
  }
}

/** Turn a staircase a quarter turn on the spot: the middle of its footprint stays where it is. */
export function rotateStair(s: Stair, n: number, by = Math.PI / 2) {
  const mid = (x: Stair) => {
    const bb = bbox(stairLayout(x, n).outline)
    return v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2)
  }
  const before = mid(s)
  s.angle = Math.atan2(Math.sin(s.angle + by), Math.cos(s.angle + by))
  const after = mid(s)
  s.x = Math.round((s.x + before.x - after.x) * 100) / 100
  s.y = Math.round((s.y + before.y - after.y) * 100) / 100
}

/**
 * Bring a staircase saved by an earlier version (a centre point, a length and
 * 'straight' or 'dogleg') up to the current shape, keeping its footprint.
 */
export function upgradeStair(old: Record<string, unknown>, rise: number): Stair {
  const num = (k: string, fallback: number) => (typeof old[k] === 'number' && Number.isFinite(old[k]) ? (old[k] as number) : fallback)
  const angle = num('angle', -Math.PI / 2)
  const run = Math.max(0.6, num('run', 2.6))
  const width = Math.max(0.5, num('width', 0.9))
  const d = v(Math.cos(angle), Math.sin(angle))
  const r = v(-d.y, d.x)
  const cx = num('x', 0)
  const cy = num('y', 0)
  const n = stairSteps(rise)
  const base = { id: String(old.id ?? uid()), name: String(old.name ?? 'Stairs'), angle, notes: typeof old.notes === 'string' ? old.notes : undefined }
  if (old.kind === 'dogleg') {
    // two flights side by side: up the right-hand half, round a half landing, back down the left
    const fw = width / 2
    const treads = Math.max(2, n - 1)
    const up = Math.max(1, Math.ceil((treads - 1) / 2))
    const back = Math.max(0, treads - 1 - up)
    const going = Math.max(0.12, (run - fw) / Math.max(up, back, 1))
    return {
      ...base,
      x: Math.round((cx - (d.x * run) / 2 + (r.x * fw) / 2) * 1000) / 1000,
      y: Math.round((cy - (d.y * run) / 2 + (r.y * fw) / 2) * 1000) / 1000,
      width: fw,
      going,
      turns: [
        { after: up, dir: 'left', steps: 1 },
        { after: 0, dir: 'left', steps: 0 },
      ],
    }
  }
  return {
    ...base,
    x: Math.round((cx - (d.x * run) / 2) * 1000) / 1000,
    y: Math.round((cy - (d.y * run) / 2) * 1000) / 1000,
    width,
    going: Math.max(0.12, run / Math.max(1, n - 1)),
    turns: [],
  }
}

/** Add a level on top of the building with the same walls, rooms and windows as an existing one. */
export function addLevelLike(p: Project, buildingId: ID, levelId: ID): Level | undefined {
  const src = getLevel(p, buildingId, levelId)
  const nl = addLevel(p, buildingId)
  if (!src || !nl) return nl
  nl.height = src.height
  return wallsLike(src, nl)
}

/** Give a storey with nothing on it the walls and windows of another. What has a roof of its own there, as a conservatory has, stops at that; and over glass and a shop front the wall is a plain one. */
export function wallsLike(src: Level, nl: Level): Level {
  nl.walls = (src.walls ?? []).map(({ make: _, ...w }) => ({ ...w, id: uid(), a: { ...w.a }, b: { ...w.b } }))
  if (src.facings) nl.facings = src.facings.map((f) => ({ ...f, a: { ...f.a }, b: { ...f.b } }))
  // the same shapes, but left unlabelled: the rooms upstairs are rarely the rooms downstairs
  nl.rooms = src.rooms
    .filter((r) => !r.open && r.source !== 'zone' && !r.roof)
    .map((r, i) => ({ id: uid(), name: `Space ${i + 1}`, type: 'other' as const, poly: r.poly.map((q) => ({ ...q })), source: r.source }))
  const low = levelWalls(src).filter((w) => w.make)
  nl.openings = src.openings.filter((o) => o.kind === 'window' && o.style !== 'shopfront' && !low.some((w) => closestOnSeg(o, w.a, w.b).d < 0.06)).map((o) => ({ ...o, id: uid() }))
  syncSpaces(nl)
  return nl
}

/** Give a storey with nothing on it just the outside walls of another: one open space, to be divided up however it is wanted. */
export function outsideLike(src: Level, nl: Level): Level {
  const outer = levelWalls(src).filter((w) => w.out && !w.make)
  facedLike(src, nl)
  // rooms drawn a hand's breadth apart are the one building: their outline goes over the gap
  const over = 0.08
  const yards: Vec2[] = []
  for (const reg of moved(moved(merge(enclosedRooms(src).flatMap((r) => (r.roof ? [] : [r.poly]))), over), -over))
    for (const [k, ring] of reg.entries()) {
      const line = ring.map((q) => ({ x: round(q.x, 0.001), y: round(q.y, 0.001) }))
      if (line.length < 3 || Math.abs(polyArea(line)) < 0.6) continue
      if (k) yards.push(interiorPoint(line))
      for (const { a, b } of edgesOf(line)) {
        const mid = lerp(a, b, 0.5)
        // as thick as it was set to be there
        const thick = outer.find((w) => closestOnSeg(mid, w.a, w.b).d < 0.06)?.thickness
        nl.walls.push({ id: uid(), a: { ...a }, b: { ...b }, ...(thick && Math.abs(thick - 0.22) > 1e-6 && { thickness: thick }) })
      }
    }
  syncSpaces(nl)
  // a courtyard that the storey goes round is open to the sky up here as well
  for (const q of yards) {
    const [yard, own] = [nl, src].map((l) => roomsAt(l, q)[0])
    if (yard) Object.assign(yard, { type: 'outdoor', open: true, name: own?.open ? own.name : 'Courtyard' })
  }
  return nl
}

const nextSpaceName = (l: Level) => {
  const used = new Set(l.rooms.map((r) => r.name))
  let n = 1
  while (used.has(`Space ${n}`)) n++
  return `Space ${n}`
}

/** A name that no other room on the level is using: "Bedroom", then "Bedroom 2"… */
export function uniqueRoomName(l: Level, base: string, exceptId?: ID): string {
  const used = new Set(l.rooms.filter((r) => r.id !== exceptId).map((r) => r.name))
  if (!used.has(base)) return base
  let n = 2
  while (used.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

const plain = (poly: Vec2[]): Vec2[] => poly.map((q) => ({ x: q.x, y: q.y }))
const edgesOf = (poly: Vec2[]) => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] }))

const outlinesOf = (rooms: Room[]) => rooms.flatMap((r) => edgesOf(plain(r.poly)))

/** Every area closed in by the walls of a level: the ones drawn one by one, and those of its hand-drawn rooms. */
const facesOf = (l: Level): Vec2[][] => detectFaces(carriedOn(runsOf(l)))

/** Whether any two hand-drawn rooms lap over each other. */
const lapping = (rooms: Room[]): boolean => {
  const bb = rooms.map((r) => bbox(r.poly))
  return bb.some((x, i) => bb.some((y, j) => j > i && Math.min(x.maxX, y.maxX) - Math.max(x.minX, y.minX) > 0.02 && Math.min(x.maxY, y.maxY) - Math.max(x.minY, y.minY) > 0.02))
}
/** Hand-drawn rooms that lap over each other by less than this have been put a little out of place, and it is not somewhere between them. */
const SLIP = 0.4

interface Face {
  poly: Vec2[]
  area: number
  at: Vec2
  taken: boolean
}

/** The same shape in the same place, give or take corners that were drawn a touch apart. */
const sameOutline = (a: Vec2[], b: Vec2[]) => {
  const on = (q: Vec2, poly: Vec2[]) => edgesOf(poly).some((e) => closestOnSeg(q, e.a, e.b).d < 0.03)
  return a.every((q) => on(q, b)) && b.every((q) => on(q, a))
}

/**
 * Keep the spaces of a level in step with its walls. Every area the walls close
 * in is a space of its own that can be labelled; a hand-drawn room that walls now
 * divide is turned into walls plus the spaces either side, keeping its name.
 * `went`: where each space has gone with walls that have just been moved.
 */
export function syncSpaces(l: Level, went?: Map<ID, Vec2[]>) {
  l.walls ??= []
  const traced = l.rooms.filter((r) => r.source === 'walls')
  const solid = l.rooms.filter(hasOwnWalls)
  if (l.walls.length === 0 && traced.length === 0 && !lapping(solid)) return
  // a plain copy of every outline: reading them out of an edit in progress again and again is slow
  const shape = new Map(l.rooms.map((r) => [r.id, plain(r.poly)]))
  const faces = facesOf(l).map((poly): Face => ({ poly, area: Math.abs(polyArea(poly)), at: interiorPoint(poly), taken: false }))
  // one built right inside another is not part of it: a place that stands for the bigger of them has to be clear of the other
  const inside = faces.map((f) => faces.filter((g) => g !== f && g.area < f.area && pointInPoly(g.at, f.poly)))
  faces.forEach((f, i) => {
    if (inside[i].some((g) => pointInPoly(f.at, g.poly))) f.at = clearMiddle(f.poly, inside[i].map((g) => g.poly))
  })

  // only walls drawn across a hand-drawn room divide it: not another hand-drawn one in its corner, or lapping over it
  let bare: Vec2[] | undefined
  const cut: Room[] = []
  /** The hand-drawn room an area is part of: the smallest of them, where they lap over each other. */
  const partOf = (f: Face) => solid.filter((r) => pointInPoly(f.at, shape.get(r.id)!)).reduce<Room | undefined>((m, r) => (m && Math.abs(polyArea(shape.get(m.id)!)) <= Math.abs(polyArea(shape.get(r.id)!)) ? m : r), undefined)
  for (const r of solid) {
    const poly = shape.get(r.id)!
    const mine = faces.filter((f) => pointInPoly(f.at, poly))
    const own = mine.find((f) => sameOutline(f.poly, poly))
    if (own) {
      own.taken = true
      continue
    }
    bare ??= detectFaces(outlinesOf(solid)).map(interiorPoint)
    if (mine.length > bare.filter((q) => pointInPoly(q, poly)).length) {
      cut.push(r)
      continue
    }
    // another one laps over it, and divides it as any wall would. It is the biggest piece of what is left to it that it goes on being, and it can still be pulled about by its corners
    const left = mine.filter((f) => partOf(f) === r)
    const main = left.reduce<Face | undefined>((m, f) => (m && m.area >= f.area ? m : f), undefined)
    for (const f of left) if (f === main || acrossOf(f.poly) < SLIP) f.taken = true
  }
  const settled = new Set<ID>()
  for (const r of cut) {
    const poly = shape.get(r.id)!
    const mine = faces.filter((f) => !f.taken && pointInPoly(f.at, poly))
    if (!mine.length) continue
    // the sides of it that are glass go on being, and not the one that is the wall of the house
    const glass = r.make ? levelWalls(l).filter((w) => w.make) : []
    for (const e of edgesOf(poly)) {
      if (dist(e.a, e.b) < 0.05) continue
      if (l.walls.some((w) => (dist(w.a, e.a) < 0.012 && dist(w.b, e.b) < 0.012) || (dist(w.a, e.b) < 0.012 && dist(w.b, e.a) < 0.012))) continue
      const make = glass.find((w) => closestOnSeg(lerp(e.a, e.b, 0.5), w.a, w.b).d < 0.02)?.make
      l.walls.push({ id: uid(), a: { ...e.a }, b: { ...e.b }, ...(make && { make: { ...make } }) })
    }
    const common = new Map(mine.map((f) => [f, overlapArea(poly, f.poly)]))
    const heir = mine.reduce((m, f) => (common.get(f)! > common.get(m)! + 0.001 ? f : m))
    r.poly = heir.poly
    r.source = 'walls'
    r.named = true
    heir.taken = true
    settled.add(r.id)
  }

  // spaces already traced follow their walls
  const followers = l.rooms.filter((r) => (r.source === 'walls' || r.unwalled) && !settled.has(r.id))
  const free = faces.filter((f) => !f.taken)
  const goes = shareOut(
    followers.map((r) => ({ r, poly: went?.get(r.id) ?? shape.get(r.id)! })),
    free,
  )
  const gone = new Set<ID>()
  for (const r of followers) {
    const f = goes.get(r.id)
    if (f) {
      r.poly = f.poly
      r.source = 'walls'
      f.taken = true
      delete r.unwalled
    } else if (!r.named) gone.add(r.id)
    else {
      // still where it was. If its floor is now part of another space, it is a named part of that, and not a second room on top of it
      const poly = shape.get(r.id)!
      if (free.some((x) => overlapArea(poly, x.poly) > Math.abs(polyArea(poly)) / 2)) r.source = 'zone'
      r.unwalled = true
    }
  }
  if (gone.size) l.rooms = l.rooms.filter((r) => !gone.has(r.id))

  // anything newly closed in is a new space
  for (const f of faces) {
    if (f.taken) continue
    l.rooms.push({ id: uid(), name: nextSpaceName(l), type: 'other', poly: f.poly, source: 'walls' })
  }
}

export function syncLevelSpaces(p: Project, buildingId: ID, levelId: ID) {
  const l = getLevel(p, buildingId, levelId)
  if (l) syncSpaces(l)
}

const overlapArea = (a: Vec2[], b: Vec2[]): number => {
  const p = bbox(a)
  const q = bbox(b)
  if (p.maxX <= q.minX || q.maxX <= p.minX || p.maxY <= q.minY || q.maxY <= p.minY) return 0
  return overlap([[a]], [[b]]).reduce((n, reg) => n + reg.reduce((m, r, i) => m + (i ? -1 : 1) * Math.abs(polyArea(r)), 0), 0)
}

/**
 * Which of the areas that the walls close in each space has become, no area going to two.
 * Nearly always it is the one its middle is in. But a wall that has gone a long way in one
 * step leaves the middle of a space in the one next door, or in none, and an area built in the
 * middle of a space has the middle of both: then each goes to the area it is most like.
 */
function shareOut(spaces: { r: Room; poly: Vec2[] }[], faces: Face[]): Map<ID, Face> {
  const middle = spaces.map((s) => interiorPoint(s.poly))
  const over = spaces.map((_, i) => faces.filter((f) => pointInPoly(middle[i], f.poly)))
  if (spaces.every((s, i) => s.r.source === 'walls' && over[i].length === 1 && over.every((o, j) => j === i || o[0] !== over[i][0]))) return new Map(spaces.map((s, i) => [s.r.id, over[i][0]]))
  const pairs = spaces.flatMap(({ r, poly }, i) =>
    faces.flatMap((f) => {
      const common = overlapArea(poly, f.poly)
      const area = Math.abs(polyArea(poly))
      const like = common / (area + f.area - common)
      // one that has been open since before this has only become an area that is much the same as it was, or that is closed in round it
      return common > 0.01 && (!r.unwalled || like > 0.6 || (r.source === 'walls' && over[i].includes(f))) ? [{ r, f, like, most: common > area / 2 }] : []
    }),
  )
  pairs.sort((a, b) => b.like - a.like)
  const out = new Map<ID, Face>()
  const holder = new Map<Face, Room>()
  for (const x of pairs)
    if (!out.has(x.r.id) && !holder.has(x.f)) {
      out.set(x.r.id, x.f)
      holder.set(x.f, x.r)
    }
  // where two have become one, a name that was given counts for more than one that was not
  for (const x of pairs) {
    const had = holder.get(x.f)!
    if (!x.r.named || !x.most || out.has(x.r.id) || had.named) continue
    out.delete(had.id)
    out.set(x.r.id, x.f)
    holder.set(x.f, x.r)
  }
  return out
}

/** The smallest closed-in area around a plan position, whether or not it is a room yet. */
export function enclosureAt(l: Level, at: Vec2): Vec2[] | undefined {
  return facesOf(l).filter((f) => pointInPoly(at, f)).sort((a, b) => Math.abs(polyArea(a)) - Math.abs(polyArea(b)))[0]
}

export function removeWall(p: Project, id: ID) {
  const f = findWall(p, id)
  if (!f) return
  keepOpenings(f.l, () => {
    f.l.walls = f.l.walls.filter((w) => w.id !== id)
    syncSpaces(f.l)
  })
}

export function removeRoom(p: Project, id: ID) {
  const f = findRoom(p, id)
  if (!f) return
  keepOpenings(f.l, () => {
    f.l.rooms = f.l.rooms.filter((r) => r.id !== id)
    syncSpaces(f.l)
  })
}

export function addOpening(p: Project, buildingId: ID, levelId: ID, o: Omit<Opening, 'id'>): Opening | undefined {
  const l = getLevel(p, buildingId, levelId)
  if (!l) return undefined
  const op = { ...o, id: uid() }
  l.openings.push(op)
  return op
}

export function addBoard(p: Project, at: Placed, opts: Partial<Board> = {}): Board {
  const n = p.boards.length
  const b: Board = {
    id: uid(),
    name: n === 0 ? 'Consumer unit' : `DB${n + 1}`,
    kind: n === 0 ? 'consumer-unit' : 'distribution-board',
    // on as many phases as the supply it comes straight off
    phases: opts.fedBy && opts.fedBy !== 'origin' ? 1 : p.supply.phases,
    ways: 12,
    mainType: 'switch',
    mainRating: 100,
    mainBs: 'BS EN 60947-3',
    fedBy: 'origin',
    spd: true,
    spdType: 'T2',
    // made with its main device given, it is somebody's word; made bare, it is only what a new board starts with
    said: opts.mainRating !== undefined || opts.mainType !== undefined,
    make: '',
    notes: '',
    ...at,
    ...opts,
  }
  p.boards.push(b)
  phaseFeeder(p, b)
  return b
}

/** Say what a board is supplied from. Never from a circuit that it feeds itself. A three-phase board is fed on all three. */
export function feedBoard(p: Project, boardId: ID, fedBy: 'origin' | ID): boolean {
  const b = p.boards.find((x) => x.id === boardId)
  if (!b) return false
  if (fedBy !== 'origin') {
    // follow the supply back from that circuit: it must not come round to this board
    const seen = new Set<ID>()
    for (let by: string | undefined = fedBy; by && by !== 'origin'; ) {
      const c = p.circuits.find((x) => x.id === by)
      if (!c) break
      if (c.boardId === boardId || seen.has(c.boardId)) return false
      seen.add(c.boardId)
      by = p.boards.find((x) => x.id === c.boardId)?.fedBy
    }
  }
  b.fedBy = fedBy
  phaseFeeder(p, b)
  return true
}

const PHASES = ['L1', 'L2', 'L3'] as const

/** The circuit to a three-phase board is a three-phase one, where the board it starts from has three phases to give. */
function phaseFeeder(p: Project, b: Board) {
  const feeder = b.fedBy === 'origin' ? undefined : p.circuits.find((x) => x.id === b.fedBy)
  if (!feeder || b.phases !== 3 || feeder.phase === '3P' || p.boards.find((x) => x.id === feeder.boardId)?.phases !== 3) return
  feeder.phase = '3P'
  // it takes up a whole way: one that has something else on another phase of it will not do
  if (sameWay(p, feeder).length) feeder.way = nextSlot({ ...p, circuits: p.circuits.filter((x) => x.id !== feeder.id) }, feeder.boardId, '3P').way
}

/**
 * Change a board between single and three phase. Three single ways make one
 * three-phase way — 1, 2, 3, 4 become 1L1, 1L2, 1L3, 2L1 — and going back
 * undoes exactly that. Gives how many three-phase circuits had to go onto one phase.
 */
export function setBoardPhases(p: Project, boardId: ID, phases: 1 | 3): number {
  const b = p.boards.find((x) => x.id === boardId)
  if (!b || b.phases === phases) return 0
  b.phases = phases
  let cut = 0
  for (const c of p.circuits) {
    if (c.boardId !== boardId) continue
    if (phases === 1) {
      if (c.phase === '3P') cut++
      c.way = (c.way - 1) * 3 + (c.phase === '3P' ? 0 : PHASES.indexOf(c.phase)) + 1
      c.phase = 'L1'
    } else if (c.phase !== '3P') {
      c.phase = PHASES[(c.way - 1) % 3]
      c.way = Math.ceil(c.way / 3)
    }
  }
  phaseFeeder(p, b)
  if (phases === 3) for (const x of p.boards) phaseFeeder(p, x)
  else {
    // nothing three-phase is left on the circuit that feeds it: that goes back to one phase too
    const feeder = p.circuits.find((x) => x.id === b.fedBy)
    if (feeder?.phase === '3P' && !p.boards.some((x) => x.fedBy === feeder.id && x.phases === 3)) feeder.phase = 'L1'
  }
  return cut
}

/**
 * The next free place on a board. On a three-phase board each way has three, one
 * for each phase, filled in turn: 1L1, 1L2, 1L3, 2L1. `phase` asks for one phase
 * in particular, or for a way clear on all three.
 */
export function nextSlot(p: Project, boardId: ID, phase?: Circuit['phase']): { way: number; phase: Circuit['phase'] } {
  const three = p.boards.find((b) => b.id === boardId)?.phases === 3
  const used = new Set<string>()
  for (const c of p.circuits) {
    if (c.boardId !== boardId) continue
    for (const ph of three && c.phase !== '3P' ? [c.phase] : PHASES) used.add(`${c.way}${ph}`)
  }
  if (!three) phase = 'L1'
  const want = phase === '3P' ? undefined : phase ? [phase] : PHASES
  for (let way = 1; ; way++) {
    if (!want) {
      if (PHASES.every((ph) => !used.has(`${way}${ph}`))) return { way, phase: '3P' }
      continue
    }
    const free = want.find((ph) => !used.has(`${way}${ph}`))
    if (free) return { way, phase: free }
  }
}

/**
 * Put a circuit on another board: the next free way there, with whatever cables
 * ran to the old board now running to the new one. Gives back why not, if it cannot be.
 */
export function moveCircuit(p: Project, id: ID, boardId: ID): string {
  const c = p.circuits.find((x) => x.id === id)
  const to = p.boards.find((x) => x.id === boardId)
  if (!c || !to || c.boardId === boardId) return ''
  // up from there to where the supply comes in: this circuit cannot be on the way
  const seen = new Set<ID>()
  for (let b: Board | undefined = to; b && b.fedBy !== 'origin' && !seen.has(b.id); ) {
    seen.add(b.id)
    if (b.fedBy === id) return `${to.name} is supplied by ${c.name}, so it cannot start from there.`
    const by = p.circuits.find((x) => x.id === b!.fedBy)
    b = by && p.boards.find((x) => x.id === by.boardId)
  }
  const from = c.boardId
  Object.assign(c, nextSlot(p, boardId, c.phase === '3P' ? '3P' : undefined))
  c.boardId = boardId
  for (const k of p.cables) {
    if (k.circuitId !== id) continue
    for (const end of ['a', 'b'] as const)
      if (k[end].t === 'b' && k[end].id === from) {
        k[end] = { t: 'b', id: boardId }
        // the corners it was drawn with led to the other board
        k.via = []
        delete k.manual
        delete k.legs
      }
  }
  return ''
}

/** How many of a board's places are taken, of how many. On a three-phase board each way has one for each phase. */
export function waysUsed(p: Project, b: Board): { used: number; of: number } {
  const three = b.phases === 3
  const taken = new Set<string>()
  for (const c of p.circuits) if (c.boardId === b.id) for (const ph of !three ? ['L1'] : c.phase === '3P' ? PHASES : [c.phase]) taken.add(`${c.way}${ph}`)
  return { used: taken.size, of: b.ways * (three ? 3 : 1) }
}

/** The other circuits numbered on the same way of the same board. On a three-phase board each phase of a way is one of its own. */
export function sameWay(p: Project, c: Circuit): Circuit[] {
  const three = p.boards.find((b) => b.id === c.boardId)?.phases === 3
  return p.circuits.filter((x) => x.id !== c.id && x.boardId === c.boardId && x.way === c.way && (!three || x.phase === c.phase || x.phase === '3P' || c.phase === '3P'))
}

export function addCircuit(p: Project, boardId: ID, templateId: string, opts: Partial<Circuit> = {}): Circuit {
  const t = CIRCUIT_TEMPLATES.find((x) => x.id === templateId) ?? CIRCUIT_TEMPLATES[0]
  const slot = nextSlot(p, boardId, opts.phase)
  const usedColors = new Set(p.circuits.map((c) => c.color))
  const color = CIRCUIT_COLORS.find((c) => !usedColors.has(c)) ?? CIRCUIT_COLORS[p.circuits.length % CIRCUIT_COLORS.length]
  // what is on it, rather than how it goes round or what it is buried in
  const [what, more] = t.label.split(',')[0].split(' — ')
  const name = more && /^(ring|radial)/i.test(what) ? more.replace(/^./, (m) => m.toUpperCase()) : what.split(' / ')[0]
  const c: Circuit = {
    id: uid(),
    boardId,
    ...slot,
    name: uniqueName(p, name),
    kind: t.kind,
    color,
    ocpd: { ...t.ocpd },
    rcd: t.rcd,
    rcdType: 'A',
    rcdIdn: 30,
    afdd: false,
    cable: t.cable,
    csa: t.csa,
    cpc: t.cpc,
    method: t.method,
    ib: t.ib,
    ambient: 30,
    grouped: 1,
    insulationMm: 0,
    route: 'auto',
    test: {},
    notes: '',
    ...opts,
  }
  p.circuits.push(c)
  return c
}

/**
 * The same circuit again on the next place on its board, to be wired from
 * scratch: what belongs to the first one alone — its readings, notes, typed
 * length and the cables taken out of it — stays behind.
 */
export function duplicateCircuit(p: Project, id: ID): Circuit | undefined {
  const src = p.circuits.find((x) => x.id === id)
  if (!src) return undefined
  const { lengthOverride: _length, spurLength: _spur, cut: _cut, ...rest } = src
  const c: Circuit = {
    ...rest,
    ...nextSlot(p, src.boardId, src.phase === '3P' ? '3P' : undefined),
    id: uid(),
    name: uniqueName(p, src.name),
    notes: '',
    test: {},
    ocpd: { ...src.ocpd },
    color: CIRCUIT_COLORS[p.circuits.length % CIRCUIT_COLORS.length],
  }
  p.circuits.push(c)
  return c
}

/**
 * Change what sort of circuit it is. Lighting is laid out by what works what, so
 * a circuit that becomes one has its switches tied to the lights in their rooms
 * first; anything drawn by hand stays as it was drawn.
 */
export function setCircuitKind(p: Project, id: ID, kind: CircuitKind) {
  const c = p.circuits.find((x) => x.id === id)
  if (!c || c.kind === kind) return
  takeAway(p, legBack(p, c))
  c.kind = kind
  if (!isLighting(c)) return
  for (const pt of p.points) if (pt.circuitId === id && isSwitch(pt.kind)) autoSwitch(p, pt)
  rewireLighting(p, id)
}

export const sameNode = (a: NodeRef, b: NodeRef) => a.t === b.t && a.id === b.id

/** The node a newly placed point is chained from. */
export function chainTail(p: Project, circuitId: ID): NodeRef | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return undefined
  const back = legBack(p, c)
  const feeds = p.cables.filter((x) => x.circuitId === circuitId && x.role === 'feed' && x.id !== back?.id)
  if (feeds.length === 0) return { t: 'b', id: c.boardId }
  return feeds[feeds.length - 1].b
}

/** Nobody has drawn it, or said or measured anything of it. */
export const isAsLaid = (k: Cable): boolean => !k.drawn && !k.manual && k.route === 'auto' && !k.spec && !k.test && !k.lengthOverride && k.measured === undefined

/**
 * The second cable of a ring with one thing on it, from there back to the board, for as long as it is as the app laid it.
 * What is put on next by hand goes on from that thing, and a circuit that is no longer a ring has no need of it.
 */
function legBack(p: Project, c: Circuit): Cable | undefined {
  const feeds = p.cables.filter((k) => k.circuitId === c.id && k.role === 'feed')
  const back = feeds.find((k) => sameNode(k.b, { t: 'b', id: c.boardId }))
  if (c.kind !== 'ring' || feeds.length !== 2 || !back || !feeds.some((k) => sameNode(k.a, back.b) && sameNode(k.b, back.a))) return undefined
  return isAsLaid(back) ? back : undefined
}
function takeAway(p: Project, k: Cable | undefined) {
  if (k) p.cables = p.cables.filter((x) => x.id !== k.id)
}

/**
 * Join two things with a cable. The same two are not joined twice on one
 * circuit — except `twin`, for the one case where that is right: a ring with a
 * single socket on it, whose two legs both run between the socket and the board.
 */
export function connect(p: Project, circuitId: ID, a: NodeRef, b: NodeRef, role: Cable['role'] = 'feed', twin = false): Cable | undefined {
  if (sameNode(a, b)) return undefined
  // both ends have to be there
  const there = (n: NodeRef) => (n.t === 'b' ? p.boards : p.points).some((x) => x.id === n.id)
  if (!there(a) || !there(b)) return undefined
  const already = p.cables.filter((c) => c.circuitId === circuitId && ((sameNode(c.a, a) && sameNode(c.b, b)) || (sameNode(c.a, b) && sameNode(c.b, a)))).length
  if (already > (twin ? 1 : 0)) return undefined
  const cable: Cable = { id: uid(), circuitId, a, b, route: 'auto', via: [], role }
  p.cables.push(cable)
  return cable
}

/** Whether there is a way round from the board and back to it. */
export function isRingClosed(p: Project, circuitId: ID): boolean {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c) return false
  return !!ringInfo(graphOf(circuitId, c.boardId, p.cables.filter((x) => x.circuitId === circuitId), () => 1, []))
}

/** What is on a ring, in the order it is come to on the way round from the board and back. Empty if it does not come back. */
export function roundRing(p: Project, circuitId: ID): NodeRef[] {
  const c = p.circuits.find((x) => x.id === circuitId)
  const g = c && graphOf(circuitId, c.boardId, p.cables.filter((x) => x.circuitId === circuitId), () => 1, [])
  const info = g && ringInfo(g)
  if (!g || !info) return []
  const out: NodeRef[] = []
  const been = new Set<number>()
  for (let at = g.board; ; ) {
    const way = g.adj[at].find((e) => info.ringEdges.has(e) && !been.has(e))
    if (way === undefined) return out
    been.add(way)
    at = g.edges[way].a === at ? g.edges[way].b : g.edges[way].a
    if (at === g.board) return out
    out.push(g.refs[at])
  }
}

/** A radial that goes out from its board and has been brought back to it is a ring, and is worked out and tested as one from then on. Says whether it was changed. */
export function ringIfRound(p: Project, circuitId: ID | undefined): boolean {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || c.kind !== 'radial' || !isRingClosed(p, c.id)) return false
  setCircuitKind(p, c.id, 'ring')
  return true
}

const legsAtBoard = (p: Project, c: Circuit) => p.cables.filter((x) => x.circuitId === c.id && [x.a, x.b].some((n) => sameNode(n, { t: 'b', id: c.boardId }))).length

/**
 * The two loose ends of a ring that has both its legs at the board and a break
 * somewhere round it. Undefined for a ring that is whole, one that has never
 * been brought back to the board, and one broken in more places than one.
 */
export function ringGap(p: Project, circuitId: ID): { a: NodeRef; b: NodeRef } | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  if (!c || c.kind !== 'ring' || legsAtBoard(p, c) !== 2 || isRingClosed(p, circuitId)) return undefined
  const mine = p.cables.filter((x) => x.circuitId === circuitId)
  const board: NodeRef = { t: 'b', id: c.boardId }
  const key = (n: NodeRef) => `${n.t}:${n.id}`
  const legs = mine.filter((x) => sameNode(x.a, board) || sameNode(x.b, board))
  const seen = new Set([key(board)])
  const [a, b] = legs.map((leg) => {
    // out along this leg to the furthest thing on it: past a spur, the run goes on
    let end = sameNode(leg.a, board) ? leg.b : leg.a
    let far = 1
    seen.add(key(end))
    const queue = [{ n: end, hops: 1 }]
    while (queue.length) {
      const { n, hops } = queue.shift()!
      if (hops > far) {
        far = hops
        end = n
      }
      for (const k of mine) {
        const on = sameNode(k.a, n) ? k.b : sameNode(k.b, n) ? k.a : undefined
        if (!on || seen.has(key(on))) continue
        seen.add(key(on))
        queue.push({ n: on, hops: hops + 1 })
      }
    }
    return end
  })
  // something neither leg gets to: there is more than one break
  if (mine.some((k) => !seen.has(key(k.a)))) return undefined
  return a.t === 'p' && b.t === 'p' && !sameNode(a, b) ? { a, b } : undefined
}

/** Join the two loose ends of a ring that is broken part-way round. */
export function joinRingGap(p: Project, circuitId: ID): Cable | undefined {
  const gap = ringGap(p, circuitId)
  return gap && connect(p, circuitId, gap.a, gap.b, 'feed')
}

/**
 * The far end of a ring that has not yet been brought back to its board: the
 * socket the second leg has to leave from. Undefined for a ring that is closed,
 * one with nothing on it, or a circuit that is not a ring.
 */
export function ringTail(p: Project, circuitId: ID): NodeRef | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  // with both legs at the board already, what is missing is somewhere round it
  if (!c || c.kind !== 'ring' || isRingClosed(p, circuitId) || legsAtBoard(p, c) > 1) return undefined
  const feeds = p.cables.filter((x) => x.circuitId === circuitId && x.role === 'feed')
  if (!feeds.length) return undefined
  const key = (n: NodeRef) => `${n.t}:${n.id}`
  const next = new Map<string, NodeRef[]>()
  for (const f of feeds) {
    next.set(key(f.a), [...(next.get(key(f.a)) ?? []), f.b])
    next.set(key(f.b), [...(next.get(key(f.b)) ?? []), f.a])
  }
  const ends = (n: NodeRef) => n.t === 'p' && (next.get(key(n))?.length ?? 0) === 1
  // normally the last socket wired
  const last = chainTail(p, circuitId)
  if (last && ends(last)) return last
  // otherwise the dead end furthest round from the board
  const board: NodeRef = { t: 'b', id: c.boardId }
  const hops = new Map<string, number>([[key(board), 0]])
  const queue: NodeRef[] = [board]
  let best: NodeRef | undefined
  while (queue.length) {
    const n = queue.shift()!
    for (const m of next.get(key(n)) ?? []) {
      if (hops.has(key(m))) continue
      hops.set(key(m), hops.get(key(n))! + 1)
      queue.push(m)
      if (ends(m) && (!best || hops.get(key(m))! >= hops.get(key(best))!)) best = m
    }
  }
  return best
}

/** Bring a ring back to its board from its last socket, or from `from` where that is given. */
export function closeRing(p: Project, circuitId: ID, from?: NodeRef): Cable | undefined {
  const c = p.circuits.find((x) => x.id === circuitId)
  const tail = from ?? ringTail(p, circuitId) ?? chainTail(p, circuitId)
  if (!c || !tail || tail.t === 'b') return undefined
  return connect(p, circuitId, tail, { t: 'b', id: c.boardId }, 'feed', c.kind === 'ring')
}

export function addPoint(
  p: Project,
  kind: string,
  at: Placed,
  circuitId?: ID,
  from?: NodeRef,
  opts: Partial<Point> = {},
): Point {
  const k = pointKind(kind)
  const pt: Point = { id: uid(), kind, label: '', circuitId, notes: '', test: {}, ...at, ...opts }
  p.points.push(pt)
  if (!circuitId) return pt
  const circuit = p.circuits.find((c) => c.id === circuitId)
  if (!circuit) return pt
  const me: NodeRef = { t: 'p', id: pt.id }
  if (isLighting(circuit)) {
    // lighting is laid out to suit what switches what; a supply run asked for by hand is kept where it can be
    const live = p.points.find((x) => x.id === pt.id) ?? pt
    autoSwitch(p, live)
    if (from) drawCable(p, circuitId, from, me)
    else rewireLighting(p, circuitId)
    return pt
  }
  takeAway(p, legBack(p, circuit))
  if (from) {
    connect(p, circuitId, from, me, k.control ? 'switch' : 'feed')
    return pt
  }
  const tail = chainTail(p, circuitId)
  if (tail) connect(p, circuitId, tail, me, 'feed')
  return pt
}

/**
 * A cable drawn by hand between two things. It stays as it was drawn; on a
 * lighting circuit the rest is laid out round it, and the switching follows
 * from what has been joined to what. `note` says what came of it.
 */
export function drawCable(p: Project, circuitId: ID, a: NodeRef, b: NodeRef, opts: { spec?: CableSpec; twin?: boolean } = {}): { cable: Cable | undefined; note?: string } {
  const circuit = p.circuits.find((x) => x.id === circuitId)
  if (!circuit) return { cable: undefined }
  const job = roleFor(p, circuitId, a, b)
  const back = legBack(p, circuit)
  const made = connect(p, circuitId, a, b, job.role, opts.twin)
  if (!made) return { cable: undefined }
  takeAway(p, back)
  made.drawn = true
  if (job.group) made.group = job.group
  const spec = opts.spec && mergeSpec(circuit, undefined, opts.spec)
  if (spec) made.spec = spec
  unCut(p, made)
  const note = tieDrawn(p, circuitId, a, b)
  if (isLighting(circuit)) rewireLighting(p, circuitId)
  else if (note) tidySwitching(p)
  const round = ringIfRound(p, circuitId) ? `${circuit.name} comes back to the board now, so it is a ring final.` : undefined
  return { cable: p.cables.find((k) => k.id === made.id), note: [note, round].filter(Boolean).join(' · ') || undefined }
}

/** Keep a cable that was put in automatically just as it is from now on: it has been changed by hand. */
export function keepCable(k: Cable) {
  k.drawn = true
}

export function removeCable(p: Project, id: ID) {
  const k = p.cables.find((c) => c.id === id)
  if (!k) return
  noteCut(p, k)
  p.cables = p.cables.filter((c) => c.id !== id)
}

/**
 * Take every cable off a point. With `heal`, whatever was wired on through it is
 * joined up again: a ring stays a ring, and anything branching off goes to the
 * neighbour that still has the supply. A leg that had a size or a way of being
 * run of its own keeps it.
 */
export function takeOut(p: Project, me: NodeRef, heal: boolean) {
  const mine = p.cables.filter((c) => sameNode(c.a, me) || sameNode(c.b, me))
  p.cables = p.cables.filter((c) => !mine.includes(c))
  if (!heal) return
  const key = (n: NodeRef) => `${n.t}:${n.id}`
  for (const cid of new Set(mine.map((k) => k.circuitId))) {
    const c = p.circuits.find((x) => x.id === cid)
    // the things it was joined to, once each
    const ends = new Map<string, { n: NodeRef; k: Cable }>()
    for (const k of mine) if (k.circuitId === cid && k.role === 'feed') ends.set(key(sameNode(k.a, me) ? k.b : k.a), { n: sameNode(k.a, me) ? k.b : k.a, k })
    if (!c || ends.size < 2) continue
    // which of them the board still reaches without it
    const fed = new Set([key({ t: 'b', id: c.boardId })])
    const left = p.cables.filter((k) => k.circuitId === cid)
    for (let n = -1; n !== fed.size; ) {
      n = fed.size
      for (const k of left) {
        if (fed.has(key(k.a))) fed.add(key(k.b))
        else if (fed.has(key(k.b))) fed.add(key(k.a))
      }
    }
    const join = (a: { n: NodeRef; k: Cable }, b: { n: NodeRef; k: Cable }) => {
      const made = connect(p, cid, a.n, b.n, 'feed', c.kind === 'ring' && (a.n.t === 'b' || b.n.t === 'b'))
      if (!made) return
      const spec = b.k.spec ?? a.k.spec
      if (spec) made.spec = { ...spec }
      if (!b.k.manual) made.route = b.k.route
      const out = [b.k, a.k].find((k) => k.outside)
      if (out) made.outside = out.outside
      if (out?.outsideAt !== undefined) made.outsideAt = out.outsideAt
    }
    const all = [...ends.values()]
    const near = all.filter((x) => fed.has(key(x.n)))
    const rest = all.filter((x) => !near.includes(x))
    if (!near.length) near.push(rest.shift()!)
    for (let i = 1; i < near.length; i++) join(near[i - 1], near[i])
    // a branch goes to a socket rather than back to the board, where there is the choice
    let root = near.find((x) => x.n.t === 'p') ?? near[0]
    for (const x of rest) {
      join(root, x)
      if (root.n.t === 'b') root = x
    }
  }
}

export function removePoint(p: Project, id: ID) {
  const me: NodeRef = { t: 'p', id }
  const was = p.points.find((x) => x.id === id)
  const lighting = isLighting(p.circuits.find((c) => c.id === was?.circuitId))
  takeOut(p, me, !lighting)
  p.points = p.points.filter((x) => x.id !== id)
  // a lighting circuit is laid out again round the gap
  if (lighting && was?.circuitId) rewireLighting(p, was.circuitId)
  else tidySwitching(p)
}

export function removeCircuit(p: Project, id: ID, withPoints = true) {
  const gone = new Set(withPoints ? p.points.filter((x) => x.circuitId === id).map((x) => x.id) : [])
  // its own cables, and any from another circuit that ran to something going with it
  const ends = (k: Cable) => [k.a, k.b].some((n) => n.t === 'p' && gone.has(n.id))
  p.cables = p.cables.filter((c) => c.circuitId !== id && !ends(c))
  if (withPoints) p.points = p.points.filter((x) => x.circuitId !== id)
  else for (const pt of p.points) if (pt.circuitId === id) pt.circuitId = undefined
  for (const b of p.boards) if (b.fedBy === id) b.fedBy = 'origin'
  for (const a of p.assets) if (a.circuitId === id) a.circuitId = undefined
  for (const o of p.observations) if (o.circuitId === id) o.circuitId = undefined
  p.circuits = p.circuits.filter((c) => c.id !== id)
  tidySwitching(p)
}

/** The items on the circuits of these boards, but for any that are on a storey that is going itself. */
export function fedFrom(p: Project, boards: readonly Board[], going: ReadonlySet<ID> = new Set()): Point[] {
  const theirs = new Set(boards.map((b) => b.id))
  const circuits = new Set(p.circuits.filter((c) => theirs.has(c.boardId)).map((c) => c.id))
  return p.points.filter((x) => x.circuitId && circuits.has(x.circuitId) && !going.has(x.levelId))
}

/** `keep`: what was wired from it stays where it is, waiting to be wired again. */
export function removeBoard(p: Project, id: ID, keep = false) {
  for (const c of p.circuits.filter((x) => x.boardId === id)) removeCircuit(p, c.id, !keep)
  p.cables = p.cables.filter((c) => !(c.a.t === 'b' && c.a.id === id) && !(c.b.t === 'b' && c.b.id === id))
  p.boards = p.boards.filter((b) => b.id !== id)
}

/** `keep`: what its boards feed on other storeys stays, waiting to be wired again. */
export function removeLevelItems(p: Project, levelId: ID, keep: boolean) {
  // what is wired from a board that goes loses all of its cables with it. So the boards go first: otherwise the wiring would be joined up again round each of three
  // hundred things as it went, and all for nothing. Only where another circuit has a cable to one of them does it matter that they go one by one before it
  const boards = p.boards.filter((x) => x.levelId === levelId)
  const going = new Set(p.circuits.filter((c) => boards.some((b) => b.id === c.boardId)).map((c) => c.id))
  const on = new Set(p.points.filter((x) => x.circuitId && going.has(x.circuitId)).map((x) => x.id))
  if (!p.cables.some((k) => !going.has(k.circuitId) && (on.has(k.a.id) || on.has(k.b.id)))) for (const b of boards) removeBoard(p, b.id, keep)
  for (const pt of p.points.filter((x) => x.levelId === levelId)) removePoint(p, pt.id)
  for (const b of p.boards.filter((x) => x.levelId === levelId)) removeBoard(p, b.id, keep)
  p.assets = p.assets.filter((a) => a.levelId !== levelId)
  p.observations = p.observations.filter((o) => o.levelId !== levelId)
}

export function removeLevel(p: Project, buildingId: ID, levelId: ID, keep = false) {
  const b = p.buildings.find((x) => x.id === buildingId)
  const going = b?.levels.find((l) => l.id === levelId)
  // a building keeps at least one storey, not counting its attic
  if (!b || !going || (!going.attic && b.levels.filter((l) => !l.attic).length <= 1)) return
  if (going.attic?.over) b.noAtticOver = [...new Set([...(b.noAtticOver ?? []), going.attic.over])]
  else if (going.attic) b.noAttic = true
  // the attic over its lower roofs goes with it
  const gone = b.levels.filter((l) => l.id === levelId || l.attic?.over === levelId).map((l) => l.id)
  for (const id of gone) removeLevelItems(p, id, keep)
  if (!going.attic) closeUp(b, going)
  b.levels = b.levels.filter((l) => !gone.includes(l.id))
}

/**
 * A storey is on its way out: the ones over it come down to where it was — or,
 * below ground, the ones under it come up — so that no gap is left between them.
 * Those still going by the name of the floor they were take that of the one they are.
 */
function closeUp(b: Building, going: Level) {
  const own = b.levels.filter((l) => !l.attic && l.id !== going.id)
  const usual = own.filter((l) => l.name === storeyName(b, l.elevation, l.id))
  const deep = going.elevation < BELOW_GROUND
  const moving = own.filter((l) => (deep ? l.elevation < going.elevation - 0.01 : l.elevation > going.elevation + 0.01))
  if (!moving.length) return
  const next = deep ? Math.max(...moving.map((l) => l.elevation)) : Math.min(...moving.map((l) => l.elevation))
  for (const l of moving) l.elevation = Math.round((l.elevation + going.elevation - next) * 1000) / 1000
  const left: Building = { ...b, levels: own }
  for (const l of usual) l.name = storeyName(left, l.elevation, l.id)
}

export function removeBuilding(p: Project, buildingId: ID, keep = false) {
  const b = p.buildings.find((x) => x.id === buildingId)
  if (!b) return
  // a project keeps at least one building, and a site keeps its grounds
  if (b.grounds ? p.kind === 'site' : p.buildings.filter((x) => !x.grounds).length <= 1) return
  for (const l of b.levels) removeLevelItems(p, l.id, keep)
  // those after it go on under the code that is on the labels of what is in them, and are not each moved up by one
  if (!b.grounds) for (const [x, code] of p.buildings.slice(p.buildings.indexOf(b) + 1).filter((q) => !q.grounds && !q.code).map((q) => [q, buildingCode(p, q)] as const)) x.code = code
  p.buildings = p.buildings.filter((x) => x.id !== buildingId)
  if (b.grounds) {
    p.roads = []
    delete p.ground
  }
  if (p.progress) p.progress.stages = p.progress.stages.filter((s) => s.buildingId !== buildingId)
}

export function addAsset(p: Project, at: Placed, name: string, category: AssetCategory, opts: Partial<Asset> = {}): Asset {
  const a: Asset = {
    id: uid(),
    name,
    tag: `A${String(p.assets.length + 1).padStart(3, '0')}`,
    category,
    make: '',
    model: '',
    serial: '',
    installed: '',
    lastService: '',
    nextDue: '',
    condition: 'good',
    notes: '',
    w: 0.6,
    d: 0.4,
    ht: 0.8,
    pat: [],
    ...at,
    ...opts,
  }
  p.assets.push(a)
  return a
}

/** An observation has no code until somebody has chosen one. */
export function addObservation(p: Project, o: Partial<Observation>): Observation {
  const ob: Observation = { id: uid(), code: '', text: '', where: '', created: nowIso(), resolved: false, ...o }
  p.observations.push(ob)
  return ob
}

/**
 * Change the cable a circuit is wired in. The earth that comes with a cable
 * follows its type and size, so a new one of either brings its own unless
 * another is asked for in the same breath.
 */
export function setCable(c: Circuit, to: { cable?: CableTypeId; csa?: number; cpc?: number }) {
  const was = { cable: c.cable, csa: c.csa }
  if (to.cable) c.cable = to.cable
  if (to.csa) c.csa = to.csa
  normaliseCable(c)
  if (to.cpc) c.cpc = to.cpc
  else if (c.cable !== was.cable || c.csa !== was.csa) c.cpc = usualCpc(c.cable, c.csa)
}

/** Keep size, cpc and method to what the cable type is made in. */
export function normaliseCable(c: Circuit) {
  const t = CABLE_TYPE[c.cable]
  if (!t.sizes.includes(c.csa)) c.csa = t.sizes.find((s) => s >= c.csa) ?? t.sizes[t.sizes.length - 1]
  if (t.cpc) c.cpc = t.cpc[c.csa] ?? c.cpc
  else if (!c.cpc) c.cpc = c.csa
  if (!t.methods.includes(c.method)) c.method = t.methods[0]
}

export function circuitRef(p: Project, c: Circuit): string {
  const b = p.boards.find((x) => x.id === c.boardId)
  return b ? wayRef(b, c) : String(c.way)
}

export function itemName(p: Project, pt: Point): string {
  return pt.label || pointKind(pt.kind).label
}

export function findRoom(p: Project, id: ID): { b: Building; l: Level; r: Room } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) if (r.id === id) return { b, l, r }
  return undefined
}

export function findOpening(p: Project, id: ID): { b: Building; l: Level; o: Opening } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const o of l.openings) if (o.id === id) return { b, l, o }
  return undefined
}

/** Everything that sits inside a room. With `walls`, what is on the outside of its walls as well: that goes when they do. */
export function roomContents(p: Project, levelId: ID, level: Level, roomId: ID | undefined, walls = false) {
  const of = walls ? roomBehind : roomForItem
  const inRoom = (it: Partial<Put> & { levelId?: ID }) => it.levelId === levelId && it.x !== undefined && it.y !== undefined && of(level, it as Put)?.id === roomId
  return {
    boards: p.boards.filter(inRoom),
    points: p.points.filter(inRoom),
    assets: p.assets.filter(inRoom),
    observations: p.observations.filter(inRoom),
  }
}
