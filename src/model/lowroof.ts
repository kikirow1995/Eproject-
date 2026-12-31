// Under the slope of a roof there is only so much height, and a wardrobe does not go where a box of old papers does. Where it is too low
// for something so tall is worked out as boxes on the floor, which are in its way like anything else that is there.

import { headUnder } from '../geom/attic'
import { bbox, v } from '../geom/geom'
import { roofForm } from '../geom/roof'
import type { Building, Level, Vec2 } from './types'

export interface LowPart {
  x: number
  y: number
  w: number
  d: number
}
const NONE: LowPart[] = []
/** The height that something so tall is given: one that is too tall for the loft altogether goes where it is highest. */
const needs = (l: Level, ht: number) => Math.ceil(Math.min(ht, l.height - 0.05) * 20 - 1e-6) / 20 - 0.02
/** How many places are asked about at the most, in all of a loft. */
const MOST = 9000

const known = new WeakMap<Building, Map<string, LowPart[]>>()
/** Where in an attic there is no height for something so tall. */
export function tooLow(b: Building, l: Level, ht: number): LowPart[] {
  if (!l.attic || ht < 0.05) return NONE
  const need = needs(l, ht)
  let mine = known.get(b)
  if (!mine) known.set(b, (mine = new Map()))
  const key = `${l.id}:${need.toFixed(2)}`
  let got = mine.get(key)
  if (!got) mine.set(key, (got = workOut(b, l, need)))
  return got
}
function workOut(b: Building, l: Level, need: number): LowPart[] {
  const form = roofForm(b)
  const pts = l.rooms.flatMap((r) => r.poly)
  if (!form || pts.length < 3) return NONE
  const bb = bbox(pts)
  const [w, d] = [bb.maxX - bb.minX, bb.maxY - bb.minY]
  const step = Math.max(0.1, Math.sqrt((w * d) / MOST))
  const [nx, ny] = [Math.max(1, Math.ceil(w / step)), Math.max(1, Math.ceil(d / step))]
  const [sx, sy] = [w / nx, d / ny]
  const high: boolean[][] = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => headUnder(form, l, v(bb.minX + i * sx, bb.minY + j * sy)) >= need))
  // a part of the floor is low if there is a corner of it that is: and those that are, in as few boxes as they go into
  const out: LowPart[] = []
  let open: { from: number; to: number; j: number }[] = []
  const shut = (x: { from: number; to: number; j: number }, j: number) => out.push({ x: bb.minX + ((x.from + x.to) / 2) * sx, y: bb.minY + ((x.j + j) / 2) * sy, w: (x.to - x.from) * sx, d: (j - x.j) * sy })
  for (let j = 0; j < ny; j++) {
    const row: { from: number; to: number; j: number }[] = []
    for (let i = 0; i < nx; i++) {
      if (high[j][i] && high[j][i + 1] && high[j + 1][i] && high[j + 1][i + 1]) continue
      const last = row.at(-1)
      if (last?.to === i) last.to = i + 1
      else row.push({ from: i, to: i + 1, j })
    }
    for (const x of open) {
      const on = row.find((y) => y.from === x.from && y.to === x.to)
      if (on) on.j = x.j
      else shut(x, j)
    }
    open = row
  }
  for (const x of open) shut(x, ny)
  // one that fits nowhere is no better off for being told so
  return out.length === 1 && out[0].w > w - 1e-6 && out[0].d > d - 1e-6 ? NONE : out
}

/** Up the slope from a place, to where there is the height for something so tall and so far to each side: with the way that is up. Nothing where there is that already, or nowhere. */
export function upTheSlope(b: Building, l: Level, from: Vec2, half: number, ht: number): { at: Vec2; up: Vec2 } | undefined {
  const form = l.attic ? roofForm(b) : null
  if (!form) return undefined
  const need = needs(l, ht)
  const head = (x: number, y: number) => headUnder(form, l, v(x, y))
  let at = from
  for (let i = 0; i < 240; i++) {
    const e = 0.04
    const g = v(head(at.x + e, at.y) - head(at.x - e, at.y), head(at.x, at.y + e) - head(at.x, at.y - e))
    const n = Math.hypot(g.x, g.y)
    const up = n < 1e-4 ? undefined : v(g.x / n, g.y / n)
    // it is the side of it that is down the slope which touches first
    if (head(at.x, at.y) >= need && (!up || head(at.x - up.x * half, at.y - up.y * half) >= need)) return up && i ? { at, up } : undefined
    const next = up && v(at.x + up.x * 0.05, at.y + up.y * 0.05)
    // over the ridge, and going down again
    if (!next || head(next.x, next.y) < head(at.x, at.y)) return undefined
    at = next
  }
  return undefined
}
