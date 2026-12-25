// What a part looks like at one moment, where its name goes, and how the whole drawing is set on the
// screen. Kept apart from the drawings themselves so that the file of symbols holds nothing but symbols.

import { PART_SPEC } from './parts'
import type { Part, Schematic, SimResult } from './types'

export interface Look {
  /** Made, pulled in, lit or giving an output. */
  on: boolean
  /** How brightly a lamp burns, or how hard a load is driven, 0 to 1. */
  level: number
  tripped: boolean
  /** Counting down: a run-on timer, a detector holding, a valve on its way open. */
  timing: boolean
}

export function lookOf(p: Part, r: SimResult | undefined): Look {
  return {
    on: !!r?.on[p.id],
    level: r?.level[p.id] ?? 0,
    tripped: !!r?.state.tripped[p.id],
    timing: r?.state.until[p.id] !== undefined && r.state.until[p.id] > 0,
  }
}

/** Where a part's name is written, clear of its body whichever way it is turned. */
function placeOf(p: Part): { x: number; y: number; anchor: 'start' | 'middle' } {
  const s = PART_SPEC[p.kind]
  if (turned(p)) return { x: p.x + s.h / 2 + 0.28, y: p.y, anchor: 'start' }
  return { x: p.x, y: p.y + s.h / 2 + 0.5, anchor: 'middle' }
}
const turned = (p: Part): boolean => (p.rot ?? 0) % 2 === 1
/** About how far a name reaches, written this size. */
const reach = (name: string, size: number): number => name.length * size * 0.55
const SMALLEST = 0.42
const LARGEST = 0.62
/** From one line of a name to the next. */
export const LINE = 1.1

/** How big the names are written, grid squares, with a square `k` pixels across: large enough to read while there is room for that between the parts, and never out of scale. */
export const nameSize = (k: number): number => Math.min(LARGEST, Math.max(SMALLEST, 9 / k))

/** A name on one line, or broken near its middle where it would run past the room there is for it. */
export function nameLines(name: string, size: number, room = 5): string[] {
  const mid = name.length / 2
  const gaps = reach(name, size) > room ? [...name.matchAll(/ /g)].map((m) => m.index) : []
  if (!gaps.length) return [name]
  const at = gaps.reduce((a, b) => (Math.abs(b - mid) <= Math.abs(a - mid) ? b : a))
  return [name.slice(0, at), name.slice(at + 1).replace(/^· /, '')]
}

export interface Name {
  x: number
  y: number
  anchor: 'start' | 'middle'
  lines: string[]
}

/** What each part is called and where that goes: under it, or beside one that is turned, on two lines where one would run into the next part along. */
export function namesOf(s: Schematic, size: number): Map<string, Name> {
  const bodies = s.parts.filter((q) => q.kind !== 'node')
  return new Map(
    bodies.flatMap((q) => {
      const name = q.label || (q.kind === 'mcb' ? `${q.rating ?? 6} A` : '')
      if (!name) return []
      const at = placeOf(q)
      const along = bodies.filter((o) => Math.abs(o.y - q.y) < 2 && Math.abs(o.x - q.x) >= 1)
      const half = (o: Part) => PART_SPEC[o.kind][turned(o) ? 'h' : 'w'] / 2
      const room = at.anchor === 'middle' ? along.map((o) => Math.abs(o.x - q.x)) : along.filter((o) => o.x > q.x).map((o) => o.x - half(o) - at.x)
      return [[q.id, { ...at, lines: nameLines(name, size, Math.min(5, ...room)) }]]
    }),
  )
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** How far the drawing reaches, grid squares, with the names of its parts written this size. */
export function boundsOf(s: Schematic, size = LARGEST): Bounds {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const take = (x: number, y: number) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  for (const p of s.parts) {
    const sp = PART_SPEC[p.kind]
    const r = Math.max(sp.w, sp.h) / 2 + 0.4
    take(p.x - r, p.y - r)
    take(p.x + r, p.y + r)
  }
  for (const n of namesOf(s, size).values()) {
    const long = Math.max(...n.lines.map((l) => reach(l, size)))
    take(n.x - (n.anchor === 'middle' ? long / 2 : 0), n.y)
    take(n.x + (n.anchor === 'middle' ? long / 2 : long), n.y + (0.6 + (n.lines.length - 1) * LINE) * size)
  }
  for (const w of s.wires) for (const q of w.via ?? []) take(q.x, q.y)
  return isFinite(minX) ? { minX, minY, maxX, maxY } : { minX: 0, minY: 0, maxX: 12, maxY: 8 }
}

export interface View {
  /** Pixels per grid square, and the grid point at the middle of the screen. */
  k: number
  cx: number
  cy: number
}

/** How far in from each side of the screen something floats over the drawing, pixels. */
export interface Taken {
  l: number
  t: number
  r: number
  b: number
}

/** The whole drawing, as large as it goes in what is left of the screen. */
export function wholeOf(s: Schematic, w: number, h: number, taken: Taken): View {
  const at = (size: number): View => {
    const b = boundsOf(s, size)
    const across = (w - taken.l - taken.r) / (b.maxX - b.minX + 0.8)
    const down = (h - taken.t - taken.b) / (b.maxY - b.minY + 0.8)
    const k = Math.max(9, Math.min(44, across, down))
    return { k, cx: (b.minX + b.maxX) / 2 - (taken.l - taken.r) / 2 / k, cy: (b.minY + b.maxY) / 2 - (taken.t - taken.b) / 2 / k }
  }
  // the larger it is drawn the less room its names want, which may leave it a little more
  return at(nameSize(at(LARGEST).k))
}
