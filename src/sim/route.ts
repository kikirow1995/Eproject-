// Where a wire is drawn. A wire with corners given goes through them; one without finds its own way:
// square to the grid, leaving each terminal the way it faces, and round the parts rather than through them.

import { PART_SPEC, termAt } from './parts'
import type { Part, Schematic, Wire } from './types'

interface Pt {
  x: number
  y: number
}

/** The way a terminal faces, out from the body of its part. Nothing for a joint: a wire may leave it any way. */
function facing(p: Part, term: string): Pt | undefined {
  if (p.kind === 'node') return undefined
  const spec = PART_SPEC[p.kind]
  const t = spec.terms.find((x) => x.id === term)
  if (!t) return undefined
  const d = Math.abs(t.x) > spec.w / 2 ? { x: Math.sign(p.flip ? -t.x : t.x), y: 0 } : { x: 0, y: Math.sign(t.y) }
  switch (p.rot ?? 0) {
    case 1:
      return { x: -d.y, y: d.x }
    case 2:
      return { x: -d.x, y: -d.y }
    case 3:
      return { x: d.y, y: -d.x }
  }
  return d
}

interface Box {
  x1: number
  y1: number
  x2: number
  y2: number
}

function bodies(s: Schematic): Box[] {
  const out: Box[] = []
  for (const p of s.parts) {
    if (p.kind === 'node') continue
    const spec = PART_SPEC[p.kind]
    const turned = (p.rot ?? 0) % 2 === 1
    const hw = (turned ? spec.h : spec.w) / 2 - 0.05
    const hh = (turned ? spec.w : spec.h) / 2 - 0.05
    out.push({ x1: p.x - hw, y1: p.y - hh, x2: p.x + hw, y2: p.y + hh })
  }
  return out
}

/** Does a run square to the grid pass through a box? */
function crosses(a: Pt, b: Pt, r: Box): boolean {
  const x1 = Math.min(a.x, b.x)
  const x2 = Math.max(a.x, b.x)
  const y1 = Math.min(a.y, b.y)
  const y2 = Math.max(a.y, b.y)
  return x1 < r.x2 && x2 > r.x1 && y1 < r.y2 && y2 > r.y1
}

/** Take out points that add nothing: the same point twice, and one lying on the straight between its neighbours. */
function tidy(pts: Pt[]): Pt[] {
  const out: Pt[] = []
  for (const q of pts) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.x - q.x) < 1e-9 && Math.abs(last.y - q.y) < 1e-9) continue
    out.push(q)
  }
  let changed = true
  while (changed && out.length > 2) {
    changed = false
    for (let i = 1; i < out.length - 1; i++) {
      const a = out[i - 1]
      const b = out[i]
      const c = out[i + 1]
      const flat = (Math.abs(a.x - b.x) < 1e-9 && Math.abs(b.x - c.x) < 1e-9) || (Math.abs(a.y - b.y) < 1e-9 && Math.abs(b.y - c.y) < 1e-9)
      if (flat) {
        out.splice(i, 1)
        changed = true
        break
      }
    }
    // dropping a point can leave the same point twice
    for (let i = 1; i < out.length; i++)
      if (Math.abs(out[i - 1].x - out[i].x) < 1e-9 && Math.abs(out[i - 1].y - out[i].y) < 1e-9) {
        out.splice(i, 1)
        changed = true
        break
      }
  }
  return out
}

function score(pts: Pt[], boxes: Box[]): number {
  let len = 0
  let hits = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    // a slanted run is never wanted
    if (Math.abs(a.x - b.x) > 1e-9 && Math.abs(a.y - b.y) > 1e-9) return Infinity
    len += Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
    for (const r of boxes) if (crosses(a, b, r)) hits++
  }
  return len + hits * 60 + (pts.length - 2) * 0.4
}

/** The points a wire is drawn through, end to end. Empty if either end has gone. */
export function wirePoints(s: Schematic, w: Wire, boxes: Box[] = bodies(s)): Pt[] {
  const pa = s.parts.find((x) => x.id === w.a[0])
  const pb = s.parts.find((x) => x.id === w.b[0])
  if (!pa || !pb) return []
  const a = termAt(pa, w.a[1])
  const b = termAt(pb, w.b[1])
  if (w.via?.length) return [a, ...w.via, b]
  const fa = facing(pa, w.a[1])
  const fb = facing(pb, w.b[1])
  // one square out from each end, the way the terminal faces
  const a1 = fa ? { x: a.x + fa.x, y: a.y + fa.y } : a
  const b1 = fb ? { x: b.x + fb.x, y: b.y + fb.y } : b
  const ways: Pt[][] = []
  const between = (p: Pt, q: Pt): Pt[][] => {
    const out: Pt[][] = [
      [p, { x: q.x, y: p.y }, q],
      [p, { x: p.x, y: q.y }, q],
    ]
    const ys = [(p.y + q.y) / 2, Math.min(p.y, q.y) - 2, Math.max(p.y, q.y) + 2].map(Math.round)
    const xs = [(p.x + q.x) / 2, Math.min(p.x, q.x) - 2, Math.max(p.x, q.x) + 2].map(Math.round)
    for (const y of ys)
      out.push([p, { x: p.x, y }, { x: q.x, y }, q])
    for (const x of xs)
      out.push([p, { x, y: p.y }, { x, y: q.y }, q])
    return out
  }
  for (const mid of between(a, b)) ways.push(mid)
  if (fa || fb) for (const mid of between(a1, b1)) ways.push([a, ...mid, b])
  let best: Pt[] = [a, b]
  let bestScore = Infinity
  for (const way of ways) {
    const pts = tidy(way)
    const sc = score(pts, boxes)
    if (sc < bestScore - 1e-9) {
      best = pts
      bestScore = sc
    }
  }
  return best
}

/** Every wire's points, working the parts' outlines out once. */
export function allWirePoints(s: Schematic): Map<string, Pt[]> {
  const boxes = bodies(s)
  return new Map(s.wires.map((w) => [w.id, wirePoints(s, w, boxes)]))
}
