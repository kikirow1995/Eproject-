import { describe, expect, it } from 'vitest'
import { bbox, rectPoly, v } from './geom'
import { cutOut, inRegions, levelFootprint, merge, onFloor, regionArea, uncovered } from './regions'
import { stairWells } from './stairs'
import { defaultRoof, roofForm, roofLevel, roofRects, setPartRoof, setRoofEach } from './roof'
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
    expect(f.rect.x1).toBeLessThan(4.5)
    // under a flat main roof the lower part is flat as well
    b.roof = defaultRoof('flat')
    const lower = roofForm(b)!.flats.filter((x) => x.part > 0)
    expect(lower).toHaveLength(1)
    expect(lower[0].h).toBeCloseTo(2.4, 5)
  })
})

describe('roofs over porches, extensions and wings', () => {
  // an 8 m by 6 m house with a 2 m by 1.6 m porch on the front (the high-y side)
  const withPorch = (storeys: 1 | 2) => {
    const p = newProject('t')
    const b = addBuilding(p, 'House')
    const g = b.levels[0]
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(8, 6)), 'living')
    addRoom(p, b.id, g.id, rectPoly(v(3, 6), v(5, 7.6)), 'hall', 'Porch')
    const up = storeys === 2 ? addLevel(p, b.id)! : undefined
    if (up) addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(8, 6)), 'bedroom')
    b.roof = defaultRoof('gable')
    return { p, b, g, up }
  }
  const heights = (pts: { h: number }[]) => [Math.min(...pts.map((q) => q.h)), Math.max(...pts.map((q) => q.h))]

  it('splits an outline into the rectangles a roof goes over', () => {
    const L = roofRects([[v(0, 0), v(8, 0), v(8, 6), v(5, 6), v(5, 7.6), v(3, 7.6), v(3, 6), v(0, 6)]])
    expect(L).toHaveLength(2)
    expect(L[0].rect).toEqual({ x0: 0, y0: 0, x1: 8, y1: 6 })
    expect(L[1].rect).toEqual({ x0: 3, y0: 6, x1: 5, y1: 7.6 })
    // a plain rectangle, a bay too small to bother with, and walls at an angle are each left whole
    expect(roofRects([rectPoly(v(0, 0), v(4, 3))])).toEqual([{ rect: { x0: 0, y0: 0, x1: 4, y1: 3 }, whole: true }])
    expect(roofRects([[v(0, 0), v(8, 0), v(8, 6), v(5, 6), v(5, 6.3), v(4, 6.3), v(4, 6), v(0, 6)]])).toHaveLength(1)
    expect(roofRects([[v(0, 0), v(6, 0), v(8, 3), v(6, 6), v(0, 6)]])).toEqual([{ rect: { x0: 0, y0: 0, x1: 8, y1: 6 }, whole: true }])
  })

  it('gives a porch under a higher wall a lean-to that falls away from the house', () => {
    const { b, g, up } = withPorch(2)
    const f = roofForm(b)!
    expect(f.parts.map((x) => [x.title, x.over, x.name])).toEqual([
      [`${up!.name} roof`, 'the Bedroom', 'Bedroom'],
      ['Ground floor roof', 'the Porch', 'Porch'],
    ])
    const porch = f.parts[1]
    expect(porch).toMatchObject({ levelId: g.id, lower: true, main: false, own: false, leans: true })
    expect(porch.roof.kind).toBe('mono')
    expect(f.flats).toHaveLength(0)
    // the main roof is as it was: two slopes and two gable ends; then the lean-to and its two cheeks
    const slopes = f.faces.filter((x) => x.kind === 'slope')
    expect(slopes).toHaveLength(3)
    expect(f.faces.filter((x) => x.kind === 'wall')).toHaveLength(4)
    const lean = slopes[2]
    const [lo, hi] = heights(lean.pts)
    const H = g.elevation + g.height
    // high against the house, low at the front, and clear of the bedroom window sills
    expect(lean.pts.filter((q) => q.h === hi).every((q) => q.y < 6.2)).toBe(true)
    expect(lean.pts.filter((q) => q.h === lo).every((q) => q.y > 7.6)).toBe(true)
    expect(lo).toBeLessThan(H)
    expect(hi).toBeGreaterThan(H + 0.3)
    expect(hi).toBeLessThanOrEqual(up!.elevation + 0.8 + 1e-6)
    expect(porch.top).toBeLessThan(f.top)
  })

  it('lets the porch have any roof, and goes back to the worked-out one', () => {
    const { b, g } = withPorch(2)
    const porch = () => roofForm(b)!.parts[1]
    setPartRoof(b, porch(), { kind: 'gable', pitch: 30, overhang: 0.15 })
    expect(b.roofParts).toHaveLength(1)
    let f = roofForm(b)!
    expect(f.parts[1]).toMatchObject({ own: true })
    expect(f.parts[1].roof.kind).toBe('gable')
    // a gable porch: two slopes, the ridge running out from the house, and one gable wall at the front
    const mine = f.faces.slice(4)
    expect(mine.filter((x) => x.kind === 'slope')).toHaveLength(2)
    const walls = mine.filter((x) => x.kind === 'wall')
    expect(walls).toHaveLength(1)
    expect(walls[0].pts.every((q) => q.y > 7.6)).toBe(true)
    const ridge = heights(mine[0].pts)[1]
    const top = mine[0].pts.filter((q) => q.h === ridge)
    expect(top[0].x).toBeCloseTo(4, 5)
    expect(Math.abs(top[0].y - top[1].y)).toBeGreaterThan(1.5)
    // changing it again replaces the choice rather than adding another
    setPartRoof(b, porch(), { kind: 'flat', pitch: 15, overhang: 0.1 })
    expect(b.roofParts).toHaveLength(1)
    f = roofForm(b)!
    expect(f.flats).toHaveLength(1)
    expect(f.flats[0]).toMatchObject({ part: 1, h: g.elevation + g.height })
    // the flat roof stops at the house wall and oversails the other three sides
    const fb = bbox(f.flats[0].region[0])
    expect(fb.minY).toBeGreaterThan(5.9)
    expect(fb.maxY).toBeGreaterThan(7.7)
    setPartRoof(b, porch(), { kind: 'hip', pitch: 30, overhang: 0.15 })
    expect(roofForm(b)!.faces.slice(4).filter((x) => x.kind === 'slope')).toHaveLength(3)
    setPartRoof(b, porch(), null)
    expect(b.roofParts).toBeUndefined()
    expect(porch().roof.kind).toBe('mono')
  })

  it('roofs a porch on a bungalow by itself where it is asked to, and keeps the main roof to the main walls', () => {
    const { b, g } = withPorch(1)
    expect(roofForm(b)!.parts.map((x) => x.title)).toEqual(['Ground floor roof'])
    setRoofEach(b, g.id, true)
    b.roof = defaultRoof('gable')
    const f = roofForm({ ...b })!
    expect(f.parts.map((x) => [x.title, x.over])).toEqual([
      ['Ground floor roof 1 of 2', 'the Living room'],
      ['Ground floor roof 2 of 2', 'the Porch'],
    ])
    expect(f.parts[1]).toMatchObject({ lower: false, leans: true })
    expect(f.parts[1].roof.kind).toBe('gable')
    // the main roof no longer reaches out over the porch
    expect(f.rect.y1).toBeLessThan(6.2)
    const H = g.elevation + g.height
    const slopes = f.faces.filter((x) => x.kind === 'slope')
    // nothing of any roof hangs below the wall top where the porch joins the house: it would show in the porch
    for (const s of slopes) for (const q of s.pts) if (q.h < H - 1e-6) expect(q.x < 3 - 0.05 || q.x > 5 + 0.05 || q.y > 7.6 || q.y < 0).toBe(true)
    // the porch ridge runs back into the main slope, and stops where it meets it
    const porchSlopes = slopes.filter((s) => s.pts.every((q) => q.x > 2.5 && q.x < 5.5 && q.y > 4))
    expect(porchSlopes.length).toBeGreaterThanOrEqual(2)
    const ridge = Math.max(...porchSlopes.flatMap((s) => s.pts.map((q) => q.h)))
    const back = Math.min(...porchSlopes.flatMap((s) => s.pts.filter((q) => q.h === ridge).map((q) => q.y)))
    expect(back).toBeLessThan(6)
    const mainT = Math.tan((35 * Math.PI) / 180)
    const mainThere = H + (f.rect.y1 - back) * mainT
    expect(mainThere).toBeGreaterThanOrEqual(ridge)
    expect(mainThere - ridge).toBeLessThan(0.15)
    // with a hipped main roof the porch is hipped too
    b.roof = defaultRoof('hip')
    expect(roofForm({ ...b })!.parts[1].roof.kind).toBe('hip')
  })

  it('leaves a plain building exactly as it was, and forgets choices for storeys that have gone', () => {
    const { b } = house()
    b.roof = defaultRoof('gable')
    expect(roofForm(b)!.parts).toHaveLength(1)
    b.roofParts = [{ levelId: 'gone', at: v(1, 1), roof: defaultRoof('flat') }]
    expect(roofForm(b)!.parts[0].roof.kind).toBe('gable')
    setPartRoof(b, { levelId: b.levels[0].id, rect: { x0: 50, y0: 50, x1: 51, y1: 51 }, area: [rectPoly(v(50, 50), v(51, 51))], at: v(50.5, 50.5), all: true, several: false }, null)
    expect(b.roofParts).toBeUndefined()
  })
})
