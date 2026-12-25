import { describe, expect, it } from 'vitest'
import { addBoard, addCircuit, addPoint, newProject } from '../model/ops'
import type { Placed, Point, Project } from '../model/types'
import { boardDemand, calcCircuit, designCurrent } from './calc'
import { cookerAmps, plateAmps, plateLoad, platesOn, setPlate } from './load'

function mk() {
  const p = newProject('t')
  const b = p.buildings[0]
  const at = (x: number, y = 0): Placed => ({ buildingId: b.id, levelId: b.levels[0].id, x, y, h: 1, angle: 0 })
  const cu = addBoard(p, at(0))
  return { p, at, cu }
}
const on = (p: Project, id: string) => p.points.filter((x) => x.circuitId === id)

describe('what the things on a circuit take', () => {
  it('goes by the device until a figure is typed in for what is on it, and passes a 9.5 kW shower on the 40 A it is sold for', () => {
    const { p, at, cu } = mk()
    const c = addCircuit(p, cu.id, 'shower', { ib: undefined, lengthOverride: 10 })
    const shower = addPoint(p, 'shower', at(5), c.id)
    expect(plateLoad(c, on(p, c.id), 230)).toBeUndefined()
    expect(designCurrent(p, c)).toBe(40)
    shower.kw = 9.5
    // it takes 9.5 kW at 240 V, which is what showers are marked for
    expect(designCurrent(p, c)).toBeCloseTo(9500 / 240, 6)
    expect(calcCircuit(p, c).issues.some((i) => i.code === 'design-current')).toBe(false)
    // one that really is too much for it is said to be
    shower.kw = 10.5
    expect(calcCircuit(p, c).issues.some((i) => i.code === 'design-current')).toBe(true)
    // amps off the plate come before kilowatts, and a figure typed in for the circuit before either
    shower.amps = 37
    expect(designCurrent(p, c)).toBe(37)
    c.ib = 30
    expect(designCurrent(p, c)).toBe(30)
  })

  it('goes by the plates as soon as there is one for everything, but leaves a figure somebody typed for the circuit', () => {
    const { p, at, cu } = mk()
    const c = addCircuit(p, cu.id, 'immersion', { lengthOverride: 10 })
    const [a, b] = [addPoint(p, 'immersion', at(5), c.id), addPoint(p, 'immersion', at(6), c.id)]
    expect(c.ib).toBe(13)
    setPlate(p, [a.id], { kw: 3 })
    // half of it is known, which is no better than what it began with
    expect(c.ib).toBe(13)
    setPlate(p, [b.id], { amps: 6 })
    expect([c.ib, designCurrent(p, c)]).toEqual([undefined, 18.5])
    // the box emptied, or the other one filled in: only ever one of the two
    setPlate(p, [a.id, b.id], { amps: 5 })
    expect([a.kw, a.amps, designCurrent(p, c)]).toEqual([undefined, 5, 10])
    setPlate(p, [a.id, b.id], {})
    expect([a.amps, b.amps, designCurrent(p, c)]).toEqual([undefined, undefined, 16])
    c.ib = 11
    setPlate(p, [a.id, b.id], { kw: 3 })
    expect(designCurrent(p, c)).toBe(11)
  })

  it('goes by the rated current of a car charger, whatever its kilowatts are rounded to', () => {
    const one = (kw: number, phases: 1 | 3 = 1) => plateAmps({ kind: 'ev', kw } as Point, phases, 230)
    expect([7, 7.2, 7.4].map((kw) => one(kw))).toEqual([32, 32, 32])
    expect([3.6, 3.7].map((kw) => one(kw))).toEqual([16, 16])
    expect([11, 22].map((kw) => one(kw, 3))).toEqual([16, 32])
  })

  it('allows for a cooker never being all on at once, and five amps for a socket on its switch', () => {
    expect(cookerAmps(8, false)).toBe(8)
    expect(cookerAmps(40, false)).toBeCloseTo(19, 9)
    expect(cookerAmps(40, true)).toBeCloseTo(24, 9)
    const { p, at, cu } = mk()
    const c = addCircuit(p, cu.id, 'cooker', { lengthOverride: 10 })
    addPoint(p, 'cooker-switch', at(4), c.id)
    addPoint(p, 'cooker-outlet', at(5), c.id).kw = 9.6
    expect(designCurrent(p, c)).toBeCloseTo(19, 9)
    c.cookerSocket = true
    expect(designCurrent(p, c)).toBeCloseTo(24, 9)
    expect(calcCircuit(p, c).status).toBe('pass')
  })

  it('asks for the appliance, or for the switch where that is all there is, and for nothing on sockets or lights', () => {
    const { p, at, cu } = mk()
    const im = addCircuit(p, cu.id, 'immersion')
    const sw = addPoint(p, 'dp-switch', at(4), im.id)
    expect(platesOn(im, on(p, im.id)).map((x) => x.id)).toEqual([sw.id])
    const heater = addPoint(p, 'immersion', at(5), im.id)
    expect(platesOn(im, on(p, im.id)).map((x) => x.id)).toEqual([heater.id])
    const ring = addCircuit(p, cu.id, 'ring')
    addPoint(p, 'socket2', at(6), ring.id)
    addPoint(p, 'fcu', at(7), ring.id).kw = 3
    expect(platesOn(ring, on(p, ring.id))).toEqual([])
    expect(designCurrent(p, ring)).toBe(26)
    const lights = addCircuit(p, cu.id, 'lights')
    addPoint(p, 'light', at(8), lights.id)
    expect(platesOn(lights, on(p, lights.id))).toEqual([])
  })

  it('waits until every one of them has a figure', () => {
    const { p, at, cu } = mk()
    const c = addCircuit(p, cu.id, 'heating', { ib: undefined })
    const [a, b] = [addPoint(p, 'heater', at(4), c.id), addPoint(p, 'heater', at(6), c.id)]
    a.kw = 1.2
    expect(designCurrent(p, c)).toBe(16)
    b.kw = 1.2
    expect(designCurrent(p, c)).toBeCloseTo(10, 9)
  })
})

describe('the maximum demand of a board', () => {
  it('counts a ring for the whole of its device: 32 A for the first, and 40 % of the next', () => {
    const { p, cu } = mk()
    const a = addCircuit(p, cu.id, 'ring')
    expect(boardDemand(p, cu.id)).toMatchObject({ connected: 32, diversified: 32 })
    addCircuit(p, cu.id, 'ring')
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(32 + 12.8, 9)
    // the cable of the ring is still worked out for the 26 A that is shared round it
    expect(designCurrent(p, a)).toBe(26)
    // and a figure typed in is the one that counts
    a.ib = 20
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(32 + 8, 9)
  })

  it('takes nothing off the supply for solar panels, but does for a battery that charges', () => {
    const { p, at, cu } = mk()
    const pv = addCircuit(p, cu.id, 'radial20', { ib: 16 })
    addPoint(p, 'inverter', at(3), pv.id)
    expect(boardDemand(p, cu.id)).toMatchObject({ connected: 0, diversified: 0 })
    addPoint(p, 'battery', at(4), pv.id)
    expect(boardDemand(p, cu.id).diversified).toBe(16)
  })

  it('goes by what a solar or battery circuit is called until something is on it', () => {
    const { p, cu } = mk()
    addCircuit(p, cu.id, 'solar')
    expect(boardDemand(p, cu.id).diversified).toBe(0)
    addCircuit(p, cu.id, 'battery')
    expect(boardDemand(p, cu.id).diversified).toBe(16)
  })

  it('gives a share of the sockets only to circuits that are for sockets', () => {
    const { p, at, cu } = mk()
    addCircuit(p, cu.id, 'ring')
    const other = addCircuit(p, cu.id, 'radial20', { ib: 16 })
    // a radial with nothing on it yet is there for sockets
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(32 + 16 * 0.4, 9)
    // a heat pump was put on a radial before there was a circuit of its own for one
    const pump = addPoint(p, 'heat-pump', at(3), other.id)
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(48, 9)
    pump.kind = 'socket2'
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(32 + 16 * 0.4, 9)
    pump.kind = 'fcu'
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(32 + 16 * 0.4, 9)
  })

  it('counts a cooker once with its allowance, and the socket on its switch', () => {
    const { p, at, cu } = mk()
    const c = addCircuit(p, cu.id, 'cooker')
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(10 + 22 * 0.3, 9)
    c.cookerSocket = true
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(15 + 22 * 0.3, 9)
    // with what is on it known, the allowance is not taken a second time off a figure that has it already
    addPoint(p, 'hob', at(4), c.id).kw = 9.6
    expect(boardDemand(p, cu.id)).toMatchObject({ connected: 45 })
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(24, 9)
    c.ib = 24
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(24, 9)
  })
})

describe('how soon a circuit has to disconnect', () => {
  it('is 0.4 s with sockets on it up to 63 A, and otherwise only up to 32 A', () => {
    const { p, at, cu } = mk()
    const c = addCircuit(p, cu.id, 'radial32', { ocpd: { type: 'MCB', curve: 'B', rating: 40, ka: 6 } })
    // nothing on it yet: it is there for sockets
    expect(calcCircuit(p, c).time).toBe(0.4)
    const x = addPoint(p, 'isolator', at(4), c.id)
    expect(calcCircuit(p, c).time).toBe(5)
    x.kind = 'commando'
    expect(calcCircuit(p, c).time).toBe(0.4)
    x.kind = 'hook-up'
    expect(calcCircuit(p, c).time).toBe(0.4)
    x.kind = 'heat-pump'
    c.ocpd.rating = 32
    expect(calcCircuit(p, c).time).toBe(0.4)
  })
})

describe('a circuit that power comes back along', () => {
  const said = (p: Parameters<typeof calcCircuit>[0], c: Parameters<typeof calcCircuit>[1]) => calcCircuit(p, c).issues.filter((i) => i.code === 'both-ways').map((i) => i.level)

  it('has a word about its breaker, whatever sort of circuit it was put in as', () => {
    const { p, at, cu } = mk()
    const pv = addCircuit(p, cu.id, 'solar')
    expect(said(p, pv)).toEqual(['info'])
    expect(said(p, addCircuit(p, cu.id, 'battery'))).toEqual(['info'])
    const old = addCircuit(p, cu.id, 'radial20')
    expect(said(p, old)).toEqual([])
    addPoint(p, 'inverter', at(4), old.id)
    expect(said(p, old)).toEqual(['info'])
    // a fuse does not mind which way the power goes, and an RCD does
    pv.ocpd = { type: 'BS88-3', curve: 'B', rating: 16, ka: 31.5 }
    pv.rcd = false
    expect(said(p, pv)).toEqual([])
    pv.rcd = true
    expect(said(p, pv)).toEqual(['info'])
  })
})
