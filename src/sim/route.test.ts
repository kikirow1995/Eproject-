import { describe, expect, it } from 'vitest'
import { PART_SPEC, termAt } from './parts'
import { allWirePoints, wirePoints } from './route'
import { TEMPLATES, blank } from './templates'
import type { Schematic } from './types'

const square = (pts: { x: number; y: number }[]) => pts.every((q, i) => i === 0 || q.x === pts[i - 1].x || q.y === pts[i - 1].y)

/** Does any run of the wire pass through the body of a part? */
function throughAPart(s: Schematic, pts: { x: number; y: number }[]): boolean {
  for (const p of s.parts) {
    if (p.kind === 'node') continue
    const spec = PART_SPEC[p.kind]
    const turned = (p.rot ?? 0) % 2 === 1
    const hw = (turned ? spec.h : spec.w) / 2 - 0.1
    const hh = (turned ? spec.w : spec.h) / 2 - 0.1
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]
      const b = pts[i]
      if (Math.min(a.x, b.x) < p.x + hw && Math.max(a.x, b.x) > p.x - hw && Math.min(a.y, b.y) < p.y + hh && Math.max(a.y, b.y) > p.y - hh) return true
    }
  }
  return false
}

describe('where wires are drawn', () => {
  it('every wire of every ready-made diagram runs square, from its own terminals, and round the parts', () => {
    for (const t of TEMPLATES) {
      const s = t.build()
      const all = allWirePoints(s)
      for (const w of s.wires) {
        const pts = all.get(w.id)!
        expect(pts.length, `${t.id} ${w.id}`).toBeGreaterThanOrEqual(2)
        expect(square(pts), `${t.id} ${w.id} square`).toBe(true)
        expect(pts[0]).toEqual(termAt(s.parts.find((p) => p.id === w.a[0])!, w.a[1]))
        expect(pts[pts.length - 1]).toEqual(termAt(s.parts.find((p) => p.id === w.b[0])!, w.b[1]))
        expect(throughAPart(s, pts), `${t.id} ${w.id} through a part`).toBe(false)
      }
    }
  })

  it('a straight run between two terminals that face each other stays one straight line', () => {
    const s = blank()
    const sup = s.parts.find((p) => p.kind === 'supply')!
    const mcb = s.parts.find((p) => p.kind === 'mcb')!
    const pts = wirePoints(s, s.wires.find((w) => w.a[0] === sup.id && w.b[0] === mcb.id)!)
    expect(pts).toHaveLength(2)
  })

  it('a neutral brought back from the far side of a lamp goes round it, not through it', () => {
    const s = blank()
    const sup = s.parts.find((p) => p.kind === 'supply')!
    s.parts.push({ id: 'lamp', kind: 'lamp', x: 12, y: 5 })
    const w = { id: 'n', a: ['lamp', 'n'] as [string, string], b: [sup.id, 'N'] as [string, string] }
    s.wires.push(w)
    const pts = wirePoints(s, w)
    expect(square(pts)).toBe(true)
    expect(throughAPart(s, pts)).toBe(false)
  })

  it('a wire whose part has gone is not drawn', () => {
    const s = blank()
    expect(wirePoints(s, { id: 'x', a: ['gone', 'a'], b: [s.parts[0].id, 'L'] })).toEqual([])
  })
})
