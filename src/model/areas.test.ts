// Areas marked out with no walls: open plan, with each part of the floor named.
import { describe, expect, it } from 'vitest'
import { isIndoors } from '../elec/routes'
import { levelWalls, rectPoly, roomForItem, roomNameAt, v } from '../geom/geom'
import { levelFootprint, onFloor, openFloor } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { AREA_COLORS } from './catalog'
import { addArea, addRoom, addWall, newProject, syncSpaces } from './ops'

const plan = () => {
  const p = newProject('Open plan')
  const b = p.buildings.find((x) => !x.grounds)!
  const l = b.levels[0]
  const mark = (x0: number, y0: number, x1: number, y1: number, name?: string) => {
    const r = addArea(p, b.id, l.id, rectPoly(v(x0, y0), v(x1, y1)))!
    if (name) r.name = name
    return r
  }
  return { p, b, l, mark }
}

describe('an area with no walls', () => {
  it('makes none, has a name and a colour of its own, and stays when walls are drawn', () => {
    const { p, b, l, mark } = plan()
    const [one, two] = [mark(0, 0, 4, 3), mark(4, 0, 8, 3)]
    expect([one.name, two.name]).toEqual(['Area', 'Area 2'])
    expect([one.tint, two.tint]).toEqual(AREA_COLORS.slice(0, 2))
    expect(levelWalls(l)).toHaveLength(0)
    expect(levelFootprint(l)).toHaveLength(0)
    expect(roofForm(b)?.faces.length ?? 0).toBe(0)
    for (const [a, c] of [[v(-1, -1), v(9, -1)], [v(9, -1), v(9, 6)], [v(9, 6), v(-1, 6)], [v(-1, 6), v(-1, -1)]]) addWall(p, b.id, l.id, a, c)
    syncSpaces(l)
    expect(l.rooms.filter((r) => r.source === 'zone').map((r) => r.id)).toEqual([one.id, two.id])
    expect(l.rooms.filter((r) => r.source === 'walls')).toHaveLength(1)
  })
  it('takes a colour that has been let go before it uses one twice', () => {
    const { l, mark } = plan()
    AREA_COLORS.forEach((_, i) => mark(i, 0, i + 1, 1))
    l.rooms.splice(2, 1)
    expect(mark(20, 0, 21, 1).tint).toBe(AREA_COLORS[2])
    expect(AREA_COLORS).toContain(mark(22, 0, 23, 1).tint)
  })
  it('is where the things in it are, inside a room or in the open', () => {
    const { p, b, l, mark } = plan()
    mark(0, 0, 4, 3, 'Desks')
    const kettle = { x: 1, y: 1, category: 'appliance' }
    expect(roomForItem(l, kettle)?.name).toBe('Desks')
    addRoom(p, b.id, l.id, rectPoly(v(-2, -2), v(12, 8)), 'commercial', 'Shop floor')
    syncSpaces(l)
    expect(roomNameAt(l, kettle)).toBe('Desks')
    expect(roomNameAt(l, { x: 8, y: 5, category: 'appliance' })).toBe('Shop floor')
  })
  it('stands on one floor with the others where nothing is closed in, and counts as indoors', () => {
    const { p, b, l, mark } = plan()
    expect(openFloor(l)).toBeUndefined()
    mark(0, 0, 4, 3)
    mark(6, 0, 9, 3)
    // between the two of them
    expect([onFloor(l, v(5, 1.5)), onFloor(l, v(5, 9)), isIndoors(l, v(5, 1.5))]).toEqual([true, false, true])
    addRoom(p, b.id, l.id, rectPoly(v(20, 0), v(24, 4)))
    expect(openFloor({ ...l })).toBeUndefined()
  })
})
