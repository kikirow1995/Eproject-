// The mains circuit of a fire alarm ends at its panel. What hangs on the loop behind that is fed by the panel at 24 volts, so nothing
// that is worked out for the circuit, or expected to be read on it, goes by how far away the last detector is.

import { describe, expect, it } from 'vitest'
import { pointCounts } from '../certs/covers'
import { addBoard, addCircuit, addPoint, newProject, normaliseCable } from '../model/ops'
import { calcAll, pointExpectations } from './calc'
import { siteFaults } from './faults'
import { ifBroken, legRows } from './readings'

/** 5 m to the first thing on the circuit, then a detector and a sounder, each 10 m further on. */
function alarm(first: 'fire-panel' | 'smoke') {
  const p = newProject('t')
  p.slackPct = 0
  p.supply.ze = 0.35
  const b = p.buildings[0]
  const at = (x: number) => ({ buildingId: b.id, levelId: b.levels[0].id, x, y: 0, h: 2.48, angle: 0 })
  const cu = addBoard(p, at(0))
  const c = addCircuit(p, cu.id, 'smoke', { cable: 'fp', csa: 1.5, cpc: 1.5 })
  normaliseCable(c)
  const a = addPoint(p, first, at(5), c.id)
  const mid = addPoint(p, 'smoke', at(15), c.id, { t: 'p', id: a.id })
  const last = addPoint(p, 'sounder', at(25), c.id, { t: 'p', id: mid.id })
  return { p, c, a, mid, last }
}

describe('a circuit that feeds a fire alarm panel', () => {
  it('ends at the panel, for its length, its R1+R2 and its Zs', () => {
    const { p, c, a, mid, last } = alarm('fire-panel')
    const r = calcAll(p).get(c.id)!
    expect(r.designLength).toBeCloseTo(5, 1)
    // 1.5 mm² both ways: 5 m of 12.1 and 12.1 mΩ
    expect(r.r1r2).toBeCloseTo(0.121, 3)
    // the loop is cable that somebody has to buy
    expect(r.totalLength).toBeCloseTo(25, 1)
    expect(r.issues.map((i) => i.code)).not.toContain('unreached')
    const exp = pointExpectations(p, r)
    expect(exp.get(`p:${a.id}`)!.r1r2).toBeCloseTo(0.121, 3)
    expect([mid, last].map((x) => exp.has(`p:${x.id}`))).toEqual([false, false])
    // each leg can still be tested by itself, and one that is broken behind the panel leaves the mains as it was
    expect(legRows(p, r)).toHaveLength(3)
    expect(ifBroken(p, r, p.cables.at(-1)!.id)).toEqual([])
    expect(pointCounts(p).get(c.id)).toBe(1)
    // it is wired, by way of the panel. One that no cable reaches at all is still spoken of
    expect(siteFaults(p).filter((f) => f.kind === 'pu')).toEqual([])
    p.cables.pop()
    expect(siteFaults(p).filter((f) => f.kind === 'pu').map((f) => f.target)).toEqual([{ t: 'point', id: last.id }])
  })
  it('goes on to the last of them where there is no panel, as in a house', () => {
    const { p, c, last } = alarm('smoke')
    const r = calcAll(p).get(c.id)!
    expect(r.designLength).toBeCloseTo(25, 1)
    expect(r.behind).toBeUndefined()
    expect(pointExpectations(p, r).get(`p:${last.id}`)!.r1r2).toBeCloseTo(0.605, 3)
    expect(pointCounts(p).get(c.id)).toBe(3)
  })
})
