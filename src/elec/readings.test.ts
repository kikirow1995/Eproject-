import { describe, expect, it } from 'vitest'
import { buildDemo, fillReadings } from '../model/demo'
import { today } from '../model/ops'
import type { CircuitTest, Project } from '../model/types'
import { calcAll } from './calc'
import { calcZs, dateTest, faultCounts, findings, high, ifBroken, legRows, putReading, recordReading, reworkZs, sameReading, siteFaults, takeCalcZs, testSteps, zsStale } from './readings'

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

describe('writing readings down', () => {
  it('keeps a word in place of a reading, and drops it when a figure is typed', () => {
    const t: Parameters<typeof putReading>[0] = {}
    putReading(t, 'zs', 'LIM')
    expect(t).toEqual({ marks: { zs: 'LIM' } })
    putReading(t, 'zs', 0.5)
    expect(t).toEqual({ zs: 0.5 })
    putReading(t, 'zs', undefined)
    expect(t).toEqual({})
  })

  it('works out Zs from a measured Zdb and R1+R2, says so, and follows them until one is measured', () => {
    const p = sound()
    const c = p.circuits.find((x) => x.kind === 'cooker')!
    const board = p.boards.find((b) => b.id === c.boardId)!
    c.test = { r1r2: 0.2, remarks: 'Hob isolated' }
    board.zdb = undefined
    p.supply.ze = 0.35
    // nothing measured to add it to
    expect(calcZs(p, c)).toBeUndefined()
    board.zdb = 0.31
    expect(takeCalcZs(p, c)).toBe(true)
    expect(c.test).toMatchObject({ zs: 0.51, zsCalc: true, remarks: 'Hob isolated; Zs calculated (Zdb + R1+R2)' })
    recordReading(p, c.id, 'r1r2', 0.3)
    expect(c.test.zs).toBe(0.61)
    // Zdb put right somewhere else: it is said to be out of date
    board.zdb = 0.4
    expect(findings(p, resOf(p, c.id)).some((f) => /worked out as 0.61/.test(f.text))).toBe(true)
    recordReading(p, c.id, 'zs', 0.66)
    expect(c.test).toEqual({ r1r2: 0.3, zs: 0.66, remarks: 'Hob isolated', date: today() })
  })

  it('works every one that was worked out, out again when the Zdb or the Ze changes', () => {
    const p = sound()
    const [a, b] = p.circuits.filter((x) => x.boardId === p.boards[0].id)
    p.boards[0].zdb = 0.3
    a.test = { r1r2: 0.2 }
    b.test = { r1r2: 0.4, zs: 0.66 }
    takeCalcZs(p, a)
    p.boards[0].zdb = 0.5
    expect([zsStale(p, a), zsStale(p, b)]).toEqual([true, false])
    reworkZs(p, p.boards[0].id)
    // one that was measured is what it was
    expect([a.test.zs, b.test.zs]).toEqual([0.7, 0.66])
    expect(zsStale(p, a)).toBe(false)
  })

  it('gives one RCD’s reading to everything behind it', () => {
    const from = { rcdMs: 24, rcdButton: true, zs: 0.4 }
    const to: CircuitTest = { r1r2: 0.2 }
    sameReading(from, to, 'rcdMs')
    sameReading(from, to, 'rcdButton')
    expect(to).toEqual({ r1r2: 0.2, rcdMs: 24, rcdButton: true, date: today() })
    const na: CircuitTest = {}
    sameReading({ marks: { rcdMs: 'LIM' } }, na, 'rcdMs')
    expect(na).toEqual({ marks: { rcdMs: 'LIM' }, date: today() })
  })

  it('asks for the RCD tests where the main switch is the RCD, and counts a word as done', () => {
    const p = sound()
    const c = p.circuits.find((x) => x.kind === 'ring')!
    c.test = {}
    c.rcd = false
    const keys = () => testSteps(resOf(p, c.id)).map((s) => s.key)
    expect(keys()).toEqual(['r1', 'rn', 'r2', 'r1r2', 'r2only', 'irLL', 'irLE', 'polarity', 'zs'])
    p.boards.find((b) => b.id === c.boardId)!.mainType = 'rcd'
    expect(keys()).toEqual(expect.arrayContaining(['rcdMs', 'rcdButton']))
    const done = (k: string) => testSteps(resOf(p, c.id)).find((s) => s.key === k)!.done
    expect(done('irLL')).toBe(false)
    c.test.marks = { irLL: 'N/A' }
    expect(done('irLL')).toBe(true)
    // R2 on its own does instead of R1+R2
    c.test.r2only = 0.4
    expect(done('r1r2')).toBe(true)
  })

  it('has nothing to say about R1+R2 where there is no length to go by, unless it is open', () => {
    const p = sound()
    const c = p.circuits.find((x) => x.kind === 'cooker')!
    p.cables = p.cables.filter((k) => k.circuitId !== c.id)
    for (const x of p.points) if (x.circuitId === c.id) x.test = {}
    c.test = { r1r2: 0.4 }
    expect(findings(p, resOf(p, c.id))).toEqual([])
    c.test = { r1r2: 2000, zs: 2000 }
    expect(findings(p, resOf(p, c.id)).map((f) => f.text).join(' ')).toMatch(/R1\+R2 reads open circuit.*Zs reads open circuit/)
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

describe('the day a circuit was tested', () => {
  it('is the day a reading was last put in, and goes when there are none left', () => {
    const p = buildDemo()
    const c = p.circuits[0]
    c.test = {}
    recordReading(p, c.id, 'zs', 0.5)
    expect(c.test.date).toBe(today())
    c.test.date = '2020-01-01'
    recordReading(p, c.id, 'irLE', 'LIM')
    expect(c.test.date).toBe(today())
    recordReading(p, c.id, 'zs', undefined)
    recordReading(p, c.id, 'irLE', undefined)
    expect(c.test.date).toBeUndefined()
    // words about a circuit are not a test of it
    c.test.remarks = 'Behind the freezer'
    dateTest(c.test)
    expect(c.test.date).toBeUndefined()
  })
})
