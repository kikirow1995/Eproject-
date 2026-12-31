import { describe, expect, it } from 'vitest'
import { routeOf, tailPath, voidBand } from '../elec/routes'
import { rectPoly, v } from '../geom/geom'
import { headAlong } from '../geom/glass'
import { addConservatory, USUAL } from './conservatory'
import { faceAt, faceBehind, faceFor, faceLooks, faceOf, faceOpenings, faceRuns, frame, fromFace, onFace, roomSides, toFace } from './faces'
import { addBoard, addCircuit, addLevel, addOpening, addPoint, addRoom, connect, newProject } from './ops'
import { addCableCorners, finishCable, joinTail, landTail, leaveCable, resumeTail, tailNear, startCable, undoCableCorner } from './placing'
import { migrate, useStore } from './store'
import type { ID, Placed } from './types'

/** Two rooms side by side on the ground floor (a party wall at x = 4), a storey above, a board and a sockets circuit. */
function house() {
  const p = newProject('t')
  const b = p.buildings[0]
  const g = b.levels[0]
  const left = addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(4, 3)), 'living', 'Left')!
  const right = addRoom(p, b.id, g.id, rectPoly(v(4, 0), v(7, 3)), 'kitchen', 'Right')!
  const up = addLevel(p, b.id, 'First')!
  addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(7, 3)), 'bedroom', 'Up')
  const at = (x: number, y: number, h = 0.45, angle = 0, levelId: ID = g.id): Placed => ({ buildingId: b.id, levelId, x, y, h, angle })
  const board = addBoard(p, at(0, 1.5, 1.6, 0))
  const circuit = addCircuit(p, board.id, 'ring')
  return { p, b, g, up, left, right, at, board, circuit }
}

const DOWN = Math.PI / 2 // plan y runs down the screen: something on a north wall faces this way, into the room

describe('the walls of a room, seen from inside it', () => {
  it('gives a rectangle four walls, each with the room on the onlooker’s side', () => {
    const { left } = house()
    const sides = roomSides(left)
    expect(sides).toHaveLength(4)
    for (const sd of sides) {
      const f = frame(sd)
      // a step out of the wall, towards the onlooker, is a step into the room
      const m = v((sd.a.x + sd.b.x) / 2 + f.n.x * 0.5, (sd.a.y + sd.b.y) / 2 + f.n.y * 0.5)
      expect(m.x).toBeGreaterThan(0)
      expect(m.x).toBeLessThan(4)
      expect(m.y).toBeGreaterThan(0)
      expect(m.y).toBeLessThan(3)
    }
  })

  it('counts a straight run as one wall however many corners lie along it', () => {
    const { p, b, g } = house()
    const r = addRoom(p, b.id, g.id, [v(10, 0), v(12, 0), v(14, 0), v(14, 3), v(10, 3)], 'store', 'Extra corner')!
    expect(roomSides(r)).toHaveLength(4)
    const l = addRoom(p, b.id, g.id, [v(20, 0), v(24, 0), v(24, 2), v(22, 2), v(22, 4), v(20, 4)], 'store', 'L')!
    expect(roomSides(l)).toHaveLength(6)
  })

  it('measures along the wall from its left-hand end and back again', () => {
    const { left } = house()
    const north = roomSides(left).find((sd) => sd.a.y === 0 && sd.b.y === 0)!
    const f = frame(north)
    // looking north, west is on the left
    expect(f.a.x).toBe(0)
    expect(f.b.x).toBe(4)
    expect(faceLooks(f)).toBe('north')
    const q = toFace(f, v(1.5, 0.3))
    expect(q.s).toBeCloseTo(1.5)
    expect(q.off).toBeCloseTo(0.3)
    expect(fromFace(f, 1.5)).toEqual(v(1.5, 0))
  })
})

describe('choosing a wall to look at', () => {
  it('takes the wall nearest the tap, from the side that was tapped', () => {
    const { g, left, right } = house()
    const fromLeft = faceAt(g, v(3.8, 1.5))!
    expect(fromLeft.roomId).toBe(left.id)
    expect(fromLeft.out).toBeFalsy()
    const fromRight = faceAt(g, v(4.2, 1.5))!
    expect(fromRight.roomId).toBe(right.id)
    // the same wall, seen the other way round
    expect(fromLeft.a).toEqual(fromRight.b)
    expect(fromLeft.b).toEqual(fromRight.a)
  })

  it('takes the wall that was tapped in a corner, not the one it meets, when told which way it looks', () => {
    const { g, left } = house()
    // hard up in the corner of the left-hand room, nearer the north wall than the party wall that was tapped
    const party = faceAt(g, v(3.9, 0.06), 1, v(-1, 0))!
    expect(party.roomId).toBe(left.id)
    expect(faceLooks(frame(party))).toBe('east')
    const north = faceAt(g, v(3.96, 0.2), 1, v(0, 1))!
    expect(faceLooks(frame(north))).toBe('north')
    // and from outside
    expect(faceLooks(frame(faceAt(g, v(0.02, -0.06), 1, v(0, -1))!))).toBe('south')
  })

  it('sees an outside wall from outside when tapped from outside', () => {
    const { g, left } = house()
    const w = faceAt(g, v(1.5, -0.3))!
    expect(w.roomId).toBe(left.id)
    expect(w.out).toBe(true)
    // from outside, looking south, east is on the left
    expect(faceLooks(frame(w))).toBe('south')
    expect(faceAt(g, v(1.5, -3))).toBeUndefined()
  })

  it('finds the other side of a wall: next door, outside, and back in', () => {
    const { g, left, right } = house()
    const party = faceAt(g, v(3.8, 1.5))!
    expect(faceBehind(g, party)?.roomId).toBe(right.id)
    const north = faceAt(g, v(1.5, 0.3))!
    const outside = faceBehind(g, north)!
    expect(outside.out).toBe(true)
    expect(outside.roomId).toBe(left.id)
    const back = faceBehind(g, outside)!
    expect(back.out).toBeFalsy()
    expect(back.a).toEqual(north.a)
  })

  it('follows the room if it is reshaped, and gives up the wall if the room goes', () => {
    const { g, left } = house()
    const north = faceAt(g, v(1.5, 0.3))!
    left.poly = rectPoly(v(0, 0), v(5, 3))
    expect(frame(faceOf(g, north)!).L).toBeCloseTo(5)
    g.rooms = g.rooms.filter((r) => r.id !== left.id)
    // the room has gone: the wall is still looked at where it was
    expect(frame(faceOf(g, north)!).L).toBeCloseTo(4)
    expect(faceOf(g, undefined)).toBeUndefined()
  })

  it('knows which side of a wall something is on', () => {
    const { p, g, at } = house()
    const s = addPoint(p, 'socket2', at(1.5, 0, 0.45, DOWN))
    const wall = faceFor(g, s)!
    expect(onFace(frame(wall), s)).toBe('front')
    expect(onFace(frame(faceBehind(g, wall)!), s)).toBe('back')
    // on the party wall, facing into the left-hand room
    const t = addPoint(p, 'switch1', at(4, 1.5, 1.2, Math.PI))
    const fromLeft = faceAt(g, v(3.8, 1.5))!
    const fromRight = faceAt(g, v(4.2, 1.5))!
    expect(onFace(frame(fromLeft), t)).toBe('front')
    expect(onFace(frame(fromRight), t)).toBe('back')
    expect(onFace(frame(wall), t)).toBeNull()
  })

  it('lists the doors and windows in the wall by how far along they are', () => {
    const { p, b, g } = house()
    addOpening(p, b.id, g.id, { kind: 'window', x: 3, y: 0, angle: 0, width: 1.2, height: 1.2, sill: 0.9 })
    addOpening(p, b.id, g.id, { kind: 'door', x: 1, y: 0, angle: 0, width: 0.76, height: 2, sill: 0 })
    addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 1.5, angle: Math.PI / 2, width: 0.76, height: 2, sill: 0 })
    const north = faceAt(g, v(1.5, 0.3))!
    const found = faceOpenings(g, frame(north))
    expect(found.map((x) => x.o.kind)).toEqual(['door', 'window'])
    expect(found[0].s).toBeCloseTo(1)
    expect(found[1].s).toBeCloseTo(3)
  })
})

describe('a cable drawn on a wall', () => {
  it('runs level at the height it was drawn at, and up or down at each corner', () => {
    const { p, b, g, at, circuit } = house()
    const a = addPoint(p, 'socket2', at(0.5, 0, 0.45, DOWN))
    const c = addPoint(p, 'switch1', at(3, 0, 1.2, DOWN))
    const k = connect(p, circuit.id, { t: 'p', id: a.id }, { t: 'p', id: c.id })!
    // along at 450 to under the switch, then up to it
    k.manual = true
    k.via = [v(3, 0)]
    k.legs = [
      { in: 'wall', levelId: g.id, h: 0.45 },
      { in: 'wall', levelId: g.id, h: 0.45 },
    ]
    const r = routeOf(p, k, circuit)
    const wall = faceFor(g, a)!
    const runs = faceRuns(r.path, b, g, frame(wall))
    expect(runs).toHaveLength(1)
    const pts = runs[0].pts
    expect(pts[0].z).toBeCloseTo(0.45)
    expect(pts[pts.length - 1].z).toBeCloseTo(1.2)
    expect(pts[pts.length - 1].s).toBeCloseTo(3, 1)
    // it never leaves the wall
    expect(runs[0].from).toBeUndefined()
    expect(runs[0].to).toBeUndefined()
    expect(Math.max(...pts.map((q) => q.z))).toBeLessThan(1.3)
  })

  it('is marked where it goes up into the ceiling, and that part is in the ceiling’s band', () => {
    const { p, b, g, at, circuit } = house()
    const a = addPoint(p, 'socket2', at(0.5, 0, 0.45, DOWN))
    const far = addPoint(p, 'socket2', at(2, 3, 0.45, -DOWN))
    const k = connect(p, circuit.id, { t: 'p', id: a.id }, { t: 'p', id: far.id })!
    // along the wall, up into the ceiling at 1.5 m, straight across to over the other socket and down to it
    k.manual = true
    k.via = [v(1.5, 0), v(2, 3)]
    k.legs = [{ in: 'wall', levelId: g.id, h: 0.45 }, { in: 'ceiling', levelId: g.id }, { in: 'ceiling', levelId: g.id }]
    const r = routeOf(p, k, circuit)
    const north = faceRuns(r.path, b, g, frame(faceFor(g, a)!))
    expect(north[0].to).toBe('up')
    const south = faceRuns(r.path, b, g, frame(faceFor(g, far)!))
    expect(south[0].from).toBe('up')
    expect(south[0].pts[south[0].pts.length - 1].z).toBeCloseTo(0.45)
    // across the room it is in the space over this storey's ceiling — the same space as under the floor above
    const band = voidBand(b, g, 'ceiling')
    const high = r.path.filter((q) => q.y >= band[0] && q.y <= band[1])
    expect(high.length).toBeGreaterThanOrEqual(2)
    const upBand = voidBand(b, b.levels[1], 'floor')
    expect(high.every((q) => q.y >= upBand[0] && q.y <= upBand[1])).toBe(true)
  })
})

describe('the wall of the house in a conservatory', () => {
  it('shows a cable from where it comes through up to the roof, and not the part that is over the ceiling behind', () => {
    const { p, b, g, at, circuit } = house()
    b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
    const d = Math.max(...g.rooms[0].poly.map((q) => q.y))
    const r = addConservatory(p, { buildingId: b.id, levelId: g.id, at: v(2.2, d + 0.2) }, { ...USUAL, style: 'gable' })
    if (typeof r === 'string') throw new Error(r)
    const mid = v(r.poly.reduce((s, q) => s + q.x, 0) / r.poly.length, r.poly.reduce((s, q) => s + q.y, 0) / r.poly.length)
    const lamp = addPoint(p, 'light', { ...at(0, 0, 2.9), ...mid })
    const sw = addPoint(p, 'switch1', at(0.02, 1, 1.2, 0))
    const k = connect(p, circuit.id, { t: 'p', id: sw.id }, { t: 'p', id: lamp.id })!
    const path = routeOf(p, k, circuit).path
    const sides = roomSides(r)
    const side = sides.findIndex((w) => Math.abs(w.a.y - d) < 0.05 && Math.abs(w.b.y - d) < 0.05)
    const wall = { ...sides[side], roomId: r.id, side }
    const head = headAlong(b, g, wall)!
    const runs = faceRuns(path, b, g, frame(wall), undefined, head)
    expect(runs).toHaveLength(1)
    expect([runs[0].from, runs[0].to]).toEqual(['out', 'up'])
    // straight up the wall from the ceiling of the house, and no higher than the roof goes
    const [low, high] = [runs[0].pts[0], runs[0].pts[runs[0].pts.length - 1]]
    expect(high.s).toBeCloseTo(low.s, 2)
    expect(low.z).toBeGreaterThan(g.height - 0.03)
    expect(high.z).toBeGreaterThan(low.z + 0.2)
    for (const q of runs[0].pts) expect(q.z).toBeLessThan(head(q.s))
  })

  it('shows one that comes down from over the ceiling to a socket at the side, where the roof is lower than that, all the way from the roof', () => {
    for (const style of ['leanto', 'edwardian', 'victorian', 'gable'] as const) {
      const { p, b, g, at, circuit } = house()
      const r = addConservatory(p, { buildingId: b.id, levelId: g.id, at: v(2.2, 3.2) }, { ...USUAL, style })
      if (typeof r === 'string') throw new Error(r)
      const sides = roomSides(r)
      const side = sides.findIndex((w) => Math.abs(w.a.y - 3) < 0.05 && Math.abs(w.b.y - 3) < 0.05)
      const wall = { ...sides[side], roomId: r.id, side }
      const [x0, x1] = [Math.min(wall.a.x, wall.b.x), Math.max(wall.a.x, wall.b.x)]
      const [a, c] = [x0 + 0.4, x1 - 0.3].map((x) => addPoint(p, 'socket2', at(x, 3, 0.45, DOWN)))
      const k = connect(p, circuit.id, { t: 'p', id: a.id }, { t: 'p', id: c.id })!
      const head = headAlong(b, g, wall)!
      const runs = faceRuns(routeOf(p, k, circuit).path, b, g, frame(wall), undefined, head)
      const down = (x: number) => {
        const s = toFace(frame(wall), v(x, 3)).s
        const zs = runs.flatMap((q) => q.pts).filter((q) => Math.abs(q.s - s) < 0.02).map((q) => q.z)
        return [Math.min(...zs), Math.min(g.height, head(s)) - Math.max(...zs)]
      }
      for (const x of [a.x, c.x]) {
        expect(down(x)[0], style).toBeCloseTo(0.45)
        expect(down(x)[1], style).toBeLessThan(0.05)
      }
      for (const q of runs.flatMap((x) => x.pts)) expect(q.z, style).toBeLessThan(head(q.s) + 0.11)
    }
  })
})

describe('runs left part-way', () => {
  const start = () => {
    const h = house()
    const a = addPoint(h.p, 'socket2', h.at(0.5, 0, 0.45, DOWN))
    const far = addPoint(h.p, 'socket2', h.at(2, 3, 0.45, -DOWN))
    a.circuitId = h.circuit.id
    far.circuitId = h.circuit.id
    const st = useStore.getState()
    useStore.setState({ project: h.p, past: [], future: [] })
    st.setUi({ buildingId: h.b.id, levelId: h.g.id, tool: 'connect', cableDraft: undefined, cableRoute: 'wall', cableH: undefined })
    return { ...h, a, far }
  }
  const project = () => useStore.getState().project!
  const ui = () => useStore.getState().ui

  it('leaves a cable as a loose end where it has got to, and picks it up again', () => {
    const { g, a } = start()
    startCable({ t: 'p', id: a.id })
    // along the wall at socket height to 1.5 m, then up into the ceiling
    addCableCorners([v(1.5, 0)], { in: 'wall', levelId: g.id, h: 0.45 })
    useStore.getState().setUi({ cableRoute: 'ceiling', cableH: undefined })
    const id = leaveCable()!
    expect(ui().cableDraft).toBeUndefined()
    const t = project().tails!.find((x) => x.id === id)!
    expect(t.pts).toHaveLength(1)
    expect(t.end?.in).toBe('ceiling')
    // drawn: from the socket, along at 450, and up to the ceiling at the corner
    const path = tailPath(project(), t)
    expect(path[0].y).toBeCloseTo(0.45)
    expect(path[path.length - 1].y).toBeGreaterThan(g.height)
    expect(path[path.length - 1].x).toBeCloseTo(1.5)
    // picked up: the same corners, and the pen where it was
    expect(resumeTail(id)).toBe(true)
    expect(ui().cableDraft?.pts).toHaveLength(1)
    expect(ui().cableDraft?.tailId).toBe(id)
    expect(ui().cableRoute).toBe('ceiling')
    // left again, it is the same loose end, not a second one
    leaveCable()
    expect(project().tails).toHaveLength(1)
  })

  it('leaves nothing behind once a cable has been taken to an item', () => {
    const { a, far } = start()
    startCable({ t: 'p', id: a.id })
    const cableId = finishCable({ t: 'p', id: far.id })
    expect(cableId).toBeTruthy()
    // ready to carry on from there, but there is no end to leave
    expect(ui().cableDraft).toMatchObject({ from: { id: far.id }, pts: [], joined: true })
    expect(leaveCable()).toBeUndefined()
    expect(project().tails ?? []).toHaveLength(0)
    expect(ui().cableDraft).toBeUndefined()
    expect(project().cables.some((k) => k.id === cableId)).toBe(true)
  })

  it('connects a loose end that stops at an item to that item', () => {
    const { a, far } = start()
    startCable({ t: 'p', id: a.id })
    addCableCorners([v(1.2, 1), v(2.1, 2.9)])
    const id = leaveCable()!
    const near = tailNear(project(), id)!
    expect(near.id).toBe(far.id)
    const cableId = landTail(id, near)!
    expect(project().tails).toHaveLength(0)
    const k = project().cables.find((x) => x.id === cableId)!
    // the corner put down beside the item was meant for the item
    expect(k.via).toEqual([v(1.2, 1)])
  })

  it('clears the stubs an earlier version left at items that have their cable', () => {
    const { p, a, far, circuit } = start()
    connect(p, circuit.id, { t: 'p', id: a.id }, { t: 'p', id: far.id })
    p.tails = [
      { id: 'stub', from: { t: 'p', id: far.id }, pts: [], end: null },
      { id: 'real', from: { t: 'p', id: a.id }, pts: [{ at: v(1, 1), leg: null }], end: null },
    ]
    expect(migrate(p).tails!.map((t) => t.id)).toEqual(['real'])
  })

  it('joins two loose ends into one cable, by every corner of both', () => {
    const { g, a, far } = start()
    startCable({ t: 'p', id: a.id })
    addCableCorners([v(1.5, 0)], { in: 'wall', levelId: g.id, h: 0.45 })
    useStore.getState().setUi({ cableRoute: 'ceiling', cableH: undefined })
    const id = leaveCable()!
    // the second run: from the far socket, up at the socket, across the ceiling to a corner
    startCable({ t: 'p', id: far.id })
    useStore.getState().setUi({ cableRoute: 'ceiling', cableH: undefined })
    addCableCorners([v(1.5, 2)])
    const cableId = joinTail(id)!
    expect(cableId).toBeTruthy()
    expect(project().tails).toHaveLength(0)
    expect(ui().cableDraft).toBeUndefined()
    const k = project().cables.find((x) => x.id === cableId)!
    expect(k.manual).toBe(true)
    // from the far socket: its corner, then the first run's corner on the wall, then along the wall to the first socket
    const fwd = k.a.id === far.id
    const via = fwd ? k.via : [...k.via].reverse()
    const legs = (fwd ? k.legs! : [...k.legs!].reverse()).map((l) => l?.in)
    expect(via).toEqual([v(1.5, 2), v(1.5, 0)])
    expect(legs).toEqual(['ceiling', 'ceiling', 'wall'])
    // undo puts the loose end back
    useStore.getState().undo()
    expect(project().tails).toHaveLength(1)
    expect(project().cables.some((x) => x.id === cableId)).toBe(false)
  })

  it('finishes a picked-up loose end at an item, and the loose end is gone', () => {
    const { g, a, far } = start()
    startCable({ t: 'p', id: a.id })
    addCableCorners([v(1.5, 0)], { in: 'wall', levelId: g.id, h: 0.45 })
    useStore.getState().setUi({ cableRoute: 'ceiling', cableH: undefined })
    const id = leaveCable()!
    resumeTail(id)
    const cableId = finishCable({ t: 'p', id: far.id }, false)!
    expect(project().tails).toHaveLength(0)
    const k = project().cables.find((x) => x.id === cableId)!
    expect(k.via).toHaveLength(1)
    expect(k.legs?.map((l) => l?.in)).toEqual(['wall', 'ceiling'])
  })

  it('will not join a run to another from the same item, and forgets a loose end whose item is deleted', () => {
    const { g, a } = start()
    startCable({ t: 'p', id: a.id })
    addCableCorners([v(1.5, 0)], { in: 'wall', levelId: g.id, h: 0.45 })
    const id = leaveCable()!
    startCable({ t: 'p', id: a.id })
    expect(joinTail(id)).toBeUndefined()
    expect(project().tails).toHaveLength(1)
    useStore.getState().mutate((d) => {
      d.points = d.points.filter((x) => x.id !== a.id)
    })
    expect(project().tails ?? []).toHaveLength(0)
  })

  it('takes a corner back, and goes back to the height the stretch before was drawn at', () => {
    const { g, a } = start()
    startCable({ t: 'p', id: a.id })
    addCableCorners([v(1.5, 0)], { in: 'wall', levelId: g.id, h: 0.45 })
    addCableCorners([v(3, 0)], { in: 'wall', levelId: g.id, h: 1.8 })
    useStore.getState().setUi({ cableRoute: 'wall', cableH: 1.8 })
    undoCableCorner()
    expect(ui().cableDraft?.pts).toHaveLength(1)
    expect(ui().cableRoute).toBe('wall')
    expect(ui().cableH).toBeCloseTo(0.45)
  })
})
