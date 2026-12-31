import { describe, expect, it } from 'vitest'
import { calcAll } from '../elec/calc'
import { rectPoly, v } from '../geom/geom'
import { addGrid, assignCircuit, boardFor, familyOf, loosePoints, placeAuto, planFor, wireLoose } from './auto'
import { POINT_KINDS } from './catalog'
import { addBoard, addBuilding, addCircuit, addLevel, addPoint, addRoom, chainTail, closeRing, connect, isRingClosed, joinRingGap, keepCable, newProject, removePoint, ringGap, ringTail, setCircuitKind } from './ops'
import { placedIn3D, swapKind } from './place'
import { ensureGrounds } from './site'
import type { ID, Placed, Project } from './types'

/** A 6 × 4 m room on the ground floor, with or without a consumer unit on its left wall. */
function house(board = true) {
  const p = newProject('t')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(6, 4)), 'living', 'Lounge')
  if (board) addBoard(p, { buildingId: b.id, levelId: g.id, x: 0, y: 1, h: 1.6, angle: 0 })
  const at = (x: number, y: number, h = 0.45, levelId: ID = g.id): Placed => ({ buildingId: b.id, levelId, x, y, h, angle: 0 })
  return { p, b, g, at }
}

const onCircuit = (p: Project, id?: ID) => p.points.filter((o) => o.circuitId === id)
const cablesOf = (p: Project, id?: ID) => p.cables.filter((c) => c.circuitId === id)
const boardLegs = (p: Project, id?: ID) => cablesOf(p, id).filter((c) => c.a.t === 'b' || c.b.t === 'b').length

describe('which circuit an item goes on', () => {
  it('knows a circuit for every mains item, and none for data and TV', () => {
    const none = POINT_KINDS.filter((k) => !familyOf(k.id)).map((k) => k.id)
    const elv = ['alarm-pir', 'bell-box', 'cctv', 'data', 'door-contact', 'doorbell', 'hdmi', 'keypad', 'phone', 'satellite', 'speaker', 'tv', 'wap']
    // the earthing is not wired from a way either
    expect(none.sort()).toEqual([...elv, 'bond', 'earth-bar', 'earth-rod'].sort())
  })

  it('leaves an item unwired while there is no board, and says why', () => {
    const { p, at } = house(false)
    const r = placeAuto(p, 'socket2', at(2, 0))
    expect(r.plan.none).toBe('no-board')
    expect(p.points).toHaveLength(1)
    expect(p.points[0].circuitId).toBeUndefined()
    expect(p.circuits).toHaveLength(0)
  })

  it('does not put a data point on any circuit', () => {
    const { p, at } = house()
    expect(placeAuto(p, 'data', at(2, 0)).plan.none).toBe('elv')
    expect(p.circuits).toHaveLength(0)
    expect(loosePoints(p)).toHaveLength(0)
  })

  it('starts a ring for the first socket and reuses it for the rest', () => {
    const { p, at } = house()
    const a = placeAuto(p, 'socket2', at(2, 0))
    expect(a.created).toBe(true)
    expect(a.circuitName).toBe('Sockets')
    const b = placeAuto(p, 'socket1', at(6, 2))
    expect(b.created).toBe(false)
    expect(b.circuitId).toBe(a.circuitId)
    expect(p.circuits).toHaveLength(1)
    expect(p.circuits[0].kind).toBe('ring')
  })

  it('says beforehand what will happen, without changing anything', () => {
    const { p, b, g, at } = house()
    const before = planFor(p, 'socket2', { buildingId: b.id, levelId: g.id })
    expect(before.create?.name).toBe('Sockets')
    expect(p.circuits).toHaveLength(0)
    const made = placeAuto(p, 'socket2', at(2, 0))
    expect(planFor(p, 'socket2', { buildingId: b.id, levelId: g.id }).circuitId).toBe(made.circuitId)
  })

  it('gives each storey its own sockets and lighting, named after the storey', () => {
    const { p, b, at } = house()
    const up = addLevel(p, b.id, 'First floor')!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(6, 4)), 'bedroom', 'Bedroom')
    const down = placeAuto(p, 'socket2', at(2, 0))
    const upstairs = placeAuto(p, 'socket2', at(2, 0, 0.45, up.id))
    expect(upstairs.circuitId).not.toBe(down.circuitId)
    expect(down.circuitName).toBe('Sockets, ground floor')
    expect(upstairs.circuitName).toBe('Sockets, first floor')
    expect(placeAuto(p, 'light', at(3, 2, 2.4, up.id)).circuitName).toBe('Lighting, first floor')
    // and another socket upstairs joins the upstairs ring
    expect(placeAuto(p, 'socket1', at(5, 4, 0.45, up.id)).circuitId).toBe(upstairs.circuitId)
  })

  it('keeps the smoke alarms of a building on one circuit', () => {
    const { p, b, at } = house()
    const up = addLevel(p, b.id, 'First floor')!
    const a = placeAuto(p, 'smoke', at(3, 2, 2.4))
    const c = placeAuto(p, 'heat', at(3, 2, 2.4, up.id))
    expect(c.circuitId).toBe(a.circuitId)
    expect(a.circuitName).toBe('Smoke alarms')
  })

  it('puts a cooker on a circuit of its own, switch and outlet together', () => {
    const { p, at } = house()
    const sw = placeAuto(p, 'cooker-switch', at(6, 1, 1.2))
    const out = placeAuto(p, 'cooker-outlet', at(6, 1.4, 0.5))
    expect(out.circuitId).toBe(sw.circuitId)
    expect(p.circuits.find((c) => c.id === sw.circuitId)?.kind).toBe('cooker')
    // a second cooker switch is a second cooker
    const sw2 = placeAuto(p, 'cooker-switch', at(3, 4, 1.2))
    expect(sw2.created).toBe(true)
    expect(sw2.circuitName).toBe('Cooker 2')
    expect(placeAuto(p, 'cooker-outlet', at(3.4, 4, 0.5)).circuitId).toBe(sw2.circuitId)
  })

  it('gives each shower and each car charger its own circuit', () => {
    const { p, at } = house()
    const a = placeAuto(p, 'shower', at(1, 4, 1.8))
    const b = placeAuto(p, 'shower', at(5, 4, 1.8))
    expect(a.circuitId).not.toBe(b.circuitId)
    expect(placeAuto(p, 'ev', at(6, 3, 1.2)).circuitName).toBe('EV charger')
  })

  it('uses a circuit that was set up by hand and is still empty', () => {
    const { p, at } = house()
    const mine = addCircuit(p, p.boards[0].id, 'lights', { name: 'Downstairs lights' })
    const r = placeAuto(p, 'downlight', at(3, 2, 2.4))
    expect(r.created).toBe(false)
    expect(r.circuitId).toBe(mine.id)
  })

  it('leaves a radial that feeds something else alone', () => {
    const { p, at } = house()
    const radial = addCircuit(p, p.boards[0].id, 'radial20', { name: 'Compressor' })
    addPoint(p, 'commando', at(6, 3, 1.2), radial.id)
    const r = placeAuto(p, 'socket2', at(2, 0))
    expect(r.circuitId).not.toBe(radial.id)
    expect(r.created).toBe(true)
  })

  it('takes a new circuit from the board in the same building', () => {
    const { p, at } = house()
    const garage = addBuilding(p, 'Garage')
    addRoom(p, garage.id, garage.levels[0].id, rectPoly(v(0, 0), v(3, 5)), 'garage', 'Garage')
    const inGarage = { buildingId: garage.id, levelId: garage.levels[0].id, x: 0, y: 2, h: 0.45, angle: 0 }
    placeAuto(p, 'socket2', at(2, 0))
    // no board out there yet: it comes off the house, and says where it serves
    const far = placeAuto(p, 'socket2', inGarage)
    expect(far.circuitName).toBe('Sockets, garage')
    expect(p.circuits.find((c) => c.id === far.circuitId)?.boardId).toBe(p.boards[0].id)
  })

  it('starts nothing at a meter or an isolator while there is a board', () => {
    const { p, b, g, at } = house(false)
    const up = addLevel(p, b.id, 'above')!
    addBoard(p, at(0, 1), { kind: 'meter', name: 'Meter' })
    // with nothing else to start from, it is that or nothing
    expect(boardFor(p, at(2, 0))?.name).toBe('Meter')
    addBoard(p, at(0, 2), { kind: 'isolator', name: 'Isolator' })
    addBoard(p, at(0, 3), { kind: 'switch-fuse', name: 'Switch-fuse' })
    const cu = addBoard(p, at(0, 1, 1.6, up.id), { name: 'Consumer unit' })
    expect(boardFor(p, at(2, 0))?.id).toBe(cu.id)
    const r = placeAuto(p, 'socket2', at(2, 0))
    expect(p.circuits.find((c) => c.id === r.circuitId)?.boardId).toBe(cu.id)
    // one on the storey itself comes before one upstairs
    const near = addBoard(p, at(5, 0), { kind: 'distribution-board', name: 'Kitchen board' })
    expect(boardFor(p, { buildingId: b.id, levelId: g.id })?.id).toBe(near.id)
  })

  it('does not take an empty circuit set up in another building', () => {
    const { p, at } = house()
    const garage = addBuilding(p, 'Garage')
    addRoom(p, garage.id, garage.levels[0].id, rectPoly(v(0, 0), v(3, 5)), 'garage', 'Garage')
    const there = { buildingId: garage.id, levelId: garage.levels[0].id, x: 0, y: 2, h: 0.45, angle: 0 }
    const db = addBoard(p, there)
    const spare = addCircuit(p, db.id, 'ring', { name: 'Garage sockets' })
    const r = placeAuto(p, 'socket2', at(2, 0))
    expect(r.circuitId).not.toBe(spare.id)
    expect(p.circuits.find((c) => c.id === r.circuitId)?.boardId).toBe(p.boards[0].id)
    expect(placeAuto(p, 'socket2', there).circuitId).toBe(spare.id)
  })
})

describe('what an isolator is for', () => {
  /** The way from the board, as the kinds of thing passed on it. */
  const way = (p: Project, circuitId?: ID) => {
    const c = p.circuits.find((x) => x.id === circuitId)!
    const out: string[] = []
    const seen = new Set([c.boardId])
    for (let at: ID | undefined = c.boardId; at; ) {
      const k = cablesOf(p, circuitId).find((x) => (x.a.id === at && !seen.has(x.b.id)) || (x.b.id === at && !seen.has(x.a.id)))
      at = k && (k.a.id === at ? k.b.id : k.a.id)
      if (!at) break
      seen.add(at)
      out.push(p.points.find((x) => x.id === at)!.kind)
    }
    return out
  }

  /** On the wall along the bottom of the room, looking into it. */
  const low = (at: Placed): Placed => ({ ...at, angle: -Math.PI / 2 })

  it('is whatever it is put up beside that has a circuit to itself, and it goes in the cable to that', () => {
    const { p, at } = house()
    placeAuto(p, 'socket2', at(5.5, 0))
    const far = placeAuto(p, 'immersion', at(0, 3.5, 1))
    const pump = placeAuto(p, 'heat-pump', at(5, 3, 0.3))
    const iso = placeAuto(p, 'isolator', low(at(5, 4, 1.4)))
    expect(iso.created).toBe(false)
    expect(iso.circuitId).toBe(pump.circuitId)
    expect(iso.note).toBe('In the supply to the heat pump')
    expect(way(p, pump.circuitId)).toEqual(['isolator', 'heat-pump'])
    const dp = placeAuto(p, 'dp-switch', low(at(1, 4, 1.2)))
    expect(dp.circuitId).toBe(far.circuitId)
    expect(way(p, far.circuitId)).toEqual(['dp-switch', 'immersion'])
    // the heat pump has one: another is for something that is still to come
    const next = placeAuto(p, 'isolator', low(at(4.5, 4, 1.4)))
    expect([next.created, next.circuitName]).toEqual([true, 'Isolator'])
  })

  it('is not in another room, or more than a 20 A switch can take', () => {
    const { p, b, g, at } = house()
    addRoom(p, b.id, g.id, rectPoly(v(6, 0), v(10, 4)), 'garage')
    placeAuto(p, 'ev', at(6, 1, 1.2))
    const past = placeAuto(p, 'isolator', { ...at(6, 1.5, 1.4), angle: Math.PI })
    expect(past.circuitName).toBe('Isolator')
    expect(placeAuto(p, 'dp-switch', at(6, 2, 1.2)).circuitName).toBe('20 A switch')
    expect(placeAuto(p, 'isolator', at(6, 3, 1.4)).circuitName).toBe('EV charger')
    // a plain 20 A circuit of its own, and not a motor's or an immersion heater's
    expect(p.circuits.filter((c) => c.name === 'Isolator' || c.name === '20 A switch').map((c) => [c.kind, c.ocpd.rating])).toEqual([
      ['radial', 20],
      ['radial', 20],
    ])
  })

  it('can be put up first: the circuit started for it is made into the one that is wanted', () => {
    const { p, at } = house()
    const iso = placeAuto(p, 'isolator', low(at(5, 4, 1.4)))
    const pump = placeAuto(p, 'heat-pump', at(5, 3, 0.3))
    expect(p.circuits).toHaveLength(1)
    expect(pump.circuitId).toBe(iso.circuitId)
    expect(p.circuits[0]).toMatchObject({ name: 'Heat pump', kind: 'motor', cable: 'swa90', ocpd: { curve: 'C', rating: 20 } })
    expect(way(p, pump.circuitId)).toEqual(['isolator', 'heat-pump'])
    // one that has been given a name, or anything else on it, is left alone
    const own = placeAuto(p, 'isolator', low(at(1, 4, 1.4)))
    p.circuits.find((c) => c.id === own.circuitId)!.name = 'Compressor'
    expect(placeAuto(p, 'air-con', low(at(1.5, 4, 2.2))).circuitName).toBe('Air conditioning')
  })

  it('out of doors is what stands a few steps away, on the ground or on the outside of the wall', () => {
    const { p, b, g, at } = house()
    const yard = ensureGrounds(p)
    const pump = placeAuto(p, 'heat-pump', { buildingId: yard.id, levelId: yard.levels[0].id, x: 7, y: 1, h: 0.3, angle: 0 })
    expect(placeAuto(p, 'isolator', { buildingId: b.id, levelId: g.id, x: 6, y: 1.5, h: 1.4, angle: 0 }).circuitId).toBe(pump.circuitId)
    expect(placeAuto(p, 'isolator', at(0, 3.9, 1.4)).circuitId).not.toBe(pump.circuitId)
  })

  it('is told by the switch for a cooker or a shower too, the one in the same room first', () => {
    const { p, b, at } = house()
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(6, 4)), 'bathroom')
    placeAuto(p, 'shower', at(1, 4, 1.8))
    const over = placeAuto(p, 'shower', at(1, 4, 1.8, up.id))
    expect(placeAuto(p, 'pull-cord-45', at(2, 3, 2.4, up.id)).circuitId).toBe(over.circuitId)
    expect(way(p, over.circuitId)).toEqual(['pull-cord-45', 'shower'])
    const hob = placeAuto(p, 'hob', at(6, 1, 0.9))
    placeAuto(p, 'cooker-switch', at(6, 2, 1.2))
    expect(way(p, hob.circuitId)).toEqual(['cooker-switch', 'hob'])
  })

  it('stands either side of a solar inverter', () => {
    const { p, at } = house()
    const c = placeAuto(p, 'inverter', at(0, 3, 1.4)).circuitId
    placeAuto(p, 'pv-isolator', at(0, 2.6, 1.4))
    placeAuto(p, 'pv-isolator', at(0, 3.4, 1.4))
    expect(p.circuits).toHaveLength(1)
    expect(way(p, c)).toEqual(['pv-isolator', 'inverter', 'pv-isolator'])
  })

  it('says beforehand that it depends on where it is put', () => {
    const { p, b, g, at } = house()
    placeAuto(p, 'heat-pump', at(5, 3, 0.3))
    expect(planFor(p, 'isolator', { buildingId: b.id, levelId: g.id })).toMatchObject({ beside: true })
    // unless there is an empty circuit set up for just that
    const motor = addCircuit(p, p.boards[0].id, 'motor')
    expect(planFor(p, 'isolator', { buildingId: b.id, levelId: g.id })).toEqual({ family: familyOf('isolator'), circuitId: motor.id })
  })
})

describe('how an item is wired in', () => {
  it('goes out to the first socket on a ring and back from it, and stays closed', () => {
    const { p, at } = house()
    const id = placeAuto(p, 'socket2', at(2, 0)).circuitId!
    expect(cablesOf(p, id)).toHaveLength(2)
    expect(isRingClosed(p, id)).toBe(true)
    placeAuto(p, 'socket2', at(6, 2))
    expect(cablesOf(p, id)).toHaveLength(3)
    expect(isRingClosed(p, id)).toBe(true)
    placeAuto(p, 'socket2', at(3, 4))
    placeAuto(p, 'socket2', at(0, 3))
    expect(cablesOf(p, id)).toHaveLength(5)
    expect(boardLegs(p, id)).toBe(2)
    // every socket has exactly two legs: it is one loop, with no spurs
    for (const pt of onCircuit(p, id)) expect(cablesOf(p, id).filter((c) => c.a.id === pt.id || c.b.id === pt.id)).toHaveLength(2)
    expect(calcAll(p).get(id)?.ring).toBeDefined()
  })

  it('has the one cable to the only socket on it once a ring is made a radial', () => {
    const { p, at } = house()
    const { circuitId: id, pointId } = placeAuto(p, 'socket2', at(6, 2))
    const round = calcAll(p).get(id!)!.totalLength
    setCircuitKind(p, id!, 'radial')
    expect(cablesOf(p, id).map((k) => [k.a.id, k.b.id])).toEqual([[p.boards[0].id, pointId]])
    expect(calcAll(p).get(id!)!.totalLength).toBeCloseTo(round / 2, 3)
    // but never one that somebody has had a hand in
    setCircuitKind(p, id!, 'ring')
    keepCable(closeRing(p, id!)!)
    setCircuitKind(p, id!, 'radial')
    expect(cablesOf(p, id)).toHaveLength(2)
  })

  it('goes on from the first socket on a ring where the rest are put on it by hand, and is brought back from the last', () => {
    const { p, at } = house()
    const { circuitId, pointId: first } = placeAuto(p, 'socket2', at(2, 0))
    const id = circuitId!
    expect(chainTail(p, id)!.id).toBe(first)
    const [second, third] = [at(6, 2), at(3, 4)].map((q) => addPoint(p, 'socket2', q, id).id)
    expect(cablesOf(p, id).map((k) => [k.a.id, k.b.id])).toEqual([[p.boards[0].id, first], [first, second], [second, third]])
    expect(ringTail(p, id)!.id).toBe(third)
    closeRing(p, id)
    expect(isRingClosed(p, id)).toBe(true)
    expect(cablesOf(p, id)).toHaveLength(4)
  })

  it('keeps both rings whole when sockets are moved from one to a new one', () => {
    const { p, at } = house()
    const spots: [number, number][] = [[2, 0], [6, 2], [3, 4], [0, 3], [4, 0], [5, 4]]
    const ids = spots.map(([x, y]) => placeAuto(p, 'socket2', at(x, y)).pointId)
    const old = p.circuits[0]
    const made = addCircuit(p, old.boardId, 'ring', { name: 'Kitchen sockets' })
    for (const id of ids.slice(0, 3)) assignCircuit(p, id, made.id)
    for (const c of [old, made]) {
      expect(onCircuit(p, c.id)).toHaveLength(3)
      expect(isRingClosed(p, c.id)).toBe(true)
      expect(boardLegs(p, c.id)).toBe(2)
    }
  })

  it('slots a socket into the nearest leg of the ring, whatever order they were placed in', () => {
    const { p, at } = house()
    const id = placeAuto(p, 'socket2', at(1, 0)).circuitId!
    const far = placeAuto(p, 'socket2', at(6, 3)).pointId
    // between the two along the top wall: it should sit between them, not after the far one
    const mid = placeAuto(p, 'socket2', at(4, 0)).pointId
    const first = p.points[0].id
    const linked = (a: ID, b: ID) => cablesOf(p, id).some((c) => (c.a.id === a && c.b.id === b) || (c.a.id === b && c.b.id === a))
    expect(linked(first, mid)).toBe(true)
    expect(linked(mid, far)).toBe(true)
    expect(linked(first, far)).toBe(false)
  })

  it('loops lights on from the nearest one and drops a switch from the light in its room', () => {
    const { p, at } = house()
    const id = placeAuto(p, 'light', at(1.5, 2, 2.4)).circuitId!
    const l1 = p.points[0].id
    const l2 = placeAuto(p, 'light', at(4.5, 2, 2.4)).pointId
    const sw = placeAuto(p, 'switch1', at(6, 3, 1.2)).pointId
    const cs = cablesOf(p, id)
    expect(cs).toHaveLength(3)
    expect(cs.find((c) => c.b.id === l2)?.a.id).toBe(l1)
    const drop = cs.find((c) => c.b.id === sw)!
    expect(drop.role).toBe('switch')
    expect(drop.a.id).toBe(l2)
    // a third light near the first one branches from the first, not from the far end
    const l3 = placeAuto(p, 'light', at(1.5, 3.5, 2.4)).pointId
    expect(cablesOf(p, id).find((c) => c.b.id === l3)?.a.id).toBe(l1)
  })

  it('wires everything that was waiting when the board arrives', () => {
    const { p, b, g, at } = house(false)
    placeAuto(p, 'socket2', at(2, 0))
    placeAuto(p, 'socket2', at(6, 2))
    placeAuto(p, 'socket2', at(3, 4))
    placeAuto(p, 'light', at(3, 2, 2.4))
    placeAuto(p, 'switch1', at(0, 3, 1.2))
    placeAuto(p, 'tv', at(4, 0))
    expect(loosePoints(p)).toHaveLength(5)
    addBoard(p, { buildingId: b.id, levelId: g.id, x: 0, y: 1, h: 1.6, angle: 0 })
    expect(wireLoose(p)).toEqual({ wired: 5, circuits: 2 })
    expect(loosePoints(p)).toHaveLength(0)
    const ring = p.circuits.find((c) => c.kind === 'ring')!
    expect(onCircuit(p, ring.id)).toHaveLength(3)
    expect(isRingClosed(p, ring.id)).toBe(true)
    expect(p.points.find((o) => o.kind === 'tv')?.circuitId).toBeUndefined()
    // nothing fails for want of a connection
    for (const r of calcAll(p).values()) expect(r.issues.filter((i) => /not connected|open/i.test(i.text))).toEqual([])
  })

  it('lays lights out in a grid over a room, all on one circuit', () => {
    const { p, b, g } = house()
    const res = addGrid(p, b.id, g.id, g.rooms[0].poly, 'downlight', 2, 3)
    expect(res.placed).toBe(6)
    expect(res.circuitName).toBe('Lighting')
    const id = p.circuits[0].id
    expect(onCircuit(p, id)).toHaveLength(6)
    expect(cablesOf(p, id)).toHaveLength(6)
    const xs = [...new Set(p.points.map((o) => o.x))].sort((m, n) => m - n)
    const ys = [...new Set(p.points.map((o) => o.y))].sort((m, n) => m - n)
    expect(xs).toEqual([1, 3, 5])
    expect(ys).toEqual([1, 3])
    expect(p.points.every((o) => o.h === g.height)).toBe(true)
  })

  it('leaves out grid spots that fall outside an L-shaped room', () => {
    const { p, b, g } = house()
    const ell = [v(0, 0), v(6, 0), v(6, 2), v(3, 2), v(3, 4), v(0, 4)]
    expect(addGrid(p, b.id, g.id, ell, 'downlight', 2, 2).placed).toBe(3)
  })
})

describe('tapping an item into the 3D view', () => {
  const hit = (surface: 'wall' | 'floor' | 'ceiling', x: number, y: number, up: number) => {
    const { p, b, g } = house()
    return { p, h: { buildingId: b.id, levelId: g.id, x, y, up, surface } }
  }

  it('snaps a socket tapped low on a wall onto the wall at its usual height', () => {
    const { p, h } = hit('wall', 0.05, 2, 0.62)
    const at = placedIn3D(p, 'socket2', h) as Placed
    expect(at.x).toBeCloseTo(0, 2)
    expect(at.y).toBeCloseTo(2, 2)
    expect(at.h).toBe(0.45)
  })

  it('keeps a socket at worktop height when that is where it was tapped', () => {
    const { p, h } = hit('wall', 3, 0.05, 1.13)
    expect((placedIn3D(p, 'socket2', h) as Placed).h).toBeCloseTo(1.15, 5)
  })

  it('puts a light on the ceiling above the spot of floor that was tapped', () => {
    const { p, h } = hit('floor', 3.02, 2.01, 0)
    const at = placedIn3D(p, 'light', h) as Placed
    expect([at.x, at.y]).toEqual([3, 2])
    expect(at.h).toBe(p.buildings[0].levels[0].height)
  })

  it('takes a wall item to the nearest wall when the floor beside it is tapped', () => {
    const { p, h } = hit('floor', 0.6, 2, 0)
    const at = placedIn3D(p, 'switch1', h) as Placed
    expect(at.x).toBeCloseTo(0, 2)
    expect(at.h).toBe(1.2)
  })

  it('says so when the tap cannot be used', () => {
    const wall = hit('wall', 0.05, 2, 2)
    expect(placedIn3D(wall.p, 'downlight', wall.h)).toHaveProperty('error')
    const middle = hit('floor', 3, 2, 0)
    expect(placedIn3D(middle.p, 'socket2', middle.h)).toHaveProperty('error')
  })
})

describe('an item changed for another sort', () => {
  it('goes to the usual height of what it is now, unless its height was chosen', () => {
    const { p, at } = house(false)
    const pt = addPoint(p, 'switch1', at(0, 1, 1.2))
    swapKind(p, pt, 'downlight')
    expect([pt.kind, pt.h]).toEqual(['downlight', p.buildings[0].levels[0].height])
    swapKind(p, pt, 'socket2')
    expect(pt.h).toBeCloseTo(0.45)
    // from one thing on the wall to another
    swapKind(p, pt, 'switch2')
    expect(pt.h).toBeCloseTo(1.2)
    pt.h = 1.05
    swapKind(p, pt, 'socket2')
    expect(pt.h).toBe(1.05)
  })
  it('has the looks that it had out of the library for as long as it is what it was', () => {
    const { p, at } = house(false)
    const pt = addPoint(p, 'light', at(1, 1, 2.4))
    pt.lib = 'pendant'
    swapKind(p, pt, 'light')
    expect(pt.lib).toBe('pendant')
    swapKind(p, pt, 'downlight')
    expect(pt).not.toHaveProperty('lib')
  })
})

describe('a ring that something is taken out of', () => {
  /** Five sockets round the room and back, the third with a spur off it. */
  function ring() {
    const { p, at } = house()
    const c = addCircuit(p, p.boards[0].id, 'ring', { route: 'direct' })
    const s = [[1, 0], [3, 0], [6, 2], [4, 4], [1, 4]].map(([x, y]) => addPoint(p, 'socket2', at(x, y), c.id))
    closeRing(p, c.id)
    const spur = addPoint(p, 'socket2', at(5.5, 3), c.id, { t: 'p', id: s[2].id })
    return { p, at, c, s, spur }
  }
  const joined = (p: Project, a: ID, b: ID) => p.cables.filter((k) => [k.a.id, k.b.id].includes(a) && [k.a.id, k.b.id].includes(b))

  it('stays a ring, with the spur still fed', () => {
    const { p, c, s, spur } = ring()
    p.cables.find((k) => k.b.id === spur.id)!.spec = { type: 'swa90', csa: 4, cpc: 4 } as never
    removePoint(p, s[2].id)
    expect(isRingClosed(p, c.id)).toBe(true)
    expect(joined(p, s[1].id, s[3].id)).toHaveLength(1)
    const r = calcAll(p).get(c.id)!
    expect(r.issues.filter((i) => /no cable back|broken|not closed/.test(i.text))).toEqual([])
    // the spur keeps the cable it was run in
    expect(p.cables.find((k) => k.a.id === spur.id || k.b.id === spur.id)!.spec).toMatchObject({ csa: 4 })
  })

  it('stays one when the socket goes onto another circuit instead', () => {
    const { p, c, s, spur } = ring()
    const other = addCircuit(p, p.boards[0].id, 'radial20')
    assignCircuit(p, s[2].id, other.id)
    expect(isRingClosed(p, c.id)).toBe(true)
    expect(p.cables.some((k) => k.circuitId === c.id && (k.a.id === spur.id || k.b.id === spur.id))).toBe(true)
  })

  it('takes one from another circuit into the leg it lies along, not on the end of a cable of its own', () => {
    const { p, at, c, s } = ring()
    const other = addCircuit(p, p.boards[0].id, 'radial20')
    const pt = addPoint(p, 'socket2', at(2, 0), other.id)
    assignCircuit(p, pt.id, c.id)
    expect([isRingClosed(p, c.id), joined(p, s[0].id, pt.id).length, joined(p, pt.id, s[1].id).length, joined(p, s[0].id, s[1].id).length]).toEqual([true, 1, 1, 0])
    expect(boardLegs(p, c.id)).toBe(2)
  })

  it('keeps how a leg was run when a socket is put into it: its size, its place and its corners', () => {
    const { p, at, c, s } = ring()
    const leg = joined(p, s[0].id, s[1].id)[0]
    Object.assign(leg, { route: 'floor', spec: { type: 'te', csa: 4, cpc: 1.5 }, outside: 'duct', outsideAt: 0.6 })
    const back = joined(p, s[3].id, s[4].id)[0]
    Object.assign(back, { manual: true, via: [v(3.5, 3), v(1.5, 3)], legs: [{ in: 'floor' }, { in: 'ceiling' }, { in: 'wall', h: 1 }] })
    const a = placeAuto(p, 'socket2', at(2, 0)).pointId
    for (const k of [...joined(p, s[0].id, a), ...joined(p, a, s[1].id)]) expect(k).toMatchObject({ route: 'floor', spec: { csa: 4, cpc: 1.5 }, outside: 'duct', outsideAt: 0.6 })
    const b = placeAuto(p, 'socket2', at(2.5, 3.1)).pointId
    const [one, two] = [joined(p, s[3].id, b)[0], joined(p, b, s[4].id)[0]]
    expect([one.via, two.via]).toEqual([[v(3.5, 3)], [v(1.5, 3)]])
    expect([one.legs!.map((x) => x!.in), two.legs!.map((x) => x!.in)]).toEqual([
      ['floor', 'ceiling'],
      ['ceiling', 'wall'],
    ])
    expect([one.manual, two.manual, isRingClosed(p, c.id)]).toEqual([true, true, true])
  })

  it('leaves the last socket with both its legs', () => {
    const { p, at } = house()
    const c = addCircuit(p, p.boards[0].id, 'ring', { route: 'direct' })
    const a = addPoint(p, 'socket2', at(2, 0), c.id)
    const b = addPoint(p, 'socket2', at(4, 0), c.id)
    closeRing(p, c.id)
    removePoint(p, b.id)
    expect(joined(p, a.id, p.boards[0].id)).toHaveLength(2)
    expect(isRingClosed(p, c.id)).toBe(true)
  })

  it('and a radial keeps everything that branched off', () => {
    const { p, at } = house()
    const c = addCircuit(p, p.boards[0].id, 'radial20', { route: 'direct' })
    const mid = addPoint(p, 'socket2', at(2, 0), c.id)
    const ends = [[4, 0], [2, 3], [1, 3]].map(([x, y]) => addPoint(p, 'socket2', at(x, y), c.id, { t: 'p', id: mid.id }))
    removePoint(p, mid.id)
    const r = calcAll(p).get(c.id)!
    expect(r.issues.filter((i) => /no cable back/.test(i.text))).toEqual([])
    // one of them is on the board, and the others on it
    expect(boardLegs(p, c.id)).toBe(1)
    expect(ends.every((x) => p.cables.some((k) => k.a.id === x.id || k.b.id === x.id))).toBe(true)
  })
})

describe('a ring with a gap part-way round', () => {
  function broken() {
    const { p, at } = house()
    const c = addCircuit(p, p.boards[0].id, 'ring', { route: 'direct' })
    const s = [[1, 0], [3, 0], [6, 2], [4, 4]].map(([x, y]) => addPoint(p, 'socket2', at(x, y), c.id))
    closeRing(p, c.id)
    p.cables = p.cables.filter((k) => !(k.a.id === s[1].id && k.b.id === s[2].id))
    return { p, at, c, s }
  }

  it('is not called closed for having two cables at the board', () => {
    const { p, c, s } = broken()
    expect(boardLegs(p, c.id)).toBe(2)
    expect(isRingClosed(p, c.id)).toBe(false)
    expect(calcAll(p).get(c.id)!.issues.some((i) => /broken part-way round/.test(i.text))).toBe(true)
    // a third leg to the board is not what it wants
    expect(ringTail(p, c.id)).toBeUndefined()
    expect(new Set([ringGap(p, c.id)!.a.id, ringGap(p, c.id)!.b.id])).toEqual(new Set([s[1].id, s[2].id]))
    joinRingGap(p, c.id)
    expect(isRingClosed(p, c.id)).toBe(true)
    expect(ringGap(p, c.id)).toBeUndefined()
  })

  it('takes a new socket into the gap', () => {
    const { p, at, c } = broken()
    placeAuto(p, 'socket2', at(5, 0))
    expect(p.points[p.points.length - 1].circuitId).toBe(c.id)
    expect(isRingClosed(p, c.id)).toBe(true)
    expect(boardLegs(p, c.id)).toBe(2)
  })

  it('is not there on a radial, or on a ring with just the one leg', () => {
    const { p, at } = house()
    const c = addCircuit(p, p.boards[0].id, 'ring', { route: 'direct' })
    const a = addPoint(p, 'socket2', at(2, 0), c.id)
    addPoint(p, 'socket2', at(4, 0), c.id)
    expect(ringGap(p, c.id)).toBeUndefined()
    expect(ringTail(p, c.id)?.id).not.toBe(a.id)
    // two legs from the board to two sockets with nothing between them
    connect(p, c.id, { t: 'b', id: p.boards[0].id }, { t: 'p', id: p.points[1].id })
    p.cables = p.cables.filter((k) => k.a.t === 'b' || k.b.t === 'b')
    expect(ringGap(p, c.id)).toBeDefined()
  })
})
