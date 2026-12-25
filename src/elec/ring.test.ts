import { describe, expect, it } from 'vitest'
import { workedOut } from '../certs/quick'
import { addBoard, addCircuit, addPoint, closeRing, connect, drawCable, duplicateCircuit, newProject, normaliseCable, ringIfRound } from '../model/ops'
import type { Circuit, NodeRef, Project } from '../model/types'
import { calcAll, calcCircuit, checkRing, designCurrent, pointExpectations, suggestSize } from './calc'
import { calcR1R2, expectedReadings, findings, lengthFor, recordReading, takeCalcR1R2, takeCalcZs, testSteps } from './readings'
import { ringChecks, ringLoad, ringOf, ringR1R2, ringSum } from './ring'

/** A board and nothing else; `at` puts things on one level, all at the same height so that lengths are the plan's. */
function bare() {
  const p = newProject('t')
  p.slackPct = 0
  p.supply.ze = 0.35
  const b = p.buildings[0]
  const l = b.levels[0]
  const at = (x: number, y: number) => ({ buildingId: b.id, levelId: l.id, x, y, h: 2.48, angle: 0 })
  const cu = addBoard(p, at(0, 0))
  return { p, at, cu }
}
const typed = (p: Project, board: string, kind: 'ring' | 'radial20', patch: Partial<Circuit>) => {
  const c = addCircuit(p, board, kind, patch)
  normaliseCable(c)
  return c
}

describe('a ring on its own', () => {
  it('reads a quarter of two conductors in series at every socket', () => {
    // 60 m of 2.5/1.5: r1 = rn = 60 × 7.41, r2 = 60 × 12.1 mΩ
    const s = ringOf(60, 2.5, 1.5)
    expect(s.r1).toBeCloseTo(0.4446, 6)
    expect(s.r2).toBeCloseTo(0.726, 6)
    expect(s.ln).toBeCloseTo(0.2223, 6)
    expect(s.le).toBeCloseTo((0.4446 + 0.726) / 4, 6)
    expect(s.spurLe).toBe(s.le)
    // 10 m of spur is 10 m of both conductors on top
    expect(ringOf(60, 2.5, 1.5, 10).spurLe).toBeCloseTo(s.le + 0.1951, 6)
    expect(ringOf(60, 2.5, 1.5, 10).spurLn).toBeCloseTo(s.ln + 0.1482, 6)
  })
  it('does the same from what was read', () => {
    const s = ringSum({ r1: 0.6, rn: 0.62, r2: 1 })
    expect(s.ln).toBeCloseTo(0.305, 6)
    expect(s.le).toBeCloseTo(0.4, 6)
    expect(ringR1R2(0.6, 1)).toBe(0.4)
    expect(ringR1R2(0.6, undefined)).toBeUndefined()
    expect(ringR1R2(0.6, 2000)).toBeUndefined()
  })
  it('says when the readings do not go together', () => {
    const codes = (r1: number, rn: number, r2: number) => ringChecks({ r1, rn, r2 }, 2.5, 1.5).filter((x) => x.level !== 'pass').map((x) => x.code)
    expect(codes(0.44, 0.45, 0.73)).toEqual([])
    // exactly 0.05 apart is within it, whatever the arithmetic makes of it
    expect(codes(0.75, 0.7, 1.22)).toEqual([])
    expect(codes(0.44, 0.52, 0.73)).toEqual(['ring-differ'])
    expect(codes(0.44, 0.45, 0.44)).toEqual(['ring-ratio'])
    expect(codes(0.44, 2000, 0.73)).toEqual(['ring-neutral'])
  })
  it('is designed for 26 A behind a 32 A device', () => {
    expect(ringLoad(32)).toBe(26)
    expect(ringLoad(30)).toBe(25)
    expect(ringLoad(20)).toBe(20)
    const { p, cu } = bare()
    expect(designCurrent(p, addCircuit(p, cu.id, 'ring'))).toBe(26)
  })
})

describe('sizing a ring by its length', () => {
  it('passes 2.5 mm² on 32 A, which a radial of the same cable does not', () => {
    const { p, cu } = bare()
    const ring = typed(p, cu.id, 'ring', { lengthOverride: 60, ocpd: { type: 'MCB', curve: 'B', rating: 32, ka: 6 } })
    const r = calcCircuit(p, ring)
    expect(r.issues.filter((i) => i.level === 'fail')).toEqual([])
    expect(r.checks).toEqual({ capacity: 'pass', vd: 'pass', zs: 'pass' })
    // 18 mV/A/m × 26 A × a quarter of 60 m
    expect(r.vd).toBeCloseTo((18 * 26 * 15) / 1000, 6)
    expect(r.r1r2).toBeCloseTo((60 * 19.51) / 4000, 6)
    expect(r.ring!.r2).toBeCloseTo(0.726, 6)
    expect(suggestSize(p, ring)).toEqual({ csa: 2.5, cpc: 1.5 })
    const radial = typed(p, cu.id, 'radial20', { lengthOverride: 20, ib: 20, ocpd: { type: 'MCB', curve: 'B', rating: 32, ka: 6 } })
    expect(calcCircuit(p, radial).checks.capacity).toBe('fail')
    // round further than its volt drop allows, it wants 4 mm²
    expect(suggestSize(p, { ...ring, lengthOverride: 130 })?.csa).toBe(4)
  })
  it('is never less than 2.5 mm², and wants 20 A of its cable', () => {
    const { p, cu } = bare()
    const c = typed(p, cu.id, 'ring', { lengthOverride: 30, csa: 1.5, cpc: 1 })
    expect(calcCircuit(p, c).issues.map((i) => i.code)).toContain('size')
    // in insulation, 2.5 mm² carries 13.5 A
    const cold = typed(p, cu.id, 'ring', { lengthOverride: 30, method: '103' })
    expect(calcCircuit(p, cold).issues.map((i) => i.code)).toContain('ring-20')
  })
  it('counts its longest spur, at what is on the spur', () => {
    const { p, cu } = bare()
    const c = typed(p, cu.id, 'ring', { lengthOverride: 60, spurLength: 10 })
    const r = calcCircuit(p, c)
    expect(r.designLength).toBeCloseTo(25, 6)
    expect(r.r1r2).toBeCloseTo((25 * 19.51) / 1000, 6)
    // 15 m at 26 A and 10 m at the 20 A a double socket can draw
    expect(r.vd).toBeCloseTo((18 * (26 * 15 + 20 * 10)) / 1000, 6)
    expect(r.ring!.spur).toMatchObject({ m: 10, amps: 20 })
    expect(r.ring!.crossLE).toBeCloseTo((60 * 19.51) / 4000, 6)
    expect(r.ring!.spur!.le).toBeCloseTo(r.r1r2, 6)
    // the length that a reading at the end of the spur comes to is the ring's own
    expect(lengthFor(r, r.r1r2)).toBeCloseTo(60, 1)
    expect(duplicateCircuit(p, c.id)!.spurLength).toBeUndefined()
  })
})

describe('a drawn ring with a spur', () => {
  function spurred() {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'ring', { route: 'direct' })
    addPoint(p, 'socket2', at(10, 0), c.id)
    const mid = addPoint(p, 'socket2', at(10, 10), c.id)
    addPoint(p, 'socket2', at(0, 10), c.id)
    closeRing(p, c.id)
    const end = addPoint(p, 'socket1', at(16, 10), c.id, { t: 'p', id: mid.id })
    return { p, c, mid, end }
  }
  it('drops what the spur carries along the spur, and the whole load round the ring', () => {
    const { p, c, end } = spurred()
    const r = calcCircuit(p, c)
    // 40 m round: 10 m counted at the middle, and 6 m on to a single socket
    expect(r.designLength).toBeCloseTo(16, 6)
    expect(r.r1r2).toBeCloseTo((16 * 19.51) / 1000, 6)
    expect(r.vd).toBeCloseTo((18 * (26 * 10 + 13 * 6)) / 1000, 6)
    expect(r.ring!.spur!.m).toBeCloseTo(6, 6)
    expect(r.ring!.spur!.le).toBeCloseTo(pointExpectations(p, r).get(`p:${end.id}`)!.ringLE!, 6)
  })
  it('stays that shape when the length round it is typed in, and comes back from a reading', () => {
    const { p, c } = spurred()
    c.lengthOverride = 80
    const r = calcCircuit(p, c)
    // twice as far round, so the spur is taken as twice as long
    expect(r.designLength).toBeCloseTo(32, 6)
    expect(r.r1r2).toBeCloseTo((32 * 19.51) / 1000, 6)
    expect(lengthFor(r, r.r1r2)).toBeCloseTo(80, 1)
    expect(expectedReadings(r).r1).toBeCloseTo(0.59, 2)
  })
})

describe('a spur near the board', () => {
  it('reads the most of all with the ends joined across, and that is what R1+R2 is held against', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'ring', { route: 'direct' })
    const near = addPoint(p, 'socket2', at(2, 0), c.id)
    addPoint(p, 'socket2', at(10, 0), c.id)
    addPoint(p, 'socket2', at(10, 10), c.id)
    addPoint(p, 'socket2', at(0, 10), c.id)
    closeRing(p, c.id)
    const end = addPoint(p, 'socket1', at(2, 12), c.id, { t: 'p', id: near.id })
    const r = calcCircuit(p, c)
    // a quarter of 40 m round, and 12 m out along the spur: with the ring closed it is nearer the board than that
    const joined = pointExpectations(p, r).get(`p:${end.id}`)!.ringLE!
    expect(joined).toBeCloseTo((22 * 19.51) / 1000, 6)
    expect(r.r1r2).toBeLessThan(joined - 0.1)
    expect(testSteps(r).find((s) => s.key === 'r1r2')!.expected).toBeCloseTo(joined, 6)
    expect(expectedReadings(r).r1r2).toBeCloseTo(joined, 2)
    // read as it ought to be, there is nothing to say about it
    recordReading(p, c.id, 'r1r2', 0.43)
    const read = calcCircuit(p, c)
    expect(findings(p, read).map((f) => f.code)).not.toContain('r1r2-high')
    expect(testSteps(read).find((s) => s.key === 'r1r2')!.bad).toBe(false)
    // and the length that reading comes to is the one that was drawn
    expect(lengthFor(r, joined)).toBeCloseTo(40, 1)
  })
})

describe('a radial taken back to its board', () => {
  function loop() {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial32', { route: 'direct', csa: 2.5, cpc: 1.5 })
    addPoint(p, 'socket2', at(10, 0), c.id)
    const last = addPoint(p, 'socket2', at(10, 10), c.id)
    const ends: [NodeRef, NodeRef] = [{ t: 'p', id: last.id }, { t: 'b', id: cu.id }]
    return { p, c, ends }
  }
  it('becomes a ring as the cable goes in', () => {
    const { p, c, ends } = loop()
    expect(calcCircuit(p, c).checks.capacity).toBe('fail')
    const made = drawCable(p, c.id, ...ends)
    expect(made.note).toMatch(/ring final/)
    expect(c.kind).toBe('ring')
    const r = calcCircuit(p, c)
    expect(r.checks.capacity).toBe('pass')
    expect(testSteps(r).slice(0, 3).map((s) => s.key)).toEqual(['r1', 'rn', 'r2'])
  })
  it('is worked out as a ring in a job drawn before that, and says so', () => {
    const { p, c, ends } = loop()
    connect(p, c.id, ...ends)
    const r = calcAll(p).get(c.id)!
    expect(c.kind).toBe('radial')
    expect(r.looped).toBe(true)
    expect(r.checks.capacity).toBe('pass')
    expect(r.issues.map((i) => i.code)).toEqual(['looped'])
    expect(r.ring!.loop).toBeCloseTo(20 + Math.hypot(10, 10), 4)
    expect(ringIfRound(p, c.id)).toBe(true)
    expect(calcAll(p).get(c.id)!.issues).toEqual([])
    // once is enough
    expect(ringIfRound(p, c.id)).toBe(false)
  })
  it('leaves a radial with a branch alone', () => {
    const { p, at, cu } = bare()
    const c = addCircuit(p, cu.id, 'radial20', { route: 'direct' })
    const a = addPoint(p, 'socket2', at(5, 0), c.id)
    addPoint(p, 'socket2', at(10, 0), c.id)
    addPoint(p, 'socket2', at(5, 5), c.id, { t: 'p', id: a.id })
    expect(ringIfRound(p, c.id)).toBe(false)
    expect(calcCircuit(p, c).looped).toBeUndefined()
  })
})

describe('R1+R2 of a ring from its readings', () => {
  it('goes in as worked out, follows r1 and r2, and takes Zs with it', () => {
    const { p, cu } = bare()
    p.supply.ze = 0.2
    const c = addCircuit(p, cu.id, 'ring', { lengthOverride: 60 })
    expect(calcR1R2(c)).toBeUndefined()
    recordReading(p, c.id, 'r1', 0.44)
    recordReading(p, c.id, 'rn', 0.44)
    recordReading(p, c.id, 'r2', 0.72)
    expect(takeCalcR1R2(p, c)).toBe(true)
    expect(c.test).toMatchObject({ r1r2: 0.29, rrCalc: true })
    expect(takeCalcZs(p, c)).toBe(true)
    expect(c.test.zs).toBeCloseTo(0.49, 6)
    expect(c.test.remarks).toMatch(/R1\+R2 calculated.*; Zs calculated/)
    // r2 read again
    recordReading(p, c.id, 'r2', 0.8)
    expect(c.test).toMatchObject({ r1r2: 0.31, zs: 0.51 })
    // and then R1+R2 itself read at the sockets
    recordReading(p, c.id, 'r1r2', 0.33)
    expect(c.test.rrCalc).toBeUndefined()
    expect(c.test.remarks).toBe('Zs calculated (Zdb + R1+R2)')
    expect(c.test.zs).toBeCloseTo(0.53, 6)
    recordReading(p, c.id, 'r1', 0.5)
    expect(c.test.r1r2).toBe(0.33)
  })
  it('goes when what it came from goes', () => {
    const { p, cu } = bare()
    const c = addCircuit(p, cu.id, 'ring', { lengthOverride: 60 })
    recordReading(p, c.id, 'r1', 0.44)
    recordReading(p, c.id, 'r2', 0.72)
    takeCalcR1R2(p, c)
    recordReading(p, c.id, 'r2', undefined)
    expect(c.test.r1r2).toBeUndefined()
    expect(c.test.remarks).toBeUndefined()
    expect(calcR1R2({ ...c, kind: 'radial', test: { r1: 1, r2: 1 } })).toBeUndefined()
  })
  it('is offered on a certificate as well, and Zs from it', () => {
    expect(workedOut({ r1: '0.44', r2: '0.72' }, 'r1r2')).toMatchObject({ v: '0.29' })
    expect(workedOut({ r1: 'N/A', r2: 'N/A' }, 'r1r2')).toBeUndefined()
    expect(workedOut({ r1r2: '0.29' }, 'zs', { zdb: '0.35' })).toMatchObject({ v: '0.64' })
    expect(workedOut({ r1r2: '0.29' }, 'zs', { zdb: '' })).toBeUndefined()
    expect(workedOut({ r1r2: '0.29' }, 'irLL')).toBeUndefined()
  })
  it('has its readings compared with the ring as drawn', () => {
    const { p, cu } = bare()
    const c = addCircuit(p, cu.id, 'ring', { lengthOverride: 60 })
    c.test = { r1: 0.44, rn: 0.45, r2: 0.73 }
    expect(checkRing(calcCircuit(p, c)).map((x) => x.code)).toEqual(['ring-agree', 'ring-ratio-ok', 'ring-expect'])
    c.test = { r1: 1.2, rn: 1.2, r2: 1.96 }
    expect(checkRing(calcCircuit(p, c)).map((x) => x.code)).toContain('ring-length')
  })
})
