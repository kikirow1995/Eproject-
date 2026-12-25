import { describe, expect, it } from 'vitest'
import type { Ground, Vec2 } from '../model/types'
import { climbOf, gardenNames, heightOf, risers } from './garden'
import { roughWidth } from './names'

const piece = (o: Partial<Ground>): Ground => ({ id: 'g', name: 'Steps', kind: 'steps', level: 0, pts: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1.2 }, { x: 0, y: 1.2 }], ...o })
const mm = (list: [Vec2, Vec2][]) => list.map((x) => x.map((q) => [q.x, q.y].map((n) => Math.round(n * 1000))))
const t = (size: number) => ({ size, sub: size, wide: roughWidth })

describe('the garden on a plan', () => {
  it('draws a riser from edge to edge for each step but the last', () => {
    // 510 mm at 170 mm each: three risers, two of them within the flight
    expect(mm(risers(piece({ to: 0.51 })))).toEqual([[[0, 400], [2000, 400]], [[0, 800], [2000, 800]]])
    expect(mm(risers(piece({ to: 0.34, dir: 1 })))).toEqual([[[1000, 0], [1000, 1200]]])
    // cut to whatever shape it is
    expect(mm(risers(piece({ to: 0.34, pts: [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }] })))).toEqual([[[0, 1000], [1000, 1000]]])
  })

  it('points the arrow up the slope, whichever end is the higher', () => {
    const up = climbOf(piece({ to: 1, dir: 0 }), 0.2)
    expect(up.e.y).toBeLessThan(up.a.y)
    const down = climbOf(piece({ level: 1, to: 0, dir: 0 }), 0.2)
    expect(down.e.y).toBeGreaterThan(down.a.y)
  })

  it('says how high it is, and names it where there is room to read it', () => {
    expect(heightOf(piece({ kind: 'lawn', level: 0.3 }))).toBe('+300 mm')
    expect(heightOf(piece({ kind: 'pond', level: -0.15 }))).toBe('−150 mm')
    expect(heightOf(piece({ kind: 'lawn', level: 0, to: 1.2 }))).toBe('±0 → +1.2 m')
    const lawn = piece({ id: 'a', name: 'Lawn', kind: 'lawn', pts: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 8 }, { x: 0, y: 8 }] })
    expect(gardenNames([lawn], [], t(0.3)).get('a')?.lines).toEqual(['Lawn'])
    expect(gardenNames([lawn], [], t(3)).size).toBe(0)
    // nothing to read under a house that covers it all
    expect(gardenNames([lawn], [lawn.pts], t(0.3)).size).toBe(0)
  })
})
