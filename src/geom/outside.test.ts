import { describe, expect, it } from 'vitest'
import { rectPoly, v } from './geom'
import { cutOut, inRegions, levelFootprint, merge, onFloor, regionArea, stairWells, uncovered } from './regions'
import { defaultRoof, roofForm, roofLevel } from './roof'
import { addBuilding, addLevel, addRoom, addStair, newProject } from '../model/ops'

const house = () => {
  const p = newProject('t')
  const b = addBuilding(p, 'House')
  const g = b.levels[0]
  // two rooms side by side downstairs, 8 m by 5 m in all
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(4, 5)), 'living')
  addRoom(p, b.id, g.id, rectPoly(v(4, 0), v(8, 5)), 'kitchen')
  return { p, b, g }
}

describe('stairwell openings', () => {
  it('cuts a hole that lies inside a floor', () => {
    const cut = cutOut(rectPoly(v(0, 0), v(4, 4)), [rectPoly(v(1, 1), v(2, 3))])
    expect(cut).toHaveLength(1)
    expect(cut[0]).toHaveLength(2)
    expect(regionArea(cut)).toBeCloseTo(14, 5)
    expect(inRegions(v(1.5, 2), cut)).toBe(false)
    expect(inRegions(v(3, 2), cut)).toBe(true)
  })

  it('cuts an opening that crosses the edge of a floor, and one that takes a corner off', () => {
    const across = cutOut(rectPoly(v(0, 0), v(4, 4)), [rectPoly(v(3, 1), v(5, 2))])
    expect(regionArea(across)).toBeCloseTo(15, 5)
    expect(inRegions(v(3.5, 1.5), across)).toBe(false)
    const corner = cutOut(rectPoly(v(0, 0), v(4, 4)), [rectPoly(v(-1, -1), v(1, 1))])
    expect(regionArea(corner)).toBeCloseTo(15, 5)
  })

  it('opens both rooms upstairs when the stairs come up under the wall between them', () => {
    const { p, b, g } = house()
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(4, 5)), 'bedroom')
    addRoom(p, b.id, up.id, rectPoly(v(4, 0), v(8, 5)), 'bedroom')
    // a straight flight running across the join at x = 4
    addStair(p, b.id, g.id, { x: 2.5, y: 2.5, angle: 0, width: 0.9, going: 0.22 })
    const wells = stairWells(b, g)
    expect(wells).toHaveLength(1)
    const left = cutOut(up.rooms[0].poly, wells)
    const right = cutOut(up.rooms[1].poly, wells)
    expect(regionArea(left)).toBeLessThan(20 - 0.5)
    expect(regionArea(right)).toBeLessThan(20 - 0.5)
    // someone looking up from the middle of the flight sees no floor above
    expect(inRegions(v(3.6, 2.5), left)).toBe(false)
    expect(inRegions(v(4.6, 2.5), right)).toBe(false)
    expect(inRegions(v(1, 1), left)).toBe(true)
  })

  it('leaves the floor whole when there is nothing to cut', () => {
    const whole = cutOut(rectPoly(v(0, 0), v(4, 4)), [])
    expect(whole).toHaveLength(1)
    expect(regionArea(whole)).toBeCloseTo(16, 5)
  })
})

describe('footprints', () => {
  it('merges the rooms of a storey into one shape', () => {
    const { g } = house()
    const print = levelFootprint(g)
    expect(print).toHaveLength(1)
    expect(regionArea(print)).toBeCloseTo(40, 5)
    expect(regionArea(merge([rectPoly(v(0, 0), v(2, 2)), rectPoly(v(5, 5), v(6, 6))]))).toBeCloseTo(5, 5)
  })

  it('finds the single-storey part that needs a roof of its own', () => {
    const { p, b, g } = house()
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(4, 5)), 'bedroom')
    const open = uncovered(b, g)
    expect(open).toHaveLength(1)
    expect(regionArea(open)).toBeGreaterThan(18)
    expect(regionArea(open)).toBeLessThan(20.01)
    expect(inRegions(v(6, 2), open)).toBe(true)
    expect(inRegions(v(2, 2), open)).toBe(false)
    // and nothing at all when the storeys line up
    addRoom(p, b.id, up.id, rectPoly(v(4, 0), v(8, 5)), 'bedroom')
    expect(uncovered(b, g)).toHaveLength(0)
  })

  it('knows where there is floor to stand on', () => {
    const { g } = house()
    expect(onFloor(g, v(2, 2))).toBe(true)
    expect(onFloor(g, v(8.2, 2))).toBe(true)
    expect(onFloor(g, v(9, 2))).toBe(false)
    expect(onFloor(g, v(-3, -3))).toBe(false)
  })
})

describe('roofs', () => {
  it('has none until one is chosen', () => {
    const { b } = house()
    expect(roofForm(b)).toBeNull()
  })

  it('puts a gable over the top storey with the ridge along the length', () => {
    const { p, b, g } = house()
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(8, 5)), 'bedroom')
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const f = roofForm(b)!
    expect(roofLevel(b)?.id).toBe(up.id)
    expect(f.base).toBeCloseTo(up.elevation + up.height, 5)
    const slopes = f.faces.filter((x) => x.kind === 'slope')
    expect(slopes).toHaveLength(2)
    expect(f.faces.filter((x) => x.kind === 'wall')).toHaveLength(2)
    // 45°: the ridge is half the span above the wall top, and runs the long way
    const ridge = Math.max(...slopes[0].pts.map((q) => q.h))
    expect(ridge).toBeCloseTo(f.base + (5 + 0.248) / 2, 2)
    const top = slopes[0].pts.filter((q) => Math.abs(q.h - ridge) < 1e-6)
    expect(Math.abs(top[0].x - top[1].x)).toBeGreaterThan(8)
    expect(top[0].y).toBeCloseTo(2.5, 5)
    // eaves hang below the wall top, outside the walls
    const eave = Math.min(...slopes[0].pts.map((q) => q.h))
    expect(eave).toBeCloseTo(f.base - 0.3, 5)
    expect(g.id).not.toBe(f.levelId)
  })

  it('turns the ridge when asked', () => {
    const { b } = house()
    b.roof = { kind: 'gable', pitch: 30, overhang: 0, turn: 1 }
    const f = roofForm(b)!
    const s = f.faces.filter((x) => x.kind === 'slope')[0]
    const ridge = Math.max(...s.pts.map((q) => q.h))
    const top = s.pts.filter((q) => Math.abs(q.h - ridge) < 1e-6)
    expect(top[0].x).toBeCloseTo(4, 5)
    expect(Math.abs(top[0].y - top[1].y)).toBeGreaterThan(5)
  })

  it('makes four slopes for a hip and one for a lean-to', () => {
    const { b } = house()
    b.roof = defaultRoof('hip')
    expect(roofForm(b)!.faces.filter((x) => x.kind === 'slope')).toHaveLength(4)
    expect(roofForm(b)!.faces.filter((x) => x.kind === 'wall')).toHaveLength(0)
    b.roof = defaultRoof('mono')
    const f = roofForm(b)!
    expect(f.faces.filter((x) => x.kind === 'slope')).toHaveLength(1)
    expect(f.faces.filter((x) => x.kind === 'wall')).toHaveLength(3)
    expect(f.top).toBeGreaterThan(f.base + 1)
  })

  it('lays a flat roof to the outline, and covers a lower part with nothing over it', () => {
    const { p, b } = house()
    b.roof = defaultRoof('flat')
    const flat = roofForm(b)!
    expect(flat.faces).toHaveLength(0)
    expect(flat.flats).toHaveLength(1)
    expect(regionArea([flat.flats[0].region])).toBeGreaterThan(40)
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(4, 5)), 'bedroom')
    b.roof = defaultRoof('gable')
    const f = roofForm(b)!
    const lower = f.flats.filter((x) => !x.main)
    expect(lower).toHaveLength(1)
    expect(lower[0].h).toBeCloseTo(2.4, 5)
    expect(f.rect.x1).toBeLessThan(4.5)
  })
})
