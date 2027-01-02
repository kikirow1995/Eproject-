// Only looking: the 3D with nothing said in it, and nothing to press in it but the doors. Either the whole of it is free to go round, or it
// is one room at a time — picked off the map, begun from its doorway, and not left again on foot — or the house from outside, which is
// kept in the middle of the view while it is turned round.

import { centroid, dist, fromSite, pointInPoly, toSite, v } from '../geom/geom'
import { leaveCalm } from '../model/calm'
import { readOnly, useStore } from '../model/store'
import type { Building, ID, Level, Project, Room, Stand, Vec2 } from '../model/types'
import { keepSmall, readSome } from '../platform/small'
import { showRound } from './round'

/** Turn everything else off, and only look. */
export function beginCalm() {
  const s = useStore.getState()
  const { ui } = s
  if (ui.mode === '2d' || ui.calm || !s.project) return
  showRound(false)
  s.setUi({
    calm: { as: 'free', from: ui.mode },
    tool: 'select',
    selection: null,
    panel: 'none',
    diagram: false,
    explorer: false,
    operate: false,
    pickGroup: undefined,
    target: undefined,
    highlightCables: [],
    // whoever can change the job opens its doors for now only, and so begins with them as they are drawn
    doors: readOnly(s) ? ui.doors : undefined,
  })
}

/** From one way of looking to the other, where they are. */
export function turnCalm(as: 'free' | 'rooms', room?: ID) {
  const { ui, setUi } = useStore.getState()
  if (ui.calm && ui.calm.as !== as) setUi({ calm: { as, from: ui.calm.from, ...(as === 'rooms' ? { room } : {}) }, ...(as === 'rooms' && !room ? { mode: '3d' as const } : {}) })
}

/** Go and stand in a room, or with none given go out and look at the house. */
export function goCalm(b: Building, at?: { l: Level; r: Room }) {
  const { ui, setUi } = useStore.getState()
  if (ui.calm?.as !== 'rooms') return
  setUi({ calm: { ...ui.calm, room: at?.r.id, nonce: (ui.calm.nonce ?? 0) + 1 }, mode: at ? 'walk' : '3d', buildingId: b.id, ...(at ? { levelId: at.l.id } : {}) })
}

// it is over whichever way the 3D is left: for the plan, for another page, or for another job
useStore.subscribe((s, was) => {
  const { calm, mode, screen, tab } = s.ui
  if (calm && (mode === '2d' || screen !== 'project' || tab !== 'model' || s.project?.id !== was.project?.id)) leaveCalm()
})

// ───────────────────────── Where a room is looked at from ─────────────────────────

const KEEP = 'eproject-stands'
/** Where somebody begins who may not change the job: kept on their own device. */
export const ownStand = (id: ID): Stand | undefined => readSome<Stand>(KEEP)[id]
/** Where to begin in a room, where that has been chosen. */
export const standOf = (r: Room): Stand | undefined => ownStand(r.id) ?? r.stand

/** From now on a room is begun from here; or, with nothing given, from its doorway again. */
export function beginFrom(r: Room, stand: Stand | undefined) {
  const s = useStore.getState()
  const own = readSome<Stand>(KEEP)
  if (readOnly(s)) return keepSmall(KEEP, JSON.stringify({ ...own, [r.id]: stand }))
  if (own[r.id]) keepSmall(KEEP, JSON.stringify({ ...own, [r.id]: undefined }))
  s.mutate((d) => {
    for (const b of d.buildings)
      for (const l of b.levels)
        for (const x of l.rooms) {
          if (x.id !== r.id) continue
          if (stand) x.stand = stand
          else delete x.stand
        }
  })
}

const round = (n: number) => Math.round(n * 1000) / 1000
/** What to keep of standing at a place on the site and looking towards another: from the middle of the room, for it to go along with the room when that is moved. */
export function asStand(b: Building, r: Room, from: readonly [number, number, number], to: readonly [number, number, number], eye: number): Stand {
  const [at, way, mid] = [fromSite(b, v(from[0], from[2])), fromSite(b, v(to[0], to[2])), centroid(r.poly)]
  return { x: round(at.x - mid.x), y: round(at.y - mid.y), turn: round(Math.atan2(way.y - at.y, way.x - at.x)), tilt: round(Math.atan2(to[1] - from[1] - eye, dist(at, way))) }
}
/** Where on the site that is now, and which way it looks; nothing, where the room no longer goes as far as there. */
export function fromStand(b: Building, r: Room, s: Stand | undefined): { at: Vec2; yaw: number; pitch: number } | undefined {
  const mid = centroid(r.poly)
  const q = s && v(mid.x + s.x, mid.y + s.y)
  if (!q || !Number.isFinite(q.x + q.y + s.turn + s.tilt) || !pointInPoly(q, r.poly)) return undefined
  const [at, way] = [toSite(b, q), toSite(b, v(q.x + Math.cos(s.turn), q.y + Math.sin(s.turn)))]
  return { at, yaw: Math.atan2(way.x - at.x, way.y - at.y), pitch: Math.max(-1.2, Math.min(1.2, s.tilt)) }
}

export function roomById(p: Project, id: ID | undefined): { b: Building; l: Level; r: Room } | undefined {
  if (id) for (const b of p.buildings) for (const l of b.levels) for (const r of l.rooms) if (r.id === id) return { b, l, r }
  return undefined
}

// ───────────────────────── Staying there ─────────────────────────

/** A step that is not to leave a room: all of it, or as much as goes along the side that it would have gone out by. Nothing, in a corner. */
export function stayIn(poly: Vec2[], from: Vec2, to: Vec2): Vec2 | undefined {
  // whoever is not in it to begin with is not kept out of it
  if (pointInPoly(to, poly) || !pointInPoly(from, poly)) return to
  const sides = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const long = Math.hypot(dx, dy) || 1
    const t = Math.max(0, Math.min(1, ((from.x - a.x) * dx + (from.y - a.y) * dy) / long ** 2))
    return { x: dx / long, y: dy / long, off: Math.hypot(a.x + dx * t - from.x, a.y + dy * t - from.y) }
  })
  for (const s of sides.sort((p, q) => p.off - q.off).slice(0, 2)) {
    const far = (to.x - from.x) * s.x + (to.y - from.y) * s.y
    const q = v(from.x + s.x * far, from.y + s.y * far)
    if (Math.abs(far) > 1e-5 && pointInPoly(q, poly)) return q
  }
  return undefined
}

/** How far it is from the middle of a box to its outside, going `way`: half its width, height and depth, and `way` a metre long. */
export const outOf = (half: { w: number; h: number; d: number }, way: { x: number; y: number; z: number }): number =>
  Math.min(half.w / Math.max(1e-6, Math.abs(way.x)), half.h / Math.max(1e-6, Math.abs(way.y)), half.d / Math.max(1e-6, Math.abs(way.z)))
