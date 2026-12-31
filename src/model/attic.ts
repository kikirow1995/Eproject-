// Keeping the attic in step with the roof over it. Every pitched roof with
// room to work under it has an attic: a storey with its own rooms, which rises
// and falls, and spreads and shrinks, as the roof is altered.

import { current, type Draft, isDraft, produce } from 'immer'
import { bbox, polyArea, dist, pointInPoly, sideAttic, sideAtticOver } from '../geom/geom'
import { ATTIC_HEAD, ATTIC_LEAST, atticOf, atticUnder, atticsOf, headAt, headUnder, roofSpace, sideSpace, storeys, type RoofSpace } from '../geom/attic'
import { mayOpen, openHead } from '../geom/glass'
import { roofForm, roofLevel } from '../geom/roof'
import { fitRoofWindow, newRoofWindow } from '../geom/roofwindows'
import { ceilingJoists } from '../geom/voids'
import { pointKind } from './catalog'
import { uid } from './ops'
import type { Building, ID, Level, Project, RoofWindow, Room, Vec2 } from './types'

/**
 * The building itself, as long as nothing in it has been touched yet. The roof worked out from it is then the one that
 * is kept for it, and not worked out again for every question asked while a change is being made.
 */
const asKept = <T,>(x: T): T => (isDraft(x) ? current(x as Draft<T>) : x)

const same = (a: Vec2[], b: Vec2[]) => a.length === b.length && a.every((q, i) => dist(q, b[i]) < 0.002)
const copy = (poly: Vec2[]) => poly.map((q) => ({ x: q.x, y: q.y }))
const bySize = (list: Vec2[][]) => [...list].sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)))

/** What a room of an attic is called until it is given a name: after the part of the building it is over, off the main one. */
function atticName(b: Building, over: ID | undefined, poly: Vec2[], n: number): string {
  if (!over) return n ? `Attic ${n + 1}` : 'Attic'
  const bb = bbox(poly)
  const mid = { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 }
  const parts = roofForm(b)?.parts.filter((x) => x.levelId === over && x.lower && !x.room) ?? []
  const part = parts.find((x) => mid.x >= x.rect.x0 && mid.x <= x.rect.x1 && mid.y >= x.rect.y0 && mid.y <= x.rect.y1) ?? parts.find((x) => pointInPoly(x.at, poly))
  return `${part?.name ?? 'Side'} attic`
}
const AS_LAID = /^Attic( \d+)?$| attic$/
const roomFor = (b: Building, over: ID | undefined, poly: Vec2[], n: number): Room => ({ id: uid(), name: atticName(b, over, poly, n), type: 'loft', poly: copy(poly) })
/** What an attic over lower roofs is called: the part it is over, where that is all it is over. */
const sideName = (rooms: Room[]) => (rooms.length === 1 ? rooms[0].name : 'Lower attics')

/** A storey drawn by hand to stand for the loft, from before there were attics. */
export const drawnLoft = (b: Building): Level | undefined => {
  const all = storeys(b)
  if (all.length < 2 || atticOf(b)) return undefined
  const top = all.reduce((m, l) => (l.elevation > m.elevation ? l : m))
  return /\b(loft|attic|roof ?space)\b/i.test(top.name) || top.rooms.some((r) => r.type === 'loft') ? top : undefined
}

/** Whether a building could have an attic and has not got one. */
export function canHaveAttic(b: Building): boolean {
  if (b.grounds || atticOf(b)) return false
  const s = roofSpace(b)
  return !!s && s.height >= ATTIC_LEAST
}

/** The storey an attic is laid out as: under the main roof, or (with `over`) under the lower roofs of a storey. */
function lay(b: Building, s: RoofSpace, under: Level, over?: ID, low?: boolean): Level {
  const laid = bySize(s.outlines)
  const rooms = laid.map((poly, n) => roomFor(b, over, poly, n))
  const l: Level = {
    id: uid(),
    name: over ? sideName(rooms) : 'Attic',
    elevation: s.elevation,
    height: s.height,
    rooms,
    openings: [],
    walls: [],
    stairs: [],
    floor: 'timber',
    // its floor is the ceiling joists that are there already
    joists: ceilingJoists(under),
    attic: { laid: laid.map(copy), ...(over ? { over } : {}), ...(low ? { low } : {}) },
  }
  b.levels.push(l)
  return l
}

/** Put an attic under a building's roof. */
export function addAttic(b: Building): Level | undefined {
  if (!canHaveAttic(b)) return undefined
  const s = roofSpace(b)!
  delete b.noAttic
  return lay(b, s, roofLevel(b)!)
}

/** Whether the roof over the lower parts of a storey could have an attic under it, and has not got one. */
export function canHaveSideAttic(b: Building, levelId: ID): boolean {
  const l = b.levels.find((x) => x.id === levelId)
  return !!l && !b.grounds && !sideAtticOver(b, l) && !!sideSpace(b, l, ATTIC_LEAST)
}

/** Put an attic under the lower roofs of a storey: over an extension, a porch or a garage built on to the side. */
export function addSideAttic(b: Building, levelId: ID): Level | undefined {
  if (!canHaveSideAttic(b, levelId)) return undefined
  const under = b.levels.find((x) => x.id === levelId)!
  b.noAtticOver = (b.noAtticOver ?? []).filter((x) => x !== levelId)
  if (!b.noAtticOver.length) delete b.noAtticOver
  // over every part with the headroom one is given unasked; if there is none of those, wherever there is room at all
  const good = sideSpace(b, under, ATTIC_HEAD)
  return lay(b, good ?? sideSpace(b, under, ATTIC_LEAST)!, under, levelId, !good)
}

// ───────────────────────── Roof windows and dormers ─────────────────────────

export function findRoofWindow(p: Project, id: ID): { b: Building; l: Level; w: RoofWindow } | undefined {
  for (const b of p.buildings) for (const l of b.levels) for (const w of l.roofWindows ?? []) if (w.id === id) return { b, l, w }
  return undefined
}

/** The place nearest to one asked for that a roof window or a dormer will go in. */
export function placeInSlope(b: Building, l: Level, w: RoofWindow): Vec2 | null {
  const form = roofForm(b)
  if (!form || !l.attic) return null
  const q = fitRoofWindow(form.over, l, atticUnder(form, l), w, (at) => l.rooms.some((r) => pointInPoly(at, r.poly)))
  return q && { x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 }
}

/** Let a window into the slope over a place in an attic, or build a dormer out of it. */
export function addRoofWindow(b: Building, l: Level, kind: RoofWindow['kind'], at: Vec2): RoofWindow | undefined {
  const w: RoofWindow = { id: uid(), x: at.x, y: at.y, ...newRoofWindow(kind, l) }
  let q = placeInSlope(b, l, w)
  // a small roof takes a small dormer
  while (!q && w.width > 0.7) {
    w.width = Math.round((w.width - 0.2) * 100) / 100
    if (kind === 'window') w.height = Math.max(0.6, Math.round((w.height - 0.2) * 100) / 100)
    q = placeInSlope(b, l, w)
  }
  if (!q) return undefined
  w.x = q.x
  w.y = q.y
  l.roofWindows = [...(l.roofWindows ?? []), w]
  return w
}

/** Turn a loft drawn as an ordinary storey into the attic under the roof, keeping everything in it. */
export function makeAttic(b: Building, levelId: ID): boolean {
  const l = b.levels.find((x) => x.id === levelId)
  if (!l || l.attic || atticOf(b)) return false
  l.attic = { laid: [] }
  delete b.noAttic
  if (!roofSpace(b)) {
    delete l.attic
    return false
  }
  l.floor ??= 'timber'
  return true
}

/** Nothing has been put in it, drawn in it or written about it: there is nothing of it to put on paper. */
export function untouched(p: Project, l: Level): boolean {
  if (l.walls.length || l.openings.length || l.stairs.length || l.underlay || l.roofWindows?.length) return false
  if (l.rooms.some((r) => r.notes || !AS_LAID.test(r.name))) return false
  const on = (list: { levelId?: ID }[]) => list.some((x) => x.levelId === l.id)
  if (on(p.points) || on(p.boards) || on(p.assets) || on(p.observations)) return false
  const ids = new Set<ID>([l.id, ...l.rooms.map((r) => r.id)])
  return !(p.notebook ?? []).some((n) => 'id' in n.on && ids.has(n.on.id as ID))
}

/** Nor has anybody chosen what it is finished in, or what it is, taken a photo of it or asked for anything up there: it can come and go with the roof. */
function spare(p: Project, l: Level): boolean {
  if (!untouched(p, l) || l.facings?.length || l.rooms.some((r) => r.floor || r.walls || r.ceiling || r.type !== 'loft')) return false
  if ((p.wishes ?? []).some((w) => w.levelId === l.id)) return false
  const ids = new Set<ID | undefined>([l.id, ...l.rooms.map((r) => r.id)])
  return !(p.photos ?? []).some((x) => ids.has(x.on.id))
}

/** Bring one building's attics into line with its roofs. `was` is the building before whatever has just been done to it. */
function settle(p: Project, b: Building, was: Building | undefined) {
  const space = b.grounds ? null : roofSpace(asKept(b))
  const l = atticOf(b)
  if (l) fit(p, b, was, l, space && space.height >= ATTIC_LEAST ? space : null)
  else if (space && !b.noAttic && space.height >= ATTIC_HEAD && !drawnLoft(b)) addAttic(b)
  // and over the lower roofs, one for each storey that has any
  const top = roofLevel(b)
  for (const x of b.levels.filter(sideAttic)) {
    const under = b.levels.find((q) => q.id === x.attic!.over)
    if (under && under.id !== top?.id) continue
    // what was a lower roof is the main one now: whatever is up there is in the attic under that
    const main = atticOf(b)
    if (spare(p, x) || !main) {
      if (main || spare(p, x)) b.levels = b.levels.filter((q) => q.id !== x.id)
      else delete x.attic!.over
      continue
    }
    for (const list of [p.points, p.boards, p.assets, p.observations, p.wishes ?? []] as { levelId?: ID }[][]) for (const it of list) if (it.levelId === x.id) it.levelId = main.id
    b.levels = b.levels.filter((q) => q.id !== x.id)
  }
  for (const under of b.levels.filter((q) => !q.attic && q.id !== top?.id)) {
    const side = sideAtticOver(b, under)
    const room = b.grounds ? null : sideSpace(asKept(b), asKept(under), side?.attic!.low ? ATTIC_LEAST : ATTIC_HEAD)
    if (side) fit(p, b, was, side, room ?? sideSpace(asKept(b), asKept(under), ATTIC_LEAST), !room)
    else if (room && !b.noAtticOver?.includes(under.id)) lay(b, room, under, under.id)
  }
  hang(p, b, was)
}

/** What hangs in a room that is open up to its roof, as a conservatory is, goes up and down with that; and to the ceiling and back where the room is made one or the other. */
function hang(p: Project, b: Building, was: Building | undefined) {
  if (!was || !(mayOpen(b) || mayOpen(was))) return
  const now = asKept(b)
  for (const pt of p.points) {
    const old = pt.buildingId === b.id && pointKind(pt.kind).mount === 'ceiling' ? lastPoints?.get(pt.id) : undefined
    const [l, before] = [now.levels.find((x) => x.id === pt.levelId), was.levels.find((x) => x.id === old?.levelId)]
    // one that has been given a height of its own keeps it
    if (!old || pt.h !== old.h || !l || l.attic || !before || Math.abs(old.h - headAt(was, before, old)) > 0.03) continue
    if (openHead(now, l, pt) === undefined && openHead(was, before, old) === undefined) continue
    const head = Math.round(headAt(now, l, pt) * 1000) / 1000
    if (pt.h !== head) pt.h = head
  }
}

/** Put one attic back in step with the space there is for it, or take it out where there is none and nothing in it. */
function fit(p: Project, b: Building, was: Building | undefined, l: Level, space: RoofSpace | null, short = false) {
  if (!space || short) {
    const goes = spare(p, l)
    if (goes) b.levels = b.levels.filter((x) => x.id !== l.id)
    if (!space || goes) return
  }
  const over = l.attic!.over
  if (l.elevation !== space.elevation) l.elevation = space.elevation
  if (l.height !== space.height) l.height = space.height
  // the rooms follow the walls below only while they are still as they were laid out
  const laid = l.attic!.laid
  const want = bySize(space.outlines)
  const own = l.rooms
  const called = over !== undefined && l.name === sideName(own)
  if (!l.walls.length && laid.length && own.length === laid.length && own.every((r, i) => same(r.poly, laid[i])) && !(want.length === laid.length && want.every((q, i) => same(q, laid[i])))) {
    want.forEach((poly, i) => {
      if (own[i]) {
        own[i].poly = copy(poly)
        if (over && AS_LAID.test(own[i].name)) own[i].name = atticName(b, over, poly, i)
      } else own.push(roomFor(b, over, poly, i))
    })
    own.length = Math.min(own.length, want.length)
    l.attic!.laid = want.map(copy)
    if (called) l.name = sideName(own)
  }
  // what hangs from the slope goes up and down with it, and nothing is left sticking out through the tiles
  const before = was?.levels.find((x) => x.id === l.id)
  const form = roofForm(asKept(b))
  for (const pt of p.points) {
    if (pt.levelId !== l.id) continue
    const head = Math.round(headUnder(form, l, pt) * 1000) / 1000
    if (pointKind(pt.kind).mount === 'ceiling') {
      const old = before && lastPoints?.get(pt.id)
      const followed = old && was && before ? pt.h === old.h && Math.abs(old.h - headAt(was, before, old)) < 0.03 : false
      if (followed && pt.h !== head) pt.h = head
    }
    if (pt.h > head) pt.h = Math.max(0.05, head)
  }
  for (const bd of p.boards) {
    if (bd.levelId !== l.id) continue
    const head = headUnder(form, l, bd)
    if (bd.h > head) bd.h = Math.max(0.05, Math.round(head * 1000) / 1000)
  }
}

let lastPoints: Map<ID, Project['points'][number]> | undefined

/** After any change: every building that has been altered, or whose attic has had something moved in it, is put right. */
export function settleAttics(next: Project, prev?: Project): Project {
  const moved = prev && next.points === prev.points && next.boards === prev.boards ? undefined : new Set([...next.points, ...next.boards].map((x) => x.levelId))
  const due = next.buildings.filter((b) => {
    if (b.grounds) return false
    const old = prev?.buildings.find((x) => x.id === b.id)
    if (old !== b) return !!b.roof || atticsOf(b).length > 0 || mayOpen(b)
    return atticsOf(b).some((l) => moved?.has(l.id)) || (!!moved && mayOpen(b) && b.levels.some((l) => moved.has(l.id)))
  })
  if (!due.length) return next
  lastPoints = prev ? new Map(prev.points.map((x) => [x.id, x])) : undefined
  const ids = new Set(due.map((b) => b.id))
  const out = produce(next, (d) => {
    for (const b of d.buildings) if (ids.has(b.id)) settle(d, b, prev?.buildings.find((x) => x.id === b.id))
  })
  lastPoints = undefined
  return out
}
