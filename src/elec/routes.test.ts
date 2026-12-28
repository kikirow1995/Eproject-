import { describe, expect, it } from 'vitest'
import { fromSite, pointInPoly, rectPoly, v } from '../geom/geom'
import { stairWells } from '../geom/stairs'
import { floorType, joistsCrossed, routeInVoid, voidAbove, voidUnder, wallRoute } from '../geom/voids'
import { addBoard, addLevel, addOpening, addPoint, addRoom, addStair, connect, newProject } from '../model/ops'
import type { ID, Placed, Project, Vec3 } from '../model/types'
import { cableLength, highOn, routeOf } from './routes'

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
    expect(routeOf(p, k).issues.map((i) => i.code)).toEqual(['zone'])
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
