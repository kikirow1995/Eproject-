import { describe, expect, it } from 'vitest'
import { calcAll, r1r2Read } from '../elec/calc'
import { confirmCircuits, expectedCount, findings, recordReading, testSteps } from '../elec/readings'
import { buildDemo } from '../model/demo'
import { defaultSupply } from '../model/ops'
import { saidOf } from '../model/supply'
import type { Certificate, Circuit, Project, Settings } from '../model/types'
import { applyMove, planMove, type MoveOpts, type Side } from './across'
import { newCertificate } from './autofill'
import { checkCertificate } from './check'
import { FORM } from './forms'
import { applyPull, planPull } from './merge'
import { boards, expectedIn, isExpectedIn, typed } from './schema'

const settings = (): Settings => ({
  company: { name: 'A Company', address: '', postcode: '', phone: '', email: '', website: '', scheme: '', registration: '', logo: '' },
  engineers: [],
  instruments: { mft: '', continuity: '', insulation: '', loop: '', rcd: '', electrode: '' },
  theme: 'dark',
  certSeq: 1,
  welcomed: false,
})
const TESTS: Side = { t: 'tests' }
const EXPECTED: Side = { t: 'expected' }

/** The example house with nothing measured yet. */
function untested(): Project {
  const p = buildDemo()
  p.certificates = []
  for (const c of p.circuits) c.test = {}
  for (const x of p.points) x.test = {}
  return { ...p }
}
/** Carry everything the plan lists, on a job that is then a new object, as the store makes it. */
function carry(p: Project, from: Side, to: Side, opts: MoveOpts & { over?: boolean } = {}): Project {
  const plan = planMove(p, from, to, opts)
  const d = structuredClone(p)
  applyMove(d, from, to, opts.over ? [...plan.blanks, ...plan.others] : plan.blanks, settings())
  return d
}
const add = (p: Project, form = 'eic', circuit?: Circuit): { p: Project; cert: Certificate } => {
  const cert = newCertificate(form, p, settings(), circuit ? { scope: [circuit.id] } : {})
  return { p: { ...p, certificates: [cert, ...p.certificates] }, cert }
}
const rowOf = (p: Project, cid: string) => boards(p.certificates[0].data).flatMap((b) => b.circuits).find((r) => r.cid === cid)!
const wired = (p: Project, kind: Circuit['kind'] = 'radial') => p.circuits.find((c) => c.kind === kind && calcAll(p).get(c.id)!.lengthSource === 'model')!

describe('expected figures into the test results', () => {
  it('fills in what can be worked out, and nothing that has to be tested', () => {
    const p = carry(untested(), EXPECTED, TESTS, { points: true })
    const ring = p.circuits.find((c) => c.kind === 'ring')!
    const r = calcAll(p).get(ring.id)!
    expect(ring.test.r1).toBeCloseTo(r.ring!.r1, 1)
    // read at the end of its spur with the ends joined across, which is more than anything reads with the ring closed
    expect(ring.test.r1r2).toBeCloseTo(r1r2Read(r), 1)
    expect(ring.test.zs).toBeCloseTo(r.zsExpected, 1)
    expect(ring.test.expected).toEqual(expect.arrayContaining(['r1', 'rn', 'r2', 'r1r2', 'zs']))
    for (const c of p.circuits) for (const k of ['irLL', 'irLE', 'polarity', 'rcdMs', 'rcdButton', 'date'] as const) expect(c.test[k]).toBeUndefined()
    expect(p.points.some((x) => x.test.r1r2 !== undefined && x.test.expected?.includes('r1r2'))).toBe(true)
  })

  it('still counts them as tests to be done, and finds no faults in them', () => {
    const p = carry(untested(), EXPECTED, TESTS, { points: true })
    const c = wired(p)
    const step = testSteps(calcAll(p).get(c.id)!).find((x) => x.key === 'r1r2')!
    expect(step).toMatchObject({ done: false, carried: true })
    expect(findings(p, calcAll(p).get(c.id)!)).toEqual([])
  })

  it('leaves a reading that is there alone unless it is told to write over it', () => {
    const p = untested()
    const c = wired(p)
    recordReading(p, c.id, 'r1r2', 1.23)
    const q = { ...p }
    expect(carry(q, EXPECTED, TESTS).circuits.find((x) => x.id === c.id)!.test.r1r2).toBe(1.23)
    const over = carry(q, EXPECTED, TESTS, { over: true }).circuits.find((x) => x.id === c.id)!
    expect(over.test.r1r2).not.toBe(1.23)
    expect(over.test.expected).toContain('r1r2')
  })

  it('takes one as measured once it is typed over, or all of them when it is said that they were', () => {
    const p = carry(untested(), EXPECTED, TESTS, { points: true })
    const c = wired(p)
    recordReading(p, c.id, 'r1r2', 0.4)
    expect(c.test.expected).toEqual(['zs'])
    expect(c.test.date).toBeTruthy()
    expect(expectedCount(p, p.circuits)).toBeGreaterThan(0)
    confirmCircuits(p, p.circuits.map((x) => x.id))
    expect(expectedCount(p, p.circuits)).toBe(0)
    expect(p.circuits.filter((x) => x.test.r1r2 !== undefined).every((x) => x.test.date)).toBe(true)
  })

  it('only touches the circuits it is asked to', () => {
    const p = untested()
    const c = wired(p)
    const q = carry(p, EXPECTED, TESTS, { circuits: [c.id] })
    expect(q.circuits.filter((x) => x.test.r1r2 !== undefined).map((x) => x.id)).toEqual([c.id])
  })
})

describe('onto a certificate, and back', () => {
  it('goes onto the schedule marked as expected, and the check says so until it is measured', () => {
    const { p } = add(untested())
    const c = wired(p)
    const id = p.certificates[0].id
    const q = carry(p, EXPECTED, { t: 'cert', id })
    const row = rowOf(q, c.id)
    expect(Number(row.r1r2)).toBeCloseTo(calcAll(p).get(c.id)!.r1r2, 1)
    expect(expectedIn(row)).toEqual(expect.arrayContaining(['r1r2', 'zs']))
    expect(row.irLE).toBe('')
    const said = checkCertificate(FORM.eic, q.certificates[0], q).find((x) => /not measured/.test(x.text))!
    expect(said.level).toBe('warn')
    Object.assign(q.certificates[0].data, said.fix!.values)
    expect(checkCertificate(FORM.eic, q.certificates[0], q).some((x) => /not measured/.test(x.text))).toBe(false)
    expect(rowOf(q, c.id).r1r2).toBe(row.r1r2)
  })

  it('is measured once it is typed over', () => {
    const row = typed({ r1r2: '0.4', zs: '0.6', exp: 'r1r2,zs' }, 'r1r2', '0.42')
    expect(row).toEqual({ r1r2: '0.42', zs: '0.6', exp: 'zs' })
    expect(typed(row, 'zs', '0.6').exp).toBeUndefined()
  })

  it('keeps the mark when a certificate is filled from results that are only expected, and drops it once they are measured', () => {
    const start = carry(untested(), EXPECTED, TESTS)
    const { p } = add(start)
    const c = wired(p)
    expect(isExpectedIn(rowOf(p, c.id), 'r1r2')).toBe(true)
    const q = structuredClone(p)
    confirmCircuits(q, [c.id])
    const cert = q.certificates[0]
    applyPull(cert, FORM.eic, planPull(FORM.eic, cert, q, settings()), { diffs: new Set(), added: false, gone: false, tables: false, obs: false }, q, settings())
    expect(rowOf(q, c.id).exp).toBeUndefined()
  })

  it('says that a figure has been measured since, where it was carried over as expected', () => {
    const { p } = add(carry(untested(), EXPECTED, TESTS))
    const c = wired(p)
    confirmCircuits(p, [c.id])
    const to: Side = { t: 'cert', id: p.certificates[0].id }
    const plan = planMove({ ...p }, TESTS, to, { circuits: [c.id] })
    expect(plan.blanks.length).toBeGreaterThan(0)
    expect(plan.blanks.every((m) => m.measured)).toBe(true)
    expect(rowOf(carry({ ...p }, TESTS, to, { circuits: [c.id] }), c.id).exp).toBeUndefined()
  })

  it('takes what was typed on the certificate back to the test results, on the day it was tested', () => {
    const { p } = add(untested())
    const c = wired(p)
    const cert = p.certificates[0]
    Object.assign(rowOf(p, c.id), { r1r2: '0.51', zs: '0.88', irLL: '>999', irLE: '200', irV: '500', pol: '✓', remarks: 'Seen to' })
    cert.data.inspDateTo = '2026-03-04'
    const q = carry({ ...p }, { t: 'cert', id: cert.id }, TESTS)
    const t = q.circuits.find((x) => x.id === c.id)!.test
    expect(t).toMatchObject({ r1r2: 0.51, zs: 0.88, irLL: 999, irLE: 200, irVolts: 500, polarity: true, remarks: 'Seen to', date: '2026-03-04' })
    expect(t.expected).toBeUndefined()
    // the two now agree, so there is nothing left to carry either way
    const back = planMove(q, TESTS, { t: 'cert', id: cert.id }, { circuits: [c.id] })
    expect([...back.blanks, ...back.others]).toEqual([])
  })

  it('works for the boxes of a minor works certificate too', () => {
    const base = untested()
    const c = wired(base)
    const { p } = add(base, 'meiwc', c)
    const id = p.certificates[0].id
    const q = carry(p, EXPECTED, { t: 'cert', id })
    expect(q.certificates[0].data.r1r2).toBeTruthy()
    expect(isExpectedIn(q.certificates[0].data, 'r1r2')).toBe(true)
    q.certificates[0].data.polarity = 'Yes'
    const back = carry({ ...q }, { t: 'cert', id }, TESTS)
    expect(back.circuits.find((x) => x.id === c.id)!.test).toMatchObject({ polarity: true, expected: expect.arrayContaining(['r1r2']) })
  })

  it('does not write on an issued certificate', () => {
    const { p } = add(untested())
    p.certificates[0].status = 'issued'
    const before = JSON.stringify(p.certificates[0])
    expect(JSON.stringify(carry(p, EXPECTED, { t: 'cert', id: p.certificates[0].id }).certificates[0])).toBe(before)
  })
})

describe('what was measured into the expected figures', () => {
  it('sets the length so that the expected R1+R2 is the one that was read', () => {
    for (const kind of ['radial', 'ring', 'lighting'] as const) {
      const p = untested()
      const c = wired(p, kind)
      const want = Math.round((r1r2Read(calcAll(p).get(c.id)!) + 0.3) * 100) / 100
      recordReading(p, c.id, 'r1r2', want)
      const q = carry({ ...p }, TESTS, EXPECTED, { over: true })
      expect(r1r2Read(calcAll(q).get(c.id)!)).toBeCloseTo(want, 1)
      expect(calcAll(q).get(c.id)!.lengthSource).toBe('manual')
    }
  })

  it('has nothing to say from figures that were only expected to begin with', () => {
    const p = carry(untested(), EXPECTED, TESTS)
    const plan = planMove(p, TESTS, EXPECTED)
    expect([...plan.blanks, ...plan.others]).toEqual([])
  })
})

describe('the highest reading at the points', () => {
  it('goes to the schedule as the circuit’s', () => {
    const p = untested()
    const c = wired(p)
    const pts = p.points.filter((x) => x.circuitId === c.id)
    pts.forEach((x, i) => (x.test = { r1r2: 0.2 + i / 10 }))
    const q = carry({ ...p }, { t: 'points' }, TESTS)
    expect(q.circuits.find((x) => x.id === c.id)!.test.r1r2).toBeCloseTo(0.2 + (pts.length - 1) / 10, 2)
  })

  it('on a ring is what was read with the ends joined across, with the polarity once it is right at every one', () => {
    const p = untested()
    const c = p.circuits.find((x) => x.kind === 'ring')!
    const pts = p.points.filter((x) => x.circuitId === c.id)
    pts.forEach((x, i) => (x.test = { r1r2: 0.9, ringLE: 0.4 + i / 100, polarity: true }))
    const q = carry({ ...p }, { t: 'points' }, TESTS)
    expect(q.circuits.find((x) => x.id === c.id)!.test).toMatchObject({ r1r2: Math.round((0.4 + (pts.length - 1) / 100) * 100) / 100, polarity: true })
  })
})

describe('the supply on a certificate', () => {
  it('goes back to a job that has none as a reading, in a box that was empty', () => {
    const p = untested()
    const cert = { ...newCertificate('eicr', p, settings()), data: { ...newCertificate('eicr', p, settings()).data, ze: '0.35', ipf: '1.9' } }
    p.certificates = [cert]
    // what the sums start with is nobody's reading, though it is the same figure
    p.supply = { ...defaultSupply(), said: [] }
    const plan = planMove(p, { t: 'cert', id: cert.id }, TESTS)
    expect(plan.blanks.filter((m) => m.of.t === 'supply').map((m) => [m.key, m.from, m.to])).toEqual([['ze', '', '0.35'], ['pfc', '', '1.9']])
    const q = carry({ ...p }, { t: 'cert', id: cert.id }, TESTS)
    expect([saidOf(q.supply, 'ze'), saidOf(q.supply, 'pfc'), q.supply.pfc]).toEqual([true, true, 1.9])
    expect(saidOf(q.supply, 'fuse')).toBe(false)
  })
})
