import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { addBoard, addOpening, addPoint, addRoom, newProject } from './ops'
import { repeatPlaces, repeatPoint } from './repeat'

/** A room 6 m by 4 m, with a double socket on its top wall a metre from the left. */
function bench() {
  const p = newProject('Bench')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(6, 4)), 'kitchen')
  const at = { buildingId: b.id, levelId: l.id, y: 0, h: 1.1, angle: Math.PI / 2 }
  const pt = addPoint(p, 'socket2', { ...at, x: 1 })
  return { p, b, l, pt, at }
}
const xs = (list: { x: number }[]) => list.map((q) => q.x).sort((a, b) => a - b)

describe('repeating an item along its wall', () => {
  it('fills the wall at the spacing asked for, stopping short of the corners', () => {
    const { p, pt } = bench()
    expect(xs(repeatPlaces(p, pt, 1.5, 'both'))).toEqual([2.5, 4, 5.5])
    expect(xs(repeatPlaces(p, pt, 0.5, 'left'))).toEqual([0.5])
    expect(repeatPlaces(p, pt, 1.5, 'left')).toEqual([])
    expect(repeatPlaces(p, pt, 8, 'both')).toEqual([])
  })

  it('steps over a doorway, and over what is there already', () => {
    const { p, b, l, pt, at } = bench()
    addOpening(p, b.id, l.id, { kind: 'door', x: 3, y: 0, angle: 0, width: 0.8, height: 2, sill: 0 })
    addPoint(p, 'socket2', { ...at, x: 5 })
    expect(xs(repeatPlaces(p, pt, 1, 'right'))).toEqual([2, 4])
  })

  it('puts in as many as are asked for, at the same height and facing the same way, and wires them', () => {
    const { p, b, l, pt } = bench()
    addBoard(p, { buildingId: b.id, levelId: l.id, x: 0, y: 2, h: 1.6, angle: 0 })
    expect(repeatPoint(p, pt.id, 1, 'right', 3, true)).toBe(3)
    const made = p.points.filter((x) => x.id !== pt.id)
    expect(xs(made)).toEqual([2, 3, 4])
    for (const x of made) {
      expect(x.h).toBe(1.1)
      expect(Math.sin(x.angle)).toBeCloseTo(1)
      expect(x.circuitId).toBeTruthy()
      expect(p.cables.some((k) => k.a.id === x.id || k.b.id === x.id)).toBe(true)
    }
  })

  it('has nothing to say about a light on the ceiling', () => {
    const { p, at } = bench()
    expect(repeatPlaces(p, addPoint(p, 'light', { ...at, x: 3, y: 2, h: 2.4 }), 1, 'both')).toEqual([])
  })
})
