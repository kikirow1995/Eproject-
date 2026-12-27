import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { v } from '../geom/geom'
import type { Vec2 } from '../model/types'
import { solidInk } from './pen'

/** Standing at 0, 0 with the eyes 1.6 m up, looking level along y: a view of 800 × 600. */
function looking(at: [x: number, up: number, y: number] = [0, 1.6, 10]) {
  const cam = new THREE.PerspectiveCamera(60, 800 / 600, 0.05, 500)
  cam.position.set(0, 1.6, 0)
  cam.lookAt(at[0], at[1], at[2])
  return solidInk(cam, 800, 600, () => 0)
}
/** The places of a line, as numbers. */
const places = (d: string): Vec2[] => [...d.matchAll(/[ML] ?(-?[\d.]+) (-?[\d.]+)/g)].map((m) => v(Number(m[1]), Number(m[2])))
const within = (q: Vec2) => Number.isFinite(q.x) && Number.isFinite(q.y)

describe('marks drawn over the 3D view', () => {
  it('come out where the thing itself is seen, higher for what is higher', () => {
    const ink = looking()
    const ahead = ink.at(v(0, 5), 1.6)!
    expect(ahead.x).toBeCloseTo(400)
    expect(ahead.y).toBeCloseTo(300)
    expect(ink.at(v(0, 5), 2)!.y).toBeLessThan(300)
    // without a height it is on the floor
    expect(ink.at(v(0, 5))!.y).toBeGreaterThan(300)
    // looking along y, which is down the plan, what is further along x is to the left
    expect(ink.at(v(1, 5), 1.6)!.x).toBeLessThan(400)
    expect(ink.at(v(0, -5), 1.6)).toBeUndefined()
  })

  it('are nowhere for what is behind whoever is looking, and a line that goes past them is drawn as far as they can see it', () => {
    const ink = looking()
    expect(ink.path([v(1, -8), v(1, -2)], false)).toBe('')
    const past = places(ink.path([v(1, -8), v(1, 8)], false))
    expect(past).toHaveLength(2)
    expect(past.every(within)).toBe(true)
    // it ends where it would have if it had begun in front of them
    const front = places(ink.path([v(1, 2), v(1, 8)], false))
    expect(past[1]).toEqual(front[1])
    // off the bottom of the view, as the floor runs on to under their feet
    expect(past[0].y).toBeGreaterThan(600)
  })

  it('go out of sight behind them and come back again as one line, drawn in as many lengths as can be seen', () => {
    const ink = looking()
    const d = ink.path([v(2, 6), v(2, -4), v(-2, -4), v(-2, 6)], false)
    expect(d.match(/M/g)).toHaveLength(2)
    expect(places(d).every(within)).toBe(true)
  })

  it('stay closed round a room that somebody is standing in', () => {
    const ink = looking()
    const room = [v(-2, -2), v(2, -2), v(2, 4), v(-2, 4)]
    const d = ink.path(room, true)
    expect(d.endsWith('Z')).toBe(true)
    expect(places(d)).toHaveLength(4)
    expect(places(d).every(within)).toBe(true)
    expect(ink.path([v(-2, -6), v(2, -6), v(2, -2), v(-2, -2)], true)).toBe('')
  })

  it('follow a run that goes up and down, each place at its own height', () => {
    const ink = looking()
    const [low, high] = places(ink.path([v(0, 5), v(0, 5)], false, [0.4, 2.4]))
    expect(low.x).toBeCloseTo(high.x)
    expect(low.y).toBeGreaterThan(300)
    expect(high.y).toBeLessThan(300)
    expect(ink.far(v(-1, 5), v(1, 5), 1.6)).toBeGreaterThan(ink.far(v(-1, 9), v(1, 9), 1.6))
    expect(ink.far(v(0, -5), v(1, 5), 1.6)).toBe(0)
  })
})
