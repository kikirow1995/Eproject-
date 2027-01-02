// Only looking: what a room is begun from, and how it is stayed in.

import { beforeEach, describe, expect, it } from 'vitest'
import { pointInPoly, toSite, v } from '../geom/geom'
import { leaveCalm } from '../model/calm'
import { tapDoor } from '../model/doorway'
import { addOpening, addRoom, newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { Building, Level, Project, Room } from '../model/types'
import { asStand, beginCalm, beginFrom, fromStand, goCalm, outOf, standOf, stayIn, turnCalm } from './calm'
import { atDoorway } from './look'
import { EYE, wallsOf } from './walk'

const box = (x: number, y: number, w: number, d: number) => [v(x, y), v(x + w, y), v(x + w, y + d), v(x, y + d)]
let p: Project, b: Building, l: Level, hall: Room, kitchen: Room
beforeEach(() => {
  p = newProject('House')
  b = p.buildings.find((x) => !x.grounds)!
  l = b.levels[0]
  addRoom(p, b.id, l.id, box(0, 0, 2, 6), 'hall', 'Hall')
  addRoom(p, b.id, l.id, box(2, 0, 4, 6), 'kitchen', 'Kitchen')
  ;[hall, kitchen] = ['Hall', 'Kitchen'].map((n) => l.rooms.find((r) => r.name === n)!)
  // from the hall, and out to the garden
  addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 4.5, width: 0.8, height: 2, sill: 0, angle: Math.PI / 2 })
  addOpening(p, b.id, l.id, { kind: 'door', x: 4, y: 0, width: 0.8, height: 2, sill: 0, angle: 0 })
  addOpening(p, b.id, l.id, { kind: 'door', x: 1, y: 6, width: 0.9, height: 2, sill: 0, angle: 0 })
})

describe('where a room is begun from', () => {
  const ways = (q: Project) => q.buildings.flatMap((x) => x.levels.flatMap((y) => wallsOf(x, y)))
  it('is the doorway from the hall, looking in, and not the back door', () => {
    const s = atDoorway(p, b, l, kitchen, ways(p))!
    expect(pointInPoly(s.at, kitchen.poly)).toBe(true)
    expect(s.at.x).toBeLessThan(2.9)
    expect(Math.abs(s.at.y - 4.5)).toBeLessThan(0.1)
    expect(s.look.x).toBeGreaterThan(s.at.x + 1)
  })
  it('is the front door, for the hall', () => {
    const s = atDoorway(p, b, l, hall, ways(p))!
    expect(s.at.y).toBeGreaterThan(5)
    expect(s.look.y).toBeDefined()
    expect(s.look.z).toBeLessThan(s.at.y)
  })
  it('is nowhere where there is no way in', () => {
    l.openings = []
    expect(atDoorway(p, b, l, kitchen, ways(p))).toBeUndefined()
  })
  it('is where somebody chose, and goes along with the room and with the building', () => {
    b.rotation = 30
    b.origin = v(12, -4)
    const at = toSite(b, v(5, 2))
    const to = toSite(b, v(5, 5))
    const s = asStand(b, kitchen, [at.x, 0, at.y], [to.x, EYE - 0.3, to.y], EYE)
    const back = fromStand(b, kitchen, s)!
    expect(back.at.x).toBeCloseTo(at.x, 2)
    expect(back.at.y).toBeCloseTo(at.y, 2)
    expect(Math.sin(back.yaw)).toBeCloseTo((to.x - at.x) / 3, 2)
    expect(back.pitch).toBeCloseTo(Math.atan2(-0.3, 3), 2)
    const moved = { ...kitchen, poly: kitchen.poly.map((q) => v(q.x + 3, q.y)) }
    expect(fromStand(b, moved, s)!.at.x).toBeCloseTo(toSite(b, v(8, 2)).x, 2)
    // made too small for it since
    expect(fromStand(b, { ...kitchen, poly: box(2, 0, 1, 1) }, s)).toBeUndefined()
  })
})

describe('staying in a room', () => {
  const room = box(0, 0, 4, 3)
  it('goes anywhere inside, and along the side of it instead of through', () => {
    expect(stayIn(room, v(1, 1), v(2, 2))).toEqual(v(2, 2))
    const q = stayIn(room, v(3.95, 1), v(4.05, 1.1))!
    expect(q.x).toBeCloseTo(3.95)
    expect(q.y).toBeCloseTo(1.1)
  })
  it('stops in a corner', () => expect(stayIn(room, v(3.95, 2.95), v(4.05, 3.05))).toBeUndefined())
  it('comes no closer to the house than its walls, from any side', () => {
    const half = { w: 5, h: 3, d: 2 }
    expect(outOf(half, { x: 1, y: 0, z: 0 })).toBeCloseTo(5)
    expect(outOf(half, { x: 0, y: 0, z: -1 })).toBeCloseTo(2)
    expect(outOf(half, { x: 0, y: 1, z: 0 })).toBeCloseTo(3)
  })
})

describe('only looking', () => {
  const ui = () => useStore.getState().ui
  beforeEach(() => {
    useStore.setState({ project: p, past: [], future: [] })
    useStore.getState().setUi({ screen: 'project', tab: 'model', mode: 'walk', buildingId: b.id, levelId: l.id, tool: 'wall', selection: { t: 'room', id: hall.id }, panel: 'circuits', calm: undefined, doors: undefined })
  })
  it('puts down what is in hand, and opens doors without changing the job', () => {
    beginCalm()
    expect(ui()).toMatchObject({ calm: { as: 'free', from: 'walk' }, tool: 'select', selection: null, panel: 'none' })
    const was = useStore.getState().project
    const door = l.openings[0].id
    expect(tapDoor(door)).toBe(true)
    expect(ui().doors?.[door]).toBeDefined()
    expect(useStore.getState().project).toBe(was)
    leaveCalm()
    expect(ui().calm).toBeUndefined()
    expect(ui().doors).toBeUndefined()
  })
  it('goes from room to room and out to the house, and back to the view that it was begun from', () => {
    beginCalm()
    turnCalm('rooms', hall.id)
    expect(ui()).toMatchObject({ mode: 'walk', calm: { as: 'rooms', room: hall.id } })
    goCalm(b)
    expect(ui().mode).toBe('3d')
    expect(ui().calm!.room).toBeUndefined()
    goCalm(b, { l, r: kitchen })
    expect(ui()).toMatchObject({ mode: 'walk', calm: { room: kitchen.id, from: 'walk' } })
    goCalm(b)
    leaveCalm()
    expect(ui().mode).toBe('walk')
  })
  it('is over when another page is gone to', () => {
    beginCalm()
    useStore.getState().setUi({ tab: 'circuits' })
    expect(ui().calm).toBeUndefined()
  })
  it('keeps where a room is begun from with the job, to be undone', () => {
    const s = { x: 0.5, y: 1, turn: 0, tilt: 0 }
    beginFrom(kitchen, s)
    const now = () => useStore.getState().project!.buildings.flatMap((x) => x.levels).flatMap((x) => x.rooms).find((r) => r.id === kitchen.id)!
    expect(standOf(now())).toEqual(s)
    beginFrom(now(), undefined)
    expect(standOf(now())).toBeUndefined()
    useStore.getState().undo()
    expect(standOf(now())).toEqual(s)
  })
})
