import { describe, expect, it } from 'vitest'
import { bbox, dist, rectPoly, v } from '../geom/geom'
import { placeAuto } from './auto'
import { copyFloor, copyRoom } from './copying'
import { addBoard, addOpening, addRoom, addWall, connect, newProject, syncSpaces } from './ops'
import type { Building, Level, Project } from './types'

const S = Math.PI / 2

/** A bedroom with a door, a light and its switch and two sockets, on a floor with a board in the hall. */
function flat() {
  const p = newProject('Flat')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const bed = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'bedroom')!
  addRoom(p, b.id, l.id, rectPoly(v(0, 3), v(4, 5)), 'hall')
  addOpening(p, b.id, l.id, { kind: 'window', x: 1, y: 0, angle: 0, width: 1, height: 1.2, sill: 0.9 })
  addOpening(p, b.id, l.id, { kind: 'door', x: 3, y: 3, angle: 0, width: 0.8, height: 2, sill: 0 })
  addBoard(p, { buildingId: b.id, levelId: l.id, x: 0, y: 4, h: 1.6, angle: 0 })
  const at = { buildingId: b.id, levelId: l.id }
  const put = (kind: string, x: number, y: number, angle: number, h: number) => placeAuto(p, kind, { ...at, x, y, angle, h }).pointId
  const a = put('socket2', 0, 1, 0, 0.45)
  const c = put('socket2', 3, 0, S, 0.45)
  const lamp = put('light', 2, 1.5, 0, 2.4)
  const sw = put('switch1', 2.3, 3, -S, 1.2)
  return { p, b, l, bed, ids: { a, c, lamp, sw } }
}
const reaches = (p: Project, id: string, boardId: string) => {
  const c = p.circuits.find((x) => x.id === p.points.find((q) => q.id === id)!.circuitId)!
  const seen = new Set([boardId])
  for (let grew = true; grew; ) {
    grew = false
    for (const k of p.cables.filter((x) => x.circuitId === c.id)) if (seen.has(k.a.id) !== seen.has(k.b.id)) grew = !!seen.add(k.a.id).add(k.b.id)
  }
  return seen.has(id)
}
const roomOf = (l: Level, id?: string) => l.rooms.find((r) => r.id === id)!
const floorOf = (b: Building, id?: string) => b.levels.find((l) => l.id === id)!
/** Nothing that was there has moved, or been rewired. */
const same = (p: Project, ids: string[]) => JSON.stringify(p.points.filter((x) => ids.includes(x.id)))

describe('copying a room', () => {
  it('puts another beside it, with its window and what is in it, on the same circuits', () => {
    const { p, l, bed, ids } = flat()
    const was = same(p, Object.values(ids))
    const circuits = p.circuits.length
    const nid = copyRoom(p, bed.id, { wiring: 'same' })!
    const made = l.rooms.find((r) => r.id === nid)!
    expect(bbox(made.poly)).toMatchObject({ minX: 4, maxX: 8, minY: 0, maxY: 3 })
    expect(made.name).toBe('Bedroom 2')
    expect(l.openings.filter((o) => o.kind === 'window').map((o) => o.x)).toEqual([1, 5])
    expect(p.points).toHaveLength(8)
    expect(p.circuits).toHaveLength(circuits)
    expect(same(p, Object.values(ids))).toBe(was)
    for (const x of p.points) expect(reaches(p, x.id, p.boards[0].id)).toBe(true)
    // its switch works its own light
    const lamps = p.points.filter((x) => x.kind === 'light')
    const sets = lamps.map((x) => p.switching.find((g) => g.lights.includes(x.id))!)
    expect(sets[0].id).not.toBe(sets[1].id)
    expect(sets.map((g) => g.switches.length)).toEqual([1, 1])
  })

  it('turns it over for a mirror image', () => {
    const { p, l, bed } = flat()
    const nid = copyRoom(p, bed.id, { mirror: true, wiring: 'none' })!
    expect(p.points).toHaveLength(4)
    expect(l.rooms.find((r) => r.id === nid)).toBeTruthy()
    // the window was 1 m from the left-hand end: it is 1 m from the right-hand one
    expect(l.openings.filter((o) => o.kind === 'window').map((o) => o.x)).toEqual([1, 7])
    const doors = l.openings.filter((o) => o.kind === 'door')
    expect(doors).toHaveLength(2)
    expect(doors[1].x).toBe(5)
  })

  it('makes a mirror image face the right way', () => {
    const { p, bed } = flat()
    copyRoom(p, bed.id, { mirror: true, wiring: 'same' })
    const made = p.points.slice(4)
    // the socket on the left-hand wall looked right: its copy is on the right-hand wall and looks left
    const left = made.find((x) => x.kind === 'socket2' && Math.abs(x.y - 1) < 0.01)!
    expect(left.x).toBeCloseTo(8)
    expect(Math.cos(left.angle)).toBeCloseTo(-1)
    const top = made.find((x) => x.kind === 'socket2' && x.y === 0)!
    expect(top.x).toBeCloseTo(5)
    expect(Math.sin(top.angle)).toBeCloseTo(1)
  })

  it('goes where there is space, and never over another room', () => {
    const { p, b, l, bed } = flat()
    addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(7, 5)), 'kitchen')
    const made = roomOf(l, copyRoom(p, bed.id, { wiring: 'none' }))
    expect(bbox(made.poly).maxX).toBeCloseTo(0)
  })

  it('works for a space between drawn walls', () => {
    const p = newProject('Walls')
    const b = p.buildings[0]
    const l = b.levels[0]
    l.rooms = []
    const pts = [v(0, 0), v(4, 0), v(4, 3), v(0, 3)]
    pts.forEach((q, i) => addWall(p, b.id, l.id, q, pts[(i + 1) % 4]))
    syncSpaces(l)
    addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 3, angle: 0, width: 0.8, height: 2, sill: 0 })
    const made = roomOf(l, copyRoom(p, l.rooms[0].id, { wiring: 'same' }))
    expect(bbox(made.poly)).toMatchObject({ minX: 4, maxX: 8 })
    expect(l.openings.map((o) => o.x)).toEqual([2, 6])
    expect(l.rooms).toHaveLength(2)
  })
})

describe('copying a floor', () => {
  it('adds one on top with circuits of its own from a board of its own', () => {
    const { p, b, l, ids } = flat()
    const was = same(p, Object.values(ids))
    const cables = JSON.stringify(p.cables)
    const n = { circuits: p.circuits.length, cables: p.cables.length }
    const up = floorOf(b, copyFloor(p, b.id, l.id, { wiring: 'new' }))
    expect(up.elevation).toBeGreaterThan(l.elevation + l.height)
    expect(up.rooms.map((r) => r.name)).toEqual(l.rooms.map((r) => r.name))
    expect(up.openings).toHaveLength(2)
    expect(p.boards).toHaveLength(2)
    expect(p.circuits).toHaveLength(n.circuits * 2)
    expect(p.cables).toHaveLength(n.cables * 2)
    // what was there is just as it was
    expect(same(p, Object.values(ids))).toBe(was)
    expect(JSON.stringify(p.cables.slice(0, n.cables))).toBe(cables)
    const made = p.points.filter((x) => x.levelId === up.id)
    expect(made).toHaveLength(4)
    for (const x of made) expect(reaches(p, x.id, p.boards[1].id)).toBe(true)
  })

  it('brings each circuit from the board when the board is on another floor', () => {
    const { p, b, l } = flat()
    const first = floorOf(b, copyFloor(p, b.id, l.id, { wiring: 'none' }))
    expect(p.points).toHaveLength(4)
    expect(p.boards).toHaveLength(1)
    // two on the first floor, off the board downstairs
    const at = { buildingId: b.id, levelId: first.id, y: 1, h: 0.45, angle: 0 }
    const x1 = placeAuto(p, 'fcu', { ...at, x: 0 }).pointId
    const c = p.circuits.find((q) => q.id === p.points.find((q) => q.id === x1)!.circuitId)!
    const x2 = placeAuto(p, 'fcu', { ...at, x: 0, y: 2 }).pointId
    connect(p, c.id, { t: 'p', id: x1 }, { t: 'p', id: x2 })
    copyFloor(p, b.id, first.id, { mirror: true, wiring: 'new' })
    const made = p.points.slice(6)
    expect(made).toHaveLength(2)
    for (const x of made) {
      expect(x.x).toBeCloseTo(4)
      expect(reaches(p, x.id, p.boards[0].id)).toBe(true)
    }
  })

  it('keeps a mirror image on the same footprint', () => {
    const { p, b, l } = flat()
    const up = floorOf(b, copyFloor(p, b.id, l.id, { mirror: true, wiring: 'none' }))
    expect(bbox(up.rooms.flatMap((r) => r.poly))).toEqual(bbox(l.rooms.flatMap((r) => r.poly)))
    const door = up.openings.find((o) => o.kind === 'door')!
    expect(dist(v(door.x, door.y), v(1, 3))).toBeLessThan(0.01)
  })
})
