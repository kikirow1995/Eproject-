// Where the things on a job are on the site, what they are called, and what is worth saying about
// each on the way past. Shared by the 3D view, the map in its corner and whatever else asks.

import { cablePath, worldPos } from '../elec/routes'
import { type Put, bbox, centroid, closestOnSeg, dist, dot, fromSite, goingUp, levelPoints, levelWalls, norm, polyArea, roomForItem, roomsAt, stairCount, stairLayout, stairRise, sub, toSite, v } from '../geom/geom'
import { roomMiddle } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { lotName, lots } from '../model/assets'
import { findRoofWindow } from '../model/attic'
import { pointKind } from '../model/catalog'
import { groundHeight } from '../model/ground'
import { MARK_H, noteAt, subjectOf } from '../model/notes'
import { openingName } from '../model/openstyles'
import { findOpening, findRoom, findStair, findWall } from '../model/ops'
import { paperOf } from '../model/quotefor'
import { wishName } from '../model/wishes'
import type { Target } from '../model/store'
import type { Building, ID, Level, Placed, Project, Room, Selection, Stair, Vec2, Vec3 } from '../model/types'
import { frontDoor } from './look'

export interface Place {
  pos: Vec3
  item?: Placed
  levelId?: ID
  buildingId?: ID
  room?: Room
  stair?: Stair
  /** Seen from out of doors: where to stand to look up at it. */
  out?: Vec2
}

/** How far back from a building somebody stands to see its roof, metres. */
const BACK = 7

/** Something on a roof, with the place on the ground it is looked up at from: on the side of the building that it is nearest to. */
function upOnRoof(b: Building, at: { x: number; y: number; high: number }, levelId: ID, part: number): Place | null {
  const form = roofForm(b)
  const r = form?.parts[part]?.rect ?? form?.rect
  if (!r) return null
  const sides: [number, Vec2][] = [
    [at.x - r.x0, v(r.x0 - BACK, at.y)],
    [r.x1 - at.x, v(r.x1 + BACK, at.y)],
    [at.y - r.y0, v(at.x, r.y0 - BACK)],
    [r.y1 - at.y, v(at.x, r.y1 + BACK)],
  ]
  const q = toSite(b, v(at.x, at.y))
  return { pos: { x: q.x, y: at.high, z: q.y }, levelId, buildingId: b.id, out: toSite(b, sides.sort((a, c) => a[0] - c[0])[0][1]) }
}

/** What takes up a whole room or more: there is no one spot in it to mark, but where something in particular there is meant. */
const WIDE = new Set<Target['t']>(['room', 'level', 'building'])
export const hasSpot = (t: Target): boolean => !!t.at || !WIDE.has(t.t)

export function placeOf(p: Project, t: Target): Place | null {
  const of = (it: Placed | undefined, lift = 0): Place | null => {
    if (!it) return null
    const w = worldPos(p, it)
    return { pos: { ...w, y: w.y + lift }, item: it, levelId: it.levelId, buildingId: it.buildingId }
  }
  // somewhere in particular on it
  if (t.at) return of({ ...t.at, angle: 0 })
  switch (t.t) {
    case 'point':
      return of(p.points.find((x) => x.id === t.id))
    case 'board':
      return of(p.boards.find((x) => x.id === t.id))
    case 'asset': {
      const it = p.assets.find((x) => x.id === t.id)
      return of(it, (it?.ht ?? 0) / 2)
    }
    case 'obs': {
      const ob = p.observations.find((x) => x.id === t.id)
      if (!ob || !ob.buildingId || !ob.levelId || ob.x === undefined || ob.y === undefined) return null
      return of({ buildingId: ob.buildingId, levelId: ob.levelId, x: ob.x, y: ob.y, h: ob.h ?? MARK_H, angle: 0 })
    }
    case 'note': {
      const n = p.notebook?.find((x) => x.id === t.id)
      const at = n && noteAt(p, n)
      const over = at && n.on.t === 'roof' ? p.buildings.find((x) => x.id === at.buildingId) : undefined
      const under = over?.levels.find((x) => x.id === at!.levelId)
      if (over && under) return upOnRoof(over, { x: at!.x, y: at!.y, high: under.elevation + (at!.h ?? under.height) }, under.id, n!.on.part ?? 0)
      // with no mark of its own, it is where the thing is that it is about
      const on = !at && n && subjectOf(p, n.on)?.target
      return at ? of({ ...at, h: at.h ?? MARK_H, angle: 0 }) : on ? placeOf(p, on) : null
    }
    case 'wall': {
      const f = findWall(p, t.id)
      return of(f && { buildingId: f.b.id, levelId: f.l.id, x: (f.w.a.x + f.w.b.x) / 2, y: (f.w.a.y + f.w.b.y) / 2, h: MARK_H, angle: 0 })
    }
    case 'opening': {
      const f = findOpening(p, t.id)
      return of(f && { buildingId: f.b.id, levelId: f.l.id, x: f.o.x, y: f.o.y, h: f.o.sill + f.o.height / 2, angle: 0 })
    }
    case 'roofwin': {
      const f = findRoofWindow(p, t.id)
      const hole = f && roofForm(f.b)?.holes.find((x) => x.id === t.id)
      return of(f && { buildingId: f.b.id, levelId: f.l.id, x: f.w.x, y: f.w.y, h: hole ? hole.plane.at(f.w) - f.l.elevation : MARK_H, angle: 0 })
    }
    case 'roof': {
      const b = p.buildings.find((x) => x.id === t.id)
      const part = b && roofForm(b)?.parts[t.part ?? 0]
      return part ? upOnRoof(b, { x: part.at.x, y: part.at.y, high: (part.base + part.top) / 2 }, part.levelId, t.part ?? 0) : null
    }
    case 'wish':
      return of(p.wishes?.find((x) => x.id === t.id))
    case 'cable': {
      const c = p.cables.find((x) => x.id === t.id)
      if (!c) return null
      const path = cablePath(p, c, p.circuits.find((x) => x.id === c.circuitId))
      if (!path.length) return null
      const a = c.a.t === 'b' ? p.boards.find((x) => x.id === c.a.id) : p.points.find((x) => x.id === c.a.id)
      return { pos: path[Math.floor(path.length / 2)], levelId: a?.levelId, buildingId: a?.buildingId }
    }
    case 'room':
      for (const b of p.buildings)
        for (const l of b.levels) {
          const r = l.rooms.find((x) => x.id === t.id)
          if (!r) continue
          // somewhere in the room itself: the middle of an L-shaped one is outside it, and there may be another room in the middle of it
          const c = toSite(b, roomMiddle(l, r))
          return { pos: { x: c.x, y: l.elevation + 1.2, z: c.y }, levelId: l.id, buildingId: b.id, room: r }
        }
      return null
    case 'stair':
      for (const b of p.buildings)
        for (const l of b.levels) {
          const st = (l.stairs ?? []).find((x) => x.id === t.id)
          if (!st) continue
          const rise = stairRise(b, l, st)
          const c = toSite(b, centroid(stairLayout(st, stairCount(st, rise)).outline))
          return { pos: { x: c.x, y: l.elevation + rise / 2, z: c.y }, levelId: l.id, buildingId: b.id, stair: st }
        }
      return null
    case 'building': {
      const b = p.buildings.find((x) => x.id === t.id)
      if (!b) return null
      const pts = levelPoints(b.levels[0])
      const bb = bbox(pts.length ? pts : [v(0, 0), v(8, 6)])
      const c = toSite(b, v((bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2))
      return { pos: { x: c.x, y: 1.2, z: c.y }, levelId: b.levels[0].id, buildingId: b.id }
    }
    case 'level':
      for (const b of p.buildings) {
        const l = b.levels.find((x) => x.id === t.id)
        if (!l) continue
        // the middle of its biggest room, so that walking there lands indoors
        const big = [...l.rooms].filter((r) => !r.open).sort((a, c) => Math.abs(polyArea(c.poly)) - Math.abs(polyArea(a.poly)))[0]
        const pts = big ? big.poly : levelPoints(l, b)
        const c = toSite(b, big ? roomMiddle(l, big) : pts.length ? centroid(pts) : v(4, 3))
        return { pos: { x: c.x, y: l.elevation + 1.2, z: c.y }, levelId: l.id, buildingId: b.id, room: big }
      }
      return null
    case 'circuit': {
      // where the circuit starts: its board
      const c = p.circuits.find((x) => x.id === t.id)
      return of(p.boards.find((x) => x.id === c?.boardId) ?? p.points.find((x) => x.circuitId === t.id))
    }
    case 'ground':
    case 'road': {
      const g = p.buildings.find((x) => x.grounds)
      const pts = (t.t === 'ground' ? p.ground : p.roads)?.find((x) => x.id === t.id)?.pts ?? []
      if (!g || !pts.length) return null
      const c = centroid(pts)
      return { pos: { x: c.x, y: groundHeight(p, c) + 0.2, z: c.y }, levelId: g.levels[0].id, buildingId: g.id }
    }
  }
  return null
}

/** What a place on the view comes to — `point:<id>` — as something that can be selected. */
export function picked(hit: string): NonNullable<Selection> {
  const [t, id, part] = hit.split(':')
  return (part ? { t, id, part: Number(part) } : { t, id }) as NonNullable<Selection>
}

/** The storey that something picked is on. Nothing for what is laid out of doors, or for a cable, which may go through any number of them. */
export function homeOf(p: Project, { t, id }: NonNullable<Selection>): { buildingId: ID; levelId: ID } | undefined {
  const f = t === 'room' ? findRoom(p, id) : t === 'opening' ? findOpening(p, id) : t === 'wall' ? findWall(p, id) : t === 'stair' ? findStair(p, id) : t === 'roofwin' ? findRoofWindow(p, id) : undefined
  if (f) return { buildingId: f.b.id, levelId: f.l.id }
  if (t === 'note') {
    const n = p.notebook?.find((x) => x.id === id)
    return n && noteAt(p, n)
  }
  const list: { id: ID; buildingId?: ID; levelId?: ID }[] = t === 'point' ? p.points : t === 'board' ? p.boards : t === 'asset' ? p.assets : t === 'obs' ? p.observations : t === 'wish' ? (p.wishes ?? []) : []
  const it = list.find((x) => x.id === id)
  return it?.buildingId && it.levelId ? { buildingId: it.buildingId, levelId: it.levelId } : undefined
}

export function targetName(p: Project, t: Target): string {
  const named = <T extends { id: ID; name: string }>(list: T[] | undefined, other: string) => list?.find((x) => x.id === t.id)?.name || other
  switch (t.t) {
    case 'point': {
      const pt = p.points.find((x) => x.id === t.id)
      return pt ? pt.label || pointKind(pt.kind).label : 'Point'
    }
    case 'board':
      return named(p.boards, 'Board')
    case 'asset':
      return named(p.assets, 'Asset')
    case 'obs': {
      const o = p.observations.find((x) => x.id === t.id)
      return !o?.code ? 'Observation' : o.code === 'NOTE' ? 'Note' : `${o.code} observation`
    }
    case 'note':
      return 'Note'
    case 'wish': {
      const w = p.wishes?.find((x) => x.id === t.id)
      return w ? wishName(w) : 'Something here'
    }
    case 'wall':
      return 'Wall'
    case 'opening': {
      const o = findOpening(p, t.id)?.o
      return o ? openingName(o) : 'Door'
    }
    case 'roof': {
      const b = p.buildings.find((x) => x.id === t.id)
      return (b && roofForm(b)?.parts[t.part ?? 0]?.title) || 'Roof'
    }
    case 'roofwin':
      return findRoofWindow(p, t.id)?.w.kind === 'dormer' ? 'Dormer' : 'Roof window'
    case 'building':
      return named(p.buildings, 'Building')
    case 'cable':
      return 'Cable run'
    case 'circuit':
      return named(p.circuits, 'Circuit')
    case 'ground':
      return named(p.ground, 'Garden')
    case 'road':
      return named(p.roads, 'Road')
    case 'level':
      return named(p.buildings.flatMap((b) => b.levels), 'Storey')
    case 'stair':
      return named(p.buildings.flatMap((b) => b.levels.flatMap((l) => l.stairs ?? [])), 'Stairs')
    default:
      return named(p.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms)), 'Location')
  }
}

const metres = (h: number) => `${h.toFixed(2)} m`

/** One line on whatever is being looked at: "Double socket · Circuit 1 · 0.45 m". */
export function sayWhat(p: Project, s: Selection): string | undefined {
  if (!s) return undefined
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
  if (s.t === 'point') {
    const pt = p.points.find((x) => x.id === s.id)
    if (!pt) return undefined
    const k = pointKind(pt.kind)
    const c = p.circuits.find((x) => x.id === pt.circuitId)
    return join(pt.label || k.label, c?.name, k.mount === 'wall' ? metres(pt.h) : undefined)
  }
  if (s.t === 'board') {
    const b = p.boards.find((x) => x.id === s.id)
    return b && join(b.name, `${p.circuits.filter((c) => c.boardId === b.id).length || 'no'} circuits`.replace(/^1 circuits/, '1 circuit'))
  }
  if (s.t === 'asset') {
    const a = p.assets.find((x) => x.id === s.id)
    return a && join(a.name, a.tag)
  }
  if (s.t === 'obs') {
    const o = p.observations.find((x) => x.id === s.id)
    return o && join(o.code === 'NOTE' ? 'Note' : o.code || 'Observation', o.text)
  }
  if (s.t === 'wish') return join(targetName(p, { t: 'wish', id: s.id }), isToBe(p, s.id))
  if (s.t === 'stair') return targetName(p, { t: 'stair', id: s.id })
  return undefined
}

/** How one that is not there yet comes to be shown. */
function isToBe(p: Project, id: ID): string {
  const w = p.wishes?.find((x) => x.id === id)
  const on = p.shared ? w?.offer?.no : paperOf(p, id)?.number
  return [w?.ask ? (p.shared ? 'you asked for this' : 'asked for') : !p.shared || w?.offer ? 'proposed' : 'you would like this here', on && `on quote ${on}`].filter(Boolean).join(', ')
}

export interface Stop {
  b: Building
  l: Level
  r: Room
}
/**
 * Every room of the job in the order to show somebody round it: a building at a time, from the
 * ground floor up and then the cellar, and on each storey always the nearest room not yet seen.
 */
export function roundOf(p: Project): Stop[] {
  const out: Stop[] = []
  for (const b of p.buildings) {
    if (b.grounds) continue
    const up = b.levels.slice().sort(goingUp)
    let at: Vec2 | undefined
    for (const l of [...up.filter((x) => x.elevation > -0.6), ...up.filter((x) => x.elevation <= -0.6).reverse()]) {
      const left = l.rooms.filter((r) => r.poly.length >= 3).map((r) => ({ r, c: roomMiddle(l, r) }))
      // in at the front door, or else at the hall if there is one
      if (!at) {
        const door = frontDoor(b)?.room.id
        at = (left.find((x) => x.r.id === door) ?? left.find((x) => x.r.type === 'hall') ?? left[0])?.c
      }
      while (left.length) {
        let k = 0
        for (let i = 1; i < left.length; i++) if (dist(left[i].c, at!) < dist(left[k].c, at!)) k = i
        const [next] = left.splice(k, 1)
        at = next.c
        out.push({ b, l, r: next.r })
      }
    }
  }
  return out
}

/** What there is in a room: what has a name of its own, then the rest, whatever there is most of first ("4 × Double socket"), and what it is furnished with. */
export function whatIsIn(p: Project, s: Stop): string[] {
  const here = (it: Partial<Put> & { levelId?: ID }) => it.levelId === s.l.id && it.x !== undefined && it.y !== undefined && roomForItem(s.l, it as Put)?.id === s.r.id
  const count = new Map<string, number>()
  const add = (k: string) => count.set(k, (count.get(k) ?? 0) + 1)
  for (const x of p.points) if (here(x)) add(pointKind(x.kind).label)
  const things = p.assets.filter((x) => !x.pointId && !x.boardId && here(x))
  const said = (plain: boolean) => lots(things.filter((x) => !!x.plain === plain)).map(lotName)
  return [...p.boards.filter(here).map((x) => x.name), ...said(false), ...[...count].sort((a, b) => b[1] - a[1]).map(([k, n]) => (n > 1 ? `${n} × ${k}` : k)), ...said(true)]
}

/** The room at a place on the site. */
export function roomAt(b: Building, l: Level | undefined, at: { x: number; z: number }): Room | undefined {
  return l && roomsAt(l, fromSite(b, v(at.x, at.z)))[0]
}

/** A place by a wall, and the way the side of the wall it is on looks. In the building's own plan. */
export interface ByWall {
  at: Vec2
  out: Vec2
}

/**
 * The wall that something tapped is part of, and the side of it that is seen: `n` is the way the surface tapped looks.
 * A wall is told from the one it meets at a corner by that, however close to the corner the tap is. The side of a
 * doorway is part of the wall the doorway is in, on whichever side of it the onlooker is.
 */
export function wallAt(l: Level, hit: Vec2, n: Vec2, eye: Vec2): ByWall {
  const near = levelWalls(l)
    .map((w) => {
      const d = norm(sub(w.b, w.a))
      const c = closestOnSeg(hit, w.a, w.b)
      return { half: w.thickness / 2, c, n: v(-d.y, d.x) }
    })
    .filter((w) => w.c.d < w.half + 0.15)
  const off = (w: (typeof near)[number]) => Math.abs(w.c.d - w.half)
  const like = near.filter((w) => Math.abs(dot(w.n, n)) > 0.7).sort((a, b) => off(a) - off(b))[0]
  const own = like ?? near.sort((a, b) => a.c.d - b.c.d)[0]
  const way = own?.n ?? n
  const out = dot(sub(eye, hit), way) >= 0 ? way : v(-way.x, -way.y)
  // just off its face, on the side it is seen from
  const by = own ? own.half + 0.05 - dot(sub(hit, own.c.pt), out) : 0.05
  return { at: v(hit.x + out.x * by, hit.y + out.y * by), out }
}

/**
 * A place just this side of the wall somebody indoors is facing. A doorway or a window is part of the
 * wall it is in: the wall seen through it is not the one in front of them.
 */
export function facingWall(b: Building, l: Level, at: { x: number; z: number }, yaw: number, far = 12): ByWall | undefined {
  const from = fromSite(b, v(at.x, at.z))
  const to = fromSite(b, v(at.x + Math.sin(yaw) * far, at.z + Math.cos(yaw) * far))
  const r = sub(to, from)
  let near = 1
  let out = v(0, 0)
  for (const w of levelWalls(l)) {
    const q = sub(w.b, w.a)
    const den = r.x * q.y - r.y * q.x
    if (Math.abs(den) < 1e-9) continue
    const c = sub(w.a, from)
    const t = (c.x * q.y - c.y * q.x) / den
    const u = (c.x * r.y - c.y * r.x) / den
    if (t <= 0 || t >= near || u <= -0.01 || u >= 1.01) continue
    near = t
    const d = norm(q)
    out = dot(r, v(-d.y, d.x)) < 0 ? v(-d.y, d.x) : v(d.y, -d.x)
  }
  if (near === 1) return undefined
  const back = Math.max(near / 2, near - 0.3 / far)
  return { at: v(from.x + r.x * back, from.y + r.y * back), out }
}
