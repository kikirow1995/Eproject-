// Keeping the attic in step with the roof over it. Every pitched roof with
// room to work under it has an attic: a storey with its own rooms, which rises
// and falls, and spreads and shrinks, as the roof is altered.

import { produce } from 'immer'
import { polyArea, dist } from '../geom/geom'
import { ATTIC_HEAD, ATTIC_LEAST, atticOf, headAt, headUnder, roofSpace, storeys } from '../geom/attic'
import { roofForm, roofLevel } from '../geom/roof'
import { ceilingJoists } from '../geom/voids'
import { pointKind } from './catalog'
import type { Building, ID, Level, Project, Room, Vec2 } from './types'

const uid = (): ID => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
const same = (a: Vec2[], b: Vec2[]) => a.length === b.length && a.every((q, i) => dist(q, b[i]) < 0.002)
const copy = (poly: Vec2[]) => poly.map((q) => ({ x: q.x, y: q.y }))
const roomFor = (poly: Vec2[], n: number): Room => ({ id: uid(), name: n ? `Attic ${n + 1}` : 'Attic', type: 'loft', poly: copy(poly) })
const bySize = (list: Vec2[][]) => [...list].sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)))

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

/** Put an attic under a building's roof. */
export function addAttic(b: Building): Level | undefined {
  if (!canHaveAttic(b)) return undefined
  const s = roofSpace(b)!
  const top = roofLevel(b)!
  const laid = bySize(s.outlines)
  const l: Level = {
    id: uid(),
    name: 'Attic',
    elevation: s.elevation,
    height: s.height,
    rooms: laid.map(roomFor),
    openings: [],
    walls: [],
    stairs: [],
    floor: 'timber',
    // its floor is the ceiling joists that are there already
    joists: ceilingJoists(top),
    attic: { laid: laid.map(copy) },
  }
  delete b.noAttic
  b.levels.push(l)
  return l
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

/** Nothing has been put in it, drawn in it or written about it: it can come and go with the roof. */
function untouched(p: Project, l: Level): boolean {
  if (l.walls.length || l.openings.length || l.stairs.length || l.underlay) return false
  if (l.rooms.some((r) => r.notes || !/^Attic( \d+)?$/.test(r.name))) return false
  const on = (list: { levelId?: ID }[]) => list.some((x) => x.levelId === l.id)
  if (on(p.points) || on(p.boards) || on(p.assets) || on(p.observations)) return false
  const ids = new Set<ID>([l.id, ...l.rooms.map((r) => r.id)])
  return !(p.notebook ?? []).some((n) => 'id' in n.on && ids.has(n.on.id as ID))
}

/** Bring one building's attic into line with its roof. `was` is the building before whatever has just been done to it. */
function settle(p: Project, b: Building, was: Building | undefined) {
  const space = b.grounds ? null : roofSpace(b)
  let l = atticOf(b)
  if (!l) {
    if (!space || b.noAttic || space.height < ATTIC_HEAD || drawnLoft(b)) return
    l = addAttic(b)
    return
  }
  if (!space || space.height < ATTIC_LEAST) {
    if (untouched(p, l)) b.levels = b.levels.filter((x) => x !== l && x.id !== l!.id)
    return
  }
  if (l.elevation !== space.elevation) l.elevation = space.elevation
  if (l.height !== space.height) l.height = space.height
  // the rooms follow the walls below only while they are still as they were laid out
  const laid = l.attic!.laid
  const want = bySize(space.outlines)
  const own = l.rooms
  if (!l.walls.length && laid.length && own.length === laid.length && own.every((r, i) => same(r.poly, laid[i])) && !(want.length === laid.length && want.every((q, i) => same(q, laid[i])))) {
    want.forEach((poly, i) => {
      if (own[i]) own[i].poly = copy(poly)
      else own.push(roomFor(poly, i))
    })
    own.length = Math.min(own.length, want.length)
    l.attic!.laid = want.map(copy)
  }
  // what hangs from the slope goes up and down with it, and nothing is left sticking out through the tiles
  const before = was && atticOf(was)
  const form = roofForm(b)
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
    if (old !== b) return !!b.roof || !!atticOf(b)
    const l = atticOf(b)
    return !!l && !!moved?.has(l.id)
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
