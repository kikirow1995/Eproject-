import { describe, expect, it } from 'vitest'
import { buildDemo, fillReadings } from '../model/demo'
import type { Project } from '../model/types'
import { calcAll } from './calc'
import { faultCounts, findings, high, ifBroken, legRows, siteFaults } from './readings'

/** The demo with sound readings everywhere, before one of them is made wrong. */
function sound(): Project {
  const p = structuredClone(buildDemo())
  p.observations = []
  p.assets = []
  fillReadings(p)
  for (const k of p.cables) delete k.test
  return p
}
const resOf = (p: Project, id: string) => calcAll(p).get(id)!

describe('readings', () => {
  it('counts a reading as high only when it is well above what the lengths give', () => {
    expect(high(0.52, 0.5)).toBe(false)
    expect(high(0.7, 0.5)).toBe(true)
    // on a very short run, a hundredth or two is only the leads
    expect(high(0.06, 0.02)).toBe(false)
    expect(high(Infinity, 0.5)).toBe(true)
    expect(high(undefined, 0.5)).toBe(false)
  })

  it('gives every cable of a circuit a leg, further and further from the board', () => {
    const p = sound()
    for (const c of p.circuits) {
      const r = resOf(p, c.id)
      if (r.status === 'open') continue
      const rows = legRows(p, r)
      expect(rows.map((x) => x.cable.id).sort()).toEqual([...new Set(r.graph.edges.map((e) => e.cable.id))].sort())
      for (const x of rows) {
        expect(x.r1r2).toBeCloseTo(x.r1 + x.r2, 6)
        expect(x.length).toBeGreaterThan(0)
      }
    }
  })

  it('has one closing leg on a ring, and none on a radial', () => {
    const p = sound()
    const ring = p.circuits.find((c) => c.kind === 'ring')!
    expect(legRows(p, resOf(p, ring.id)).filter((x) => x.closing)).toHaveLength(1)
    const radial = p.circuits.find((c) => c.kind === 'cooker' || c.kind === 'shower')!
    expect(legRows(p, resOf(p, radial.id)).filter((x) => x.closing)).toHaveLength(0)
  })

  it('picks out a leg that reads high, open or low on insulation', () => {
    const p = sound()
    const ring = p.circuits.find((c) => c.kind === 'ring')!
    const leg = legRows(p, resOf(p, ring.id))[1]
    const status = (t: Project['cables'][number]['test']) => {
      const q = structuredClone(p)
      q.cables.find((k) => k.id === leg.cable.id)!.test = t
      return legRows(q, resOf(q, ring.id)).find((x) => x.cable.id === leg.cable.id)!
    }
    expect(status(undefined).status).toBe('none')
    expect(status({ r1: leg.r1 }).status).toBe('ok')
    const bad = status({ r1: leg.r1 + 0.6 })
    expect(bad.status).toBe('high')
    expect(bad.excess).toBeCloseTo(0.6, 2)
    expect(status({ r1: 99999 }).status).toBe('open')
    expect(status({ ir: 0.2 }).status).toBe('low-ir')
  })

  it('says what is lost when a cable of a radial breaks, and what a ring reads instead', () => {
    const p = sound()
    const radial = p.circuits.find((c) => c.kind === 'cooker')!
    const r = resOf(p, radial.id)
    const first = legRows(p, r)[0]
    const lost = ifBroken(p, r, first.cable.id)
    expect(lost.length).toBeGreaterThan(0)
    expect(lost.every((x) => !isFinite(x.after))).toBe(true)

    const ring = p.circuits.find((c) => c.kind === 'ring')!
    const rr = resOf(p, ring.id)
    const cut = legRows(p, rr).find((x) => !x.closing)!
    const still = ifBroken(p, rr, cut.cable.id)
    // a ring broken in one place still feeds everything on it, by the long way round
    expect(still.length).toBeGreaterThan(0)
    for (const x of still.filter((q) => isFinite(q.after))) expect(x.after).toBeGreaterThan(x.before)
    expect(still.some((x) => isFinite(x.after))).toBe(true)
  })

  it('finds nothing wrong with sound readings, and what is wrong with bad ones', () => {
    const p = sound()
    const c = p.circuits.find((x) => x.kind === 'cooker')!
    expect(findings(p, resOf(p, c.id)).filter((f) => f.level === 'fail')).toEqual([])
    const q = structuredClone(p)
    Object.assign(q.circuits.find((x) => x.id === c.id)!.test, { irLE: 0.4, polarity: false, rcdMs: 900 })
    const said = findings(q, resOf(q, c.id)).filter((f) => f.level === 'fail').map((f) => f.text).join(' ')
    expect(said).toMatch(/Insulation resistance live–earth 0.4/)
    expect(said).toMatch(/Polarity/)
    expect(said).toMatch(/RCD took 900/)
  })
})

describe('every fault on the job', () => {
  it('has no test faults on a sound job, and puts the worst first on a bad one', () => {
    const p = sound()
    expect(siteFaults(p).filter((f) => f.group === 'test' && f.level === 'fail')).toEqual([])
    const q = structuredClone(p)
    const pt = q.points.find((x) => x.kind === 'socket2' && x.circuitId)!
    pt.test.polarity = false
    const list = siteFaults(q)
    const mine = list.find((f) => f.key === `pp:${pt.id}`)!
    expect(mine.level).toBe('fail')
    expect(mine.target).toEqual({ t: 'point', id: pt.id })
    const rank = { fail: 0, warn: 1, info: 2 }
    expect(list.map((f) => rank[f.level])).toEqual([...list.map((f) => rank[f.level])].sort())
    const n = faultCounts(list)
    expect(n.fail + n.warn + n.info).toBe(list.length)
  })

  it('points out an item nothing reaches, and one on no circuit', () => {
    const p = sound()
    const c = p.circuits.find((x) => x.kind === 'cooker')!
    p.cables = p.cables.filter((k) => k.circuitId !== c.id)
    const loose = p.points.find((x) => x.kind === 'socket2')!
    p.cables = p.cables.filter((k) => k.a.id !== loose.id && k.b.id !== loose.id)
    delete loose.circuitId
    const list = siteFaults({ ...p })
    expect(list.some((f) => f.key.startsWith('pu:') && f.circuitId === c.id)).toBe(true)
    expect(list.find((f) => f.key === `nw:${loose.id}`)?.level).toBe('info')
  })

  it('lists open observations and equipment that is overdue, not what has been put right', () => {
    const p = sound()
    p.observations = [
      { id: 'o1', code: 'C2', text: 'No main bond', where: 'Meter', created: '2026-01-01', resolved: false } as never,
      { id: 'o2', code: 'C2', text: 'Broken socket', where: 'Hall', created: '2026-01-01', resolved: true } as never,
    ]
    const demo = structuredClone(buildDemo())
    p.assets = [{ ...demo.assets[0], id: 'a1', nextDue: '2020-01-01', pat: [], condition: 'good' as never }]
    const keys = siteFaults({ ...p }).map((f) => f.key)
    expect(keys).toContain('o:o1')
    expect(keys).not.toContain('o:o2')
    expect(keys).toContain('ad:a1')
  })
})
