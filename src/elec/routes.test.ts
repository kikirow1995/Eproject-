import { describe, expect, it } from 'vitest'
import { fromSite, pointInPoly, rectPoly, v } from '../geom/geom'
import { headAt } from '../geom/attic'
import { stairWells } from '../geom/stairs'
import { floorType, joistsCrossed, routeInVoid, voidAbove, voidUnder, wallRoute } from '../geom/voids'
import { addAttic } from '../model/attic'
import { addConservatory, glassRoom, USUAL } from '../model/conservatory'
import { insertCorner } from '../model/legs'
import { addBoard, addLevel, addOpening, addPoint, addRoom, addStair, addWall, connect, newProject } from '../model/ops'
import { ensureGrounds } from '../model/site'
import type { Cable, ID, Opening, Placed, Project, Vec2, Vec3 } from '../model/types'
import { cableLength, drawnAsRun, highOn, pathLength, routeOf } from './routes'

/** Two storeys, 8 × 6 m, with a straight flight of stairs going up in the middle of the ground floor. */
function house() {
  const p = newProject('t')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(8, 6)), 'living', 'Ground')
  const up = addLevel(p, b.id, 'First')!
  addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(8, 6)), 'bedroom', 'First')
  addStair(p, b.id, g.id, { x: 3, y: 3, angle: 0, width: 0.9 })
  const at = (x: number, y: number, h = 0.45, levelId: ID = g.id, angle = 0): Placed => ({ buildingId: b.id, levelId, x, y, h, angle })
  const board = addBoard(p, at(0, 1, 1.6))
  return { p, b, g, up, at, board }
}

const flat = (path: Vec3[]) => path.map((q) => v(q.x, q.z))
/** Whether any part of a path at void height passes over a stairwell. */
function crossesWell(p: Project, path: Vec3[], minY: number): boolean {
  const b = p.buildings[0]
  const wells = stairWells(b, b.levels[0], 0.15)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]
    const c = path[i]
    if (a.y < minY || c.y < minY) continue
    for (let k = 0; k <= 40; k++) {
      const q = fromSite(b, v(a.x + ((c.x - a.x) * k) / 40, a.z + ((c.z - a.z) * k) / 40))
      if (wells.some((w) => pointInPoly(q, w))) return true
    }
  }
  return false
}

describe('where cables are run', () => {
  it('takes a solid ground floor from the ceiling and a timber upper floor from underneath', () => {
    const { p, b, g, up, at, board } = house()
    expect(floorType(b, g)).toBe('solid')
    expect(floorType(b, up)).toBe('timber')
    const c = { ...p.circuits[0] }
    const s1 = addPoint(p, 'socket2', at(2, 0))
    const s2 = addPoint(p, 'socket2', at(6, 0, 0.45, up.id))
    const k1 = connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: s1.id })!
    const k2 = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })!
    void c
    expect(routeOf(p, k1).mode).toBe('ceiling')
    // up to the first floor: in the void between, under its boards
    const r2 = routeOf(p, k2)
    expect(r2.mode).toBe('floor')
    const top = Math.max(...r2.path.map((q) => q.y))
    expect(top).toBeLessThan(up.elevation + 0.46)
    expect(r2.path.some((q) => Math.abs(q.y - (up.elevation - 0.08)) < 1e-6)).toBe(true)
  })

  it('keeps what is up by the ceiling, or over a door, off the floor', () => {
    const { p, b, up, at, board } = house()
    addOpening(p, b.id, up.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.76, height: 2, sill: 0 })
    const on = (kind: string, x: number, h: number) => addPoint(p, kind, at(x, 0.1, h, up.id))
    const [isolator, fan, socket, low, over] = [on('fan-isolator', 1.9, 2.2), on('extractor', 3.4, 2.1), on('socket2', 4.5, 0.45), on('socket2', 6, 0.45), on('fcu', 2.1, 2.15)]
    const run = (x: { id: ID }, y: { id: ID }) => routeOf(p, connect(p, 'x', { t: 'p', id: x.id }, { t: 'p', id: y.id })!)
    // from the isolator over the door to the fan beside it: overhead, not down through the doorway
    const r = run(isolator, fan)
    expect(r.mode).toBe('ceiling')
    expect(Math.min(...r.path.map((q) => q.y))).toBeGreaterThan(up.elevation + 2)
    // from a socket to something over the door as well, and from the board downstairs
    expect(run(socket, over).mode).toBe('ceiling')
    expect(routeOf(p, connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: isolator.id })!).mode).toBe('ceiling')
    // sockets are still wired from under the boards, and so is one thing high up with nothing under it
    expect(run(socket, low).mode).toBe('floor')
    expect(run(socket, fan).mode).toBe('floor')
  })

  it('goes round a stairwell opening rather than across it', () => {
    const { p, b, g, up, at } = house()
    const well = stairWells(b, g, 0)[0]
    const xs = well.map((q) => q.x)
    const ys = well.map((q) => q.y)
    const midY = (Math.min(...ys) + Math.max(...ys)) / 2
    // two sockets upstairs either side of the opening, in line with it
    const s1 = addPoint(p, 'socket2', at(0, midY, 0.45, up.id))
    const s2 = addPoint(p, 'socket2', at(8, midY, 0.45, up.id, Math.PI))
    const k = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })!
    const r = routeOf(p, k)
    expect(r.mode).toBe('floor')
    expect(r.issues).toEqual([])
    expect(crossesWell(p, r.path, up.elevation - 0.2)).toBe(false)
    // and it is longer than the straight line it could not take
    expect(cableLength(p, k)).toBeGreaterThan(8 + (Math.max(...xs) - Math.min(...xs)) * 0)
    const straight = 8 + 2 * (0.45 + 0.08)
    expect(cableLength(p, k)).toBeGreaterThan(straight * 1.1)
  })

  it('finds a square way round an opening in a void', () => {
    const { b, g } = house()
    const s = voidAbove(b, g)
    expect(s.wells).toHaveLength(1)
    const well = s.wells[0]
    const y = well.reduce((m, q) => m + q.y, 0) / well.length
    const r = routeInVoid(s, v(0.2, y), v(7.8, y))
    expect(r.blocked).toBe(false)
    expect(r.pts.length).toBeGreaterThan(2)
    for (let i = 1; i < r.pts.length; i++) {
      const dx = Math.abs(r.pts[i].x - r.pts[i - 1].x)
      const dy = Math.abs(r.pts[i].y - r.pts[i - 1].y)
      expect(Math.min(dx, dy)).toBeLessThan(0.15)
    }
  })

  it('flags a hand-drawn route that crosses the opening, and one under a solid floor', () => {
    const { p, b, g, up, at } = house()
    const well = stairWells(b, g, 0)[0]
    const cx = well.reduce((m, q) => m + q.x, 0) / well.length
    const cy = well.reduce((m, q) => m + q.y, 0) / well.length
    const s1 = addPoint(p, 'socket2', at(0, 0.5, 0.45, up.id))
    const s2 = addPoint(p, 'socket2', at(8, 5.5, 0.45, up.id, Math.PI))
    const k = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })!
    k.manual = true
    k.via = [v(cx, cy)]
    const r = routeOf(p, k)
    expect(r.issues.map((i) => i.code)).toContain('well')
    // the route goes where it was drawn
    expect(flat(r.path).some((q) => Math.abs(q.x - cx) < 0.01 && Math.abs(q.y - cy) < 0.01)).toBe(true)

    const g1 = addPoint(p, 'socket2', at(2, 0))
    const g2 = addPoint(p, 'socket2', at(6, 0))
    const k2 = connect(p, 'x', { t: 'p', id: g1.id }, { t: 'p', id: g2.id })!
    expect(routeOf(p, k2).mode).toBe('ceiling')
    k2.route = 'floor'
    expect(routeOf(p, k2).issues.map((i) => i.code)).toContain('solid')
    g.floor = 'timber'
    expect(routeOf(p, k2).issues).toEqual([])
    expect(voidUnder(b, g).solid).toBe(false)
  })

  it('shows the in and the out at a socket as two runs', () => {
    const { p, at, board } = house()
    const s1 = addPoint(p, 'socket2', at(2, 0, 0.45, undefined, Math.PI / 2))
    const s2 = addPoint(p, 'socket2', at(5, 0, 0.45, undefined, Math.PI / 2))
    const kin = connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: s1.id })!
    const kout = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })!
    // for length the two land in the same place
    const plainIn = routeOf(p, kin).path
    const plainOut = routeOf(p, kout).path
    expect(plainIn[plainIn.length - 2].x).toBeCloseTo(plainOut[1].x)
    // for drawing they are set side by side along the wall
    const a = routeOf(p, kin, undefined, 0.08).path
    const c = routeOf(p, kout, undefined, 0.08).path
    const dropIn = a[a.length - 2]
    const dropOut = c[1]
    expect(dropIn.y).toBeCloseTo(0.45)
    expect(dropOut.y).toBeCloseTo(0.45)
    expect(Math.abs(dropIn.x - dropOut.x)).toBeGreaterThan(0.07)
    // and neither is any longer for it on the schedule
    expect(cableLength(p, kin)).toBeCloseTo(routeOf(p, kin).path.reduce((m, q, i, arr) => (i ? m + Math.hypot(q.x - arr[i - 1].x, q.y - arr[i - 1].y, q.z - arr[i - 1].z) : 0), 0) * 1.1)
  })

  it('counts the joists a run crosses, by which way they are laid', () => {
    const { b, g, up } = house()
    const s = voidAbove(b, g)
    // 8 × 6: joists span the 6 m, so they run up and down the drawing
    expect(joistsCrossed(s, [v(1, 1), v(7, 1)])).toBe(15)
    expect(joistsCrossed(s, [v(1, 1), v(1, 5)])).toBe(0)
    up.joists = 'x'
    expect(joistsCrossed(voidAbove(b, g), [v(1, 1), v(7, 1)])).toBe(0)
    up.rooms[0].joists = 'y'
    expect(joistsCrossed(voidAbove(b, g), [v(1, 1), v(7, 1)])).toBe(15)
  })

  it('follows the walls for a run chased in the wall', () => {
    const { p, g, at } = house()
    const r = wallRoute(g, v(2, 0), v(8, 3))!
    expect(r.map((q) => [Math.round(q.x), Math.round(q.y)])).toEqual([
      [2, 0],
      [8, 0],
      [8, 3],
    ])
    const s1 = addPoint(p, 'socket2', at(2, 0, 0.45, undefined, Math.PI / 2))
    const s2 = addPoint(p, 'fcu', at(8, 3, 1.2, undefined, Math.PI))
    const k = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })!
    k.route = 'wall'
    const path = routeOf(p, k).path
    // level along the wall from the socket, then up to the spur
    expect(path.slice(0, -1).every((q) => Math.abs(q.y - 0.45) < 1e-6)).toBe(true)
    expect(path[path.length - 1].y).toBeCloseTo(1.2)
  })
})

describe('up under the roof', () => {
  /** A house 6 m across and 8 m deep, with its ridge from the front to the back over the middle of it, and a room in the roof with low walls 1.5 m in. */
  function loft(walls: [number, number]) {
    const p = newProject('t')
    const b = p.buildings[0]
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(6, 8)), 'living', 'Ground')
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const attic = addAttic(b)!
    attic.rooms = []
    addRoom(p, b.id, attic.id, rectPoly(v(walls[0], 1), v(walls[1], 7)), 'bedroom', 'Loft room')
    const on = (levelId: ID, x: number, y: number, h: number) => addPoint(p, 'light', { buildingId: b.id, levelId, x, y, h, angle: 0 })
    /** Where a cable from a light on the floor below comes up into the roof to one at a place in it, on plan. */
    const up = (x: number, y: number, from: number) => {
      const lamp = on(attic.id, x, y, headAt(b, attic, v(x, y)))
      const r = routeOf(p, connect(p, 'x', { t: 'p', id: on(b.levels[0].id, from, y, 2.4).id }, { t: 'p', id: lamp.id })!)
      const at = r.path.find((q) => q.y > attic.elevation + 0.1)!
      return [at.x, at.z].map((n) => Math.round(n * 10) / 10)
    }
    return { b, attic, up }
  }

  it('takes what hangs right under the ridge down the slope on the side it comes from, and not along the ridge to the gable', () => {
    const { b, attic, up } = loft([1.5, 4.5])
    // the same height on both sides of it, and lower further out
    expect(headAt(b, attic, v(3, 4))).toBeGreaterThan(headAt(b, attic, v(2.9, 4)) + 0.09)
    expect(headAt(b, attic, v(3, 4))).toBeGreaterThan(headAt(b, attic, v(3.1, 4)) + 0.09)
    expect(up(3, 4, 1)).toEqual([1.5, 4])
    expect(up(3, 4, 5)).toEqual([4.5, 4])
    // halfway between the two it is always the same one
    expect(new Set([-1e-12, 0, 1e-12].map((by) => String(up(3, 4, 3 + by)))).size).toBe(1)
  })

  it('and down the slope that it is on, wherever else it hangs', () => {
    const { up } = loft([1.5, 4.5])
    expect(up(2.4, 4, 5)).toEqual([1.5, 4])
    expect(up(3.6, 5, 1)).toEqual([4.5, 5])
  })
})

describe('how high a run is where it is taken hold of in 3D', () => {
  const run: Vec3[] = [
    { x: 0, y: 0.45, z: 0 },
    { x: 0, y: 2.5, z: 0 },
    { x: 4, y: 2.5, z: 0 },
    { x: 4, y: 2.5, z: 3 },
    { x: 4, y: 1.2, z: 3 },
  ]
  it('is the height it runs at there, and where it drops down a wall the height that it came to it at', () => {
    expect(highOn(run, v(2, 0))).toBeCloseTo(2.5)
    expect(highOn(run, v(2, 0.3))).toBeCloseTo(2.5)
    expect(highOn(run, v(4, 3))).toBeCloseTo(2.5)
    expect(highOn([{ x: 0, y: 0, z: 0 }, { x: 2, y: 1, z: 0 }], v(1, 0))).toBeCloseTo(0.5)
    expect(highOn([], v(1, 0))).toBe(0)
  })
})

describe('cables that go outside', () => {
  it('asks how a run out of doors is installed, and checks the answer', () => {
    const { p, b, g, at, board } = house()
    addRoom(p, b.id, g.id, rectPoly(v(8, 0), v(16, 6)), 'outdoor', 'Garden')
    const lamp = addPoint(p, 'outside-light', at(13, 3, 0.4))
    const k = connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: lamp.id })!
    const circuit = { cable: 'te' } as never
    let r = routeOf(p, k, circuit)
    expect(r.outdoor).toBeGreaterThan(4.5)
    expect(r.outdoor).toBeLessThan(5.5)
    expect(r.issues.map((i) => i.code)).toEqual(expect.arrayContaining(['ask-outside', 'armour']))
    // buried: it goes below ground between the house wall and the light
    expect(Math.min(...r.path.map((q) => q.y))).toBeCloseTo(-0.5)
    expect(r.where).toContain('buried')

    k.outside = 'catenary'
    k.outsideAt = 3
    r = routeOf(p, k, circuit)
    expect(r.issues.map((i) => i.code)).toEqual(expect.arrayContaining(['low', 'sunlight']))
    expect(r.issues.map((i) => i.code)).not.toContain('ask-outside')

    k.outside = 'buried'
    k.outsideAt = undefined
    expect(routeOf(p, k, { cable: 'swa90' } as never).issues).toEqual([])
  })

  it('does not count an item on the outside wall as being out of doors', () => {
    const { p, at, board } = house()
    const ev = addPoint(p, 'ev', at(8, 3, 1.2))
    const k = connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: ev.id })!
    const r = routeOf(p, k)
    expect(r.outdoor).toBe(0)
    expect(r.issues).toEqual([])
  })

  it('runs between two buildings out of one, across, and into the other', () => {
    const { p, at, board } = house()
    const shed = { id: 'shed', name: 'Shed', origin: v(14, 0), rotation: 0, levels: [] as never[] }
    p.buildings.push(shed as never)
    const sl = addLevel(p, 'shed', 'Ground')!
    addRoom(p, 'shed', sl.id, rectPoly(v(0, 0), v(3, 3)), 'store', 'Shed')
    const sub = addBoard(p, { buildingId: 'shed', levelId: sl.id, x: 0, y: 1.5, h: 1.4, angle: 0 })
    void at
    const k = connect(p, 'x', { t: 'b', id: board.id }, { t: 'b', id: sub.id })!
    const r = routeOf(p, k)
    expect(r.outdoor).toBeGreaterThan(5.5)
    expect(r.outdoor).toBeLessThan(6.5)
    expect(r.path[0].y).toBeCloseTo(1.6)
    expect(r.path[r.path.length - 1].y).toBeCloseTo(1.4)
  })
})

describe('a route drawn stretch by stretch', () => {
  it('runs each stretch where it was put, dropping in the wall at the corners between', () => {
    const { p, g, at, board } = house()
    // a socket on the top wall and a switch further along it
    const s1 = addPoint(p, 'socket2', at(2, 0, 0.45, g.id, Math.PI / 2))
    const sw = addPoint(p, 'switch1', at(6, 0, 1.2, g.id, Math.PI / 2))
    void board
    const k = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: sw.id })!
    k.manual = true
    // up into the ceiling at the socket, along to above the switch... then the last half metre in the wall at switch height
    k.via = [v(2, 0.6), v(5.5, 0.6), v(5.5, 0)]
    k.legs = [{ in: 'ceiling', levelId: g.id }, { in: 'ceiling', levelId: g.id }, { in: 'ceiling', levelId: g.id }, { in: 'wall', levelId: g.id, h: 1.2 }]
    const r = routeOf(p, k)
    const ceilingY = g.elevation + g.height + 0.08
    // the ceiling stretches are at void height
    expect(r.path.filter((q) => Math.abs(q.y - ceilingY) < 1e-6).length).toBeGreaterThanOrEqual(4)
    // and the last stretch is level, at switch height, along the wall
    const wallRun = r.where.map((w, i) => ({ w, a: r.path[i], b: r.path[i + 1] })).filter((x) => x.w === 'wall')
    expect(wallRun.length).toBe(1)
    expect(wallRun[0].a.y).toBeCloseTo(1.2, 6)
    expect(wallRun[0].b.y).toBeCloseTo(1.2, 6)
    expect(Math.abs(wallRun[0].a.x - wallRun[0].b.x)).toBeCloseTo(0.5, 2)
    // going from the ceiling to the wall run is a drop at that corner
    const drops = r.where.filter((w) => w === 'drop').length
    expect(drops).toBeGreaterThanOrEqual(2)
    expect(r.issues).toEqual([])
    // longer than the plan distance by the rise at each end
    expect(cableLength(p, k)).toBeGreaterThan(0.6 + 3.5 + 0.6 + 0.5 + (ceilingY - 0.45) + (ceilingY - 1.2) - 0.01)
  })

  it('warns when a run in the wall is not in a zone where a cable is expected, or not along a wall', () => {
    const { p, g, at } = house()
    const s1 = addPoint(p, 'socket2', at(2, 0, 0.45, g.id, Math.PI / 2))
    const s2 = addPoint(p, 'socket2', at(6, 0, 0.45, g.id, Math.PI / 2))
    const k = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })!
    k.manual = true
    k.via = []
    // level with the two sockets: a zone a cable is expected in
    k.legs = [{ in: 'wall', levelId: g.id, h: 0.45 }]
    expect(routeOf(p, k).issues).toEqual([])
    // 0.8 m up is level with neither, and nowhere near the ceiling
    k.legs = [{ in: 'wall', levelId: g.id, h: 0.8 }]
    expect(routeOf(p, k).issues.map((i) => i.code)).toEqual(['height'])
    // just under the ceiling is allowed
    k.legs = [{ in: 'wall', levelId: g.id, h: g.height - 0.1 }]
    expect(routeOf(p, k).issues).toEqual([])
    // out across the middle of the room is not "in the wall"
    k.via = [v(2, 3), v(6, 3)]
    k.legs = [{ in: 'wall', levelId: g.id, h: 0.45 }, { in: 'wall', levelId: g.id, h: 0.45 }, { in: 'wall', levelId: g.id, h: 0.45 }]
    expect(routeOf(p, k).issues.some((i) => i.code === 'zone' && /not drawn along one/.test(i.text))).toBe(true)
  })

  it('takes a stretch through the void of another storey when told to', () => {
    const { p, g, up, at } = house()
    const s1 = addPoint(p, 'socket2', at(1, 0, 0.45, g.id, Math.PI / 2))
    const s2 = addPoint(p, 'socket2', at(7, 0, 0.45, up.id, Math.PI / 2))
    const k = connect(p, 'x', { t: 'p', id: s1.id }, { t: 'p', id: s2.id })!
    k.manual = true
    k.via = [v(1, 0.5), v(7, 0.5)]
    // up from the ground-floor socket, along under the first-floor boards, up again to the socket upstairs
    k.legs = [{ in: 'floor', levelId: up.id }, { in: 'floor', levelId: up.id }, { in: 'floor', levelId: up.id }]
    const r = routeOf(p, k)
    const y = up.elevation - 0.08
    expect(r.path.filter((q) => Math.abs(q.y - y) < 1e-6).length).toBeGreaterThanOrEqual(3)
    expect(r.where).toContain('floor')
    expect(r.issues).toEqual([])
  })
})

/** Lines up or down in a path: where each is on plan, and between what heights. */
const ups = (path: Vec3[]) =>
  path.slice(1).flatMap((q, i) => (Math.hypot(q.x - path[i].x, q.z - path[i].z) < 0.01 && Math.abs(q.y - path[i].y) > 0.05 ? [{ x: q.x, y: q.z, lo: Math.min(q.y, path[i].y), hi: Math.max(q.y, path[i].y) }] : []))
const at2 = (q: { x: number; y: number }) => [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100]
const opening = (kind: 'door' | 'window', x: number, y: number, angle: number, width: number, height = kind === 'door' ? 2 : 1.2, sill = kind === 'door' ? 0 : 0.9) => ({ kind, x, y, angle, width, height, sill }) as Omit<Opening, 'id'>

describe('up and down the walls, clear of doors and windows', () => {
  /** One room of 8 × 6 m on a solid floor, with a window 2 m wide in the middle of the top wall. */
  const room = () => {
    const h = house()
    addOpening(h.p, h.b.id, h.g.id, opening('window', 4, 0, 0, 2))
    const socket = (x: number, y: number, height = 0.45) => addPoint(h.p, 'socket2', h.at(x, y, height, h.g.id, Math.PI / 2))
    const run = (a: { id: ID }, b: { id: ID }, more: Partial<Cable> = {}) => {
      const k = connect(h.p, 'x', { t: h.p.boards.some((x) => x.id === a.id) ? 'b' : 'p', id: a.id }, { t: 'p', id: b.id })!
      Object.assign(k, more)
      return { k, r: routeOf(h.p, k) }
    }
    return { ...h, socket, run }
  }

  it('joins two on the one wall level along it, where one of them is under the window', () => {
    const { socket, run } = room()
    const { r } = run(socket(1, 0), socket(4, 0))
    expect([r.mode, r.where]).toEqual(['wall', ['wall']])
    expect(r.path.every((q) => Math.abs(q.y - 0.45) < 1e-9)).toBe(true)
    // one that is not on that wall has to be come to from overhead, and so has one with a doorway between
    expect(run(socket(1, 0), socket(8, 3)).r.mode).toBe('ceiling')
  })

  it('goes down from a switch to the height of the outlet under the window, and along to it', () => {
    const { p, at, g, run, socket } = room()
    const outlet = addPoint(p, 'cooker-outlet', at(4, 0, 0.45, g.id, Math.PI / 2))
    for (const [from, x] of [[addPoint(p, 'cooker-switch', at(1, 0, 1.1, g.id, Math.PI / 2)), 1], [socket(6, 0, 1.1), 6]] as const) {
      const { r, k } = run(from, outlet)
      const way = [[x, 0, 1.1], [x, 0, 0.45], [4, 0, 0.45]]
      expect(r.path.map((q) => [q.x, q.z, q.y])).toEqual(way)
      expect(r.issues).toEqual([])
      expect(routeOf(p, { ...k, a: k.b, b: k.a }).path.map((q) => [q.x, q.z, q.y])).toEqual(way.reverse())
    }
  })

  it('comes down to a socket under a window in a corner, and along the wall to it from there', () => {
    const { socket, run, board } = room()
    const { r } = run(board, socket(3.5, 0))
    expect(ups(r.path).map(at2)).toEqual([[0, 1], [0.1, 0]])
    expect(r.where).toEqual(['drop', 'ceiling', 'ceiling', 'drop', 'wall'])
    expect(at2({ x: r.path[r.path.length - 2].x, y: r.path[r.path.length - 2].y })).toEqual([0.1, 0.45])
    // with a doorway in the way to either corner it is beside the window
    const h = room()
    addOpening(h.p, h.b.id, h.g.id, opening('door', 1.5, 0, 0, 0.8))
    addOpening(h.p, h.b.id, h.g.id, opening('door', 6.5, 0, 0, 0.8))
    expect(ups(h.run(h.board, h.socket(3.5, 0)).r.path).map(at2)[1]).toEqual([2.85, 0])
  })

  it('leaves what was drawn by hand as it was drawn', () => {
    const { socket, run, board } = room()
    const { r } = run(board, socket(4, 0), { manual: true, via: [v(4, 1)] })
    expect(ups(r.path).map(at2)).toEqual([[0, 1], [4, 0]])
  })

  it('goes out of the building beside a window or a door, on the side it comes from, and past those of the storey over it', () => {
    const h = house()
    ensureGrounds(h.p)
    const lamp = addPoint(h.p, 'spike-light', { buildingId: h.p.buildings[1].id, levelId: h.p.buildings[1].levels[0].id, x: 5, y: -4, h: 0.2, angle: 0 })
    const k = connect(h.p, 'x', { t: 'b', id: h.board.id }, { t: 'p', id: lamp.id })!
    const out = () => ups(routeOf(h.p, k).path).map(at2)[1]
    expect(out()).toEqual([5, -0.15])
    addOpening(h.p, h.b.id, h.g.id, opening('window', 5, 0, 0, 2))
    expect(out()).toEqual([3.85, -0.15])
    // slung over the garden it goes up the wall outside instead, past whatever is upstairs
    Object.assign(k, { outside: 'catenary', outsideAt: 5 })
    expect(out()).toEqual([5, -0.15])
    addOpening(h.p, h.b.id, h.up.id, opening('window', 5, 0, 0, 1.4))
    expect(out()).toEqual([4.15, -0.15])
  })
})

describe('up through a storey', () => {
  /** Two storeys of 9 × 7 m: one room below, and above it a landing between a bathroom and a bedroom. */
  const upstairs = (p: Project, b: ID, l: ID) => {
    addRoom(p, b, l, rectPoly(v(0, 0), v(4, 7)), 'bathroom', 'Bathroom')
    addRoom(p, b, l, rectPoly(v(4, 0), v(6, 7)), 'landing', 'Landing')
    addRoom(p, b, l, rectPoly(v(6, 0), v(9, 7)), 'bedroom', 'Bedroom')
  }
  const two = () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(9, 7)), 'living', 'Ground')
    const up = addLevel(p, b.id, 'First')!
    upstairs(p, b.id, up.id)
    const board = addBoard(p, { buildingId: b.id, levelId: g.id, x: 5, y: 7, h: 1.6, angle: -Math.PI / 2 })
    const light = (x: number, y: number, l = up) => addPoint(p, 'light', { buildingId: b.id, levelId: l.id, x, y, h: 2.4, angle: 0 })
    const run = (x: { id: ID }) => connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: x.id })!
    return { p, b, g, up, board, light, run }
  }
  const walls = (path: Vec3[], over: number) => ups(path).filter((x) => x.lo < over && x.hi > over)

  it('is in a corner of it, not in the middle of a room, and not in the wall of the bathroom', () => {
    const { p, light, run } = two()
    const r = routeOf(p, run(light(7.5, 5)))
    // straight up from the board to the first ceiling, across, and up by the corner of the bedroom
    expect(walls(r.path, 4).map(at2)).toEqual([[5.9, 7]])
    expect(r.where).toContain('ceiling')
    expect(r.issues).toEqual([])
    expect(r.legs?.filter(Boolean)).toEqual(Array(r.legs!.filter(Boolean).length).fill({ in: 'ceiling', levelId: p.buildings[0].levels[0].id }))
  })

  it('goes beside the door that is in that corner', () => {
    const { p, b, up, light, run } = two()
    addOpening(p, b.id, up.id, opening('window', 5, 7, 0, 1.8))
    expect(walls(routeOf(p, run(light(7.5, 5))).path, 4).map(at2)).toEqual([[6, 6.9]])
  })

  it('is straight up the nearest wall in armoured cable, which need not be in a corner', () => {
    const { p, b, up, light, run } = two()
    const k = run(light(7.5, 5))
    const swa = { cable: 'swa90' } as never
    expect(walls(routeOf(p, k, swa).path, 4).map(at2)).toEqual([[5, 7]])
    addOpening(p, b.id, up.id, opening('window', 5, 7, 0, 0.8))
    expect(walls(routeOf(p, k, swa).path, 4).map(at2)).toEqual([[5.55, 7]])
  })

  it('keeps to the one wall through the storeys that are alike', () => {
    const { p, b, light, run } = two()
    const top = addLevel(p, b.id, 'Second')!
    upstairs(p, b.id, top.id)
    const r = routeOf(p, run(light(7.5, 5, top)))
    const [first, second] = [walls(r.path, 4), walls(r.path, top.elevation + 1)]
    expect(first.map(at2)).toEqual([[5.9, 7]])
    expect(second.map(at2)).toEqual([[5.9, 7]])
  })

  it('goes out past an extension that is under it, not down through the roof of that nor back under it', () => {
    const { p, b, g, up } = two()
    ensureGrounds(p)
    addRoom(p, b.id, g.id, rectPoly(v(3, 7), v(6, 10)), 'kitchen', 'Extension')
    const lamp = addPoint(p, 'post-lantern', { buildingId: p.buildings[1].id, levelId: p.buildings[1].levels[0].id, x: 4.4, y: 14, h: 1.2, angle: 0 })
    const socket = addPoint(p, 'socket2', { buildingId: b.id, levelId: up.id, x: 4.4, y: 7, h: 0.45, angle: -Math.PI / 2 })
    const k = connect(p, 'x', { t: 'p', id: socket.id }, { t: 'p', id: lamp.id })!
    const out = () => ups(routeOf(p, k).path).filter((x) => x.lo < 0).map(at2)[0]
    expect(out()).toEqual([-0.15, 7.15])
    // all along that side of the house it can only be down the wall in it, and not a step out into the room
    g.rooms = g.rooms.filter((r) => r.name !== 'Extension')
    addRoom(p, b.id, g.id, rectPoly(v(-6, -6), v(15, 13)), 'kitchen', 'Extension')
    expect(out()).toEqual([4.4, 7.15])
  })

  it('goes across to a storey that is smaller than the one under it before it goes up', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(12, 6)), 'living', 'Ground')
    const up = addLevel(p, b.id, 'First')!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(6, 6)), 'bedroom', 'First')
    const board = addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: 12, y: 3, h: 1.6, angle: Math.PI })
    const light = addPoint(p, 'light', { buildingId: b.id, levelId: up.id, x: 3, y: 3, h: 2.4, angle: 0 })
    const r = routeOf(p, connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: light.id })!)
    expect(walls(r.path, 4).map((q) => q.x)[0]).toBeGreaterThan(5.8)
    expect(walls(r.path, 4).map((q) => q.x)[0]).toBeLessThan(6.01)
  })

  it('is as it was where nothing is drawn to go up', () => {
    const { p, up, light, run } = two()
    up.rooms = []
    const r = routeOf(p, run(light(7.5, 5)))
    expect(walls(r.path, 4).map(at2)).toEqual([[5, 7]])
  })

  it('comes to the same in a building that stands at an angle', () => {
    const { p, b, light, run } = two()
    const k = run(light(7.5, 5))
    const was = cableLength(p, k)
    Object.assign(b, { rotation: 30, origin: v(12, -7) })
    expect(cableLength(p, k)).toBeCloseTo(was, 6)
  })

  it('stays where it is when it is taken up by hand', () => {
    const { p, b, up, light, run } = two()
    addOpening(p, b.id, up.id, opening('window', 5, 7, 0, 1.6))
    addOpening(p, b.id, b.levels[0].id, opening('window', 9, 3, Math.PI / 2, 2))
    const low = addPoint(p, 'socket2', { buildingId: b.id, levelId: b.levels[0].id, x: 9, y: 3, h: 0.45, angle: Math.PI })
    for (const k of [run(light(7.5, 5)), run(low), connect(p, 'x', { t: 'p', id: low.id }, { t: 'p', id: light(2, 2).id })!]) {
      const auto = routeOf(p, k)
      const hand = routeOf(p, { ...k, ...drawnAsRun(p, k) })
      expect(pathLength(hand.path)).toBeCloseTo(pathLength(auto.path), 6)
      expect(ups(hand.path).map(at2)).toEqual(ups(auto.path).map(at2))
      expect(hand.issues).toEqual([])
    }
  })

  it('and so does the rest of it when one stretch is pulled aside on the plan', () => {
    const { p, light, run } = two()
    const k = run(light(7.5, 5))
    const auto = routeOf(p, k)
    const corners = drawnAsRun(p, k).via
    const all = [v(5, 7), ...corners, v(7.5, 5)]
    for (let i = 0; i <= corners.length; i++) {
      const pulled = (by: number) => {
        const hand = { ...k, ...drawnAsRun(p, k) }
        insertCorner(hand, i, v((all[i].x + all[i + 1].x) / 2, (all[i].y + all[i + 1].y) / 2 - by))
        return routeOf(p, hand)
      }
      expect(pathLength(pulled(0).path)).toBeCloseTo(pathLength(auto.path), 6)
      expect(ups(pulled(0.4).path).map(at2)).toEqual(ups(auto.path).map(at2))
      expect(pulled(0.4).path.length).toBe(auto.path.length + 1)
    }
  })
})

describe('glass walls, and what is let into a solid floor', () => {
  /** A house of 8 × 6 m with a conservatory 4 m wide on the far side of it: glass on a low wall 0.6 m high. */
  const glazed = (dwarf: number | undefined = 0.6) => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(8, 6)), 'living', 'Living room')
    const con = addRoom(p, b.id, g.id, rectPoly(v(2, 6), v(6, 9)), 'conservatory', 'Conservatory')!
    con.make = { glass: true, ...(dwarf === undefined ? {} : { dwarf }) }
    const board = addBoard(p, { buildingId: b.id, levelId: g.id, x: 0, y: 1, h: 1.6, angle: 0 })
    const socket = (x: number, y: number) => addPoint(p, 'socket2', { buildingId: b.id, levelId: g.id, x, y, h: 0.45, angle: 0 })
    const run = (a: { id: ID }, c: { id: ID }) => routeOf(p, connect(p, 'x', { t: a === board ? 'b' : 'p', id: a.id }, { t: 'p', id: c.id })!)
    return { p, b, g, board, socket, run }
  }
  const glassy = (q: Vec2) => q.y > 6.05

  it('brings a cable to a socket on the low wall round it, from the wall of the house', () => {
    const { board, socket, run } = glazed()
    const r = run(board, socket(5, 9))
    expect(ups(r.path).filter((x) => glassy({ x: x.x, y: x.y }))).toEqual([])
    // down in the corner that the glass makes with the house, and round two sides of it at the height of the socket
    expect(r.path.filter((q) => Math.abs(q.y - 0.45) < 1e-6).map((q) => [q.x, q.z])).toEqual([[5.9, 6], [6, 6], [6, 9], [5, 9]])
    expect(r.where.slice(-3)).toEqual(['wall', 'wall', 'wall'])
  })

  it('joins two on the low wall by way of it, round the corner', () => {
    const { socket, run } = glazed()
    const r = run(socket(4, 9), socket(6, 7.5))
    expect(r.path.map((q) => [q.x, q.z, q.y])).toEqual([[4, 9, 0.45], [6, 9, 0.45], [6, 7.5, 0.45]])
  })

  it('goes out of the house beside it, not through it, and not back under it', () => {
    const { p, board } = glazed(undefined)
    ensureGrounds(p)
    const lamp = addPoint(p, 'spike-light', { buildingId: p.buildings[1].id, levelId: p.buildings[1].levels[0].id, x: 4, y: 12, h: 0.2, angle: 0 })
    const r = routeOf(p, connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: lamp.id })!)
    expect(ups(r.path).filter((x) => x.lo < 0).map(at2)[0]).toEqual([-0.15, 6.15])
  })

  it('takes a wall that has been drawn at its word', () => {
    const { p, b, g, board, socket, run } = glazed()
    // the far side of it is brick
    addWall(p, b.id, g.id, v(2, 9), v(6, 9))
    expect(ups(run(board, socket(4, 9)).path).map(at2)[1]).toEqual([4, 9])
  })

  /** A light somewhere on a storey, up under the ceiling or under the roof where there is no ceiling. */
  const lit = (p: Project, x: number, y: number) => {
    const b = p.buildings[0]
    return addPoint(p, 'light', { buildingId: b.id, levelId: b.levels[0].id, x, y, h: headAt(b, b.levels[0], v(x, y)), angle: 0 })
  }
  const cable = (p: Project, a: { id: ID }, c: { id: ID }) => connect(p, 'x', { t: 'p', id: a.id }, { t: 'p', id: c.id })!
  /** How far under the roof, or over it, a run is at the worst place along it that is out from the house. */
  const offRoof = (p: Project, path: Vec3[], from: number) => {
    const b = p.buildings[0]
    let worst = 0
    for (let i = 1; i < path.length; i++)
      for (let k = 0; k <= 20; k++) {
        const [q, r] = [path[i - 1], path[i]]
        const [x, y, z] = [q.x + ((r.x - q.x) * k) / 20, q.y + ((r.y - q.y) * k) / 20, q.z + ((r.z - q.z) * k) / 20]
        if (z > from) worst = Math.max(worst, Math.abs(y - headAt(b, b.levels[0], v(x, z))))
      }
    return worst
  }
  for (const style of ['leanto', 'edwardian', 'gable', 'victorian'] as const)
    it(`goes to a light in a conservatory along the frame of its roof from the wall of the house, and not through the air: ${style}`, () => {
      const { p, b, g } = house()
      expect(typeof addConservatory(p, { buildingId: b.id, levelId: g.id, at: v(4, 6.3) }, { ...USUAL, style })).toBe('object')
      const [indoors, one, two] = [lit(p, 1, 5), lit(p, 3.2, 7.4), lit(p, 4.8, 7.4)]
      const k = cable(p, indoors, one)
      const r = routeOf(p, k)
      expect(offRoof(p, r.path, 6.16)).toBeLessThan(0.035)
      // over to the wall inside the ceiling of the house, and not along the face of it; through that, and straight out from there
      expect(r.path.filter((q) => Math.abs(q.z - 6.15) < 0.001).map((q) => Math.round(q.x * 100) / 100)).toEqual([3.2, 3.2])
      expect(r.path.filter((q) => q.z > 5.86).every((q) => Math.abs(q.x - 3.2) < 0.001)).toBe(true)
      expect([r.outdoor, r.issues]).toEqual([0, []])
      // it crosses the joists of the house, and there are none over the glass
      expect(r.joists).toBeLessThanOrEqual(Math.ceil(2.2 / 0.4) + 1)
      // from one to the next it stays up there
      const next = routeOf(p, cable(p, one, two))
      expect(next.path.every((q) => q.z > 6.5)).toBe(true)
      expect(offRoof(p, next.path, 6.16)).toBeLessThan(0.035)
      expect([next.joists, next.outdoor]).toEqual([0, 0])
      // taken up by hand it is where it was, and not under the ground
      for (const c of [k, p.cables[p.cables.length - 1]]) {
        const hand = routeOf(p, { ...c, ...drawnAsRun(p, c) })
        expect([hand.outdoor, hand.issues]).toEqual([0, []])
        expect(Math.abs(pathLength(hand.path) - pathLength(routeOf(p, c).path))).toBeLessThan(0.05)
      }
    })

  it('goes along the frame of a greenhouse that stands by itself, and says nothing of any opening in its ceiling', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    glassRoom(p, b, g, addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(3, 5)), 'conservatory', 'Greenhouse')!)
    const socket = addPoint(p, 'socket2', { buildingId: b.id, levelId: g.id, x: 0, y: 1, h: 0.45, angle: 0 })
    const [one, two] = [lit(p, 1.5, 1.5), lit(p, 1.5, 3.5)]
    for (const [m, n] of [[socket, one], [one, two]]) {
      const r = routeOf(p, cable(p, m, n))
      expect([r.issues, r.joists, r.outdoor]).toEqual([[], 0, 0])
      expect(r.path.length).toBeLessThanOrEqual(5)
    }
    // from the garden it comes up its wall, and along the roof from there
    ensureGrounds(p)
    const lamp = addPoint(p, 'spike-light', { buildingId: p.buildings[1].id, levelId: p.buildings[1].levels[0].id, x: 1.5, y: 12, h: 0.2, angle: 0 })
    const r = routeOf(p, cable(p, lamp, two))
    expect(r.issues.map((i) => i.code)).not.toContain('well')
    expect(offRoof(p, r.path.slice(-3), 0)).toBeLessThan(0.035)
  })

  it('comes to a floor socket along the floor, not down from the ceiling to it, and from one to the next', () => {
    const { p, b, g, at, board } = house()
    const [f1, f2] = [2, 5].map((x) => addPoint(p, 'socket-floor', at(x, 4.5, 0)))
    const r = routeOf(p, connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: f1.id })!)
    // down the wall from what it comes from in that room, and across from there
    expect(ups(r.path).map((q) => [...at2(q), q.lo, q.hi])).toEqual([[0, 1, 0, 1.6]])
    expect(r.path.slice(1).every((q) => q.y === 0)).toBe(true)
    // from the next room it comes over, and down in a corner
    addRoom(p, b.id, g.id, rectPoly(v(-3, 0), v(0, 6)), 'hall', 'Hall')
    const far = addPoint(p, 'socket2', { ...at(-3, 5), angle: 0 })
    expect(ups(routeOf(p, connect(p, 'x', { t: 'p', id: far.id }, { t: 'p', id: f1.id })!).path).map(at2)).toEqual([[-3, 5], [0, 5.9]])
    const next = routeOf(p, connect(p, 'x', { t: 'p', id: f1.id }, { t: 'p', id: f2.id })!)
    expect(next.path.map((q) => [q.x, q.z, q.y])).toEqual([[2, 4.5, 0], [5, 4.5, 0]])
    expect(next.where).toEqual(['direct'])
  })

  it('comes to a socket on a worktop in the middle of the floor the same way', () => {
    const { p, b, g, at, board } = house()
    const island = addPoint(p, 'socket2', at(2, 4.5, 0.7))
    const k = connect(p, 'x', { t: 'b', id: board.id }, { t: 'p', id: island.id })!
    const r = routeOf(p, k)
    expect(ups(r.path).map(at2)).toEqual([[0, 1], [2, 4.5]])
    expect(r.path.slice(-3).map((q) => q.y)).toEqual([0, 0, 0.7])
    expect(drawnAsRun(p, k).legs?.at(-1)).toEqual({ in: 'direct', levelId: g.id, h: 0 })
    // with a doorway there it cannot come down, and is taken round by the corner
    const door = addOpening(p, b.id, g.id, opening('door', 0, 1, Math.PI / 2, 0.8))!
    expect(ups(routeOf(p, { ...k }).path).map(at2)).toEqual([[0, 0.45], [0, 0.1], [2, 4.5]])
    g.openings = g.openings.filter((o) => o !== door)
    // where the floor is of timber it is under that, as anything else is
    b.levels[0].floor = 'timber'
    expect(ups(routeOf(p, { ...k }).path).map(at2)).toEqual([[0, 1], [2, 4.5]])
  })
})
