import { describe, expect, it } from 'vitest'
import { buildDemo, buildSiteDemo } from '../model/demo'
import { addBoard, addCircuit, addPoint, closeRing, newProject } from '../model/ops'
import { adiabaticCsa, factorCa, factorCg, factorCi, maxZs, mvPerAm, tabulatedIt } from './bs7671'
import { calcAll, calcCircuit, locateFault, pointExpectations, pointToPoint } from './calc'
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
