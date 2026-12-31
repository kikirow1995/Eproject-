// How a door or a window is drawn flat: from above, on the plan and on paper (`doorMarks`), and square on, on its wall and in the menus
// (`doorFace`). Each is told as a few lines, measured in metres, and whoever draws them gives them their colours. Where nothing is given
// back, it is one of those that are drawn as they always have been: a leaf with the way it swings, or glass with a line along it.
//
// `sweepOf` is the room that one takes up as it opens.

import { hungOn } from '../geom/doors'
import { closestOnSeg, v, type WallSeg } from '../geom/geom'
import { barsIn, FOLDED, howOpen, isGarageDoor, JAMB, lightsOf, roundOf, slides, STYLE } from './openstyles'
import type { Opening, OpeningStyle, Vec2 } from './types'

/** A line of one: from place to place, or a quarter of the way round a middle. */
export interface Mark {
  /** The door itself, which is as heavy as the edge of a wall; its frame and its glass; the way that it goes; and what is only just to be seen, or is overhead, which is dashed. */
  as: 'leaf' | 'edge' | 'way' | 'over'
  pts: Vec2[]
  /** It comes back round to where it began, and has glass in it. */
  shut?: true
  glass?: true
  /** The middle that it goes round, from the first of its two ends to the other. */
  round?: Vec2
}

/** The sort that it says it is, if that is one of its kind. */
const styleSaid = (o: Pick<Opening, 'kind' | 'style'>): OpeningStyle | undefined => (o.style && STYLE[o.style]?.of === o.kind ? o.style : undefined)

/**
 * Which side of an opening is out of doors, as it was drawn: 1 is to the right of the way that it faces along its wall, on a plan, −1 to the
 * left, and 0 is neither. A room of glass is out of doors to the wall of the house that it stands against.
 */
export function sideOut(walls: readonly WallSeg[], o: Vec2 & { angle: number }): -1 | 0 | 1 {
  const w = walls.find((x) => (x.out || x.faced) && closestOnSeg(o, x.a, x.b).d < 0.06)
  const side = w && (w.out ?? w.faced)
  if (!w || !side) return 0
  const along = (w.b.x - w.a.x) * Math.cos(o.angle) + (w.b.y - w.a.y) * Math.sin(o.angle)
  return (along < 0 ? -side : side) as -1 | 1
}

/** How far an up-and-over door still stands out in front of the house when it is up. */
const CANOPY = 0.3
/** How deep the box over a shutter is. */
const DRUM = 0.25

/**
 * One from above. x is along the wall from the middle of it, and y is out from the middle of the wall to the side that a door opens to until
 * somebody turns it round. `half`: half as thick as it is drawn. `out`: which side of it is out of doors (see `sideOut`).
 */
export function doorMarks(o: Opening, half: number, out: -1 | 0 | 1): Mark[] | undefined {
  const style = styleSaid(o)
  return o.kind === 'window' ? style && windowMarks(o, style, half, out) : o.kind === 'door' ? leafMarks(o, style, half, out) : undefined
}

const line = (as: Mark['as'], ...pts: Vec2[]): Mark => ({ as, pts })
const box = (as: Mark['as'], x0: number, y0: number, x1: number, y1: number, glass?: true): Mark => ({ as, pts: [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)], shut: true, ...(glass && { glass }) })

function leafMarks(o: Opening, style: OpeningStyle | undefined, half: number, out: -1 | 0 | 1): Mark[] | undefined {
  const w = o.width / 2
  const hung = o.swing ? -1 : 1
  const end = o.hinge ? 1 : -1
  /** Out of the wall on the side that is out of doors, or that it swings to: a garage door goes up on the other. */
  const face = out || hung
  const moves = (style && STYLE[style].moves) || 'swing'
  const said = typeof o.open === 'number'
  const open = howOpen(o)
  if (moves === 'up') {
    // where its floor stops, the door across the way in, and all that it takes up overhead
    const back = style === 'roller' ? DRUM : o.height + (style === 'sectional' ? 0.3 : -CANOPY)
    const wide = style === 'upover' ? w : w + 0.07
    const at = style === 'upover' ? face * half * 0.35 : -face * half
    return [
      line('way', v(-w, face * half), v(w, face * half)),
      ...(style === 'upover' ? [line('way', v(-w, -face * half), v(w, -face * half)), box('over', -w, face * half, w, face * (half + CANOPY))] : []),
      box('over', -wide, -face * half, wide, -face * (half + back)),
      line(open > 0.5 ? 'over' : 'leaf', v(-w, at), v(w, at)),
    ]
  }
  if (style === 'sliding') {
    const n = lightsOf(o)
    const goes = slides(n)
    const each = (2 * (w - JAMB)) / n
    // until somebody opens it, it is drawn shut, with an arrow the way that it goes
    const far = said ? open * goes * each : 0
    const off = Math.min(0.045, half * 0.5)
    const leaves = Array.from({ length: n }, (_, i) => {
      const moving = i >= n - goes
      const from = end * (w - JAMB) - end * i * each + (moving ? end * far : 0)
      // a hair short at both ends, so that each can be told from the next on the same track
      return line('leaf', v(from - end * 0.02, face * (moving ? -off : off)), v(from - end * (each - 0.02), face * (moving ? -off : off)))
    })
    const [tip, y] = [end * (w - JAMB) - end * (n - 1) * each + end * far + end * each * 0.1, -face * (half + 0.12)]
    return [
      line('edge', v(-w, face * half), v(w, face * half)),
      line('edge', v(-w, -face * half), v(w, -face * half)),
      ...leaves,
      ...(far > goes * each * 0.6 ? [] : [line('way', v(tip - end * each * 0.7, y), v(tip, y)), line('way', v(tip - end * 0.09, y - 0.05), v(tip, y), v(tip - end * 0.09, y + 0.05))]),
    ]
  }
  if (style === 'bifold') {
    const n = lightsOf(o)
    const each = (2 * (w - JAMB)) / n
    const turn = Math.acos(1 - (said ? open : 0.4))
    const [along, deep] = [each * Math.cos(turn), each * Math.sin(turn)]
    // folded right up they stand side by side, each as thick as it is
    const step = along + FOLDED * Math.sin(turn)
    const zigzag = Array.from({ length: n + 1 }, (_, i) => v(end * (w - JAMB) - end * i * step, i % 2 ? hung * deep : 0))
    // in one line, where one stops and the next starts is only to be seen by a mark
    const hinges = deep < 0.1 ? zigzag.map((q) => line('edge', v(q.x, -half * 0.5), v(q.x, half * 0.5))) : []
    return [...hinges, line('edge', v(-w, half), v(w, half)), line('edge', v(-w, -half), v(w, -half)), line('way', v(-w, 0), v(w, 0)), line('leaf', ...zigzag)]
  }
  const stable = style === 'stable'
  if (!said && !stable && !(style === 'sidehung')) return undefined
  const marks = hungOn(o).flatMap(({ end: e, long }): Mark[] => {
    const hinge = v(e * w, 0)
    const at = (t: number) => v(e * (w - long * Math.cos(t)), hung * long * Math.sin(t))
    const turned = (k: number) => (Math.max(0, Math.min(1, k)) * Math.PI) / 2
    const way: Mark = { as: open > 0.02 ? 'way' : 'over', pts: [v(e * w, hung * long), v(e * (w - long), 0)], round: hinge }
    // the upper half of a stable door is drawn open a little less than the lower one, so that there are two of them to be seen
    if (stable) return [way, line('leaf', hinge, at(turned(said ? open * 2 - 1 : 1))), line('edge', hinge, at(turned(said ? open * 2 : 1) * 0.72))]
    return [way, line('leaf', hinge, at(turned(open)))]
  })
  return isGarageDoor(o) ? [line('way', v(-w, half), v(w, half)), line('way', v(-w, -half), v(w, -half)), ...marks] : marks
}

function windowMarks(o: Opening, style: OpeningStyle, half: number, out: -1 | 0 | 1): Mark[] | undefined {
  const w = o.width / 2
  const n = lightsOf(o)
  const face = out || (o.swing ? -1 : 1)
  const posts = (from: number, to: number): Mark[] => Array.from({ length: n - 1 }, (_, i) => line('edge', v(-w + ((i + 1) * o.width) / n, from), v(-w + ((i + 1) * o.width) / n, to)))
  const way = out ? roundOf(o) : []
  if (way.length) {
    const outer = way.map((q) => v(q.x, face * (half + q.y)))
    // the inner side of its frame: each of its corners drawn in towards the middle of the room
    const inner = way.map((q, i) => v(q.x * (i === 0 || i === way.length - 1 ? 1 : 1 - 0.05 / Math.max(0.3, Math.abs(q.x) || 1)), face * (half + q.y - (i === 0 || i === way.length - 1 ? 0 : 0.07))))
    return [
      { as: 'edge', pts: [v(-w, -face * half), ...outer, v(w, -face * half)], shut: true, glass: true },
      line('edge', ...inner),
      ...outer.slice(1, -1).map((q, i) => line('edge', q, inner[i + 1])),
      line('way', v(-w, face * half), v(w, face * half)),
    ]
  }
  const frame = box('edge', -w, -half, w, half, true)
  if (style === 'sash') return [frame, line('edge', v(-w, face * half * 0.3), v(w, face * half * 0.3)), line('edge', v(-w, -face * half * 0.3), v(w, -face * half * 0.3)), ...posts(-half, half)]
  if (style === 'louvre') return [frame, line('over', v(-w, 0), v(w, 0)), ...posts(-half, half)]
  // a shop window is as near to the street as it goes
  if (style === 'shopfront') return [frame, line('leaf', v(-w, face * half), v(w, face * half)), line('edge', v(-w, face * half * 0.4), v(w, face * half * 0.4)), ...posts(face * half * 0.4, face * half)]
  return [frame, line('edge', v(-w, 0), v(w, 0)), ...posts(-half, half)]
}

/** How far the drawing of one goes, as a box round it on the plan of its storey: for a name to keep clear of, or a sheet of paper to have on it. Nothing, for one that is drawn as they always have been. */
export function marksOver(o: Opening, half: number, out: -1 | 0 | 1): Vec2[] | undefined {
  const pts = doorMarks(o, half, out)?.flatMap((m) => (m.round ? [...m.pts, m.round] : m.pts))
  if (!pts) return undefined
  const [xs, ys] = [pts.map((q) => q.x), pts.map((q) => q.y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)].map(onPlan(o))
}

/** From along an opening and across it to where that is on the plan of its storey. */
const onPlan = ({ x, y, angle }: Pick<Opening, 'x' | 'y' | 'angle'>) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  return (q: Vec2) => v(x + c * q.x - s * q.y, y + s * q.x + c * q.y)
}

/** Room that a door takes up as it opens: an outline on the plan of its storey, and between what heights over the floor. */
export interface Sweep {
  poly: Vec2[]
  low: number
  high: number
}

/**
 * All that a door goes through on its way from shut to open, and that has to be kept clear for it: over the floor for one that swings or
 * folds, and overhead for one that goes up. None for one that slides, for a window or for an archway. `thick`: how thick its wall is.
 */
export function sweepOf(o: Opening, thick: number, out: -1 | 0 | 1): Sweep[] {
  if (o.kind !== 'door') return []
  const [w, half, tall] = [o.width / 2, thick / 2, o.height]
  const hung = o.swing ? -1 : 1
  const face = out || hung
  const style = styleSaid(o)
  const place = onPlan(o)
  const across = (from: number, to: number, low: number, high: number, wide = w): Sweep => ({ poly: [v(-wide, from), v(wide, from), v(wide, to), v(-wide, to)].map(place), low: o.sill + low, high: o.sill + high })
  if (style === 'sliding') return []
  if (style === 'bifold') return [across(hung * half, hung * (o.width / lightsOf(o)), 0, tall)]
  if (style === 'roller') return [across(-face * half, -face * (half + DRUM), tall - 0.03, tall + 0.27)]
  // up the back of the wall on its rails, and in under the ceiling
  if (style === 'sectional') return [across(-face * half, -face * (half + 0.12), 0, tall + 0.1, w + 0.1), across(-face * half, -face * (half + tall + 0.35), tall - 0.05, tall + 0.35, w + 0.1)]
  if (style === 'upover') {
    // its foot comes out in front of the house, and its top goes in: how low it is, so far in, is the lowest that a ladder is as it slides down a wall
    const lowest = (deep: number) => tall - Math.max(0, tall ** (2 / 3) - Math.max(0, deep) ** (2 / 3)) ** 1.5
    const back = tall - CANOPY
    const steps = [0, 0.15, 0.4, 0.9, back].filter((x, i, all) => !i || x > all[i - 1]).filter((x) => x <= back)
    return [across(face * half, face * (half + CANOPY), 0, tall), ...steps.slice(1).map((to, i) => across(-face * (half + steps[i]), -face * (half + to), lowest(steps[i]), tall))]
  }
  return hungOn(o).map(({ end, long }) => ({
    poly: [v(end * w, hung * half), ...Array.from({ length: 7 }, (_, i) => v(end * (w - long * Math.sin((i * Math.PI) / 12)), hung * (half + long * Math.cos((i * Math.PI) / 12))))].map(place),
    low: o.sill,
    high: o.sill + tall,
  }))
}

// ───────────────────────── Square on ─────────────────────────

/** A piece of the front of one. */
export interface FacePart {
  /** The edge of a leaf or a frame; what is marked on it, fine; glass, with a frame of its own; the way it opens, fine and dashed; and what is dark, as a handle is. */
  as: 'edge' | 'line' | 'glass' | 'way' | 'dark'
  /** Across it from the middle, and up from the floor. */
  pts: Vec2[]
  shut?: true
}

/** One square on, across from the middle of it and up from the floor. `high`: how high the wall is there. `flip`: it is looked at from the side that has its left where it was drawn with its right. */
export function doorFace(o: Opening, high: number, flip = false): FacePart[] | undefined {
  const style = styleSaid(o)
  const said = o.panels !== undefined || o.bars !== undefined
  if (o.kind === 'gap' || (!style && !said)) return undefined
  const [w, y0, y1] = [o.width / 2, o.sill, Math.min(high, o.sill + o.height)]
  const out: FacePart[] = []
  const rect = (as: FacePart['as'], x0: number, a0: number, x1: number, a1: number) => {
    if (Math.abs(x1 - x0) > 0.01 && a1 - a0 > 0.01) out.push({ as, pts: [v(x0, a0), v(x1, a0), v(x1, a1), v(x0, a1)], shut: true })
  }
  const path = (as: FacePart['as'], ...pts: Vec2[]) => void out.push({ as, pts })
  const upright = (as: FacePart['as'], x: number, a0: number, a1: number) => path(as, v(x, a0), v(x, a1))
  const level = (as: FacePart['as'], a: number, x0: number, x1: number) => path(as, v(x0, a), v(x1, a))
  /** Glass, with whatever bars there are across it. */
  const glass = (x0: number, a0: number, x1: number, a1: number) => {
    rect('glass', x0, a0, x1, a1)
    const [up, across] = barsIn(o.bars, Math.abs(x1 - x0), a1 - a0)
    for (let i = 1; i <= up; i++) upright('line', x0 + ((x1 - x0) * i) / (up + 1), a0, a1)
    for (let i = 1; i <= across; i++) level('line', a0 + ((a1 - a0) * i) / (across + 1), x0, x1)
  }
  const face: Face = { o, w, y0, y1, rect, path, upright, level, glass, end: o.hinge ? 1 : -1 }
  if (o.kind === 'window') windowFace(face, style ?? 'casement')
  else (FACES[style ?? 'flush'] ?? leaves)(face, style ?? 'flush')
  return flip ? out.map((x) => ({ ...x, pts: x.pts.map((q) => v(-q.x, q.y)) })) : out
}

interface Face {
  o: Opening
  w: number
  y0: number
  y1: number
  rect: (as: FacePart['as'], x0: number, a0: number, x1: number, a1: number) => void
  path: (as: FacePart['as'], ...pts: Vec2[]) => void
  upright: (as: FacePart['as'], x: number, a0: number, a1: number) => void
  level: (as: FacePart['as'], a: number, x0: number, x1: number) => void
  glass: (x0: number, a0: number, x1: number, a1: number) => void
  /** The end that it is hung at, and slides or folds to. */
  end: -1 | 1
}

/** Boards side by side, no closer than can be made out. */
const boards = ({ upright }: Face, x0: number, x1: number, a0: number, a1: number, apart = 0.15) => {
  const n = Math.max(2, Math.round(Math.abs(x1 - x0) / apart))
  for (let i = 1; i < n; i++) upright('line', x0 + ((x1 - x0) * i) / n, a0, a1)
}

/** What hangs in its frame, one leaf or a pair, each of them from the side it is hung on to its other edge. */
function leaves(f: Face, style: OpeningStyle) {
  const { o, w, y0, y1, rect, path, upright, level, glass } = f
  const pair = hungOn(o)
  for (const { end, long } of pair) {
    const [h, e] = [end * w, end * (w - long)]
    /** So far along it from its hinges. */
    const x = (k: number) => h - end * k
    const [L, tall] = [long, y1 - y0]
    if (pair.length > 1 && end < 0) upright('edge', e, y0, y1)
    if (style === 'panel') {
      const cols = L > 0.5 ? [[0.11, L / 2 - 0.05], [L / 2 + 0.05, L - 0.11]] : [[0.1, L - 0.1]]
      for (const [a0, a1] of [[0.1, 0.42], [0.51, 0.74], [0.8, 0.95]]) for (const [x0, x1] of cols) rect('line', x(x0), y0 + tall * a0, x(x1), y0 + tall * a1)
    } else if (style === 'half') {
      glass(x(0.11), y0 + tall * 0.52, x(L - 0.11), y1 - 0.12)
      rect('line', x(0.16), y0 + 0.16, x(L - 0.16), y0 + tall * 0.43)
    } else if (style === 'glazed' || style === 'french') glass(x(0.1), y0 + 0.2, x(L - 0.1), y1 - 0.11)
    else if (style === 'shopdoor') {
      glass(x(0.07), y0 + 0.24, x(L - 0.07), y1 - 0.07)
      upright('dark', x(L - 0.16), y0 + 0.8, y0 + 1.45)
    } else if (style === 'stable') {
      boards(f, x(0), x(L), y0 + 0.02, y1 - 0.02)
      if (tall > 1.35) level('edge', y0 + 1.05, h, e)
    } else if (style === 'steel') {
      rect('line', x(0.07), y0 + 0.32, x(L - 0.07), y1 - 0.08)
      rect('line', x(0.03), y0 + 0.03, x(L - 0.03), y0 + 0.25)
    } else if (style === 'sidehung') {
      boards(f, x(0), x(L), y0 + 0.02, y1 - 0.02, 0.18)
      for (const a of [0.2, tall - 0.24]) level('dark', y0 + a, h, x(Math.min(0.55, L * 0.6)))
      row(f, x(0.1), x(L - 0.1), y1 - 0.56, y1 - 0.32)
    }
    // the handle is on the edge that opens, and the one of a pair that is opened first has it
    if (style !== 'shopdoor' && (pair.length < 2 || end < 0 || style !== 'sidehung')) path('dark', v(x(L - 0.06), y0 + Math.min(1.02, tall * 0.5)), v(x(L - 0.16), y0 + Math.min(1.02, tall * 0.5)))
  }
}

/** The small windows in a row across a garage door. */
function row({ o, rect }: Face, x0: number, x1: number, a0: number, a1: number) {
  const n = typeof o.bars === 'number' && o.bars >= 1 ? Math.min(6, Math.round(o.bars)) : 0
  const each = (x1 - x0) / Math.max(1, n)
  for (let i = 0; i < n; i++) rect('glass', x0 + each * (i + 0.1), a0, x0 + each * (i + 0.9), a1)
}

const FACES: Partial<Record<OpeningStyle, (f: Face, style: OpeningStyle) => void>> = {
  bifold: (f) => {
    const { o, w, y0, y1, glass, upright, path, end } = f
    const n = lightsOf(o)
    const each = (2 * w) / n
    for (let i = 0; i < n; i++) {
      const [from, to] = [end * w - end * each * i, end * w - end * each * (i + 1)]
      glass(from - end * 0.07, y0 + 0.12, to + end * 0.07, y1 - 0.09)
      if (i < n - 1) upright('edge', to, y0, y1)
      // the way that each folds: the points of it are where it is hinged to the next
      const [a, b] = i % 2 ? [to, from] : [from, to]
      path('way', v(b, y0 + 0.12), v(a, (y0 + y1) / 2), v(b, y1 - 0.09))
    }
    path('dark', v(-end * (w - 0.05), y0 + 0.92), v(-end * (w - 0.05), y0 + 1.12))
  },
  sliding: (f) => {
    const { o, w, y0, y1, glass, upright, path, end } = f
    const n = lightsOf(o)
    const goes = slides(n)
    const each = (2 * w) / n
    for (let i = 0; i < n; i++) {
      const [from, to] = [end * w - end * each * i, end * w - end * each * (i + 1)]
      glass(from - end * 0.07, y0 + 0.12, to + end * 0.07, y1 - 0.08)
      if (i < n - 1) upright('edge', to, y0, y1)
      if (i < n - goes) continue
      const [mid, a] = [(from + to) / 2, (y0 + y1) / 2]
      const tip = mid + end * each * 0.26
      path('dark', v(mid - end * each * 0.26, a), v(tip, a))
      path('dark', v(tip - end * 0.12, a - 0.1), v(tip, a), v(tip - end * 0.12, a + 0.1))
    }
  },
  roller: (f) => {
    const { w, y0, y1, level, rect, path } = f
    const n = Math.max(4, Math.min(18, Math.round((y1 - y0) / 0.15)))
    for (let i = 1; i < n; i++) level('line', y0 + ((y1 - y0) * i) / n, -w, w)
    rect('edge', -w, y0, w, y0 + (y1 - y0) / n)
    path('dark', v(-0.12, y0 + (y1 - y0) / n / 2), v(0.12, y0 + (y1 - y0) / n / 2))
  },
  upover: (f) => {
    const { o, w, y0, y1, rect, path } = f
    rect('edge', -w + 0.06, y0 + 0.01, w - 0.06, y1 - 0.06)
    const n = Math.max(5, Math.min(12, Math.round(o.width / 0.24)))
    const top = y1 - (typeof o.bars === 'number' && o.bars >= 1 ? 0.55 : 0.15)
    for (let i = 0; i < n; i++) {
      const x = -w + 0.06 + ((o.width - 0.12) * (i + 0.5)) / n
      if (Math.abs(x) > 0.09) path('line', v(x, y0 + 0.1), v(x, top))
    }
    row(f, -w + 0.12, w - 0.12, y1 - 0.44, y1 - 0.2)
    path('dark', v(-0.08, y0 + 0.92), v(0.08, y0 + 0.92))
    path('dark', v(0, y0 + 0.92), v(0, y0 + 0.82))
  },
  sectional: (f) => {
    const { o, w, y0, y1, rect, level, path } = f
    const n = Math.max(3, Math.min(8, Math.round((y1 - y0) / 0.5)))
    const each = (y1 - y0) / n
    const across = Math.max(2, Math.round(o.width / 0.62))
    const glazed = typeof o.bars === 'number' && o.bars >= 1 ? n - 2 : -1
    for (let i = 0; i < n; i++) {
      if (i) level('edge', y0 + each * i, -w, w)
      if (i === glazed) row(f, -w + 0.08, w - 0.08, y0 + each * i + each * 0.2, y0 + each * (i + 1) - each * 0.2)
      else for (let j = 0; j < across; j++) rect('line', -w + (o.width * (j + 0.12)) / across, y0 + each * (i + 0.24), -w + (o.width * (j + 0.88)) / across, y0 + each * (i + 0.76))
    }
    path('dark', v(-0.12, y0 + each * 0.12), v(0.12, y0 + each * 0.12))
  },
}

function windowFace(f: Face, style: OpeningStyle) {
  const { o, w, y0, y1, rect, path, upright, level, glass, end } = f
  const n = lightsOf(o)
  const tall = y1 - y0
  const edge = Math.min(0.06, o.width * 0.08)
  /** The lights, with the posts between them. */
  const lights = (a0: number, a1: number, each: (x0: number, x1: number, i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-w + (o.width * i) / n, -w + (o.width * (i + 1)) / n]
      if (i) upright('edge', x0, a0, a1)
      each(x0 + edge, x1 - edge, i)
    }
  }
  if (style === 'sash') {
    const mid = (y0 + y1) / 2
    level('edge', mid, -w, w)
    lights(y0, y1, (x0, x1) => {
      glass(x0, mid + edge * 0.6, x1, y1 - edge)
      glass(x0, y0 + edge * 1.4, x1, mid - edge * 0.6)
    })
    return
  }
  if (style === 'louvre') {
    const rows = Math.max(3, Math.min(14, Math.round(tall / 0.12)))
    lights(y0, y1, (x0, x1) => {
      rect('glass', x0, y0 + edge, x1, y1 - edge)
      for (let i = 1; i < rows; i++) level('line', y0 + edge + ((tall - 2 * edge) * i) / rows, x0, x1)
    })
    return
  }
  if (style === 'shopfront') {
    const board = tall > 1.3 ? Math.min(0.45, tall * 0.25) : 0
    const top = y1 - board
    if (board) rect('edge', -w, top, w, y1)
    if (board) level('dark', top + board / 2, -w * 0.45, w * 0.45)
    lights(y0, top, (x0, x1) => glass(x0, y0 + 0.07, x1, top - 0.05))
    return
  }
  const way = roundOf(o)
  if (way.length) {
    // each side of it takes up as much of the drawing as is seen of it from straight in front
    for (let i = 0; i + 1 < way.length; i++) {
      const [x0, x1] = [way[i].x, way[i + 1].x]
      if (i) upright('edge', x0, y0, y1)
      const across = style === 'bay' && i === 1 ? lightsOf({ ...o, style: 'casement', width: x1 - x0 }) : 1
      for (let j = 0; j < across; j++) {
        const [a, b] = [x0 + ((x1 - x0) * j) / across, x0 + ((x1 - x0) * (j + 1)) / across]
        if (j) upright('line', a, y0, y1)
        glass(a + Math.min(edge, (b - a) * 0.2), y0 + edge, b - Math.min(edge, (b - a) * 0.2), y1 - edge)
      }
    }
    return
  }
  lights(y0, y1, (x0, x1, i) => {
    glass(x0, y0 + edge, x1, y1 - edge)
    if (style === 'fixed') return
    // the point of it is where it is hinged: at one side, and at the foot as well for one that tilts
    const [from, to] = n > 1 && i < n / 2 ? [x0, x1] : n > 1 ? [x1, x0] : end < 0 ? [x0, x1] : [x1, x0]
    path('way', v(to, y0 + edge), v(from, (y0 + y1) / 2), v(to, y1 - edge))
    if (style === 'tilt') path('way', v(x0, y1 - edge), v((x0 + x1) / 2, y0 + edge), v(x1, y1 - edge))
  })
}
