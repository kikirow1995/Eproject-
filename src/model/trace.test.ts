import { describe, expect, it } from 'vitest'
import { bbox, v } from '../geom/geom'
import { newProject } from './ops'
import { pictureIds } from './photos'
import { layDrawing, setTraceScale, shareDrawing, traceCorners, turnTrace } from './trace'

function laid() {
  const p = newProject('Trace')
  const l = p.buildings[0].levels[0]
  layDrawing(l, { id: 'pic', w: 2000, h: 1000, name: 'plan.pdf' }, v(5, 3), 10)
  return { p, l, u: l.underlay! }
}

describe('a drawing to trace over', () => {
  it('is laid with its middle where it is wanted', () => {
    const { u } = laid()
    const bb = bbox(traceCorners(u))
    expect([bb.minX, bb.maxX, bb.minY, bb.maxY].map((n) => +n.toFixed(6))).toEqual([0, 10, 0.5, 5.5])
  })

  it('is made the right size from two places and how far apart they are, with the first left where it is', () => {
    const { u } = laid()
    const a = v(2, 2)
    expect(setTraceScale(u, a, v(4, 2), 5)).toBe(true)
    expect(u.scale).toBeCloseTo((10 / 2000) * 2.5)
    // the place 3 m to the left of the middle is 7.5 m to the left of it now
    expect(u.x - a.x).toBeCloseTo(7.5)
    expect(u.y - a.y).toBeCloseTo(2.5)
    expect(u.scaled).toBe(true)
    // doing it again with the same two places and the same distance changes nothing
    const was = { ...u }
    setTraceScale(u, a, v(7, 2), 5)
    expect(u.scale).toBeCloseTo(was.scale)
  })

  it('cannot be scaled from one place, or to no size at all', () => {
    const { u } = laid()
    const was = { ...u }
    expect(setTraceScale(u, v(1, 1), v(1, 1), 5)).toBe(false)
    expect(setTraceScale(u, v(1, 1), v(2, 1), 0)).toBe(false)
    expect(u).toEqual(was)
  })

  it('turns about its own middle', () => {
    const { u } = laid()
    turnTrace(u, 90)
    const bb = bbox(traceCorners(u))
    expect(bb.maxX - bb.minX).toBeCloseTo(5)
    expect(bb.maxY - bb.minY).toBeCloseTo(10)
    expect((bb.minX + bb.maxX) / 2).toBeCloseTo(5)
    turnTrace(u, 360)
    expect(u.turn).toBeUndefined()
    turnTrace(u, -1.5)
    expect(u.turn).toBe(358.5)
  })

  it('can go under another floor too, free to be moved, and goes with a backup', () => {
    const { p, l, u } = laid()
    setTraceScale(u, v(0, 0), v(1, 0), 2)
    const up = { ...l, id: 'up', underlay: undefined }
    shareDrawing(l, up)
    expect(up.underlay).toMatchObject({ photoId: 'pic', scale: u.scale, loose: true })
    expect(up.underlay).not.toBe(u)
    expect(pictureIds(p)).toContain('pic')
  })
})
