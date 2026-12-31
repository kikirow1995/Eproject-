import { freeze } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../geom/geom'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { addBoard, addBuilding, addCircuit, addPoint, addRoom, closeRing, connect, newProject } from '../model/ops'
import type { Circuit, NodeRef, Point, Project } from '../model/types'
import { adiabaticCsa, factorCa, factorCg, factorCi, maxZs, mvPerAm, tabulatedIt } from './bs7671'
import { calcAll, calcCircuit, calledOf, locateFault, pointExpectations, pointToPoint } from './calc'
import { buildGraph, effectiveLength, ringInfo } from './network'

describe('BS 7671 data', () => {
  it('gives tabulated capacities', () => {
    expect(tabulatedIt('te', 'C', 2.5, 1)).toBe(27)
    expect(tabulatedIt('te', '103', 2.5, 1)).toBe(13.5)
    expect(tabulatedIt('te', '100', 1.5, 1)).toBe(16)
    expect(tabulatedIt('singles70', 'B', 2.5, 1)).toBe(24)
    expect(tabulatedIt('swa90', 'C', 16, 3)).toBe(94)
    expect(tabulatedIt('swa90', 'D1', 10, 1)).toBe(71)
    expect(tabulatedIt('te', 'E', 2.5, 1)).toBeUndefined()
  })
  it('gives maximum Zs for circuit-breakers from 0.95·U0/Ia', () => {
    expect(maxZs({ type: 'MCB', curve: 'B', rating: 32, ka: 6 }, 0.4)).toBe(1.37)
    expect(maxZs({ type: 'MCB', curve: 'B', rating: 6, ka: 6 }, 0.4)).toBe(7.28)
    expect(maxZs({ type: 'RCBO', curve: 'C', rating: 32, ka: 6 }, 0.4)).toBe(0.68)
    expect(maxZs({ type: 'MCB', curve: 'D', rating: 20, ka: 6 }, 0.4)).toBe(0.55)
    expect(maxZs({ type: 'BS88-2', curve: 'B', rating: 32, ka: 80 }, 5)).toBe(1.7)
    expect(maxZs({ type: 'BS3036', curve: 'B', rating: 30, ka: 2 }, 0.4)).toBe(1.04)
    expect(maxZs({ type: 'MCCB', curve: 'B', rating: 100, ka: 25 }, 5)).toBeUndefined()
  })
  it('gives rating factors', () => {
    expect(factorCa(70, 30)).toBe(1)
    expect(factorCa(70, 40)).toBe(0.87)
    expect(factorCa(90, 40)).toBe(0.91)
    expect(factorCg('B', 3)).toBe(0.7)
    expect(factorCg('C', 3)).toBe(0.79)
    expect(factorCi(100)).toBe(0.78)
    expect(factorCi(0)).toBe(1)
  })
  it('gives voltage drop and adiabatic values', () => {
    expect(mvPerAm('te', 2.5, 1)).toBe(18)
    expect(mvPerAm('swa90', 16, 3)).toBe(2.5)
    expect(adiabaticCsa(1000, 0.1, 115)).toBeCloseTo(2.75, 2)
  })
})

describe('network', () => {
  it('finds the ring and its quarter-length midpoint', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const l = b.levels[0]
    const at = (x: number, y: number) => ({ buildingId: b.id, levelId: l.id, x, y, h: 2.48, angle: 0 })
    p.slackPct = 0
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'ring', { route: 'direct' })
    addPoint(p, 'socket2', at(10, 0), c.id)
    const mid = addPoint(p, 'socket2', at(10, 10), c.id)
    addPoint(p, 'socket2', at(0, 10), c.id)
    closeRing(p, c.id)
    const g = buildGraph(p, c.id)
    const ring = ringInfo(g)!
    expect(ring.loop).toBeCloseTo(40, 6)
    expect(effectiveLength(g, g.board, g.index.get(`p:${mid.id}`)!)).toBeCloseTo(10, 6)
    const res = calcCircuit(p, c)
    expect(res.designLength).toBeCloseTo(10, 6)
    // (r1 + r2)/4 for 40 m of 2.5/1.5: 40 × (7.41 + 12.1) / 1000 / 4
    expect(res.r1r2).toBeCloseTo((40 * 19.51) / 1000 / 4, 6)
    expect(res.ring!.crossLE).toBeCloseTo(res.r1r2, 6)
    const exp = pointExpectations(p, res)
    expect(exp.get(`p:${mid.id}`)!.ringLN).toBeCloseTo((40 * 7.41 * 2) / 1000 / 4, 6)
  })

  it('computes radial point-to-point values and locates a fault', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const l = b.levels[0]
    const at = (x: number, y: number) => ({ buildingId: b.id, levelId: l.id, x, y, h: 2.48, angle: 0 })
    p.slackPct = 0
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'radial20', { route: 'direct' })
    const a = addPoint(p, 'socket2', at(5, 0), c.id)
    const m = addPoint(p, 'socket2', at(10, 0), c.id)
    const z = addPoint(p, 'socket2', at(20, 0), c.id)
    const res = calcCircuit(p, c)
    expect(res.designLength).toBeCloseTo(20, 6)
    const pp = pointToPoint(res, { t: 'p', id: a.id }, { t: 'p', id: z.id })
    expect(pp.routeLength).toBeCloseTo(15, 6)
    expect(pp.line).toBeCloseTo((15 * 7.41) / 1000, 6)
    expect(pp.cpc).toBeCloseTo((15 * 12.1) / 1000, 6)
    // Voltage drop: 18 mV/A/m × 20 A × 20 m = 7.2 V = 3.13 %
    expect(res.vd).toBeCloseTo(7.2, 6)
    expect(res.vdPct).toBeCloseTo(3.13, 2)
    const exp = pointExpectations(p, res)
    a.test.r1r2 = exp.get(`p:${a.id}`)!.r1r2
    m.test.r1r2 = exp.get(`p:${m.id}`)!.r1r2
    z.test.r1r2 = exp.get(`p:${z.id}`)!.r1r2 + 0.8
    const f = locateFault(p, calcCircuit(p, c))
    expect(f.kind).toBe('high')
    expect(f.pointIds.sort()).toEqual([m.id, z.id].sort())
  })
})

describe('what does not go with what', () => {
  /** A board and nothing else, everything at one height. */
  function bare() {
    const p = newProject('t')
    const b = p.buildings[0]
    const at = (x: number, y: number) => ({ buildingId: b.id, levelId: b.levels[0].id, x, y, h: 2.48, angle: 0 })
    return { p, at, cu: addBoard(p, at(0, 0)) }
  }
  const saved = (p: Project) => freeze(structuredClone(p), true)
  /** What is said of a circuit under these codes, and how much it matters. */
  const says = (p: Project, c: Circuit, ...codes: string[]) => calcAll(saved(p)).get(c.id)!.issues.filter((i) => codes.includes(i.code)).map((i) => `${i.code} ${i.level}`)
  const pt = (x: Point): NodeRef => ({ t: 'p', id: x.id })
  const EV = ['ev-rcd', 'ev-none', 'ev-dc', 'type-ac'] as const

  it('a charge point and its RCD, whatever sort of circuit it was put on', () => {
    for (const kind of ['ev', 'radial32']) {
      const { p, at, cu } = bare()
      const c = addCircuit(p, cu.id, kind, { rcdType: 'B' })
      addPoint(p, 'ev', at(3, 0), c.id)
      expect(says(p, c, ...EV), kind).toEqual([])
      c.rcdType = 'A'
      expect(says(p, c, ...EV), kind).toEqual(['ev-dc info'])
      c.rcdType = 'AC'
      // that it is type AC is said once
      expect(says(p, c, ...EV), kind).toEqual(['ev-rcd warn'])
      c.rcd = false
      expect(says(p, c, ...EV), kind).toEqual(['ev-none warn'])
      // the main switch of the board has one, and nobody has said of how much
      Object.assign(cu, { mainType: 'rcd', mainRcdType: 'A' })
      expect(says(p, c, ...EV), kind).toEqual(['ev-none warn'])
      cu.mainIdn = 30
      expect(says(p, c, ...EV), kind).toEqual(['ev-dc info'])
    }
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial32', { rcd: false })
    addPoint(p, 'socket2', at(3, 0), c.id)
    expect(says(p, c, ...EV)).toEqual([])
  })

  it('a type AC RCD: to check with something run by an inverter on it, and otherwise only good to know', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'heat-pump', { rcdType: 'AC' })
    expect(says(p, c, 'type-ac')).toEqual(['type-ac info'])
    const x = addPoint(p, 'heat-pump', at(3, 0), c.id)
    expect(says(p, c, 'type-ac')).toEqual(['type-ac warn'])
    x.kind = 'motor'
    expect(says(p, c, 'type-ac')).toEqual(['type-ac info'])
    c.rcdType = 'A'
    expect(says(p, c, 'type-ac')).toEqual([])
  })

  it('two things on one spur of a ring, unless there is a fuse before the second', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'ring')
    const [a, b] = [addPoint(p, 'socket2', at(4, 0), c.id), addPoint(p, 'socket2', at(4, 4), c.id)]
    closeRing(p, c.id)
    const s = addPoint(p, 'socket1', at(6, 0), c.id, pt(a))
    expect(says(p, c, 'spur')).toEqual([])
    const f = addPoint(p, 'fcu', at(6, 4), c.id, pt(b))
    addPoint(p, 'boiler', at(7, 4), c.id, pt(f))
    addPoint(p, 'extractor', at(8, 4), c.id, pt(f))
    expect(says(p, c, 'spur')).toEqual([])
    addPoint(p, 'socket1', at(8, 0), c.id, pt(s), { label: 'Freezer' })
    const [x] = calcAll(saved(p)).get(c.id)!.issues.filter((i) => i.code === 'spur')
    expect(x).toMatchObject({ sub: s.id, level: 'warn', reg: 'Appendix 15', mark: { of: [s.id, p.points.at(-1)!.id] }, text: expect.stringMatching(/^2 things are on one spur off this ring: Single socket and Freezer\. /) })
  })
  it('names no more of them than can be taken in, however long the names are', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial20')
    const named = (...names: string[]) => calledOf(names.map((label) => addPoint(p, 'socket2', at(3, 0), c.id, undefined, { label })))
    expect(named('Freezer')).toBe('Freezer')
    expect(named('Freezer', '', 'Kettle', ' ')).toBe('Freezer, 2 × Double socket and Kettle')
    expect(named('A', 'B', 'C', 'D')).toBe('A, B, C and D')
    expect(named('A', 'B', 'C', 'D', 'E', 'E')).toBe('A, B, C, D and 2 more')
    expect(named('Air conditioning, west side of the office', 'Air conditioning, east side of the office', 'Fan')).toBe('Air conditioning, west side of the office and 2 more')
    expect(named('The one by the door to the plant room on the second floor of the annexe', 'Fan')).toBe('The one by the door to the plant room on the second floor of the annexe and 1 more')
  })
  it('a joint, or the switch on the way to an appliance, is not one of them', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'ring')
    const a = addPoint(p, 'socket2', at(4, 0), c.id)
    closeRing(p, c.id)
    const joint = addPoint(p, 'jb', at(6, 0), c.id, pt(a))
    const sw = addPoint(p, 'dp-switch', at(7, 0), c.id, pt(joint))
    addPoint(p, 'socket-appliance', at(8, 0), c.id, pt(sw))
    expect(says(p, c, 'spur')).toEqual([])
  })

  it('a cable drawn in the ground that carries less there than its device, where the circuit goes by another method', () => {
    const p = newProject('s')
    const a = p.buildings[0]
    addRoom(p, a.id, a.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'commercial', 'A')
    const b = addBuilding(p, 'Block B')
    b.origin = v(20, 0)
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'commercial', 'B')
    const on = (bd: typeof a, x: number) => ({ buildingId: bd.id, levelId: bd.levels[0].id, x, y: 3, h: 0.6, angle: 0 })
    const cu = addBoard(p, on(a, 8))
    // 16 mm² of it carries 110 A on a wall, and 94 A less a tenth in a duct
    const c = addCircuit(p, cu.id, 'submain', { csa: 16, cpc: 16, ib: 40, ocpd: { type: 'BS88-2', curve: 'B', rating: 100, ka: 80 } })
    const k = connect(p, c.id, { t: 'b', id: cu.id }, { t: 'b', id: addBoard(p, on(b, 0), { fedBy: c.id }).id })!
    // how it goes has not been said
    expect(says(p, c, 'ground')).toEqual([])
    k.outside = 'duct'
    const [x] = calcAll(saved(p)).get(c.id)!.issues.filter((i) => i.code === 'ground')
    expect(x).toMatchObject({ level: 'warn', measured: true, reg: '433.1.1', text: expect.stringMatching(/^About 12 m of this is drawn in the ground, where it carries about \d+ A: less than its 100 A device\. The sums here are for method C\.$/) })
    k.outside = 'surface'
    expect(says(p, c, 'ground')).toEqual([])
    k.outside = 'duct'
    c.ocpd.rating = 63
    expect(says(p, c, 'ground')).toEqual([])
    // straight in the soil it carries a little more than in a duct
    Object.assign(c, { csa: 6, cpc: 6, ocpd: { ...c.ocpd, rating: 50 } })
    expect(says(p, c, 'ground')).toEqual(['ground warn'])
    k.outside = 'buried'
    expect(says(p, c, 'ground')).toEqual([])
    c.ocpd.rating = 60
    expect(says(p, c, 'ground')).toEqual(['ground warn'])
    // worked out for the ground, its own rating says it
    Object.assign(c, { method: 'D1', ocpd: { ...c.ocpd, rating: 100 } })
    expect(says(p, c, 'ground')).toEqual([])
  })

  it('twin and earth on three phases, in words that say what to do', () => {
    const { p, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial32')
    expect(says(p, c, 'method')).toEqual([])
    c.phase = '3P'
    expect(calcAll(saved(p)).get(c.id)!.issues.find((i) => i.code === 'method')?.text).toMatch(/^This circuit is three-phase, and .+ has only two live cores\. /)
  })

  it('an RCD taken off a sub-main leaves the sockets behind it with none, and that is said at once', () => {
    const { p, at, cu } = bare()
    const sub = addCircuit(p, cu.id, 'submain', { rcd: true })
    const g = addBoard(p, at(9, 0), { fedBy: sub.id })
    connect(p, sub.id, { t: 'b', id: cu.id }, { t: 'b', id: g.id })
    const c = addCircuit(p, g.id, 'radial20', { rcd: false })
    addPoint(p, 'socket2', at(9, 3), c.id)
    expect(says(p, c, 'rcd-sockets')).toEqual([])
    // the circuit itself, and the board it is on, are as they were
    const was = saved(p)
    expect(calcAll(was).get(c.id)!.issues.map((i) => i.code)).not.toContain('rcd-sockets')
    const now = freeze({ ...was, circuits: was.circuits.map((x) => (x.id === sub.id ? { ...x, rcd: false } : x)) }, true) as Project
    expect(calcAll(now).get(c.id)!.issues.map((i) => i.code)).toContain('rcd-sockets')
  })
})

describe('demo project', () => {
  it('builds and passes its own design checks', () => {
    const p = buildDemo()
    const all = calcAll(p)
    expect(all.size).toBe(p.circuits.length)
    for (const r of all.values()) {
      expect(r.lengthSource, r.circuit.name).toBe('model')
      expect(r.issues.filter((i) => i.level === 'fail'), r.circuit.name).toEqual([])
      expect(r.zsDesign).toBeGreaterThan(p.supply.ze)
    }
  })
  it('and so does the example site, sub-mains and all', () => {
    const p = buildSiteDemo()
    for (const r of calcAll(p).values()) expect(r.issues.filter((i) => i.level !== 'info').map((i) => i.text), r.circuit.name).toEqual([])
    // the three-phase board is fed on three phases
    const three = p.boards.find((b) => b.phases === 3 && b.fedBy !== 'origin')!
    expect(p.circuits.find((c) => c.id === three.fedBy)!.phase).toBe('3P')
  })
})
