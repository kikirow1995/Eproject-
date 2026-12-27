// How walls meet. A wall drawn up to another is meant to reach it: whoever draws it goes by the face of the wall they can
// see, or by a length that was measured inside the room. An end that stops a little short of the wall in front of it is
// carried on to it, and one that comes out of the other side by a little is brought back.

import type { Vec2 } from '../model/types'
import { add, closestOnSeg, dist, mul, norm, round, sub, v } from './geom'

/** A wall as far as this goes: the line down the middle of it. */
export interface Run {
  a: Vec2
  b: Vec2
  /** One drawn by itself, which can be made longer or shorter; and not the side of a room. */
  drawn?: boolean
}
type End = 'a' | 'b'
interface Meets {
  /** Where the end goes, and how much further on that is than where it was: less than nothing where it is brought back. */
  at: Vec2
  by: number
  /** Which of the others it meets, and the end of that one that has to come out to the same corner. */
  on: number
  and?: End
}

/** Measured to the middle of the wall in front: nobody leaves a gap of 200 mm between the end of a wall and the face of the next. */
export const SHORT = 0.31
/** An end this little way past the middle of a wall is in the thickness of it, or as good as. */
const PAST = 0.15
/** Ends closer than this are touching. */
const TOUCH = 0.012
/** Two walls closer than this to the same direction run along beside each other, and neither stops the other: the sine of 15 degrees. */
const ALONG = 0.26

const other = (e: End): End => (e === 'a' ? 'b' : 'a')
const met = (runs: Run[], i: number, q: Vec2) => runs.some((r, j) => j !== i && closestOnSeg(q, r.a, r.b).d < TOUCH)

/** Where an end of a wall that touches nothing was heading for, if there is a wall there. */
export function meets(runs: Run[], i: number, end: End): Meets | undefined {
  const w = runs[i]
  const e = w[end]
  const long = dist(w.a, w.b)
  if (long < TOUCH || met(runs, i, e)) return undefined
  const d = norm(sub(e, w[other(end)]))
  let best: Meets | undefined
  runs.forEach((r, j) => {
    const L = dist(r.a, r.b)
    if (j === i || L < TOUCH) return
    const q = mul(sub(r.b, r.a), 1 / L)
    const den = d.x * q.y - d.y * q.x
    if (Math.abs(den) < ALONG) return
    const c = sub(r.a, e)
    const by = (c.x * q.y - c.y * q.x) / den
    const s = (c.x * d.y - c.y * d.x) / den
    // brought back, there still has to be something left of it
    if (by > SHORT || by < -PAST || long + by < 0.1 || (best && Math.abs(best.by) <= Math.abs(by))) return
    // two that both stop short of the corner they would make: the other comes out to it as well
    const beyond = Math.max(-s, s - L)
    let and: End | undefined
    if (beyond > TOUCH) {
      and = s < 0 ? 'a' : 'b'
      if (!r.drawn || beyond > SHORT || met(runs, j, r[and])) return
    }
    const at = add(e, mul(d, by))
    best = { at: v(round(at.x, 0.001), round(at.y, 0.001)), by, on: j, ...(and ? { and } : {}) }
  })
  return best
}

/** The same walls with every loose end carried on to the wall it was heading for. What they close in is a space, though one of them was left a hand's breadth short. */
export function carriedOn(runs: Run[]): Run[] {
  const out = runs.map((r) => ({ ...r }))
  runs.forEach((r, i) => {
    if (!r.drawn) return
    for (const end of ['a', 'b'] as const) {
      const m = meets(runs, i, end)
      if (!m || m.by <= 0) continue
      out[i][end] = m.at
      if (m.and) out[m.on][m.and] = m.at
    }
  })
  return out
}
