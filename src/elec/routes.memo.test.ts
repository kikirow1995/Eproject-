import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { placeAuto } from '../model/auto'
import { addGround } from '../model/ground'
import { addBoard, addBuilding, addPoint, addRoom, connect, newProject } from '../model/ops'
import { ensureGrounds, groundsPlace } from '../model/site'
import type { Placed, Project } from '../model/types'
import { cableLength, routeCorners, routeOf, worldPos } from './routes'

/** One room, 8 × 6 m. */
function mk() {
  const p = newProject('t')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(8, 6)), 'living', 'Ground')
  const at = (x: number, y: number, h = 0.45): Placed => ({ buildingId: b.id, levelId: g.id, x, y, h, angle: 0 })
  return { p, at }
}

// every saved state of a job is frozen, which is when routes are remembered
const saved = (p: Project) => produce(p, () => {})

describe('routes that are remembered', () => {
  it('keeps a run while its ends stay put, whatever is written against them or done to another building', () => {
    const { p, at } = mk()
    const board = addBoard(p, at(0, 1, 1.6))
    const s1 = addPoint(p, 'socket2', at(2, 0))
    const s2 = addPoint(p, 'socket2', at(6, 0))
    connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: s1.id })
    connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })
    addBuilding(p, 'Garage')
    let cur = saved(p)
    const first = routeOf(cur, cur.cables[1])
    const length = cableLength(cur, cur.cables[1])
    // a name, a note and a reading at the far socket: the same run
    cur = produce(cur, (d) => {
      d.points[1].label = 'By the door'
      d.points[1].notes = 'Behind the sofa'
      d.points[1].test.r1r2 = 0.21
    })
    expect(routeOf(cur, cur.cables[1])).toBe(first)
    // the other building renamed: still the same run
    cur = produce(cur, (d) => {
      d.buildings[1].name = 'Workshop'
    })
    expect(routeOf(cur, cur.cables[1])).toBe(first)
    expect(cableLength(cur, cur.cables[1])).toBe(length)
    // the socket moved a metre nearer: run again, and shorter
    cur = produce(cur, (d) => {
      d.points[1].x = 5
    })
    expect(routeOf(cur, cur.cables[1])).not.toBe(first)
    expect(cableLength(cur, cur.cables[1])).toBeLessThan(length)
  })

  it('is still out of doors in the garden once its route has been taken up by hand', () => {
    const { p, at } = mk()
    addBoard(p, at(8, 2, 1.6))
    ensureGrounds(p)
    placeAuto(p, 'spike-light', groundsPlace(p, v(14, 2), 0.2))
    placeAuto(p, 'spike-light', groundsPlace(p, v(20, 8), 0.2))
    expect(p.cables).toHaveLength(2)
    for (const k of p.cables) {
      const c = p.circuits.find((x) => x.id === k.circuitId)
      const auto = routeOf(p, k, c)
      expect(auto.outdoor).toBeGreaterThan(5.5)
      const by = { ...k, via: routeCorners(p, k, c), manual: true }
      const hand = routeOf({ ...p, cables: p.cables.map((x) => (x.id === k.id ? by : x)) }, by, c)
      expect([hand.outside, Math.abs(hand.outdoor - auto.outdoor) < 0.3]).toEqual([auto.outside, true])
      // in the ground between the two of them, not overhead
      if (k.a.t === 'p') expect(hand.where).toEqual(['drop', 'buried', 'drop'])
    }
  })

  it('runs the cable again to something standing on a deck when the deck is raised', () => {
    const { p, at } = mk()
    addBoard(p, at(0, 1, 1.6))
    ensureGrounds(p)
    addGround(p, 'decking', [v(10, 0), v(16, 0), v(16, 6), v(10, 6)], { level: 0.3 })
    const r = placeAuto(p, 'spike-light', groundsPlace(p, v(13, 3), 0.2))
    const look = (q: Project) => {
      const k = q.cables[0]
      const c = q.circuits.find((x) => x.id === k.circuitId)
      const route = routeOf(q, k, c)
      return { route, end: route.path[route.path.length - 1].y, item: worldPos(q, q.points.find((x) => x.id === r.pointId)!).y, length: cableLength(q, k, c) }
    }
    let cur = saved(p)
    const low = look(cur)
    expect(low.end).toBeCloseTo(low.item, 6)
    cur = produce(cur, (d) => {
      d.ground![0].level = 1.5
    })
    const high = look(cur)
    expect(high.item - low.item).toBeCloseTo(1.2, 6)
    expect(high.route).not.toBe(low.route)
    expect(high.end).toBeCloseTo(high.item, 6)
    expect(high.length).toBeGreaterThan(low.length + 1)
  })
})
