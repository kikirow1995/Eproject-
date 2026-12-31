// Notes, things to do and hold-ups — each pinned to what it is about, and all
// of them gathered on one screen with everything else that has been written
// down on the job: the remarks typed against items, the observations dropped on
// the plan, and the hold-ups recorded in the daily log.

import { cablePath, worldPos } from '../elec/routes'
import { type Put, closestOnSeg, dist, fromSite, goneWithLine, lerp, norm, pointInPoly, polyArea, roomAt, roomForItem, roomNameAt, roomsAt, round, sub, toSite, v } from '../geom/geom'
import { roofForm } from '../geom/roof'
import { certShort, certTitle } from '../certs/names'
import { kindName, pointKind } from './catalog'
import { GROUND_KIND, groundHeight } from './ground'
import { findRoofWindow } from './attic'
import { openingWord } from './inwall'
import { addObservation, circuitRef, findOpening, findRoom, findStair, findWall, nowIso, severalBuildings as several, uid } from './ops'
import { ROAD_KIND } from './site'
import type { Target } from './store'
import type { About, Building, Certificate, ID, Level, Note, NoteKind, NoteOn, ObsCode, Observation, Opening, Project, Vec2, Vec3 } from './types'

export const NOTE_KINDS: { id: NoteKind; label: string; plural: string; color: string; hint: string }[] = [
  { id: 'note', label: 'Note', plural: 'Notes', color: '#38bdf8', hint: 'Kept for reference' },
  { id: 'todo', label: 'To do', plural: 'To do', color: '#f59e0b', hint: 'Something still to be done' },
  { id: 'waiting', label: 'Waiting on', plural: 'Waiting', color: '#a78bfa', hint: 'Held up until someone else has done their part' },
  { id: 'snag', label: 'Snag', plural: 'Snags', color: '#f43f5e', hint: 'Something to put right' },
]
export const NOTE_KIND = Object.fromEntries(NOTE_KINDS.map((k) => [k.id, k])) as Record<NoteKind, (typeof NOTE_KINDS)[number]>

/** The trades and people a job most often waits on. */
export const WAITING_ON = ['Plumber', 'Builder', 'Plasterer', 'Joiner', 'Tiler', 'Decorator', 'Kitchen fitter', 'Roofer', 'Client', 'Supplier', 'DNO', 'Building control']


/** "Kitchen · Ground floor · House": the building only where there is more than one. */
export function placeWords(p: Project, b: Building | undefined, l: Level | undefined, room?: string): string {
  // a garage with one room in it is not said twice
  return [...new Set([room, b?.grounds ? b.name : l?.name, b && !b.grounds && several(p) ? b.name : ''].map((x) => x?.trim()).filter(Boolean))].join(' · ')
}

export interface Subject {
  name: string
  where: string
  /** Where to go to see it, if it is somewhere. */
  target?: Target
}

/** The rooms that a stretch of wall has on each side of it, by name, those nearest to `from` along it first. */
function eitherSide(l: Level, a: Vec2, b: Vec2, from = 0.5): [string[], string[]] {
  const d = norm(sub(b, a))
  const near = [from, 0.5, 0.08, 0.29, 0.71, 0.92].sort((x, y) => Math.abs(x - from) - Math.abs(y - from))
  const on = (side: number) =>
    near.flatMap((k) => {
      const q = lerp(a, b, k)
      return roomsAt(l, v(q.x - d.y * 0.3 * side, q.y + d.x * 0.3 * side))[0]?.name ?? []
    })
  return [[...new Set(on(1))], [...new Set(on(-1))]]
}

const andList = (by: string[]) => (by.length < 2 ? (by[0] ?? '') : `${by.slice(0, -1).join(', ')} and ${by[by.length - 1]}`)

/** "Workshop garage door", but the one in a garage is the garage door and not the garage garage door. */
const ofRoom = (room: string, what: string) => `${room} ${/garage$/i.test(room) ? what.replace(/^garage /, '') : what}`

/**
 * What something in the walls is called, by the rooms it is between: "Wall between Kitchen and Hall", "Kitchen window", and
 * where there is nothing on the far side of it, "Kitchen outside wall". Put down on one face of a wall — so with a height, which
 * a tap on the plan has not got — it is the wall of the room on that side.
 */
function builtName(what: string, l: Level, a: Vec2, b: Vec2, at?: Pick<NonNullable<Note['at']>, 'x' | 'y' | 'h'>): string {
  const own = at?.h !== undefined && roomsAt(l, at)[0]?.name
  if (own) return ofRoom(own, what)
  const long = sub(b, a)
  const from = at && (long.x || long.y) ? Math.min(0.98, Math.max(0.02, ((at.x - a.x) * long.x + (at.y - a.y) * long.y) / (long.x ** 2 + long.y ** 2))) : 0.5
  const [one, other] = eitherSide(l, a, b, from)
  const by = [...new Set([...one, ...other])]
  const said = what[0].toUpperCase() + what.slice(1)
  if (!by.length) return said
  if (what === 'wall' && !(one.length && other.length)) return at || by.length === 1 ? `${by[0]} outside wall` : `Outside wall of ${andList(by)}`
  if (by.length === 1) return ofRoom(by[0], what)
  return `${said} ${by.length > 2 ? 'along' : 'between'} ${andList(by)}`
}

/** What a door, a window or an archway is called: "Kitchen window", "Door between Hall and Kitchen". */
export function openingCalled(l: Level, o: Opening): string {
  const half = v((Math.cos(o.angle) * o.width) / 2, (Math.sin(o.angle) * o.width) / 2)
  return builtName(openingWord(o), l, v(o.x - half.x, o.y - half.y), v(o.x + half.x, o.y + half.y))
}

/** What a note is pinned to: its name, where it is, and how to get there. Undefined: it has gone. `at`: where the note was put down, which says which side of a wall it is about. */
export function subjectOf(p: Project, on: About, at?: Note['at']): Subject | undefined {
  const whereIs = (it: Put & { buildingId: ID; levelId: ID }) => {
    const b = p.buildings.find((x) => x.id === it.buildingId)
    const l = b?.levels.find((x) => x.id === it.levelId)
    return placeWords(p, b, l, roomNameAt(l, it))
  }
  const own = (l: Level) => (at?.levelId === l.id ? at : undefined)
  switch (on.t) {
    case 'job':
      return { name: p.name, where: '' }
    case 'building': {
      const b = p.buildings.find((x) => x.id === on.id)
      return b && { name: b.name, where: '', target: { t: 'building', id: b.id } }
    }
    case 'level':
      for (const b of p.buildings) {
        const l = b.levels.find((x) => x.id === on.id)
        if (l) return { name: l.name, where: several(p) ? b.name : '', target: { t: 'level', id: l.id } }
      }
      return undefined
    case 'room':
      for (const b of p.buildings)
        for (const l of b.levels) {
          const r = l.rooms.find((x) => x.id === on.id)
          if (r) return { name: on.side ? `${r.name} ${on.side}` : r.name, where: placeWords(p, b, l), target: { t: 'room', id: r.id } }
        }
      return undefined
    case 'wall': {
      const f = findWall(p, on.id ?? '')
      return f && { name: builtName('wall', f.l, f.w.a, f.w.b, own(f.l)), where: placeWords(p, f.b, f.l), target: { t: 'wall', id: f.w.id } }
    }
    case 'opening': {
      const f = findOpening(p, on.id ?? '')
      return f && { name: openingCalled(f.l, f.o), where: placeWords(p, f.b, f.l), target: { t: 'opening', id: f.o.id } }
    }
    case 'roof': {
      const b = p.buildings.find((x) => x.id === on.id)
      const part = b && roofForm(b)?.parts[on.part ?? 0]
      return b && part ? { name: part.title, where: several(p) ? b.name : '', target: { t: 'roof', id: b.id, part: on.part ?? 0 } } : undefined
    }
    case 'roofwin': {
      const f = findRoofWindow(p, on.id ?? '')
      return f && { name: f.w.kind === 'dormer' ? 'Dormer' : 'Roof window', where: placeWords(p, f.b, f.l, roomAt(f.l, v(f.w.x, f.w.y))?.name), target: { t: 'roofwin', id: f.w.id } }
    }
    case 'stair':
      for (const b of p.buildings)
        for (const l of b.levels) {
          const s = (l.stairs ?? []).find((x) => x.id === on.id)
          if (s) return { name: s.name, where: placeWords(p, b, l), target: { t: 'stair', id: s.id } }
        }
      return undefined
    case 'board': {
      const b = p.boards.find((x) => x.id === on.id)
      return b && { name: b.name, where: whereIs(b), target: { t: 'board', id: b.id } }
    }
    case 'circuit': {
      const c = p.circuits.find((x) => x.id === on.id)
      return c && { name: `${circuitRef(p, c)}. ${c.name}`, where: p.boards.find((b) => b.id === c.boardId)?.name ?? '', target: { t: 'circuit', id: c.id } }
    }
    case 'point': {
      const pt = p.points.find((x) => x.id === on.id)
      return pt && { name: pt.label || kindName(pt.kind) || pointKind(pt.kind).label, where: whereIs(pt), target: { t: 'point', id: pt.id } }
    }
    case 'cable': {
      const k = p.cables.find((x) => x.id === on.id)
      if (!k) return undefined
      const c = p.circuits.find((x) => x.id === k.circuitId)
      const end = (n: { t: 'b' | 'p'; id: ID }) => (n.t === 'b' ? p.boards.find((x) => x.id === n.id)?.name : p.points.find((x) => x.id === n.id)?.label || pointKind(p.points.find((x) => x.id === n.id)?.kind ?? '').label) ?? '—'
      return { name: `Cable: ${end(k.a)} to ${end(k.b)}`, where: c ? c.name : '', target: { t: 'cable', id: k.id } }
    }
    case 'asset': {
      const a = p.assets.find((x) => x.id === on.id)
      return a && { name: [a.tag, a.name].filter(Boolean).join(' '), where: whereIs({ ...a, angle: a.angle ?? 0 }), target: a.pointId ? { t: 'point', id: a.pointId } : a.boardId ? { t: 'board', id: a.boardId } : { t: 'asset', id: a.id } }
    }
    case 'road': {
      const r = (p.roads ?? []).find((x) => x.id === on.id)
      return r && { name: r.name, where: ROAD_KIND[r.kind].label, target: { t: 'road', id: r.id } }
    }
    case 'ground': {
      const g = (p.ground ?? []).find((x) => x.id === on.id)
      return g && { name: g.name, where: GROUND_KIND[g.kind]?.label ?? 'Garden', target: { t: 'ground', id: g.id } }
    }
    case 'cert': {
      const c = p.certificates.find((x) => x.id === on.id)
      return c && { name: `${certShort(c)} ${c.number}`.trim(), where: certTitle(c) }
    }
  }
}

// ───────────────────────── Put down on the plan ─────────────────────────

type Spot = { buildingId?: ID; levelId?: ID; x?: number; y?: number }

const storeyOf = (p: Project, at: Spot) => {
  const b = p.buildings.find((x) => x.id === at.buildingId)
  return { b, l: b?.levels.find((x) => x.id === at.levelId) }
}

/** How near an item something has to be put down to be about it, metres. */
const BESIDE = 0.5

/** The item something put down on the plan is about: the nearest within reach that is in the same room. */
export function itemBeside(p: Project, at: Spot): Observation['on'] {
  const { x, y, levelId } = at
  const { l } = storeyOf(p, at)
  if (!l || x === undefined || y === undefined) return undefined
  const here = v(x, y)
  const room = roomAt(l, here)?.id
  let best: Observation['on']
  let near = BESIDE
  const offer = (t: 'point' | 'board' | 'asset', it: Put & { id: ID; levelId: ID }) => {
    if (it.levelId !== levelId) return
    const a = v(it.x, it.y)
    const angle = it.angle ?? 0
    // what is on a wall is drawn a little way into the room, and that is where it is tapped
    const d = closestOnSeg(here, a, v(a.x + Math.cos(angle) * 0.25, a.y + Math.sin(angle) * 0.25)).d
    if (d >= near || roomForItem(l, it)?.id !== room) return
    near = d
    best = { t, id: it.id }
  }
  for (const it of p.points) offer('point', it)
  for (const it of p.boards) offer('board', it)
  // the record of an item stands where the item does, and it is the item that is meant
  for (const it of p.assets) if (!it.pointId && !it.boardId) offer('asset', it)
  return best
}

/** The circuit an observation takes from the item it is about. */
const circuitOn = (p: Project, on: Observation['on']): ID | undefined =>
  on?.t === 'point' ? p.points.find((x) => x.id === on.id)?.circuitId : on?.t === 'asset' ? p.assets.find((x) => x.id === on.id)?.circuitId : undefined

/** How high up a mark is that was put down on the plan, which says nothing of that, metres. */
export const MARK_H = 1.2
/** Where a mark is put, or moved to: across the plan and, in 3D, how high up and on which storey as well. */
type MarkAt = Vec2 & { h?: number; buildingId?: ID; levelId?: ID }

/**
 * Put an observation down, or move it to another place. It is about `on`, or
 * else the item it is beside, and goes on that item's circuit unless another
 * has been chosen for it.
 */
export function setObsPlace(p: Project, o: Observation, at: MarkAt, on = itemBeside(p, { ...o, ...at })) {
  const chosen = o.circuitId !== circuitOn(p, o.on)
  Object.assign(o, at)
  if (on) o.on = on
  else delete o.on
  if (chosen) return
  const c = circuitOn(p, on)
  if (c) o.circuitId = c
  else delete o.circuitId
}

/**
 * What something that was tapped is, for a note about it: `hit` is what the view says is there (`wall:<id>`), and `side` which part of
 * a room it was tapped on. Undefined: nothing that a note can be about.
 */
export function aboutHit(hit: string | null | undefined, side?: About['side']): About | undefined {
  const [t, id, part] = hit?.split(':') ?? []
  if (!id) return undefined
  if (t === 'room') return { t, id, ...(side && { side }) }
  if (t === 'roof') return { t, id, part: Number(part) || 0 }
  return t === 'wall' || t === 'opening' || t === 'roofwin' || t === 'stair' || t === 'road' || t === 'ground' || t === 'building' || t === 'point' || t === 'board' || t === 'asset' || t === 'cable' ? { t, id } : undefined
}

/** Whether a note that is about part of the building is still on that part at another place: moved off it, it is about whatever it has been moved to. */
function stillOn(p: Project, on: About, at: Spot & { h?: number }): boolean {
  const here = v(at.x ?? 0, at.y ?? 0)
  if (on.t === 'wall') {
    const f = findWall(p, on.id ?? '')
    return !!f && f.l.id === at.levelId && closestOnSeg(here, f.w.a, f.w.b).d < 0.35
  }
  if (on.t === 'opening') {
    const f = findOpening(p, on.id ?? '')
    return !!f && f.l.id === at.levelId && dist(here, v(f.o.x, f.o.y)) < f.o.width / 2 + 0.35
  }
  if (on.t === 'roofwin') {
    const f = findRoofWindow(p, on.id ?? '')
    return !!f && dist(here, v(f.w.x, f.w.y)) < Math.max(f.w.width, 1)
  }
  if (on.t !== 'roof') return false
  const b = p.buildings.find((x) => x.id === on.id)
  const l = b?.levels.find((x) => x.id === at.levelId)
  // on the slope it is over the ceiling of the storey under it
  return !!l && (at.h ?? 0) > l.height - 0.3
}

/** What a note put down there is about: the item it is beside, or the room or part of the garden it is in, or else the storey. `side`: the part of the room it was put on. */
export function aboutAt(p: Project, at: Spot, side?: About['side']): About {
  const { b, l } = storeyOf(p, at)
  const it = itemBeside(p, at)
  if (it) return it
  if (!b || !l) return { t: 'job' }
  const here = v(at.x ?? 0, at.y ?? 0)
  if (!b.grounds) {
    const r = roomAt(l, here)
    return r ? { t: 'room', id: r.id, ...(side && { side }) } : { t: 'level', id: l.id }
  }
  const site = toSite(b, here)
  const g = (p.ground ?? []).filter((x) => !GROUND_KIND[x.kind]?.line && pointInPoly(site, x.pts)).sort((x, y) => Math.abs(polyArea(x.pts)) - Math.abs(polyArea(y.pts)))[0]
  return g ? { t: 'ground', id: g.id } : { t: 'building', id: b.id }
}

type NoteSpot = NonNullable<Note['at']>

/**
 * The place on a cable nearest to somewhere on the site: `y` is how high that is, where it is known. With no such place, half-way
 * along it. A cable goes from storey to storey, so which one that is on goes by how high it is there; `on` is the one it is being
 * looked at on, which it stays on for as long as it is in it, over its ceiling or under its floor.
 */
export function onCable(p: Project, id: ID | undefined, near?: { x: number; z: number; y?: number }, on?: { levelId: ID }): NoteSpot | undefined {
  const c = p.cables.find((x) => x.id === id)
  const path = c ? cablePath(p, c, p.circuits.find((x) => x.id === c.circuitId)) : []
  if (!c || !path.length) return undefined
  let at: Vec3 = path[0]
  let best = Infinity
  let left = path.reduce((L, q, i) => (i ? L + Math.hypot(q.x - path[i - 1].x, q.y - path[i - 1].y, q.z - path[i - 1].z) : 0), 0) / 2
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
    const long = Math.hypot(d.x, d.y, d.z)
    if (!long) continue
    // seen from above, how high it is says nothing
    const up = near?.y === undefined ? 0 : 1
    const sq = d.x * d.x + d.z * d.z + up * d.y * d.y
    const t = near ? (sq ? Math.min(1, Math.max(0, ((near.x - a.x) * d.x + (near.z - a.z) * d.z + up * ((near.y ?? 0) - a.y) * d.y) / sq)) : 0) : left / long
    const q = { x: a.x + d.x * t, y: a.y + d.y * t, z: a.z + d.z * t }
    if (near) {
      const off = Math.hypot(q.x - near.x, up * (q.y - (near.y ?? 0)), q.z - near.z)
      if (off >= best - 0.005) continue
      best = off
      at = q
    } else if (left <= long) {
      at = q
      break
    }
    left -= long
  }
  // indoors if it is over or under a room there, and otherwise out in the grounds; or, with neither, in the building it starts in
  const ends = [c.a, c.b].flatMap((n) => (n.t === 'b' ? p.boards : p.points).find((x) => x.id === n.id)?.buildingId ?? [])
  const site = v(at.x, at.z)
  const over = (b: Building) => b.levels.some((l) => l.rooms.some((r) => pointInPoly(fromSite(b, site), r.poly)))
  const inWall = (b: Building) => b.levels.some((l) => l.rooms.some((r) => r.poly.some((q, i) => closestOnSeg(fromSite(b, site), q, r.poly[(i + 1) % r.poly.length]).d < 0.3)))
  const houses = p.buildings.filter((x) => !x.grounds)
  const b = houses.find(over) ?? houses.find(inWall) ?? p.buildings.find((x) => x.grounds && ends.includes(x.id)) ?? p.buildings.find((x) => ends.includes(x.id))
  if (!b) return undefined
  const own = fromSite(b, site)
  const up = [...b.levels].sort((x, y) => x.elevation - y.elevation)
  const l = up.find((x) => x.id === on?.levelId && at.y > x.elevation - 0.6 && at.y < x.elevation + x.height + 0.6) ?? up.findLast((x) => x.elevation <= at.y + 0.02) ?? up[0]
  const ground = b.grounds ? groundHeight(p, site) : 0
  return { buildingId: b.id, levelId: l.id, x: round(own.x, 0.001), y: round(own.y, 0.001), h: round(at.y - l.elevation - ground, 0.001) }
}

/**
 * Where a note is marked: where it was put down, or, for one about a cable, on the cable, wherever that runs now. A cable over the
 * ceiling or under the floor has it hanging just below the one or standing on the other, where it can be seen and tapped.
 */
export function noteAt(p: Project, n: Pick<Note, 'on' | 'at'>): Note['at'] {
  if (n.on.t !== 'cable') return n.at
  const was = n.at && worldPos(p, { ...n.at, h: n.at.h ?? MARK_H, angle: 0 })
  const at = onCable(p, n.on.id, was, n.at)
  if (!at) return n.at
  const { b, l } = storeyOf(p, at)
  const low = Math.max(0.05, at.h ?? 0)
  return { ...at, h: b?.grounds || !l ? low : Math.min(low, Math.max(0.05, l.height - 0.4)) }
}

/** Move a note that was put down somewhere, or one that is marked on a cable. What it is about goes with where it is, unless something else has been chosen. */
export function setNotePlace(p: Project, n: Note, at: MarkAt, side?: About['side']) {
  if (n.on.t === 'cable') {
    const now = noteAt(p, n)
    if (now) n.at = { ...now, ...at }
    return
  }
  if (!n.at) return
  const was = aboutAt(p, n.at)
  const part = stillOn(p, n.on, n.at)
  n.at = { ...n.at, ...at }
  if (part ? !stillOn(p, n.on, n.at) : n.on.t === was.t && n.on.id === was.id) n.on = aboutAt(p, n.at, side)
}

/** Where a mark about an item goes: out from the wall it is on, or up to one side of it, so that neither hides the other, and clear of any mark there already. */
export function spotBeside(p: Project, it: { buildingId: ID; levelId: ID; x: number; y: number; angle: number }, onWall: boolean, gap: number): Vec2 {
  const out = onWall ? v(Math.cos(it.angle), Math.sin(it.angle)) : v(Math.SQRT1_2, -Math.SQRT1_2)
  const marks = [...p.observations.filter((o) => o.levelId === it.levelId && !o.resolved), ...(p.notebook ?? []).flatMap((n) => (n.at?.levelId === it.levelId && !n.done ? [n.at] : []))]
  for (let n = 0; ; n++) {
    // the second to the right of the first, the third to its left, and so on
    const along = Math.ceil(n / 2) * (n % 2 ? 1 : -1) * gap * 0.6
    const at = v(it.x + out.x * gap - out.y * along, it.y + out.y * gap + out.x * along)
    if (!marks.some((m) => Math.hypot((m.x ?? Infinity) - at.x, (m.y ?? Infinity) - at.y) < gap * 0.4)) return at
  }
}

/** Move an item to another place on its plan. What was put down about it goes along. */
export function shiftItem(p: Project, t: 'point' | 'board' | 'asset', it: { id: ID; x: number; y: number }, to: Vec2) {
  const by = { x: to.x - it.x, y: to.y - it.y }
  it.x = to.x
  it.y = to.y
  if (!by.x && !by.y) return
  const mine = (on: { t: string; id?: ID } | undefined) => on?.t === t && on.id === it.id
  for (const o of p.observations) {
    if (!mine(o.on) || o.x === undefined || o.y === undefined) continue
    o.x += by.x
    o.y += by.y
  }
  for (const n of p.notebook ?? []) if (n.at && mine(n.on)) n.at = { ...n.at, x: n.at.x + by.x, y: n.at.y + by.y }
}

/** Where something that is turned as well as moved takes a place beside it. */
function goneWithThing(at: Vec2, was: Put & { angle?: number }, now: Put & { angle?: number }): Vec2 {
  const turn = (now.angle ?? 0) - (was.angle ?? 0)
  const [dx, dy] = [at.x - was.x, at.y - was.y]
  const [c, s] = Math.abs(turn) < 1e-9 ? [1, 0] : [Math.cos(turn), Math.sin(turn)]
  return v(now.x + dx * c - dy * s, now.y + dx * s + dy * c)
}

/**
 * A note that was put down on a wall, a door, a window, a ceiling or the stairs goes along when that is moved. `was`: the job as it was
 * before. One that has been moved already, by hand or along with its room, is where it was put.
 */
export function followNotes(p: Project, was: Project) {
  for (const n of p.notebook ?? []) {
    const at = n.at
    if (!at || !(n.on.side || n.on.t === 'wall' || n.on.t === 'opening' || n.on.t === 'roofwin' || n.on.t === 'stair')) continue
    const had = was.notebook?.find((x) => x.id === n.id)?.at
    if (!had || had.x !== at.x || had.y !== at.y || had.h !== at.h || had.levelId !== at.levelId) continue
    const id = n.on.id ?? ''
    let to: (Vec2 & { h?: number }) | undefined
    if (n.on.t === 'wall') {
      const [o, w] = [findWall(was, id), findWall(p, id)]
      if (!o || !w || (dist(o.w.a, w.w.a) < 1e-9 && dist(o.w.b, w.w.b) < 1e-9)) continue
      // a wall that has been cut in two keeps its name on one half: the note may be on the other
      const foot = closestOnSeg(had, o.w.a, o.w.b).pt
      const half = w.l.walls.find((x) => !o.l.walls.some((y) => y.id === x.id) && closestOnSeg(foot, x.a, x.b).d < 0.012)
      if (half) n.on = { t: 'wall', id: half.id }
      else to = goneWithLine(had, o.w, w.w)
    } else if (n.on.t === 'opening') {
      const [o, x] = [findOpening(was, id)?.o, findOpening(p, id)?.o]
      if (o && x && (o.x !== x.x || o.y !== x.y || o.angle !== x.angle || o.sill !== x.sill)) to = { ...goneWithThing(had, o, x), ...(had.h !== undefined && { h: had.h + x.sill - o.sill }) }
    } else if (n.on.t === 'roofwin') {
      const [o, x] = [findRoofWindow(was, id)?.w, findRoofWindow(p, id)?.w]
      if (o && x && (o.x !== x.x || o.y !== x.y)) to = goneWithThing(had, o, x)
    } else if (n.on.t === 'stair') {
      const [o, x] = [findStair(was, id)?.s, findStair(p, id)?.s]
      if (o && x && (o.x !== x.x || o.y !== x.y || o.angle !== x.angle)) to = goneWithThing(had, o, x)
    } else if (n.on.t === 'room') {
      const [o, r] = [findRoom(was, id), findRoom(p, id)]
      if (!o || !r) continue
      // overhead, it goes up and down with the ceiling
      if (n.on.side === 'ceiling' && had.h !== undefined && o.l.height !== r.l.height) to = { ...had, h: Math.max(0, had.h + r.l.height - o.l.height) }
      if (n.on.side === 'wall' && o.r.poly.length === r.r.poly.length) {
        const side = o.r.poly.map((a, i) => ({ i, d: closestOnSeg(had, a, o.r.poly[(i + 1) % o.r.poly.length]).d })).sort((a, b) => a.d - b.d)[0]
        const line = (poly: Vec2[]) => ({ a: poly[side.i], b: poly[(side.i + 1) % poly.length] })
        const [a, b] = [line(o.r.poly), line(r.r.poly)]
        if (side.d < 0.35 && (dist(a.a, b.a) > 1e-9 || dist(a.b, b.b) > 1e-9)) to = goneWithLine(had, a, b)
      }
    }
    if (to) n.at = { ...at, ...to }
  }
}

/** Where an observation is, as the plan has it: the item it was put down on, and the room and storey that is in. */
export function obsSubject(p: Project, o: Observation): Subject | undefined {
  const s = o.on && subjectOf(p, o.on)
  if (s) return s
  const { b, l } = storeyOf(p, o)
  if (!l || o.x === undefined || o.y === undefined) return undefined
  return { name: '', where: placeWords(p, b, l, roomAt(l, v(o.x, o.y))?.name) }
}

/** What something is about and where that is, on one line: "Cooker switch, Kitchen, Ground floor". */
export function inWords(s: Subject): string {
  // "Kitchen light" need not be followed by "Kitchen"
  const said = s.name.toLowerCase()
  return [s.name, ...s.where.split(' · ').filter((w) => !said.includes(w.toLowerCase()))].filter(Boolean).join(', ')
}

/** The same on one line, as it goes on a report. */
export function obsFromPlan(p: Project, o: Observation): string {
  const s = obsSubject(p, o)
  return s ? inWords(s) : ''
}

/** Where an observation is: what was typed, or else what the plan says. */
export const obsWhere = (p: Project, o: Observation): string => (o.where.trim() ? o.where : obsFromPlan(p, o))

/** An observation with its code and its words. Until it has both it is only begun, and goes on no certificate and to no customer. */
export const isWritten = (o: Pick<Observation, 'code' | 'text'>): boolean => !!o.code && !!o.text.trim()

/** An observation turned into a note, with its words, its place and its photos. It comes off the report, and the customer is not shown it. */
export function obsToNote(p: Project, id: ID, kind: NoteKind = 'note') {
  const o = p.observations.find((x) => x.id === id)
  if (!o) return
  const at = o.buildingId && o.levelId && o.x !== undefined && o.y !== undefined ? { buildingId: o.buildingId, levelId: o.levelId, x: o.x, y: o.y, ...(o.h !== undefined && { h: o.h }) } : undefined
  const on: Note['on'] = o.on ?? (at ? aboutAt(p, at) : o.circuitId ? { t: 'circuit', id: o.circuitId } : { t: 'job' })
  // a note has no box for where it is: what was typed there is kept with the words
  const text = [o.where.trim(), o.text.trim()].filter(Boolean).join(': ')
  addNote(p, { id, text, kind, on, created: o.created, ...(at ? { at } : {}), ...(o.resolved && kind !== 'note' ? { done: true, doneAt: nowIso() } : {}) })
  p.observations = p.observations.filter((x) => x.id !== id)
  for (const x of p.photos ?? []) if (x.on.t === 'obs' && x.on.id === id) x.on = { t: 'note', id }
}

/** A note turned into an observation for the report, which has still to be given its code. */
export function noteToObs(p: Project, id: ID) {
  const n = p.notebook?.find((x) => x.id === id)
  if (!n) return
  const item = n.on.t === 'point' ? p.points.find((x) => x.id === n.on.id) : n.on.t === 'board' ? p.boards.find((x) => x.id === n.on.id) : n.on.t === 'asset' ? p.assets.find((x) => x.id === n.on.id) : undefined
  const at = n.at ?? (item && { buildingId: item.buildingId, levelId: item.levelId, ...spotBeside(p, item, n.on.t !== 'asset', 0.4) })
  const o = addObservation(p, { id, text: n.text, created: n.created, ...(item ? { h: item.h } : {}), ...(at ?? {}) })
  if (at) setObsPlace(p, o, at, item ? { t: n.on.t as 'point', id: item.id } : undefined)
  // which part of the building it is about is more than the plan says of the place
  const s = at && !(n.on.side || n.on.t === 'wall' || n.on.t === 'opening' || n.on.t === 'roof' || n.on.t === 'roofwin') ? undefined : subjectOf(p, n.on, n.at)
  if (s && n.on.t !== 'job') o.where = at ? inWords(s) : s.name
  if (n.on.t === 'circuit') o.circuitId = n.on.id
  removeNote(p, id)
  for (const x of p.photos ?? []) if (x.on.t === 'note' && x.on.id === id) x.on = { t: 'obs', id }
}

// ───────────────────────── Changing them ─────────────────────────

export { writer } from '../platform/me'

export function addNote(p: Project, n: Partial<Note> & { text: string }): Note {
  p.notebook ??= []
  const note: Note = { id: uid(), kind: 'note', on: { t: 'job' }, created: nowIso(), ...n }
  // newest first: the list reads like a log
  p.notebook.unshift(note)
  return note
}

export function editNote(p: Project, id: ID, fn: (n: Note) => void) {
  const n = p.notebook?.find((x) => x.id === id)
  if (!n) return
  fn(n)
  n.updated = nowIso()
}

export function setDone(p: Project, id: ID, done: boolean) {
  const n = p.notebook?.find((x) => x.id === id)
  if (!n) return
  n.done = done
  if (done) n.doneAt = nowIso()
  else delete n.doneAt
}

export function removeNote(p: Project, id: ID) {
  if (p.notebook) p.notebook = p.notebook.filter((x) => x.id !== id)
}

/** Where an observation that is only on a certificate is, on it: the box of its form. */
export const boxOnCert = (v: Pick<NoteView, 'source' | 'key'>): string | undefined => (v.source === 'cert' ? `obs:${v.key.slice(v.key.lastIndexOf(':') + 1)}` : undefined)

/** A note is outstanding while it asks for something and that has not been done. A plain note never is. */
export const isOpen = (n: Pick<Note, 'kind' | 'done'>): boolean => n.kind !== 'note' && !n.done

/**
 * Take a line of the notes page away altogether: a note, an observation, a
 * remark, or an observation that is only on a draft certificate. False: it is on
 * a certificate that has been issued, or in the daily log, and is not to be lost.
 */
export function dropLine(p: Project, v: NoteView): boolean {
  if (v.source === 'notebook') removeNote(p, v.id)
  else if (v.source === 'issue') p.observations = p.observations.filter((o) => o.id !== v.id)
  else if (v.source === 'remark') setRemark(p, v.on, '')
  else if (v.source === 'cert') {
    const c = p.certificates.find((x) => x.id === v.id)
    const i = Number(v.key.slice(v.key.lastIndexOf(':') + 1))
    if (!c || c.status === 'issued' || !Array.isArray(c.data.obs) || !Number.isInteger(i)) return false
    c.data.obs = c.data.obs.filter((_, n) => n !== i)
  } else return false
  return true
}

export const notesOn = (p: Project, on: About): Note[] => (p.notebook ?? []).filter((n) => n.on.t === on.t && (n.on.id ?? '') === (on.id ?? '') && (on.t !== 'roof' || (n.on.part ?? 0) === (on.part ?? 0)))

/**
 * A note outlives what it was pinned to: when that is deleted the note is about whatever is at the place it was put down,
 * or, with no place of its own, the job as a whole.
 */
export function keepNotes(p: Project) {
  for (const o of p.observations) {
    // with the item gone it is about the place it was at
    if (o.on && !(o.on.t === 'point' ? p.points : o.on.t === 'board' ? p.boards : p.assets).some((x) => x.id === o.on!.id)) delete o.on
  }
  if (!p.notebook?.length) return
  for (const n of p.notebook) {
    if (n.at && !storeyOf(p, n.at).l) delete n.at
    if (n.on.t === 'job') continue
    if (subjectOf(p, n.on)) continue
    n.on = n.at ? aboutAt(p, n.at, n.on.t === 'wall' ? 'wall' : n.on.side) : { t: 'job' }
  }
}

// ───────────────────────── Everything written down, in one list ─────────────────────────

export interface NoteView {
  key: string
  /** Where it is kept: the notebook, the remarks box of an item, an observation on the job, one written only on a certificate, or the daily log. */
  source: 'notebook' | 'remark' | 'issue' | 'cert' | 'day'
  id: ID
  text: string
  kind: NoteKind | 'issue'
  code?: ObsCode | ''
  who?: string
  /** Still wants something doing. */
  open: boolean
  done: boolean
  client: boolean
  on: About
  /** What it is about, in words. */
  about: string
  where: string
  target?: Target
  /** ISO time, or a date for the daily log. */
  when?: string
  due?: string
  by?: string
}

/**
 * What to look at first: anything still to deal with that has a date, soonest first,
 * so that what is overdue heads the list; then the rest of what is still to deal
 * with; then everything else. Within each, the newest first.
 */
const byUrgency = (a: NoteView, b: NoteView): number =>
  Number(b.open) - Number(a.open) || (a.open ? (a.due ?? '9').localeCompare(b.due ?? '9') : 0) || (b.when ?? '').localeCompare(a.when ?? '')

type OnCert = { code: ObsCode; text: string; where: string; oid?: ID }

/**
 * The observations written straight onto a certificate, which the job itself does
 * not hold: on a job with nothing drawn that is all of them. Only the latest of a
 * certificate that has been amended counts.
 */
export function certObservations(p: Project): { c: Certificate; o: OnCert; i: number; done: boolean }[] {
  const own = new Set(p.observations.map((o) => o.id))
  return p.certificates.flatMap((c) => {
    if (c.replacedBy || !Array.isArray(c.data.obs)) return []
    // this certificate and the ones it took the place of: what was dealt with before an amendment still is
    const line = new Set<Certificate>()
    for (let x: Certificate | undefined = c; x && !line.has(x); x = p.certificates.find((y) => y.id === x?.replaces)) line.add(x)
    const dealt = new Set([...line].flatMap((x) => x.dealt ?? []))
    // a line of an issued confirmation ticked as done, for one that has no observation on the job to mark
    for (const r of p.certificates)
      if (r.formId === 'remedial' && r.status === 'issued' && !r.replacedBy && [...line].some((x) => x.id === r.about))
        for (const w of Array.isArray(r.data['tbl:works']) ? (r.data['tbl:works'] as Record<string, string>[]) : []) if (w.done === '✓' && w.fault) dealt.add(w.fault)
    // brought back by hand since: that is the last word on it
    const again = new Set([...line].flatMap((x) => x.reopened ?? []))
    return (c.data.obs as OnCert[]).flatMap((o, i) => {
      if (!o.text?.trim() && !o.where?.trim()) return []
      if (o.oid && own.has(o.oid)) return []
      return [{ c, o, i, done: !again.has(o.text) && (dealt.has(o.text) || dealt.has([o.text, o.where].filter(Boolean).join(' — '))) }]
    })
  })
}

/** Tick off, or bring back, an observation that is only on a certificate. The certificate itself is not changed. */
export function setDealt(p: Project, certId: ID, text: string, done: boolean) {
  const first = p.certificates.find((x) => x.id === certId)
  const been = new Set<ID>()
  for (let c = first; c && !been.has(c.id); c = p.certificates.find((x) => x.id === c?.replaces)) {
    been.add(c.id)
    const rest = (c.dealt ?? []).filter((t) => t !== text)
    if (rest.length) c.dealt = rest
    else delete c.dealt
    const open = (c.reopened ?? []).filter((t) => t !== text)
    if (open.length) c.reopened = open
    else delete c.reopened
  }
  if (!first) return
  if (done) first.dealt = [...(first.dealt ?? []), text]
  // where a confirmation of remedial work says it is done, that has to be overruled
  else if (certObservations(p).some((x) => x.c.id === first.id && x.done && x.o.text === text)) first.reopened = [...(first.reopened ?? []), text]
}

/** Every note on the job, most pressing first. */
export function allNotes(p: Project): NoteView[] {
  const out: NoteView[] = []
  for (const n of p.notebook ?? []) {
    const s = subjectOf(p, n.on, n.at)
    out.push({
      key: `n:${n.id}`,
      source: 'notebook',
      id: n.id,
      text: n.text,
      kind: n.kind,
      who: n.who,
      open: isOpen(n),
      done: !!n.done,
      client: !!n.client,
      on: n.on,
      about: n.on.t === 'job' ? '' : s?.name ?? '',
      where: s?.where ?? '',
      target: n.at ? { t: 'note', id: n.id } : s?.target,
      when: n.created,
      due: n.due,
      by: n.by,
    })
  }
  const remark = (t: NoteOn, id: ID | undefined, text: string | undefined) => {
    if (!text?.trim()) return
    const s = subjectOf(p, { t, id })
    out.push({ key: `r:${t}:${id ?? ''}`, source: 'remark', id: id ?? '', text: text.trim(), kind: 'note', open: false, done: false, client: p.share?.remarks !== false, on: { t, id }, about: t === 'job' ? '' : s?.name ?? '', where: s?.where ?? '', target: s?.target })
  }
  remark('job', undefined, p.notes)
  for (const b of p.buildings) {
    remark('building', b.id, b.notes)
    for (const l of b.levels) {
      for (const r of l.rooms) remark('room', r.id, r.notes)
      for (const st of l.stairs ?? []) remark('stair', st.id, st.notes)
    }
  }
  for (const b of p.boards) remark('board', b.id, b.notes)
  for (const c of p.circuits) remark('circuit', c.id, c.notes)
  for (const pt of p.points) remark('point', pt.id, pt.notes)
  // a record kept for a wired item shares that item's place, but its remarks are its own
  for (const a of p.assets) remark('asset', a.id, a.notes)
  for (const r of p.roads ?? []) remark('road', r.id, r.notes)
  for (const g of p.ground ?? []) remark('ground', g.id, g.notes)

  for (const o of p.observations) {
    const s = obsSubject(p, o)
    out.push({
      key: `o:${o.id}`,
      source: 'issue',
      id: o.id,
      text: o.text,
      kind: o.code === 'NOTE' ? 'note' : 'issue',
      code: o.code,
      open: o.code !== 'NOTE' && !o.resolved,
      done: o.resolved,
      client: o.code !== 'NOTE' && isWritten(o),
      on: { t: 'job' },
      about: o.where || s?.name || '',
      where: s?.where ?? '',
      target: o.x !== undefined && o.buildingId ? { t: 'obs', id: o.id } : undefined,
      when: o.created,
    })
  }

  for (const { c, o, i, done } of certObservations(p))
    out.push({
      key: `c:${c.id}:${i}`,
      source: 'cert',
      id: c.id,
      text: o.text,
      kind: 'issue',
      code: o.code,
      open: !done,
      done,
      client: true,
      on: { t: 'cert', id: c.id },
      about: o.where,
      where: `${certShort(c)} ${c.number}`.trim(),
      when: c.issued ?? c.created,
    })

  const days = [...(p.progress?.days ?? [])].sort((a, b) => b.date.localeCompare(a.date))
  days.forEach((d, i) => {
    // one that was made into a note is told by the note
    if (!d.holdUps?.trim() || d.held) return
    // only what was holding the job up on the last day logged is taken as still holding it up
    out.push({ key: `d:${d.id}`, source: 'day', id: d.id, text: d.holdUps.trim(), kind: 'waiting', open: i === 0, done: i > 0, client: false, on: { t: 'job' }, about: 'Daily log', where: '', when: d.date, by: d.engineer })
  })
  return out.sort(byUrgency)
}

/** How many things are still to deal with: the same ones the Notes screen lists as such, counted without working out where each of them is. */
export function openCount(p: Project): number {
  const last = p.progress?.days.reduce<{ date: string; holdUps: string; held?: ID } | undefined>((a, d) => (!a || d.date > a.date ? d : a), undefined)
  return (p.notebook ?? []).filter(isOpen).length + p.observations.filter((o) => o.code !== 'NOTE' && !o.resolved).length + certObservations(p).filter((x) => !x.done).length + (last?.holdUps?.trim() && !last.held ? 1 : 0)
}

/** What holds the remarks on a thing. */
function holderOf(p: Project, on: About): { notes?: string } | undefined {
  const by = <T extends { id: ID }>(list: readonly T[] | undefined) => list?.find((x) => x.id === on.id)
  const levels = () => p.buildings.flatMap((b) => b.levels)
  switch (on.t) {
    case 'job':
      return p
    case 'building':
      return by(p.buildings)
    case 'room':
      return by(levels().flatMap((l) => l.rooms))
    case 'stair':
      return by(levels().flatMap((l) => l.stairs ?? []))
    case 'board':
      return by(p.boards)
    case 'circuit':
      return by(p.circuits)
    case 'point':
      return by(p.points)
    case 'asset':
      return by(p.assets)
    case 'road':
      return by(p.roads)
    case 'ground':
      return by(p.ground)
  }
}

export const remarkOn = (p: Project, on: About): string => holderOf(p, on)?.notes ?? ''

/** Change the remarks typed against a thing. */
export function setRemark(p: Project, on: About, text: string) {
  const x = holderOf(p, on)
  if (x) x.notes = text
}

/** Make a remark, which goes to the client with the rest of the job, a note that does not. */
export function remarkToNote(p: Project, on: About, by?: string) {
  const text = remarkOn(p, on).trim()
  if (!text) return
  addNote(p, { text, on, by })
  setRemark(p, on, '')
}

/** All that is written about a thing for anybody to read: its remarks, and the notes marked for the client to see. */
export const openWords = (p: Project, on: About): string => [remarkOn(p, on), ...notesOn(p, on).flatMap((n) => (n.client ? [n.text] : []))].map((x) => x.trim()).filter(Boolean).join('; ')

/** How long ago, in a few words. */
export function ago(iso: string | undefined, now = Date.now()): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (isNaN(t)) return ''
  const d = Math.floor((now - t) / 86400000)
  if (d <= 0) {
    const h = Math.floor((now - t) / 3600000)
    return h <= 0 ? 'just now' : h === 1 ? 'an hour ago' : `${h} hours ago`
  }
  if (d === 1) return 'yesterday'
  if (d < 14) return `${d} days ago`
  if (d < 70) return `${Math.round(d / 7)} weeks ago`
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/**
 * What kind of note a line reads like: "waiting for the plumber to move the
 * pipework" is a hold-up, on the plumber. Undefined: an ordinary note.
 */
export function guessKind(text: string): { kind: NoteKind; who?: string } | undefined {
  const t = text.trim()
  const w = /^(?:still\s+)?wait(?:ing)?\s+(?:for|on)\s+(?:the\s+|a\s+)?([a-z][a-z' -]*?)(?=\s+(?:to|for|before|so|who|until|till|in|at|on|with|about|-)\b|\s*[-–—:,.;(]|$)/i.exec(t)
  if (w) {
    const who = w[1].trim().split(/\s+/).slice(0, 3).join(' ')
    return { kind: 'waiting', who: who ? who[0].toUpperCase() + who.slice(1).toLowerCase() : undefined }
  }
  if (/^(to[\s-]?do|need(s)? to|must|remember to|don'?t forget)\b/i.test(t)) return { kind: 'todo' }
  if (/^snag\b/i.test(t)) return { kind: 'snag' }
  return undefined
}

/** How many outstanding notes are waiting on each trade or person, most first. */
export function waitingOn(p: Project): { who: string; n: number }[] {
  const m = new Map<string, number>()
  for (const n of p.notebook ?? []) if (n.kind === 'waiting' && !n.done) m.set(n.who?.trim() || 'Someone', (m.get(n.who?.trim() || 'Someone') ?? 0) + 1)
  return [...m.entries()].map(([who, n]) => ({ who, n })).sort((a, b) => b.n - a.n || a.who.localeCompare(b.who))
}
