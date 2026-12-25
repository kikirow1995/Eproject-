import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { addBoard, addCircuit, addLevel, addPoint, addRoom, duplicateCircuit, newProject } from './ops'
import { buildDemo } from './demo'
import { CIRCUIT_TEMPLATES } from './catalog'
import { isBlank, nameByPlace, roomsServed, SORTS, storeyOf, templateOf, wayRef, waysOf, worksWhat } from './ways'

function board(phases: 1 | 3, ways: number) {
  const p = newProject('t')
  const at = { buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x: 0, y: 0, h: 1.6, angle: 0 }
  const b = addBoard(p, at)
  Object.assign(b, { phases, ways })
  const lines = () => waysOf(p, b).map((w) => `${wayRef(b, w)} ${w.c?.name ?? 'spare'}`)
  return { p, b, at, lines }
}

describe('the ways of a board', () => {
  it('lists what is on them and what is left, in order', () => {
    const { p, b, lines } = board(1, 4)
    addCircuit(p, b.id, 'lights', { name: 'Lights', way: 3 })
    addCircuit(p, b.id, 'lights', { name: 'Garage', way: 1 })
    expect(lines()).toEqual(['1 Garage', '2 spare', '3 Lights', '4 spare'])
    // two on one way, and one numbered past the end of the board, are both still listed
    addCircuit(p, b.id, 'lights', { name: 'Loft', way: 1 })
    addCircuit(p, b.id, 'lights', { name: 'Shed', way: 9 })
    expect(lines()).toEqual(['1 Garage', '1 Loft', '2 spare', '3 Lights', '4 spare', '9 Shed'])
  })

  it('shows each phase that is free on a three-phase board, and a way with nothing on it once', () => {
    const { p, b, lines } = board(3, 4)
    addCircuit(p, b.id, 'lights', { name: 'Lights', way: 1, phase: 'L2' })
    addCircuit(p, b.id, 'lights', { name: 'Motor', way: 2, phase: '3P' })
    addCircuit(p, b.id, 'lights', { name: 'Sockets', way: 4, phase: 'L3' })
    addCircuit(p, b.id, 'lights', { name: 'Heater', way: 4, phase: 'L1' })
    expect(lines()).toEqual(['1L1 spare', '1L2 Lights', '1L3 spare', '2 Motor', '3 spare', '4L1 Heater', '4L2 spare', '4L3 Sockets'])
  })

  it('knows a line that only says a way is blank, and the rooms a circuit serves', () => {
    const { p, b, at } = board(1, 4)
    const c = addCircuit(p, b.id, 'lights', { name: 'Spare 6 A' })
    expect(isBlank(p, c)).toBe(true)
    addPoint(p, 'light', at, c.id)
    expect(isBlank(p, c)).toBe(false)
    const house = buildDemo()
    expect(roomsServed(house, house.circuits.find((x) => x.kind === 'cooker')!)).toEqual([expect.stringMatching(/Kitchen/)])
  })
})

describe('the sorts of circuit there are', () => {
  it('are all in the list to choose from, once', () => {
    expect(SORTS.flatMap((x) => x.ids).sort()).toEqual(CIRCUIT_TEMPLATES.map((t) => t.id).sort())
  })

  it('are known again by what the circuit is called, for what goes on it first', () => {
    const { p, b } = board(1, 12)
    const point = (id: string) => templateOf(addCircuit(p, b.id, id))?.point
    expect([point('solar'), point('battery'), point('battery')]).toEqual(['inverter', 'battery', 'battery'])
    expect([point('motor'), point('heat-pump')]).toEqual(['isolator', 'heat-pump'])
    expect([point('lights'), point('garden'), point('ring')]).toEqual(['light', 'spike-light', 'socket2'])
    // given a name of its own, it is the usual one of its kind
    expect(templateOf({ kind: 'solar', name: 'Loft' })?.point).toBe('inverter')
    expect(templateOf({ kind: 'other', name: 'Loft' })).toBeUndefined()
  })
})

describe('what a circuit is called', () => {
  it('is not what another is called already, made by hand, copied, or both', () => {
    const { p, b } = board(1, 12)
    const made = ['ring', 'ring', 'radial20', 'lights', 'garden', 'garden-power', 'submain', 'heating'].map((t) => addCircuit(p, b.id, t).name)
    expect(made).toEqual(['Sockets', 'Sockets 2', 'Sockets 3', 'Lighting', 'Garden lighting', 'Garden power', 'Sub-main', 'Heating'])
    // a copy is the next of the same, and one named by its number the number after
    expect(duplicateCircuit(p, p.circuits[1].id)!.name).toBe('Sockets 4')
    p.circuits[3].name = 'Flat 12 lights'
    expect(duplicateCircuit(p, p.circuits[3].id)!.name).toBe('Flat 12 lights 2')
  })

  it('can be the rooms it serves, or the storeys where there are too many of them', () => {
    const p = newProject('t')
    const bd = p.buildings[0]
    const g = bd.levels[0]
    const up = addLevel(p, bd.id, 'above')!
    addRoom(p, bd.id, g.id, rectPoly(v(0, 0), v(4, 4)), 'kitchen', 'Kitchen / diner')
    addRoom(p, bd.id, g.id, rectPoly(v(4, 0), v(6, 4)), 'wc', 'WC')
    addRoom(p, bd.id, g.id, rectPoly(v(6, 0), v(8, 4)), 'hall', 'Hall')
    addRoom(p, bd.id, g.id, rectPoly(v(8, 0), v(10, 4)), 'utility', 'Utility')
    addRoom(p, bd.id, up.id, rectPoly(v(0, 0), v(4, 4)), 'bedroom', 'Bed 1')
    const at = (x: number, levelId = g.id) => ({ buildingId: bd.id, levelId, x, y: 2, h: 0.45, angle: 0 })
    const b = addBoard(p, at(7))
    const c = addCircuit(p, b.id, 'ring')
    expect(nameByPlace(p, c)).toBeUndefined()
    addPoint(p, 'socket2', at(2), c.id)
    addPoint(p, 'socket2', at(3), c.id)
    addPoint(p, 'socket2', at(5), c.id)
    expect(nameByPlace(p, c)).toBe('Sockets, kitchen / diner and WC')
    c.name = 'Sockets, ground floor'
    expect(nameByPlace(p, c)).toBe('Sockets, kitchen / diner and WC')
    c.name = 'Sockets, kitchen / diner and WC'
    expect(nameByPlace(p, c)).toBeUndefined()
    addPoint(p, 'socket2', at(6.5), c.id)
    addPoint(p, 'socket2', at(9), c.id)
    expect(nameByPlace(p, c)).toBe(`Sockets, ${g.name.toLowerCase()}`)
    // the same words with something else between them are the same name
    c.name = `Sockets — ${g.name}`
    expect(nameByPlace(p, c)).toBeUndefined()
    // where most of it is, for showing it
    addPoint(p, 'socket2', at(2, up.id), c.id)
    expect(storeyOf(p, c.id, g.id)).toEqual({ buildingId: bd.id, levelId: g.id })
    expect(storeyOf(p, c.id, up.id)).toEqual({ buildingId: bd.id, levelId: up.id })
    expect(storeyOf(p, c.id, 'elsewhere')).toEqual({ buildingId: bd.id, levelId: g.id })
  })

  it('says what goes off with a circuit, room by room', () => {
    const p = newProject('Two rooms and a garden')
    const bd = p.buildings[0]
    const g = bd.levels[0]
    g.rooms.push({ id: 'k', name: 'Kitchen', type: 'kitchen', poly: rectPoly({ x: 0, y: 0 }, { x: 4, y: 4 }) }, { id: 'h', name: 'Hall', type: 'hall', poly: rectPoly({ x: 4, y: 0 }, { x: 8, y: 4 }) })
    const at = (x: number) => ({ buildingId: bd.id, levelId: g.id, x, y: 2, h: 0.45, angle: 0 })
    const c = addCircuit(p, addBoard(p, at(7)).id, 'ring')
    expect(worksWhat(p, c)).toEqual([])
    addPoint(p, 'socket2', at(5), c.id)
    addPoint(p, 'socket2', at(2), c.id)
    addPoint(p, 'socket2', at(3), c.id)
    addPoint(p, 'fcu', at(3.5), c.id)!.label = 'Fridge'
    addPoint(p, 'socket2', at(20), c.id)
    expect(worksWhat(p, c)).toEqual([
      { room: 'Kitchen', what: ['2 × Double socket', 'Fridge'] },
      { room: 'Hall', what: ['Double socket'] },
      { room: 'Outside', what: ['Double socket'] },
    ])
    // where it is by name leaves out what is in no room
    expect(roomsServed(p, c)).toEqual(['Kitchen', 'Hall'])
  })
})
