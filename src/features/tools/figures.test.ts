import { produce } from 'immer'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { afterDiversity, demandSum } from '../../elec/tools'
import { boardDemand, calcAll } from '../../elec/calc'
import { cookerAmps } from '../../elec/load'
import { buildDemo, buildSiteDemo } from '../../model/demo'
import { addBoard, addCircuit, newProject } from '../../model/ops'
import type { Circuit, Project } from '../../model/types'
import { setWho } from '../../platform/who'
import { anyTyped, belongsTo, clearFigures, letGo, openFigures, readKept, setKind, takeFrom, typeIn, typedOver, useFigures, usedLast, type Kept } from './figures'
import { addFrom, asItWouldBe, boxesFor, changeText, coresOf, fits, fromCircuit, hadBy, insteadOf, loadsOn, putOn, reaches, sortOf, together, typedOn, whatChanges, workOut } from './job'
import { CALCS, findCalcs, isCalc } from './list'

const now = () => useFigures.getState()
const f = (kind = now().kind) => workOut(now(), null, kind).f
beforeEach(() => useFigures.setState(readKept(null), true))

describe('one set of figures', () => {
  it('starts with what is usual, and works a cable out for it', () => {
    const s = workOut(now(), null)
    expect(s.f).toMatchObject({ kind: 'other', kw: 7.2, given: false, rating: 32, cable: 'te', ze: 0.35, earthing: 'TN-C-S (PME)' })
    expect(s.f.amps).toBeCloseTo(31.3, 1)
    expect(s.auto).toBe(true)
    expect([s.f.csa, s.f.cpc]).toEqual([4, 1.5])
    expect(s.r.checks).toEqual({ capacity: 'pass', vd: 'pass', zs: 'pass' })
    expect(anyTyped(now(), [], true)).toBe(false)
  })

  it('has the load in kilowatts or in amps, whichever was typed last', () => {
    typeIn({ kw: 9.2 })
    expect(f().amps).toBeCloseTo(40, 6)
    expect(f().rating).toBe(40)
    typeIn({ amps: 20 })
    expect(now().run).toEqual({ amps: 20 })
    expect(f().kw).toBeCloseTo(4.6, 6)
    expect(f().rating).toBe(20)
    typeIn({ three: true })
    expect(f().kw).toBeCloseTo(13.8, 6)
    typeIn({ amps: undefined, three: undefined })
    expect(now().run).toEqual({})
  })

  it('keeps to a device and a size that were chosen, and finds them where they are not', () => {
    typeIn({ amps: 31.3, rating: 40, csa: 10 })
    expect(f()).toMatchObject({ rating: 40, csa: 10, cpc: 4 })
    expect(workOut(now(), null).best).toEqual({ csa: 6, cpc: 2.5 })
    typeIn({ rating: 0, csa: 0 })
    expect(f()).toMatchObject({ rating: 32, csa: 4 })
    // another kind of device takes the rating it has nearest above
    typeIn({ rating: 40, type: 'BS88-3' })
    expect(f().rating).toBe(45)
    // and an earth that was chosen goes with the cable it was chosen for
    typeIn({ cable: 'swa90', csa: 10, cpc: 4 })
    expect(f().cpc).toBe(4)
    typeIn({ csa: 16 })
    expect(f().cpc).toBe(16)
  })

  it('says what would do where what was chosen will not', () => {
    const other = () => insteadOf(now(), null, workOut(now(), null))
    typeIn({ amps: 31.3 })
    expect(other()).toBeUndefined()
    // a bigger cable is enough here
    typeIn({ csa: 2.5 })
    expect(other()!.put).toEqual({ csa: 0 })
    expect(other()!.sum.f).toMatchObject({ rating: 32, csa: 4, cpc: 1.5 })
    // no cable helps a device that is too small for its load
    typeIn({ rating: 20, csa: 4 })
    expect(other()!.put).toEqual({ csa: 0, rating: 0 })
    expect(other()!.sum.f).toMatchObject({ rating: 32, csa: 4 })
    // and nothing does so far away
    typeIn({ rating: 32, length: 900 })
    expect(other()).toBeUndefined()
  })

  it('does not take the length and the load of an appliance for those of a ring, nor the other way about', () => {
    typeIn({ amps: 45, length: 12, csa: 16, ze: 0.2 })
    expect(f('ring')).toMatchObject({ amps: 26, rating: 32, length: 60, csa: 2.5, cpc: 1.5, ze: 0.2 })
    typeIn({ length: 84, spur: 5 }, 'ring')
    expect(f('ring')).toMatchObject({ length: 84, spur: 5 })
    expect(f()).toMatchObject({ amps: 45, length: 12, csa: 16, spur: 0 })
  })

  it('takes the run and the supply on to another sort of circuit, and the load to another appliance', () => {
    typeIn({ kw: 9.2, length: 22, csa: 16, rating: 63, grouped: 3 })
    setKind('shower')
    expect(f()).toMatchObject({ kw: 9.2, length: 22, rating: 40, grouped: 3 })
    expect(now().run).toEqual({ kw: 9.2, length: 22 })
    setKind('lighting')
    expect(now().run).toEqual({ length: 22 })
    expect(f()).toMatchObject({ rating: 6, amps: 6, maxVd: 3 })
  })

  it('gives sockets and lights the device they usually have, or a bigger one where that is not enough', () => {
    setKind('radial')
    typeIn({ amps: 12 })
    expect(f().rating).toBe(20)
    typeIn({ amps: 27 })
    expect(f().rating).toBe(32)
  })

  it('is cleared in one go, and what another calculator asked for by itself stays', () => {
    typeIn({ amps: 20, ze: 0.2, soil: 50, rod: 3 })
    typeIn({ length: 70 }, 'ring')
    clearFigures([], true)
    expect(now()).toMatchObject({ kind: 'other', run: {}, ring: {}, rest: { soil: 50, rod: 3 } })
    expect(anyTyped(now(), ['soil'], false)).toBe(true)
    clearFigures(['soil', 'rod'], false)
    expect(now().rest).toEqual({})
  })

  it('remembers which calculators were used last', () => {
    for (const x of ['cable', 'zs', 'cable', 'fault']) usedLast(x)
    expect(now().last).toEqual(['fault', 'cable', 'zs'])
  })

  it('keeps what each person who signs in on a device typed for themselves', () => {
    const device = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => device.get(k) ?? null, setItem: (k: string, v: string) => void device.set(k, v) })
    // before it is known who it is, nothing is read or kept
    typeIn({ kw: 3 })
    expect(device.size).toBe(0)
    const as = (id: string) => (setWho(id), openFigures())
    as('alex')
    expect(now().run).toEqual({})
    typeIn({ kw: 9.2 })
    as('pat')
    expect(now().run).toEqual({})
    typeIn({ kw: 4 })
    as('alex')
    expect(now().run).toEqual({ kw: 9.2 })
    as('')
    expect(now().run).toEqual({})
    vi.unstubAllGlobals()
  })

  it('reads back what it kept, and leaves out whatever makes no sense', () => {
    typeIn({ kw: 3, cable: 'swa90', ze: 0.2, loads: [{ sort: 'lighting', amps: 6, n: 2, name: 'Lights' }], ambient: -5 })
    expect(readKept(JSON.stringify(now()))).toEqual(now())
    expect(readKept('{')).toEqual(readKept(null))
    expect(readKept('null')).toEqual(readKept(null))
    const odd = { kind: 'spaceship', run: { amps: 'lots', csa: 4, cable: 'string', length: -3 }, rest: { ze: null, loads: [{ sort: 'heat pumps', amps: 9, n: 1 }], wires: [{ core: '7', n: 1 }], earthing: 'TT' }, from: { project: 'x' }, last: [1, 'cable'] }
    expect(readKept(JSON.stringify(odd))).toEqual({ kind: 'other', ring: {}, run: { csa: 4 }, rest: { earthing: 'TT' }, last: ['cable'] })
  })
})

/** The figures of a circuit as they are straight after it has been chosen. */
const from = (p: Project, c: Circuit) => {
  useFigures.setState(readKept(null), true)
  takeFrom(fromCircuit(p, c))
}
const frozen = (p: Project) => produce(p, (d) => void (d.name = `${d.name} `))

describe('from a circuit of the job', () => {
  it('says exactly what the job says, for every circuit of a house and of a site', () => {
    for (const p of [frozen(buildDemo()), frozen(buildSiteDemo())]) {
      expect(p.circuits.length).toBeGreaterThan(5)
      for (const c of p.circuits) {
        from(p, c)
        const s = workOut(now(), p)
        const r = calcAll(p).get(c.id)!
        expect(s.of, c.name).toBe(c)
        for (const k of ['Ib', 'Iz', 'vdPct', 'vdLimit', 'zsDesign', 'zsExpected', 'zsMax', 'r1r2', 'ipf', 'status'] as const) expect(s.r[k], `${c.name} ${k}`).toEqual(r[k])
        // nothing has been typed, so there is nothing to put back
        expect(whatChanges(c, asItWouldBe(c, s, boxesFor(now(), s, c))), c.name).toEqual([])
      }
    }
  })

  it('is near enough the same once its figures stand alone, with the job closed', () => {
    const p = frozen(buildDemo())
    for (const c of p.circuits) {
      const r = calcAll(p).get(c.id)!
      if (r.lengthSource === 'none') continue
      from(p, c)
      const s = workOut(now(), null)
      expect(s.of).toBeUndefined()
      expect(s.r.Iz, c.name).toBeCloseTo(r.Iz!, 6)
      expect(s.r.zdb, c.name).toBeCloseTo(r.zdb, 2)
      expect(s.r.vdUpPct, c.name).toBeCloseTo(r.vdUpPct, 1)
      expect(s.r.checks.capacity).toBe(r.checks.capacity)
    }
  })

  it('works out what is typed over in the job, and putting it on the circuit gives the same again', () => {
    const p = frozen(buildDemo())
    const c = p.circuits.find((x) => x.kind === 'cooker' || x.kind === 'shower')!
    from(p, c)
    typeIn({ kw: 10.5, length: 31, rating: 0, csa: 0 })
    const s = workOut(now(), p)
    expect(s.f).toMatchObject({ rating: 50, amps: expect.closeTo(45.65, 1) })
    const said = whatChanges(c, asItWouldBe(c, s, boxesFor(now(), s, c)), true).map(changeText)
    expect(said).toContain('31 m long instead of what is drawn')
    // nobody had written its load down, so there is none to compare with
    expect(c.ib).toBeUndefined()
    expect(said).toContain('45.7 A load')
    const after = produce(p, (d) => putOn(d.circuits.find((x) => x.id === c.id)!, s.f, boxesFor(now(), s, c)))
    const r = calcAll(after).get(c.id)!
    expect(r.circuit).toMatchObject({ csa: s.f.csa, cpc: s.f.cpc, ib: 45.7, lengthOverride: 31, ocpd: { rating: 50 } })
    expect(r.zsDesign).toBeCloseTo(s.r.zsDesign, 9)
    expect(r.status).toBe(s.r.status)
    // the figures stay as they were typed, and there is nothing left to put on it
    const again = workOut(now(), after)
    expect(whatChanges(r.circuit, asItWouldBe(r.circuit, again, boxesFor(now(), again, r.circuit)))).toEqual([])
    // nothing else on the job was touched
    expect(after.circuits.filter((x, i) => x !== p.circuits[i]).map((x) => x.id)).toEqual([c.id])
  })

  it('follows the circuit while it is being changed elsewhere, but not what has been typed over', () => {
    const p = frozen(buildDemo())
    const c = p.circuits.find((x) => x.kind === 'cooker' || x.kind === 'shower')!
    from(p, c)
    typeIn({ length: 9 })
    const later = produce(p, (d) => void (d.circuits.find((x) => x.id === c.id)!.grouped = 4))
    const s = workOut(now(), later)
    expect(s.f).toMatchObject({ grouped: 4, length: 9 })
    expect(s.r.Cg).toBeLessThan(1)
  })

  it('stands alone once the supply is typed over: the job has its own', () => {
    const p = frozen(buildDemo())
    const c = p.circuits[0]
    from(p, c)
    typeIn({ ze: 0.8 })
    const s = workOut(now(), p)
    expect(s.p).not.toBe(p)
    expect(s.r.zdb).toBeCloseTo(0.8, 9)
    expect(s.of).toBe(c)
  })

  it('knows when it would take the place of something that was typed', () => {
    const p = buildDemo()
    const cooker = p.circuits.find((c) => c.kind === 'cooker')!
    typeIn({ length: 40 }, 'ring')
    expect(typedOver(now(), 'cooker')).toBe(false)
    expect(typedOver(now(), 'ring')).toBe(true)
    takeFrom(fromCircuit(p, cooker))
    expect(typedOver(now(), 'cooker')).toBe(false)
    typeIn({ ze: 0.2 })
    expect(typedOver(now(), 'cooker')).toBe(true)
  })

  it('keeps the figures when it is let go, or another sort of circuit is chosen', () => {
    const p = frozen(buildDemo())
    const c = p.circuits.find((x) => x.kind === 'cooker' || x.kind === 'shower')!
    from(p, c)
    const was = workOut(now(), p).f
    letGo()
    expect(now().from).toBeUndefined()
    expect(workOut(now(), p).f).toMatchObject({ rating: was.rating, csa: was.csa, length: was.length, ze: was.ze, amps: was.amps })
    from(p, c)
    setKind('ev')
    expect(now().from).toBeUndefined()
    expect(workOut(now(), p).f).toMatchObject({ kind: 'ev', length: was.length, ze: was.ze, amps: was.amps })
  })

  it('brings the readings of a ring, but not the expected ones', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const cu = addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 0, h: 1.5, angle: 0 })
    const c = addCircuit(p, cu.id, 'ring', { lengthOverride: 70, spurLength: 4, test: { r1: 0.52, rn: 0.51, r2: 0.85, expected: ['r2'] } })
    expect(hadBy(p, c)).toMatchObject({ kind: 'ring', run: { length: 70, spur: 4 }, read: { r1: 0.52, rn: 0.51 } })
    expect(hadBy(p, c).read).not.toHaveProperty('r2')
    // what a ring carries comes from its device, unless somebody has said
    expect(hadBy(p, c).run).not.toHaveProperty('amps')
  })
})

describe('back to the job', () => {
  const job = (phases: 1 | 3 = 1) => {
    const p = newProject('t')
    const b = p.buildings[0]
    const cu = addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 0, h: 1.5, angle: 0 }, { phases })
    return { p, cu }
  }

  it('puts everything the answer rests on, on a circuit it did not come from', () => {
    const { p, cu } = job()
    const c = addCircuit(p, cu.id, 'garden-power')
    typeIn({ amps: 31.3 })
    const s = workOut(now(), p)
    const said = whatChanges(c, asItWouldBe(c, s, boxesFor(now(), s, c))).map(changeText)
    expect(said).toEqual(['B32 RCBO instead of B16 RCBO', '4/1.5 mm² T&E instead of 2.5 mm² SWA XLPE', 'method C instead of D2', '31.3 A load instead of 10 A'])
    // no length was given, so none is written over the drawing
    expect(asItWouldBe(c, s, boxesFor(now(), s, c)).lengthOverride).toBeUndefined()
  })

  it('is about that circuit from then on, and the sum stays as it was if that is undone', () => {
    const { p, cu } = job()
    const shower = addCircuit(p, cu.id, 'shower', { lengthOverride: 9 })
    typeIn({ kw: 10.8, length: 14 })
    const s = workOut(now(), p)
    const which = boxesFor(now(), s, shower)
    const run = typedOn(s, which)
    expect(run).toEqual({ kw: 10.8, length: 14, type: 'RCBO', curve: 'B', rating: 0, cable: 'te', csa: 0, method: 'C' })
    const after = produce(p, (d) => putOn(d.circuits.find((c) => c.id === shower.id)!, s.f, which))
    belongsTo(fromCircuit(after, after.circuits[0]), run)
    const put = workOut(now(), after)
    expect(put.of?.id).toBe(shower.id)
    expect(put.f).toMatchObject({ kind: 'shower', kw: 10.8, rating: 50, csa: 10, cpc: 4 })
    expect(whatChanges(put.of!, asItWouldBe(put.of!, put, boxesFor(now(), put, put.of!)))).toEqual([])
    // undone: the job has what it had, and the figures are still there to be put on again
    const undone = workOut(now(), p)
    expect(undone.f).toMatchObject({ kw: 10.8, length: 14, rating: 50, csa: 10 })
    expect(whatChanges(undone.of!, asItWouldBe(undone.of!, undone, boxesFor(now(), undone, undone.of!))).map(changeText)).toEqual(['B50 RCBO instead of B40 RCBO', '47 A load instead of 40 A', '14 m long instead of 9 m'])
  })

  it('knows which circuits it could go on', () => {
    const { p, cu } = job(3)
    const ring = addCircuit(p, cu.id, 'ring')
    const cooker = addCircuit(p, cu.id, 'cooker')
    const motor = addCircuit(p, cu.id, 'motor', { phase: '3P' })
    const ok = () => [ring, cooker, motor].map((c) => fits(c, f()))
    expect(ok()).toEqual([false, true, false])
    typeIn({ three: true })
    expect(ok()).toEqual([false, false, true])
    setKind('ring')
    expect(ok()).toEqual([true, false, false])
  })

  it('makes a new circuit of them', () => {
    const { p, cu } = job(3)
    typeIn({ kw: 11, three: true, cable: 'swa90', grouped: 2 })
    setKind('ev')
    typeIn({ cable: 'swa90' })
    const s = workOut(now(), p)
    const c = addFrom(p, cu.id, s)
    expect(c).toMatchObject({ kind: 'ev', phase: '3P', cable: 'swa90', csa: s.f.csa, ib: 15.9, grouped: 2, ocpd: { rating: 16 } })
    expect(c.lengthOverride).toBeUndefined()
    typeIn({ length: 18 })
    expect(addFrom(p, cu.id, workOut(now(), p)).lengthOverride).toBe(18)
    // a load nobody has said anything about is not written down as if they had
    useFigures.setState(readKept(null), true)
    expect(addFrom(p, cu.id, workOut(now(), p)).ib).toBeUndefined()
    setKind('ring')
    expect(addFrom(p, cu.id, workOut(now(), p))).toMatchObject({ kind: 'ring', csa: 2.5, cpc: 1.5, ocpd: { rating: 32 } })
  })
})

describe('how far a cable goes', () => {
  const at = (kind: Kept['kind'], box: Parameters<typeof typeIn>[0]) => {
    setKind(kind)
    typeIn(box, kind)
    return workOut(now(), null)
  }
  it('stops where the volt drop or the Zs comes to its limit', () => {
    for (const [kind, box] of [['other', { amps: 30, rcd: false }], ['lighting', { amps: 6, rcd: false }], ['ring', { spur: 6, rcd: false }], ['distribution', { amps: 60, three: true, before: 1 }]] as const) {
      useFigures.setState(readKept(null), true)
      const s = at(kind, box)
      const own = reaches(s).find((x) => x.csa === s.f.csa)!
      expect(own.carries, kind).toBe(true)
      typeIn({ length: own.drop }, kind)
      typeIn({ csa: s.f.csa }, kind)
      const r = workOut(now(), null).r
      expect(r.vdPct, kind).toBeCloseTo(r.vdLimit, 6)
      typeIn({ length: own.zs }, kind)
      const z = workOut(now(), null).r
      expect(z.zsDesign, kind).toBeCloseTo(z.zsMax!, 6)
    }
  })
  it('goes further the bigger it is, and says which are too small for the device', () => {
    const list = reaches(at('other', { amps: 30 }))
    for (let i = 1; i < list.length; i++) expect(list[i].drop!).toBeGreaterThan(list[i - 1].drop!)
    expect(list.filter((x) => !x.carries).map((x) => x.csa)).toEqual([1, 1.5, 2.5])
  })
  it('has nowhere to go where the volts are lost before it starts', () => {
    expect(reaches(at('other', { amps: 30, before: 6 })).every((x) => x.drop === 0)).toBe(true)
  })
})

describe('a whole board', () => {
  it('comes to what the job says it does', () => {
    for (const p of [frozen(buildDemo()), frozen(buildSiteDemo())]) for (const b of p.boards) {
      const { loads, phase } = loadsOn(p, b)
      const d = boardDemand(p, b.id)
      const sum = demandSum(loads, 'home')
      expect(sum.after, `${b.name} ${phase}`).toBeCloseTo(d.diversified, 0)
      expect(sum.all, b.name).toBeLessThanOrEqual(d.connected + 1)
    }
  })
  it('has a rule for each sort of circuit, and one for motors in a shop', () => {
    expect((['ring', 'lighting', 'cooker', 'shower', 'ev', 'motor'] as const).map((k) => sortOf(k, false))).toEqual(['sockets', 'lighting', 'cooking', 'shower', 'full', 'full'])
    expect((['ring', 'ev', 'motor'] as const).map((k) => sortOf(k, true))).toEqual(['sockets', 'full', 'motor'])
  })
  it('has the same rule for a cooker as the job has', () => {
    for (const a of [4, 10, 32, 45]) {
      expect(afterDiversity('cooking', [a])).toBeCloseTo(cookerAmps(a, false), 9)
      expect(demandSum([{ sort: 'cooking', amps: a, n: 1, socket: true }], 'home').after).toBeCloseTo(cookerAmps(a, true), 9)
    }
  })
})

describe('what goes in a conduit', () => {
  it('counts the singles of a circuit, and a ring both ways', () => {
    const { p, cu } = (() => {
      const p = newProject('t')
      const b = p.buildings[0]
      return { p, cu: addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 0, h: 1.5, angle: 0 }, { phases: 3 }) }
    })()
    const ring = addCircuit(p, cu.id, 'ring', { cable: 'singles70', csa: 2.5, cpc: 2.5 })
    const motor = addCircuit(p, cu.id, 'motor', { cable: 'singles90', csa: 6, cpc: 4, phase: '3P' })
    expect(coresOf(ring)).toEqual([{ core: '2.5', n: 4 }, { core: '2.5', n: 2 }])
    expect(coresOf(motor)).toEqual([{ core: '6', n: 4 }, { core: '4', n: 1 }])
    expect(together([...coresOf(ring), ...coresOf(motor), { core: '6', n: 1 }])).toEqual([{ core: '2.5', n: 6 }, { core: '6', n: 5 }, { core: '4', n: 1 }])
    expect(coresOf(addCircuit(p, cu.id, 'cooker'))).toEqual([])
  })
})

describe('finding a calculator', () => {
  const first = (typed: string) => findCalcs(typed)[0]?.id
  it('goes by what it is called, or by what somebody might call it', () => {
    expect(first('volt drop')).toBe('drop')
    expect(first('voltage drop')).toBe('drop')
    expect(first('ZS')).toBe('zs')
    expect(first('adiabatic')).toBe('earth')
    expect(first('pfc')).toBe('fault')
    expect(first('diversity')).toBe('demand')
    expect(first('rod')).toBe('electrode')
    expect(first('mm²')).toBe('cable')
    expect(first('inrush')).toBe('motor')
    expect(findCalcs('inrush').map((c) => c.id)).toContain('led')
    expect(findCalcs('teapot')).toEqual([])
    expect(findCalcs('  ')).toHaveLength(CALCS.length)
  })

  it('has one of each, and knows which there are', () => {
    expect(new Set(CALCS.map((c) => c.id)).size).toBe(CALCS.length)
    expect([isCalc('zs'), isCalc('toString'), isCalc(undefined)]).toEqual([true, false, false])
  })
})
