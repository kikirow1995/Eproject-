// How a door is hung, for every view of it: on the plan, on its wall, on paper and in 3D, and what of it can be walked through.
// Nothing in front of the first page of the app needs any of this.

import type { Level, Opening, OpeningStyle, Vec2 } from '../model/types'
import { add, dist, levelWalls, mul, norm, spanOnWall, sub, v, type WallSeg } from './geom'
import { POST, postsOf } from './oneroof'

/** Wider than this, a doorway has a pair of doors. */
export const PAIR = 1.25

export interface Hung {
  /** Which end of the doorway it is hung on: -1 is where it starts, 1 where it ends. */
  end: -1 | 1
  long: number
}
/** Whether it is a pair of doors: a wide one is, until somebody says how many leaves it has. */
export const isPair = (o: Pick<Opening, 'width' | 'panels'>): boolean => (typeof o.panels === 'number' && o.panels >= 1 ? o.panels >= 1.5 : o.width > PAIR)
/** The leaves of a door that is hung. One is hung on the side it is shown on, and of a pair there is one on each. */
export const hungOn = (o: Pick<Opening, 'width' | 'hinge' | 'panels'>): Hung[] =>
  isPair(o)
    ? [
        { end: -1, long: o.width / 2 },
        { end: 1, long: o.width / 2 },
      ]
    : [{ end: o.hinge ? 1 : -1, long: o.width }]

/** How far out into the room it comes, standing open: the end of each leaf. */
export const doorOpen = (o: Opening): Vec2[] =>
  hungOn(o).map(({ end, long }) => {
    const [u, w] = [(end * o.width) / 2, (o.swing ? -1 : 1) * long]
    return { x: o.x + Math.cos(o.angle) * u - Math.sin(o.angle) * w, y: o.y + Math.sin(o.angle) * u + Math.cos(o.angle) * w }
  })

/** How far it is from the face of the wall that an opening is in to the next wall, over all of its width: on the left of the way that it was drawn as the plan is looked at (−1), or on the right (1). `thick`: how thick its own wall is. */
export function roomBehind(walls: readonly WallSeg[], o: Opening, thick: number, side: -1 | 1): number {
  const d = v(Math.cos(o.angle), Math.sin(o.angle))
  const n = v(-d.y * side, d.x * side)
  let least = Infinity
  for (const w of walls) {
    const along = sub(w.b, w.a)
    const turn = n.x * along.y - n.y * along.x
    // one that goes the same way as the door does is not come up against
    if (Math.abs(turn) < 1e-6) continue
    for (const u of [-o.width / 2, 0, o.width / 2]) {
      const from = v(w.a.x - o.x - d.x * u, w.a.y - o.y - d.y * u)
      const far = (from.x * along.y - from.y * along.x) / turn
      const at = (from.x * n.y - from.y * n.x) / turn
      if (far > thick / 2 + 0.1 && at > -0.001 && at < 1.001) least = Math.min(least, far - w.thickness / 2 - thick / 2)
    }
  }
  return least
}

/** What the tracks of a sectional door take up behind it, besides as much as the door is high: the corner that it goes round on its way up. */
export const CORNER = 0.35

/** How far open a door stands, from 0, which is shut, to 1, which is as far as it goes. One of which nothing is said stands open, and whatever else may be written there is as good as shut. */
export const howOpen = ({ open }: Pick<Opening, 'open'>): number => (open === undefined ? 1 : open > 0 ? Math.min(1, open) || 0 : 0)

/** How wide each leaf is, metres, of the doors that are never clear from side to side, however far open they are. There are never fewer than two of them, nor more than eight. */
export const LEAF = { sliding: 1.2, bifold: 0.75 }
/** How many leaves there are, or lights in a window: as many as were asked for, or as something that wide is usually divided into. */
export function dividedIn({ width, panels }: Pick<Opening, 'width' | 'panels'>, each: number, least: number, most: number): number {
  // it may have been written by a hand that was not careful
  return Math.max(least, Math.min(most, Math.round(typeof panels === 'number' && panels >= 1 ? panels : width / each)))
}
/** What a leaf of a folding door takes up of the way once it is folded, metres, and the frame at its side. */
export const FOLDED = 0.055
export const JAMB = 0.05
/** The leaves of a sliding door that go behind the others, for how many there are of them all. */
export const slides = (leaves: number): number => Math.floor(leaves / 2)

/** What is stepped over: an opening that starts higher up than this is a hatch, and not a way through. */
const KNEE = 0.45
/** How far open a door has to be before anybody can walk through it. One that goes up has to be over their heads, and the lower half of a stable door is only opened once the upper one has been. */
const AJAR = 0.3
const UP = 0.8
const NEEDS: Partial<Record<OpeningStyle, number>> = { roller: UP, upover: UP, sectional: UP, stable: 0.5 + AJAR / 2 }
/** What of a doorway can be walked through, from its middle, metres: nothing where it is shut, or where it is no doorway. */
export function wayThrough(o: Opening): [from: number, to: number] | undefined {
  const w = o.width / 2
  if (o.kind === 'window') return undefined
  if (o.kind === 'gap') return o.sill < KNEE ? [-w, w] : undefined
  const open = howOpen(o)
  if (o.open !== undefined && open < ((o.style && NEEDS[o.style]) ?? AJAR)) return undefined
  if (o.style !== 'sliding' && o.style !== 'bifold') return [-w, w]
  const n = dividedIn(o, LEAF[o.style], 2, 8)
  // some leaves go behind the others, so that no more than half of it is ever open, and what is folded up stands at the side that it is hung on
  const clear = o.style === 'sliding' ? (o.width * slides(n) * open) / n : Math.min(o.width * open, o.width - JAMB - n * FOLDED)
  return o.hinge ? [-w, -w + clear] : [w - clear, w]
}

/** How far in from the wall a sectional door hangs, when it is shut: all of it is behind that. */
const HANGS_IN = 0.1

/** Something in the way of whoever walks. */
export interface InTheWay {
  a: Vec2
  b: Vec2
  /** How thick it is, the same to each side of its line. */
  thick?: number
  /** Which ends of it are at a way through it, or go on as something that is not as thick. */
  cut?: [boolean, boolean]
}

/** What stands in the way of whoever walks: the posts that a roof is on, and the walls with what can be walked through taken out of them: archways, and doors as far as they stand open. */
export function collisionSegs(level: Level): InTheWay[] {
  const out: InTheWay[] = []
  for (const w of levelWalls(level)) {
    const dir = norm(sub(w.b, w.a))
    const L = dist(w.a, w.b)
    const parts: { span: [number, number]; shut: boolean }[] = []
    for (const o of level.openings) {
      const way = wayThrough(o)
      const shut = !way && o.style === 'sectional'
      if (!way && !shut) continue
      const [mid, width] = way ? [(way[0] + way[1]) / 2, way[1] - way[0]] : [0, o.width]
      const span = spanOnWall(mid ? { ...o, x: o.x + Math.cos(o.angle) * mid, y: o.y + Math.sin(o.angle) * mid, width } : o, w, dir, L)
      if (span) parts.push({ span, shut })
    }
    parts.sort((p, q) => p.span[0] - q.span[0])
    const put = (from: number, to: number, cut: [boolean, boolean], thick = w.thickness) => {
      if (to > from + 0.01) out.push({ a: add(w.a, mul(dir, from)), b: to < L ? add(w.a, mul(dir, to)) : w.b, thick, cut })
    }
    let cur = 0
    let after = false
    for (const { span: [g0, g1], shut } of parts) {
      put(cur, Math.min(L, g0), [after, !shut])
      if (shut) put(Math.max(cur, g0), Math.min(L, g1), [true, true], w.thickness + 2 * HANGS_IN)
      if (g1 > cur) after = !shut
      cur = Math.max(cur, g1)
    }
    put(cur, L, [after, false])
  }
  // the posts of a porch or a carport
  for (const r of level.rooms) for (const q of postsOf(level, r)) out.push({ a: v(q.x - POST / 2, q.y), b: v(q.x + POST / 2, q.y) })
  return out
}
