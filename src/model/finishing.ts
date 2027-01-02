// What the walls of a building, its rooms, its roofs and the ground round it are finished in: what there is now, putting something else on,
// and putting back what there was. The menus and the AI both do it through here, so that whatever goes with a finish is done each time: a
// copy of one that is not the app's own goes with the job, and a wall says which of the five plain facings it is nearest to, for a copy of
// the app that knows no others and for whatever is worked out from those.

import { closestOnSeg, dist, levelWalls, pointInPoly, v, type WallSeg } from '../geom/geom'
import { openRoof } from '../geom/glass'
import { clearRoof } from '../geom/oneroof'
import { roofForm, setPartRoof, type RoofPart } from '../geom/roof'
import { ROOM_TYPE } from './catalog'
import { fabricOf, takesFinish } from './fabric'
import { shares } from './facings'
import { isLine } from './ground'
import { addLib, libOf, shelfNow, thingsIn, type LibThing } from './library'
import { findRoom, findWall } from './ops'
import { faceStretch } from './refacing'
import { nearestFinish, type SurfaceUse, type TextureSpec } from './surfaces'
import type { Building, ID, Level, Project, Roof, Vec2, WallFinish } from './types'

export type Finish = LibThing & { spec: TextureSpec }
export type RoomPart = 'floor' | 'walls' | 'ceiling'
/** Something that has a finish. */
export type FinishOn =
  /** All of the outside walls of a building. */
  | { t: 'building'; id: ID }
  /** The outside of a wall that was drawn as one. */
  | { t: 'wall'; id: ID }
  /** A stretch of the outside of a storey, whatever is built along it. */
  | { t: 'side'; buildingId: ID; levelId: ID; a: Vec2; b: Vec2 }
  | { t: 'room'; id: ID; part: RoomPart }
  /** `part`: which of its roofs, in the list of them that `roofForm` makes. */
  | { t: 'roof'; id: ID; part: number }
  | { t: 'ground'; id: ID }
  | { t: 'road'; id: ID }
  /** A pillar, a beam or a section of a wall. */
  | { t: 'asset'; id: ID }
/** How much is done at once: what was pressed, as much of the house as is in line with it, all round the storey that it is on, or all that is like it. */
export type Reach = 'one' | 'side' | 'storey' | 'all'

const isFinish = (t: LibThing): t is Finish => t.kind === 'texture' && t.spec.t === 'texture'
/** Whether a finish is meant for that. */
export const isFor = (t: Finish, use: SurfaceUse): boolean => t.spec.use.includes(use)
/** What there is to choose from: the app's own, and those that somebody made, who may be whoever had the job before. `mine`: what whoever is choosing has made. */
export function finishesFor(p: Pick<Project, 'lib'> | undefined, mine?: unknown, shelf: ReadonlyMap<ID, LibThing> = shelfNow()): { app: Finish[]; own: Finish[] } {
  const others = (list: unknown) => thingsIn(list).filter(isFinish).filter((t) => !shelf.has(t.id))
  const own = others(mine)
  return { app: [...shelf.values()].filter(isFinish), own: [...own, ...others(p?.lib).filter((t) => !own.some((x) => x.id === t.id))] }
}

const placeKey = (q: Vec2) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`
/** The same for the same place, and for no other. */
export const keyOf = (on: FinishOn): string =>
  on.t === 'side' ? `side:${on.levelId}:${[placeKey(on.a), placeKey(on.b)].sort().join(':')}` : `${on.t}:${on.id}${on.t === 'room' ? `:${on.part}` : on.t === 'roof' ? `:${on.part}` : ''}`

// ───────────────────────── Where ─────────────────────────

const levelOf = (p: Project, buildingId: ID, levelId: ID) => {
  const b = p.buildings.find((x) => x.id === buildingId)
  const l = b?.levels.find((x) => x.id === levelId)
  return b && l ? { b, l } : undefined
}
/** The line that an outside wall is along, and the storey it is on. */
function lineOf(p: Project, on: FinishOn): { b: Building; l: Level; a: Vec2; b1: Vec2; wall?: ID } | undefined {
  if (on.t === 'wall') {
    const f = findWall(p, on.id)
    return f && { b: f.b, l: f.l, a: f.w.a, b1: f.w.b, wall: f.w.id }
  }
  if (on.t !== 'side') return undefined
  const f = levelOf(p, on.buildingId, on.levelId)
  return f && { ...f, a: on.a, b1: on.b }
}
/** The stretches of a storey with an outside to them that are along a line. */
const outsideOn = (l: Level, a: Vec2, b: Vec2): WallSeg[] => levelWalls(l).filter((w) => (w.out || w.faced) && shares({ a: w.a, b: w.b }, { a, b }))
/** The outside walls of a storey, a stretch at a time: all of them, or those that are meant. What is glass there is not one of them. */
export const outsideOf = (b: Building, l: Level, is: (w: WallSeg) => boolean = () => true): FinishOn[] =>
  levelWalls(l).flatMap((w) => ((w.out || w.faced) && !w.make && is(w) ? [{ t: 'side' as const, buildingId: b.id, levelId: l.id, a: v(w.a.x, w.a.y), b: v(w.b.x, w.b.y) }] : []))
const roofPart = (b: Building | undefined, n: number): RoofPart | undefined => (b ? roofForm(b)?.parts[n] : undefined)

/** The outside wall of a storey at a place on it, from end to end of what is faced the same. `out`: the way that the side of it looks which is meant. */
export function sideAt(b: Building, l: Level, at: Vec2, out?: Vec2): FinishOn | undefined {
  const w = levelWalls(l)
    .filter((x) => x.out || x.faced)
    .map((x) => ({ x, d: closestOnSeg(at, x.a, x.b).d }))
    .filter(({ x, d }) => {
      if (d > x.thickness / 2 + 0.25) return false
      const [dx, dy, L] = [x.b.x - x.a.x, x.b.y - x.a.y, dist(x.a, x.b)]
      return !out || Math.abs(dx * out.x + dy * out.y) < 0.5 * L
    })
    .sort((p, q) => p.d - q.d)[0]?.x
  return w && { t: 'side', buildingId: b.id, levelId: l.id, a: v(w.a.x, w.a.y), b: v(w.b.x, w.b.y) }
}

/** What there is of a room to put a finish on. One that is only marked out has a floor and no more, and one that is open to the roof has no ceiling. */
export function partsOf(p: Project, id: ID): RoomPart[] {
  const f = findRoom(p, id)
  if (!f) return []
  if (f.r.open || f.r.source === 'zone') return ['floor']
  return f.l.attic || openRoof(f.b, f.l, f.r) ? ['floor', 'walls'] : ['floor', 'walls', 'ceiling']
}

/** Whether a part of the building that was put in by itself is seen from indoors. */
function insideOf(p: Project, id: ID): boolean {
  const a = p.assets.find((x) => x.id === id)
  const l = a && levelOf(p, a.buildingId, a.levelId)?.l
  // what is on a wall is seen from the side that its front is on
  const q = a && v(a.x - Math.sin(a.angle) * (a.d / 2 + 0.05), a.y + Math.cos(a.angle) * (a.d / 2 + 0.05))
  return !!l && !!q && l.rooms.some((r) => pointInPoly(q, r.poly))
}
/** What a finish is there for, which is what is offered for it. */
export function usedFor(p: Project, on: FinishOn): SurfaceUse {
  // what is underfoot out of doors is the ground, whether or not it was drawn as a room
  if (on.t === 'room') return on.part === 'walls' ? 'inside' : on.part === 'floor' && findRoom(p, on.id)?.r.type === 'outdoor' ? 'ground' : on.part
  if (on.t === 'roof') return 'roof'
  if (on.t === 'road') return 'ground'
  if (on.t === 'asset') return insideOf(p, on.id) ? 'inside' : 'outside'
  // a fence and a garden wall are put up, and not laid
  if (on.t === 'ground') return isLine(p.ground?.find((x) => x.id === on.id) ?? { kind: 'lawn' }) ? 'outside' : 'ground'
  return 'outside'
}

/** Whether it is still there, and has an outside if it is that which is meant. */
export function isThere(p: Project, on: FinishOn): boolean {
  switch (on.t) {
    case 'building':
      return p.buildings.some((b) => b.id === on.id && !b.grounds)
    case 'room':
      return partsOf(p, on.id).includes(on.part)
    case 'roof': {
      const x = roofPart(p.buildings.find((b) => b.id === on.id), on.part)
      return !!x && !x.fixed
    }
    case 'ground':
      return !!p.ground?.some((g) => g.id === on.id)
    case 'road':
      return !!p.roads?.some((r) => r.id === on.id)
    case 'asset':
      return p.assets.some((a) => a.id === on.id && takesFinish(a))
    default: {
      const f = lineOf(p, on)
      return !!f && outsideOn(f.l, f.a, f.b1).length > 0
    }
  }
}

/** What a place is called, on its own or in the middle of a line. */
export function placeName(p: Project, on: FinishOn): string {
  const of = (id: ID) => p.buildings.find((x) => x.id === id)
  const several = p.buildings.filter((b) => !b.grounds).length > 1
  switch (on.t) {
    case 'building':
      return several ? `Outside walls of ${of(on.id)?.name ?? ''}` : 'Outside walls'
    case 'room': {
      const r = findRoom(p, on.id)?.r
      return `${r?.name || (r ? ROOM_TYPE[r.type]?.label : '') || 'Room'} ${on.part}`
    }
    case 'roof': {
      const x = roofPart(of(on.id), on.part)
      return x?.title || 'Roof'
    }
    case 'ground':
      return p.ground?.find((g) => g.id === on.id)?.name ?? ''
    case 'road':
      return p.roads?.find((r) => r.id === on.id)?.name ?? ''
    case 'asset':
      return p.assets.find((a) => a.id === on.id)?.name ?? ''
    default:
      return 'Outside of this wall'
  }
}

/** The ways that more than one can be done at once, with what each is called. Only where there is more than the one. */
export function reachesOf(p: Project, on: FinishOn): { id: Reach; label: string }[] {
  const out: { id: Reach; label: string }[] = []
  const more = (id: Reach) => placesOf(p, on, id).length > 1
  switch (on.t) {
    case 'wall':
    case 'side':
      out.push({ id: 'one', label: 'This wall' })
      // with the one storey these are the wall itself, and all of them
      if (more('side')) out.push({ id: 'side', label: 'This side' }, { id: 'storey', label: 'This storey' })
      out.push({ id: 'all', label: 'All walls' })
      return out
    case 'room':
      return more('all') ? [{ id: 'one', label: 'This room' }, { id: 'all', label: 'All on this floor' }] : []
    case 'roof':
      return more('all') ? [{ id: 'one', label: 'This roof' }, { id: 'all', label: 'All roofs' }] : []
    case 'ground':
    case 'road':
    case 'asset':
      return more('all') ? [{ id: 'one', label: 'This one' }, { id: 'all', label: 'All like it' }] : []
    default:
      return out
  }
}

/** Everything that is done with it. */
export function placesOf(p: Project, on: FinishOn, reach: Reach): FinishOn[] {
  if (reach === 'one') return [on]
  switch (on.t) {
    case 'wall':
    case 'side': {
      const f = lineOf(p, on)
      if (!f) return [on]
      if (reach === 'all') return [{ t: 'building', id: f.b.id }]
      if (reach === 'storey') return outsideOf(f.b, f.l)
      // the same side of the house on the other storeys, whatever it is made up of there
      const up = f.b.levels.filter((l) => l !== f.l && !l.attic).flatMap((l) => {
        const w = outsideOn(l, f.a, f.b1)
        return w.map((x): FinishOn => ({ t: 'side', buildingId: f.b.id, levelId: l.id, a: v(x.a.x, x.a.y), b: v(x.b.x, x.b.y) }))
      })
      return [on, ...up]
    }
    case 'room': {
      const f = findRoom(p, on.id)
      const rooms = f?.l.rooms.filter((r) => r.id === on.id || (!!r.open === !!f.r.open && partsOf(p, r.id).includes(on.part))) ?? []
      return rooms.map((r) => ({ t: 'room', id: r.id, part: on.part }))
    }
    case 'roof': {
      const parts = p.buildings.filter((b) => b.id === on.id).flatMap((b) => roofForm(b)?.parts ?? [])
      // the glass over a conservatory is not one of them, unless it is that which is being changed
      const like = parts.map((x, part) => ({ x, part })).filter(({ x, part }) => part === on.part || (!x.fixed && !(x.room && clearRoof(x.roof))))
      // the main one first: the rest go by that where they can
      return like.sort((q, r) => Number(r.x.main) - Number(q.x.main)).map(({ part }) => ({ t: 'roof', id: on.id, part }))
    }
    case 'ground': {
      const kind = p.ground?.find((g) => g.id === on.id)?.kind
      return (p.ground ?? []).filter((g) => g.kind === kind).map((g) => ({ t: 'ground', id: g.id }))
    }
    case 'road': {
      const kind = p.roads?.find((r) => r.id === on.id)?.kind
      return (p.roads ?? []).filter((r) => r.kind === kind).map((r) => ({ t: 'road', id: r.id }))
    }
    case 'asset': {
      const a = p.assets.find((x) => x.id === on.id)
      return p.assets.filter((x) => x.id === on.id || (x.lib === a?.lib && x.buildingId === a?.buildingId)).map((x) => ({ t: 'asset', id: x.id }))
    }
    default:
      return [on]
  }
}

// ───────────────────────── What there is ─────────────────────────

/** What somebody has chosen for it: the id of a finish or, for a building, one of the five plain facings. Undefined where it has what such a place has by itself. */
export function finishAt(p: Project, on: FinishOn): ID | WallFinish | undefined {
  switch (on.t) {
    case 'building': {
      const b = p.buildings.find((x) => x.id === on.id)
      return b?.clad ?? b?.finish ?? 'brick'
    }
    case 'room':
      return findRoom(p, on.id)?.r[on.part]
    case 'roof': {
      const x = roofPart(p.buildings.find((b) => b.id === on.id), on.part)
      return x?.own || x?.main ? x.roof.cover : undefined
    }
    case 'ground':
      return p.ground?.find((g) => g.id === on.id)?.look
    case 'road':
      return p.roads?.find((r) => r.id === on.id)?.look
    case 'asset':
      return p.assets.find((a) => a.id === on.id)?.faced
    default: {
      const f = lineOf(p, on)
      if (!f) return undefined
      const own = f.wall && f.l.walls.find((w) => w.id === f.wall)?.clad
      return own || outsideOn(f.l, f.a, f.b1).find((w) => w.clad)?.clad
    }
  }
}
/** And what is to be seen there: that, or else what it goes by. */
export function seenAt(p: Project, on: FinishOn): ID | WallFinish | undefined {
  const own = finishAt(p, on)
  if (own || on.t === 'room' || on.t === 'ground' || on.t === 'road' || on.t === 'building' || on.t === 'asset') return own
  if (on.t === 'roof') return roofPart(p.buildings.find((b) => b.id === on.id), on.part)?.cover
  const f = lineOf(p, on)
  return f && finishAt(p, { t: 'building', id: f.b.id })
}

// ───────────────────────── Another ─────────────────────────

const isPlain = (x: Finish | WallFinish): x is WallFinish => typeof x === 'string'

/** Face the outside of what is along a line. A wall that was drawn says so itself, and for the walls round the rooms it is put down beside them. */
function face(l: Level, a: Vec2, b: Vec2, clad: ID | undefined, only?: ID) {
  const line = { a: v(a.x, a.y), b: v(b.x, b.y) }
  const long = dist(line.a, line.b)
  const drawn = l.walls.filter((w) => {
    if (only) return w.id === only
    const o = shares({ a: w.a, b: w.b }, line)
    // a garden wall that goes on from the corner of the house only touches it
    return !!o && o[1] - o[0] > Math.min(0.3, dist(w.a, w.b) / 2, long / 2)
  })
  for (const w of drawn) {
    if (clad) w.clad = clad
    else delete w.clad
  }
  faceStretch(l, line)
  if (!clad || only) return
  const done = drawn.flatMap((w) => {
    const o = shares(line, { a: w.a, b: w.b })
    return o ? [o] : []
  })
  let from = 0
  for (const [s, e] of [...done.sort((p, q) => p[0] - q[0]), [long, long] as [number, number]]) {
    const at = (t: number) => v(line.a.x + ((line.b.x - line.a.x) * t) / long, line.a.y + ((line.b.y - line.a.y) * t) / long)
    if (s - from > 0.05) faceStretch(l, { a: at(from), b: at(s) }, clad)
    from = Math.max(from, e)
  }
}

/** A roof in something else, with nothing left on it of what it had. */
function coveredIn(roof: Roof, x: Finish | undefined): Roof {
  const { cover: _cover, clear: _clear, ...rest } = roof
  if (!x) return rest
  const next: Roof = { ...rest, cover: x.id }
  // those that come with the app are known by their names, before the library has been fetched
  return x.spec.clear && !clearRoof(next) ? { ...next, clear: true } : next
}

/**
 * Put a finish on something, on a job that is being changed: one out of the library, one of the five plain facings for the walls of a
 * building, or nothing, for it to have what such a place has by itself. `others`: where whatever goes with it is to be had.
 */
export function putFinish(d: Project, on: FinishOn, x: Finish | WallFinish | undefined, others: Iterable<LibThing> = []): void {
  if (x && !isPlain(x)) addLib(d, x, others)
  const thing = x && !isPlain(x) ? x : undefined
  switch (on.t) {
    case 'building': {
      const b = d.buildings.find((q) => q.id === on.id)
      if (!b) return
      if (thing) {
        b.clad = thing.id
        b.finish = nearestFinish(thing.spec)
      } else {
        delete b.clad
        b.finish = x ? (x as WallFinish) : 'brick'
      }
      // all of them: one that was faced by itself is one of them
      for (const l of b.levels) {
        for (const w of l.walls ?? []) if (w.clad) delete w.clad
        if (l.facings) delete l.facings
      }
      return
    }
    case 'wall':
    case 'side': {
      const f = lineOf(d, on)
      if (f) face(f.l, f.a, f.b1, thing?.id, f.wall)
      return
    }
    case 'room': {
      const r = findRoom(d, on.id)?.r
      if (!r) return
      if (thing) r[on.part] = thing.id
      else delete r[on.part]
      return
    }
    case 'roof': {
      const b = d.buildings.find((q) => q.id === on.id)
      const part = roofPart(b, on.part)
      if (!b || !part) return
      if (part.main && b.roof) {
        b.roof = coveredIn(b.roof, thing)
        return
      }
      const next = coveredIn(part.roof, thing)
      // one that is covered as the main one is goes on being so, and one that was worked out for it goes on being worked out
      const main = b.roof?.cover && !clearRoof(b.roof) && (next.kind === 'flat') === (b.roof.kind === 'flat') ? b.roof.cover : undefined
      if (thing && thing.id === main) delete next.cover
      if (!part.own && !next.cover) return
      setPartRoof(b, part, next)
      return
    }
    case 'ground':
    case 'road': {
      const g = (on.t === 'ground' ? d.ground : d.roads)?.find((q) => q.id === on.id)
      if (!g) return
      if (thing) g.look = thing.id
      else delete g.look
      return
    }
    case 'asset': {
      const a = d.assets.find((q) => q.id === on.id)
      if (a && thing) a.faced = thing.id
      else if (a) delete a.faced
    }
  }
}

/** Put back what a place had at another time: `p` is the job as it was then. */
export function putBack(d: Project, on: FinishOn, p: Project): void {
  const again = (id: ID | undefined) => {
    const t = libOf(p, id)
    if (t) addLib(d, t, p.lib ?? [])
  }
  if (!isThere(p, on)) return
  switch (on.t) {
    case 'building': {
      const [was, b] = [p, d].map((q) => q.buildings.find((x) => x.id === on.id))
      if (!was || !b) return
      again(was.clad)
      Object.assign(b, { finish: was.finish, clad: was.clad })
      for (const k of ['finish', 'clad'] as const) if (b[k] === undefined) delete b[k]
      for (const l of b.levels) {
        const old = was.levels.find((x) => x.id === l.id)
        for (const w of l.walls ?? []) {
          const clad = old?.walls?.find((x) => x.id === w.id)?.clad
          again(clad)
          if (clad) w.clad = clad
          else if (w.clad) delete w.clad
        }
        for (const f of old?.facings ?? []) again(f.clad)
        if (old?.facings) l.facings = old.facings.map((f) => ({ a: v(f.a.x, f.a.y), b: v(f.b.x, f.b.y), clad: f.clad }))
        else if (l.facings) delete l.facings
      }
      return
    }
    case 'wall':
    case 'side': {
      const f = lineOf(p, on)
      const now = lineOf(d, on)
      if (!f || !now) return
      face(now.l, now.a, now.b1, undefined, now.wall)
      if (on.t === 'wall') {
        const clad = f.l.walls.find((w) => w.id === on.id)?.clad
        again(clad)
        if (clad) face(now.l, now.a, now.b1, clad, now.wall)
      }
      // it may have been in more than one
      for (const w of outsideOn(f.l, f.a, f.b1)) {
        if (!w.clad || (on.t === 'wall' && f.l.walls.some((x) => x.id === on.id && x.clad))) continue
        again(w.clad)
        const o = shares({ a: f.a, b: f.b1 }, { a: w.a, b: w.b })
        const at = (s: number) => v(f.a.x + ((f.b1.x - f.a.x) * s) / dist(f.a, f.b1), f.a.y + ((f.b1.y - f.a.y) * s) / dist(f.a, f.b1))
        if (o) face(now.l, at(o[0]), at(o[1]), w.clad)
      }
      return
    }
    case 'roof': {
      const [was, b] = [p, d].map((q) => q.buildings.find((x) => x.id === on.id))
      const [old, part] = [roofPart(was, on.part), roofPart(b, on.part)]
      if (!was || !b || !old || !part) return
      again(old.roof.cover)
      if (!old.own && !old.main && part.own) return setPartRoof(b, part, null)
      const { cover: _c, clear: _s, ...rest } = part.roof
      const next: Roof = { ...rest, ...(old.roof.cover ? { cover: old.roof.cover } : {}), ...(old.roof.clear ? { clear: true as const } : {}) }
      if (part.main && b.roof) b.roof = next
      else if (part.own) setPartRoof(b, part, next)
      return
    }
    default: {
      const id = finishAt(p, on)
      again(id)
      if (on.t === 'room') {
        const r = findRoom(d, on.id)?.r
        if (r && id) r[on.part] = id
        else if (r) delete r[on.part]
        return
      }
      if (on.t === 'asset') {
        const a = d.assets.find((q) => q.id === on.id)
        if (a && id) a.faced = id
        else if (a) delete a.faced
        return
      }
      const g = (on.t === 'ground' ? d.ground : d.roads)?.find((q) => q.id === on.id)
      if (g && id) g.look = id
      else if (g) delete g.look
    }
  }
}

/** What a place is said to have where nobody has chosen anything for it. */
export function byItself(p: Project, on: FinishOn): string {
  if (on.t === 'wall' || on.t === 'side') return 'As the rest'
  if (on.t === 'asset') {
    const a = p.assets.find((x) => x.id === on.id)
    return fabricOf(a)?.form !== 'block' ? 'Its own colour' : insideOf(p, on.id) ? 'Plastered' : 'As the house'
  }
  // the wall behind a room of glass is the outside of the house: its bricks show in there until something is put on them
  if (on.t === 'room' && on.part === 'walls' && findRoom(p, on.id)?.r.make) return 'As built'
  if (on.t === 'room' && on.part !== 'floor') return 'Plain white'
  const b = on.t === 'roof' ? p.buildings.find((x) => x.id === on.id) : undefined
  return b?.roof && !roofPart(b, on.t === 'roof' ? on.part : 0)?.main ? 'As the main roof' : 'None chosen'
}
