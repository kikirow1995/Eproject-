// The ground that a road, a path or a yard covers, and what becomes of one that is given a height. A road is laid on the ground as it
// finds it. One that is to be higher or lower than that, or is to climb, is a piece of the ground itself: a drive that drops 200 mm to
// the garage, a path that goes up to a door. So it is turned into one, where it is and as it looks. And what else is done to a piece of
// ground both from its panel and by the AI.

import { merge, type Region } from '../geom/regions'
import { polyArea, v } from '../geom/geom'
import { GROUND_KIND, isLine } from './ground'
import type { About, Ground, GroundKind, ID, Project, Road, Vec2 } from './types'

/** The strip of ground a road or path covers, or the shape of a yard. */
export function roadArea(r: Road): Region[] {
  if (r.kind === 'parking') return merge([r.pts])
  const parts: Vec2[][] = []
  const w = r.width / 2
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1]
    const b = r.pts[i]
    const L = Math.hypot(b.x - a.x, b.y - a.y)
    if (L < 0.01) continue
    const n = { x: (-(b.y - a.y) / L) * w, y: ((b.x - a.x) / L) * w }
    parts.push([
      { x: a.x + n.x, y: a.y + n.y },
      { x: b.x + n.x, y: b.y + n.y },
      { x: b.x - n.x, y: b.y - n.y },
      { x: a.x - n.x, y: a.y - n.y },
    ])
    // round the corners off
    if (i < r.pts.length - 1) parts.push(Array.from({ length: 20 }, (_, k) => ({ x: b.x + Math.cos((k * Math.PI) / 10) * w, y: b.y + Math.sin((k * Math.PI) / 10) * w })))
  }
  return merge(parts)
}

/** The outline of a road or a path with a corner wherever its line has one, so that it can still be dragged about by them. Nothing where it turns too sharply for that, or comes back to itself. */
function edges(r: Road): Vec2[] | undefined {
  const pts = r.pts.filter((q, i) => !i || Math.hypot(q.x - r.pts[i - 1].x, q.y - r.pts[i - 1].y) > 0.01)
  if (pts.length < 2) return undefined
  const way = pts.slice(1).map((q, i) => ((L) => v((q.x - pts[i].x) / L, (q.y - pts[i].y) / L))(Math.hypot(q.x - pts[i].x, q.y - pts[i].y)))
  const [left, right]: [Vec2[], Vec2[]] = [[], []]
  for (const [i, q] of pts.entries()) {
    const [e, f] = [way[i - 1] ?? way[i], way[i] ?? way[i - 1]]
    const turn = 1 + e.x * f.x + e.y * f.y
    if (turn < 0.5) return undefined
    const out = v((-(e.y + f.y) / turn) * (r.width / 2), ((e.x + f.x) / turn) * (r.width / 2))
    left.push(v(q.x + out.x, q.y + out.y))
    right.unshift(v(q.x - out.x, q.y - out.y))
  }
  const poly = [...left, ...right]
  // one that runs into itself covers less than it goes round
  const real = roadArea(r)
  const whole = real.length === 1 && real[0].length === 1 ? Math.abs(polyArea(real[0][0])) : 0
  return whole && Math.abs(Math.abs(polyArea(poly)) - whole) < whole * 0.12 ? poly : undefined
}

/** What each is laid with by itself, out of what there is for the ground. */
const USUAL: Record<Road['kind'], ID> = { road: 'tarmac', parking: 'tarmac', path: 'paving-concrete' }

/**
 * A road, a path or a yard made into a piece of ground with a height of its own, which can slope as well. It is the same thing by the
 * same id, with its name, its look and whatever has been written about it. Undefined where it goes round in a ring, which no one piece does.
 */
export function roadToGround(p: Project, id: ID, to: Partial<Pick<Ground, 'level' | 'to' | 'dir'>> = {}): Ground | undefined {
  const r = p.roads?.find((x) => x.id === id)
  if (!r) return undefined
  const whole = roadArea(r)
  const pts = r.kind === 'parking' ? r.pts : (edges(r) ?? (whole.length === 1 && whole[0].length === 1 ? whole[0][0] : undefined))
  if (!pts || pts.length < 3) return undefined
  const g: Ground = { id: r.id, name: r.name, kind: 'paving', pts: pts.map((q) => v(Math.round(q.x * 1000) / 1000, Math.round(q.y * 1000) / 1000)), level: 0, look: r.look ?? USUAL[r.kind], road: r.kind, ...(r.notes ? { notes: r.notes } : {}), ...to }
  p.roads = p.roads!.filter((x) => x.id !== id)
  p.ground = [...(p.ground ?? []), g]
  // what was written down about it, photographed on it or pointed out on it is about what it is now
  const on = (x: About | undefined) => x?.t === 'road' && x.id === id && (x.t = 'ground')
  for (const n of p.notebook ?? []) on(n.on)
  for (const x of p.photos ?? []) on(x.on as About)
  for (const s of (p.explains ?? []).flatMap((e) => e.steps)) {
    on(s.on)
    for (const q of s.lit ?? []) if (q.t === 'thing' || q.t === 'reading') on(q.on)
  }
  return g
}

/** A piece of ground turned into another kind: a lawn into a patio, a patio into a flight of steps. False where it has not the corners for it. */
export function setGroundKind(x: Ground, kind: GroundKind): boolean {
  const [was, now] = [isLine(x), !!GROUND_KIND[kind].line]
  if (!now && x.pts.length < 3) return false
  const usual = x.level === GROUND_KIND[x.kind].level
  // what one is laid or built in is not what another is
  if (kind !== x.kind) delete x.look
  x.kind = kind
  // a fence turned into a patio, or the other way about, takes the usual height for what it now is
  if (was !== now || usual) x.level = GROUND_KIND[kind].level
  if (now) {
    delete x.to
    delete x.dir
    delete x.road
  } else if (kind === 'steps' && x.to === undefined) x.to = x.level + 0.5
  return true
}

/** One surface brought to the top of those it overlaps, or put in under them: the one on top is the one that shows. */
export function orderGround(p: Project, id: ID, to: 'top' | 'bottom') {
  const list = p.ground ?? []
  const i = list.findIndex((q) => q.id === id)
  if (i < 0) return
  const [x] = list.splice(i, 1)
  if (to === 'top') list.push(x)
  else list.unshift(x)
}
