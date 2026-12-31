// Notes about the building itself: a wall, a window, the ceiling of a room, a roof.

import { describe, expect, it } from 'vitest'
import { v } from '../geom/geom'
import { defaultRoof, roofForm, setRoofEach } from '../geom/roof'
import { addAttic, addRoofWindow } from './attic'
import { holdWalls, moveWalls } from './carry'
import { aboutAt, aboutHit, addNote, allNotes, followNotes, keepNotes, noteToObs, notesOn, obsWhere, setNotePlace, subjectOf } from './notes'
import { addOpening, addRoom, addWall, newProject, syncSpaces } from './ops'
import { photosOn } from './photos'
import type { Note, Project, Vec2 } from './types'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]

/** Two rooms drawn by hand, 8 × 6 m, with a door, a window and an archway. */
function rooms() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  const living = addRoom(p, b.id, g.id, box(0, 0, 4, 6), 'living', 'Living room')!
  const kitchen = addRoom(p, b.id, g.id, box(4, 0, 8, 6), 'kitchen', 'Kitchen')!
  addOpening(p, b.id, g.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.9, height: 2, sill: 0 })
  addOpening(p, b.id, g.id, { kind: 'window', x: 6, y: 0, angle: 0, width: 1.2, height: 1.1, sill: 0.9 })
  addOpening(p, b.id, g.id, { kind: 'gap', x: 4, y: 3, angle: Math.PI / 2, width: 1.4, height: 2.1, sill: 0 })
  const [door, window, gap] = g.openings
  return { p, b, g, living, kitchen, door, window, gap }
}

/** The same shape from walls drawn one by one, with a wall down the middle. */
function walled() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  const c = box(0, 0, 8, 6)
  c.forEach((q, i) => addWall(p, b.id, g.id, q, c[(i + 1) % 4]))
  addWall(p, b.id, g.id, v(4, 0), v(4, 6))
  syncSpaces(g)
  const middle = g.walls.find((w) => w.a.x === 4 && w.b.x === 4)!
  g.rooms.find((r) => r.poly.every((q) => q.x < 4.01))!.name = 'Hall'
  g.rooms.find((r) => r.poly.every((q) => q.x > 3.99))!.name = 'Study'
  return { p, b, g, middle }
}

const put = (p: Project, on: Note['on'], x: number, y: number, h = 1.2) => {
  const b = p.buildings[0]
  return addNote(p, { text: 'A pipe is behind here', on, at: { buildingId: b.id, levelId: b.levels[0].id, x, y, h } })
}
const called = (p: Project, n: Note) => subjectOf(p, n.on, n.at)?.name

describe('a note about the building itself', () => {
  it('says which wall it is by the rooms on either side, and which side of it when it was put down on one', () => {
    const { p, middle } = walled()
    expect(subjectOf(p, { t: 'wall', id: middle.id })!.name).toBe('Wall between Hall and Study')
    expect(called(p, put(p, { t: 'wall', id: middle.id }, 3.9, 2))).toBe('Hall wall')
    expect(called(p, put(p, { t: 'wall', id: middle.id }, 4.1, 2))).toBe('Study wall')
    expect(subjectOf(p, { t: 'wall', id: middle.id })!.target).toEqual({ t: 'wall', id: middle.id })
    expect(subjectOf(p, { t: 'wall', id: 'gone' })).toBeUndefined()
    // the plan has no faces to put it down on
    const flat = put(p, { t: 'wall', id: middle.id }, 4.02, 2)
    delete flat.at!.h
    expect(called(p, flat)).toBe('Wall between Hall and Study')
  })

  it('says of a wall with nothing beyond it that it is an outside wall, of the room behind the place it was put down at', () => {
    const { p, g } = walled()
    const front = g.walls.find((w) => w.a.y === 0 && w.b.y === 0)!
    expect(subjectOf(p, { t: 'wall', id: front.id })!.name).toMatch(/^Outside wall of (Hall and Study|Study and Hall)$/)
    expect(called(p, put(p, { t: 'wall', id: front.id }, 1, -0.12))).toBe('Hall outside wall')
    expect(called(p, put(p, { t: 'wall', id: front.id }, 7, -0.12))).toBe('Study outside wall')
    expect(called(p, put(p, { t: 'wall', id: front.id }, 7, 0.12))).toBe('Study wall')
  })

  it('names a door, a window and an archway by where they are, and a ceiling by its room', () => {
    const { p, g, kitchen, door, window, gap } = rooms()
    expect(subjectOf(p, { t: 'opening', id: door.id })!.name).toBe('Living room door')
    expect(subjectOf(p, { t: 'opening', id: window.id })!.name).toBe('Kitchen window')
    // a garage door is that and not a door, but for the one in a garage, which is called so already
    door.style = 'upover'
    expect(subjectOf(p, { t: 'opening', id: door.id })!.name).toBe('Living room garage door')
    g.rooms.find((r) => r.name === 'Living room')!.name = 'Double garage'
    expect(subjectOf(p, { t: 'opening', id: door.id })!.name).toBe('Double garage door')
    door.style = 'roller'
    expect(subjectOf(p, { t: 'opening', id: door.id })!.name).toBe('Double garage roller shutter')
    g.rooms.find((r) => r.name === 'Double garage')!.name = 'Living room'
    delete door.style
    expect(subjectOf(p, { t: 'opening', id: gap.id })!.name).toMatch(/^Archway between (Living room and Kitchen|Kitchen and Living room)$/)
    for (const side of ['wall', 'floor', 'ceiling'] as const) expect(subjectOf(p, { t: 'room', id: kitchen.id, side })!.name).toBe(`Kitchen ${side}`)
  })

  it('knows one roof of a building from another, and a window in it', () => {
    const { p, b } = rooms()
    b.roof = defaultRoof('gable')
    setRoofEach(b, b.levels[0].id, true)
    const parts = roofForm(b)!.parts
    expect(subjectOf(p, { t: 'roof', id: b.id, part: 0 })!.name).toBe(parts[0].title)
    expect(subjectOf(p, { t: 'roof', id: b.id, part: 9 })).toBeUndefined()
    const w = addRoofWindow(b, addAttic(b)!, 'window', v(4, 1.5))!
    expect(subjectOf(p, { t: 'roofwin', id: w.id })!.name).toBe('Roof window')
    addNote(p, { text: 'Tiles need care', on: { t: 'roof', id: b.id, part: 0 } })
    expect(notesOn(p, { t: 'roof', id: b.id, part: 0 })).toHaveLength(1)
    expect(notesOn(p, { t: 'roof', id: b.id, part: 1 })).toHaveLength(0)
    p.photos = [{ id: 'x', on: { t: 'roof', id: b.id, part: 1 }, w: 1, h: 1, created: '' }]
    expect(photosOn(p, { t: 'roof', id: b.id, part: 0 })).toHaveLength(0)
    expect(photosOn(p, { t: 'roof', id: b.id, part: 1 })).toHaveLength(1)
  })

  it('takes what was tapped for what it is about', () => {
    expect(aboutHit('wall:w1', 'wall')).toEqual({ t: 'wall', id: 'w1' })
    expect(aboutHit('room:r1', 'ceiling')).toEqual({ t: 'room', id: 'r1', side: 'ceiling' })
    expect(aboutHit('room:r1')).toEqual({ t: 'room', id: 'r1' })
    expect(aboutHit('roof:b1:2')).toEqual({ t: 'roof', id: 'b1', part: 2 })
    expect(aboutHit('hold:thing')).toBeUndefined()
    expect(aboutHit(null)).toBeUndefined()
  })

  it('goes along with a wall that is moved, on the same side of it', () => {
    const { p, g, middle } = walled()
    const n = put(p, { t: 'wall', id: middle.id }, 3.95, 2)
    const was = structuredClone(p)
    const h = holdWalls(p, g, [v(4, 0), v(4, 6)], true)
    moveWalls(p, g, h, [v(5, 0), v(5, 6)], true)
    followNotes(p, was)
    expect(n.at!.x).toBeCloseTo(4.95)
    expect(n.at!.y).toBeCloseTo(2)
    expect(n.at!.h).toBe(1.2)
    // moved by hand at the same time, it is where it was put
    const again = structuredClone(p)
    n.at = { ...n.at!, x: 4.9 }
    middle.a = v(6, 0)
    followNotes(p, again)
    expect(n.at!.x).toBe(4.9)
  })

  it('goes on to the half it is on when a wall is cut in two', () => {
    const { p, g, middle } = walled()
    const n = put(p, { t: 'wall', id: middle.id }, 4.05, 5)
    const was = structuredClone(p)
    const w = g.walls.find((x) => x.id === middle.id)!
    w.b = v(4, 3)
    g.walls.push({ id: 'rest', a: v(4, 3), b: v(4, 6) })
    followNotes(p, was)
    expect(n.on).toEqual({ t: 'wall', id: 'rest' })
    expect(n.at).toMatchObject({ x: 4.05, y: 5 })
  })

  it('goes along with a window, up and down as well, and with a ceiling', () => {
    const { p, g, kitchen, window } = rooms()
    const n = put(p, { t: 'opening', id: window.id }, 6.2, 0.05, 1.5)
    const over = put(p, { t: 'room', id: kitchen.id, side: 'ceiling' }, 6, 3, 2.35)
    const was = structuredClone(p)
    Object.assign(g.openings.find((o) => o.id === window.id)!, { x: 5, sill: 1.1 })
    g.height += 0.3
    followNotes(p, was)
    expect(n.at).toMatchObject({ x: 5.2, y: 0.05 })
    expect(n.at!.h).toBeCloseTo(1.7)
    expect(over.at!.h).toBeCloseTo(2.65)
  })

  it('goes along with the wall of a room that was drawn by its outline', () => {
    const { p, kitchen } = rooms()
    const n = put(p, { t: 'room', id: kitchen.id, side: 'wall' }, 7.95, 3)
    const was = structuredClone(p)
    kitchen.poly = box(4, 0, 9, 6)
    followNotes(p, was)
    expect(n.at!.x).toBeCloseTo(8.95)
    expect(n.at!.y).toBeCloseTo(3)
  })

  it('is about whatever is there once the thing has gone, and about the job where it had no place', () => {
    const { p, g, kitchen, window } = rooms()
    const placed = put(p, { t: 'opening', id: window.id }, 6, 0.1)
    const loose = addNote(p, { text: 'Sticks', on: { t: 'opening', id: window.id } })
    g.openings = g.openings.filter((o) => o.id !== window.id)
    keepNotes(p)
    expect(placed.on).toMatchObject({ t: 'room', id: kitchen.id })
    expect(placed.at).toBeDefined()
    expect(loose.on).toEqual({ t: 'job' })
  })

  it('is about what it is moved to, but still about the wall it is slid along', () => {
    const { p, middle } = walled()
    const n = put(p, { t: 'wall', id: middle.id }, 3.95, 2)
    setNotePlace(p, n, { x: 3.95, y: 4 }, 'wall')
    expect(n.on).toEqual({ t: 'wall', id: middle.id })
    setNotePlace(p, n, { x: 2, y: 3 }, 'floor')
    expect(called(p, n)).toBe('Hall floor')
    expect(aboutAt(p, n.at!, 'ceiling')).toMatchObject({ t: 'room', side: 'ceiling' })
  })

  it('is listed by what it is about, and says so on the report too', () => {
    const { p, middle } = walled()
    const n = put(p, { t: 'wall', id: middle.id }, 4.1, 2)
    const seen = allNotes(p).find((x) => x.id === n.id)!
    expect(seen.about).toBe('Study wall')
    expect(seen.target).toEqual({ t: 'note', id: n.id })
    noteToObs(p, n.id)
    expect(obsWhere(p, p.observations.find((o) => o.id === n.id)!)).toContain('Study wall')
  })
})
