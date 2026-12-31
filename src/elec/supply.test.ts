import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { circuitRow } from '../certs/gives'
import { rewireLighting } from '../model/lighting'
import { addBoard, addCircuit, addPoint, closeRing, connect, feedBoard, newProject, removeCircuit, setBoardPhases } from '../model/ops'
import type { Circuit, Placed, Project } from '../model/types'
import { mvPerAm, R20, tempFactor } from './bs7671'
import { boardDemand, boardZdb, calcAll, calcCircuit, designCurrent, incomingRating, judgeZs, locateFault, measuredZdb, pointExpectations, pointToPoint, suggestSize, turnedDown } from './calc'
import { ifBroken, testSteps } from './readings'

function mk() {
  const p = newProject('t')
  p.slackPct = 0
  const b = p.buildings[0]
  const l = b.levels[0]
  const at = (x: number, y: number, h = 2.48): Placed => ({ buildingId: b.id, levelId: l.id, x, y, h, angle: 0 })
  return { p, at }
}

/** A main board, a 40 m sub-main, and a second board at the end of it. */
function twoBoards(phases: 1 | 3 = 1) {
  const { p, at } = mk()
  const cu = addBoard(p, at(0, 0), { phases })
  const db = addBoard(p, at(40, 0), { phases })
  const sub = addCircuit(p, cu.id, 'submain', { route: 'direct' })
  feedBoard(p, db.id, sub.id)
  connect(p, sub.id, { t: 'b', id: cu.id }, { t: 'b', id: db.id })
  return { p, at, cu, db, sub }
}

describe('what comes before a circuit', () => {
  it('counts the volt drop of the sub-main towards the limit', () => {
    const { p, at, db, sub } = twoBoards()
    sub.ib = 50
    const c = addCircuit(p, db.id, 'radial20', { route: 'direct' })
    addPoint(p, 'socket2', at(50, 0), c.id)
    const r = calcCircuit(p, c)
    const up = ((mvPerAm('swa90', 16, 1)! * 50 * 40) / 1000 / 230) * 100
    const own = ((18 * 20 * 10) / 1000 / 230) * 100
    expect(r.vdUpPct).toBeCloseTo(up, 6)
    expect(r.vd).toBeCloseTo(3.6, 6)
    expect(r.vdPct).toBeCloseTo(up + own, 6)
    // and it is the total that is held to the limit
    c.maxVd = up + own - 0.1
    expect(calcCircuit(p, c).status).toBe('fail')
  })

  it('has a sub-main carry what is on the board that it goes to, and what its own device can until there is something there', () => {
    const { p, db, sub } = twoBoards()
    // one off the list, with nothing said of what it carries
    sub.ocpd = { ...sub.ocpd, rating: 32 }
    expect(designCurrent(p, sub)).toBe(32)
    const c = addCircuit(p, db.id, 'radial20')
    expect(designCurrent(p, sub)).toBe(20)
    expect(calcCircuit(p, sub).issues.filter((i) => /design current/i.test(i.text))).toEqual([])
    // it follows what is put on there afterwards, and what somebody says that it carries is what it does
    c.ocpd = { ...c.ocpd, rating: 40 }
    expect(designCurrent(p, sub)).toBe(40)
    expect(calcCircuit(p, sub).issues.map((i) => i.text).join()).toContain('Design current Ib 40.0 A exceeds the device rating In 32 A')
    sub.ib = 25
    expect(designCurrent(p, sub)).toBe(25)
  })

  it('takes the sub-main warm for the design Zs, and as it is found for the measured one', () => {
    const { p, at, db, sub } = twoBoards()
    const c = addCircuit(p, db.id, 'radial20', { route: 'direct' })
    addPoint(p, 'socket2', at(50, 0), c.id)
    const r = calcCircuit(p, c)
    const run = (40 * (R20[sub.csa] + R20[sub.cpc])) / 1000
    const leg = (10 * (7.41 + 12.1)) / 1000
    expect(r.zdb).toBeCloseTo(p.supply.ze + run, 6)
    expect(r.zsExpected).toBeCloseTo(p.supply.ze + run + leg, 6)
    expect(r.zsDesign).toBeCloseTo(p.supply.ze + run * tempFactor(90) + leg * tempFactor(70), 6)
    // a length typed in for the sub-main is the one that is used, here as everywhere else
    sub.lengthOverride = 60
    expect(boardZdb(p, db).z).toBeCloseTo(p.supply.ze + (60 * (R20[sub.csa] + R20[sub.cpc])) / 1000, 6)
  })

  it('survives a board fed from itself, and says so', () => {
    const { p, cu, db } = twoBoards()
    const back = addCircuit(p, db.id, 'submain')
    // not something the app will set up
    expect(feedBoard(p, cu.id, back.id)).toBe(false)
    expect(cu.fedBy).toBe('origin')
    // but a job may come in like it
    cu.fedBy = back.id
    expect(() => calcAll(p)).not.toThrow()
    expect(Number.isFinite(boardDemand(p, db.id).diversified)).toBe(true)
    expect(calcCircuit(p, back).issues.some((i) => i.level === 'fail' && /feeds itself/.test(i.text))).toBe(true)
  })
})

describe('demand', () => {
  it('is that of the busiest phase on a three-phase board, and the feeder is a three-phase one', () => {
    const { p, db, sub } = twoBoards(3)
    expect(sub.phase).toBe('3P')
    for (const [phase, ib] of [['L1', 20], ['L1', 20], ['L2', 30], ['L3', 10]] as const) addCircuit(p, db.id, 'motor', { phase, ib })
    const d = boardDemand(p, db.id)
    expect(d.perPhase).toEqual({ L1: 40, L2: 30, L3: 10 })
    expect(d.diversified).toBe(40)
    expect(d.connected).toBe(40)
    sub.ib = undefined
    expect(designCurrent(p, sub)).toBe(40)
    // back to single phase, it is all of them together
    setBoardPhases(p, db.id, 1)
    expect(boardDemand(p, db.id).diversified).toBe(80)
  })

  it('counts the largest socket circuit in full, wherever it comes on the board', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    addCircuit(p, cu.id, 'radial20', { ib: 10 })
    addCircuit(p, cu.id, 'radial20', { ib: 30 })
    expect(boardDemand(p, cu.id).diversified).toBeCloseTo(30 + 4, 9)
  })
})

describe('a car charger with load management', () => {
  /** A house on a 100 A supply, with 60 A of its own and a garage board that has 10 A and a 32 A charger. */
  function garage() {
    const { p, cu, db, sub } = twoBoards()
    sub.ib = undefined
    addCircuit(p, cu.id, 'motor', { ib: 60 })
    addCircuit(p, db.id, 'motor', { ib: 10 })
    const ev = addCircuit(p, db.id, 'ev', { ib: 32 })
    return { p, cu, db, sub, ev, own: p.circuits.find((c) => c.ib === 60)! }
  }

  it('changes nothing until it is switched on', () => {
    const { p, cu, db } = garage()
    expect(boardDemand(p, db.id).diversified).toBe(42)
    expect(boardDemand(p, cu.id).diversified).toBe(102)
    expect(boardDemand(p, cu.id).plainEv).toBe(true)
    expect(turnedDown(boardDemand(p, cu.id))).toBeUndefined()
  })

  it('takes the demand up to the supply and no further, on the board it is on and on the one that feeds that', () => {
    const { p, cu, db, sub, ev } = garage()
    ev.loadManaged = true
    expect(incomingRating(p, cu.id)).toBe(100)
    const d = boardDemand(p, cu.id)
    expect(d.diversified).toBe(100)
    expect(d.plainEv).toBe(false)
    expect(turnedDown(d)).toEqual({ to: 30, of: 32, count: 1 })
    // its own circuit, and the sub-main when the house is quiet, still carry it in full
    expect(designCurrent(p, ev)).toBe(32)
    expect(designCurrent(p, sub)).toBe(42)
    // the garage has a 63 A feed: there is room for all of it there
    expect(boardDemand(p, db.id).diversified).toBe(42)
    sub.ocpd.rating = 32
    expect(boardDemand(p, db.id).diversified).toBe(32)
    expect(designCurrent(p, sub)).toBe(32)
    expect(boardDemand(p, cu.id).diversified).toBe(92)
  })

  it('adds nothing where the rest is over already', () => {
    const { p, cu, ev, own } = garage()
    ev.loadManaged = true
    own.ib = 120
    const d = boardDemand(p, cu.id)
    expect(d.diversified).toBe(130)
    expect(turnedDown(d)).toEqual({ to: 0, of: 32, count: 1 })
  })

  it('goes by the busiest of its phases', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0), { phases: 3 })
    addCircuit(p, cu.id, 'motor', { phase: 'L2', ib: 85 })
    addCircuit(p, cu.id, 'motor', { phase: 'L1', ib: 40 })
    addCircuit(p, cu.id, 'ev', { phase: '3P', ib: 32, loadManaged: true })
    const d = boardDemand(p, cu.id)
    expect(d.perPhase).toEqual({ L1: 55, L2: 100, L3: 15 })
    expect(turnedDown(d)?.to).toBe(15)
  })
})

describe('a sub-main that is not wired yet', () => {
  it('says that Zs and volt drop leave it out, until it has a cable, a length or a reading', () => {
    const { p, at, db, sub } = twoBoards()
    const c = addCircuit(p, db.id, 'radial20', { route: 'direct' })
    addPoint(p, 'socket2', at(50, 0), c.id)
    const said = () => calcCircuit(p, c).issues.filter((i) => /has no cable or length yet/.test(i.text))
    expect(said()).toEqual([])
    p.cables = p.cables.filter((k) => k.circuitId !== sub.id)
    expect(said()).toHaveLength(1)
    expect(boardZdb(p, db).missing).toBe(true)
    expect(calcCircuit(p, c).checks).toMatchObject({ vd: 'warn', zs: 'warn' })
    // a measured Zdb settles Zs, not the volt drop
    db.zdb = 0.4
    expect(boardZdb(p, db).missing).toBe(false)
    expect(calcCircuit(p, c).upMissing).toEqual({ z: false, drop: true })
    db.zdb = undefined
    sub.lengthOverride = 40
    expect(said()).toEqual([])
  })
})

describe('fault current at a board', () => {
  it('falls along the sub-main, and is held against the device', () => {
    const { p, cu, db, sub } = twoBoards()
    p.supply.pfc = 9
    const near = addCircuit(p, cu.id, 'radial20')
    const far = addCircuit(p, db.id, 'radial20')
    const a = calcCircuit(p, near)
    expect(a.ipf).toBe(9)
    // in a consumer unit that may well be covered by the rating of the whole unit
    expect(a.issues.filter((i) => i.reg === '434.5.1').map((i) => i.level)).toEqual(['info'])
    cu.kind = 'distribution-board'
    expect(calcCircuit(p, near).issues.find((i) => i.reg === '434.5.1')!.level).toBe('warn')
    near.ocpd.ka = 10
    expect(calcCircuit(p, near).issues.some((i) => i.reg === '434.5.1')).toBe(false)
    const want = 230 / (230 / 9000 + (2 * 40 * R20[sub.csa]) / 1000) / 1000
    expect(calcCircuit(p, far).ipf).toBeCloseTo(want, 6)
    db.ipf = 2
    expect(calcCircuit(p, far).ipf).toBe(2)
  })
})

describe('a TT supply', () => {
  it('goes by the electrode until a Ze is entered, and says when there is neither', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'radial20', { rcd: true, rcdIdn: 30, lengthOverride: 10 })
    p.supply.earthing = 'TT'
    const none = calcCircuit(p, c)
    expect(none.issues.some((i) => i.level === 'warn' && /no electrode resistance/.test(i.text))).toBe(true)
    expect(none.checks.zs).toBe('warn')
    p.supply.electrodeRa = 80
    const r = calcCircuit(p, c)
    expect(r.zdb).toBe(80)
    expect(r.issues.some((i) => i.level !== 'info' && i.reg?.startsWith('411.5'))).toBe(false)
    p.supply.electrodeRa = 400
    expect(calcCircuit(p, c).issues.some((i) => /may not stay steady/.test(i.text))).toBe(true)
    p.supply.ze = 21
    expect(calcCircuit(p, c).zdb).toBe(21)
  })

  it('has an RCD disconnect a final circuit in 0.2 s and a sub-main in 1 s, where an ordinary supply gives them 0.4 s and 5 s', () => {
    const { p, cu, sub } = twoBoards()
    const c = addCircuit(p, cu.id, 'radial20', { rcd: true, rcdIdn: 30, lengthOverride: 10 })
    Object.assign(sub, { rcd: true, rcdIdn: 100 })
    const times = () => [calcCircuit(p, c).within, calcCircuit(p, sub).within]
    expect(times()).toEqual([0.4, 5])
    p.supply.earthing = 'TT'
    p.supply.electrodeRa = 80
    expect(times()).toEqual([0.2, 1])
    // the limit is that of the RCD all the same, and it is the shorter time that is spoken of
    p.supply.electrodeRa = 2000
    expect(calcCircuit(p, c).zsMax).toBe(1667)
    expect(calcCircuit(p, c).issues.find((i) => i.code === 'zs')!.text).toMatch(/for 0\.2 s disconnection/)
    // with no RCD it is down to the fuse or breaker, which is held to the ordinary times
    Object.assign(c, { rcd: false })
    Object.assign(sub, { rcd: false })
    expect(times()).toEqual([0.4, 5])
  })
})

describe('the RCD that covers a circuit', () => {
  it('may be the main switch of its board', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0), { mainType: 'rcd', mainIdn: 30, mainRcdType: 'A' })
    const c = addCircuit(p, cu.id, 'radial20', { rcd: false, route: 'direct' })
    addPoint(p, 'socket2', at(5, 0), c.id)
    expect(calcCircuit(p, c).rcd).toEqual({ idn: 30, type: 'A', board: true, delayed: false })
    expect(calcCircuit(p, c).issues.some((i) => i.reg === '411.3.3')).toBe(false)
    // a reading over the breaker's limit is one for that RCD
    expect(judgeZs(calcCircuit(p, c), 5)?.level).toBe('warn')
    // with no rating set it cannot be counted on
    cu.mainIdn = undefined
    expect(calcCircuit(p, c).rcd).toMatchObject({ board: true })
    expect(calcCircuit(p, c).issues.some((i) => i.reg === '411.3.3')).toBe(true)
  })
})

describe('an RCD further up the supply', () => {
  it('covers a board that is fed through it, by the device on its circuit or by a main switch', () => {
    const { p, at, cu, db, sub } = twoBoards()
    Object.assign(sub, { rcd: true, rcdIdn: 30, rcdType: 'A' })
    const c = addCircuit(p, db.id, 'radial20', { rcd: false, route: 'direct' })
    addPoint(p, 'socket2', at(50, 0), c.id)
    expect(calcCircuit(p, c).rcd).toEqual({ idn: 30, type: 'A', board: false, delayed: false, up: { circuit: sub, board: cu } })
    expect(calcCircuit(p, c).issues.some((i) => i.reg === '411.3.3')).toBe(false)
    // tested where it is: nothing is missing here for want of it
    const steps = testSteps(calcCircuit(p, c))
    expect(steps.filter((s) => s.key === 'rcdMs' || s.key === 'rcdButton').map((s) => s.extra)).toEqual([true, true])
    sub.rcd = false
    expect(calcCircuit(p, c).rcd).toBeUndefined()
    Object.assign(cu, { mainType: 'rcd', mainIdn: 100, mainRcdType: 'A', mainDelay: 100 })
    expect(calcCircuit(p, c).rcd).toEqual({ idn: 100, type: 'A', board: false, delayed: true, up: { board: cu } })
    // 100 mA is no protection for somebody using a socket
    expect(calcCircuit(p, c).issues.some((i) => i.reg === '411.3.3')).toBe(true)
    // the board's own comes first, and the circuit's own before that
    Object.assign(db, { mainType: 'rcd', mainIdn: 30 })
    expect(calcCircuit(p, c).rcd).toMatchObject({ idn: 30, board: true })
  })

  it('does what is wanted of one on a TT supply, and is not looked for round in a circle', () => {
    const { p, cu, db, sub } = twoBoards()
    p.supply.earthing = 'TT'
    p.supply.electrodeRa = 80
    const c = addCircuit(p, db.id, 'radial20', { rcd: false, lengthOverride: 10 })
    const said = () => calcCircuit(p, c).issues.some((i) => i.code === 'tt-rcd')
    expect(said()).toBe(true)
    Object.assign(sub, { rcd: true, rcdIdn: 100 })
    expect(said()).toBe(false)
    expect(calcCircuit(p, c).zsMax).toBe(500)
    sub.rcd = false
    cu.fedBy = c.id
    expect(calcCircuit(p, c).rcd).toBeUndefined()
  })
})

describe('at the edge of the limits', () => {
  it('passes a reading that is the limit it is shown', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'ring', { rcd: false, lengthOverride: 40 })
    const r = calcCircuit(p, c)
    // 1.37 × 0.8 = 1.096, which is shown, and read, as 1.10
    expect(r.zsMaxMeasured).toBe(1.1)
    expect(judgeZs(r, 1.1)).toBeUndefined()
    expect(judgeZs(r, 1.11)?.level).toBe('fail')
  })

  it('has nothing to say about fault currents where Ze is down as nothing', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'radial20', { lengthOverride: 10 })
    p.supply.ze = 0
    expect(JSON.stringify(calcCircuit(p, c).issues)).not.toMatch(/Infinity|NaN/)
  })
})

describe('cable and device', () => {
  it('goes by the ground for a buried cable: 20 °C unless told otherwise', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'garden-power')
    expect(calcCircuit(p, c).Ca).toBe(1)
    c.groundTemp = 25
    expect(calcCircuit(p, c).Ca).toBe(0.96)
  })

  it('holds a ring on a rewireable fuse to what the cable carries, not to the fuse factor', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'ring', { method: '100', ocpd: { type: 'BS3036', curve: 'B', rating: 30, ka: 2 } })
    expect(calcCircuit(p, c).Iz).toBe(21)
    expect(calcCircuit(p, c).issues.filter((i) => i.level === 'fail')).toEqual([])
    // on a radial the factor stands
    const r = addCircuit(p, cu.id, 'radial20', { ocpd: { type: 'BS3036', curve: 'B', rating: 20, ka: 2 } })
    expect(calcCircuit(p, r).Iz).toBeCloseTo(27 * 0.725, 9)
  })

  it('takes 0.9 of the rating of a cable in the ground', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'garden-power')
    const r = calcCircuit(p, c)
    expect(r.Cc).toBe(0.9)
    expect(r.Iz).toBeCloseTo(r.It! * r.Ca * r.Cg * r.Ci * 0.9, 9)
    c.method = 'C'
    expect(calcCircuit(p, c).Cc).toBe(1)
  })

  it('fails a ring under 2.5 mm² and a power circuit under 1.5 mm², but not lighting in 1 mm²', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const small = (c: ReturnType<typeof addCircuit>) => calcCircuit(p, c).issues.filter((i) => i.level === 'fail').map((i) => i.reg)
    // clipped direct, 1.5 mm² carries the 20 A: it is the size itself that will not do
    expect(small(addCircuit(p, cu.id, 'ring', { csa: 1.5, cpc: 1, method: 'C' }))).toEqual(['433.1.204'])
    expect(small(addCircuit(p, cu.id, 'motor', { cable: 'te', csa: 1, cpc: 1, ocpd: { type: 'MCB', curve: 'B', rating: 6, ka: 6 }, ib: 3 }))).toEqual(['Table 52.3'])
    expect(small(addCircuit(p, cu.id, 'lights', { csa: 1, cpc: 1 }))).toEqual([])
    // and it is not offered
    const ring = addCircuit(p, cu.id, 'ring', { csa: 4, cpc: 1.5, method: 'C' })
    expect(suggestSize(p, ring)).toEqual({ csa: 2.5, cpc: 1.5 })
  })

  it('offers a size with the earth it was checked with', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'motor', { cable: 'singles70', csa: 10, cpc: 1, method: 'B', lengthOverride: 10 })
    const s = suggestSize(p, c)!
    expect(s.csa).toBeLessThan(10)
    expect(s.cpc).toBe(s.csa)
    expect(calcCircuit(p, { ...c, ...s }).issues.filter((i) => i.level === 'fail')).toEqual([])
  })

  it('does not pass a device it has no maximum Zs for, until the maker’s is given', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'motor', { csa: 16, cpc: 16, cable: 'swa90', lengthOverride: 20, ocpd: { type: 'MCCB', curve: 'B', rating: 63, ka: 25 }, ib: 40 })
    const r = calcCircuit(p, c)
    expect(r.zsMax).toBeUndefined()
    expect(r.checks.zs).toBe('warn')
    expect(r.status).toBe('warn')
    c.ocpd.maxZs = 0.45
    expect(calcCircuit(p, c).checks.zs).toBe('pass')
    c.ocpd.maxZs = 0.1
    expect(calcCircuit(p, c).status).toBe('fail')
    // or an RCD does it
    c.ocpd.maxZs = undefined
    c.rcd = true
    c.rcdIdn = 300
    expect(calcCircuit(p, c)).toMatchObject({ zsMax: 167, zsByRcd: true, checks: { zs: 'pass' } })
  })

  it('works out a circuit on an older breaker or fuse, and puts it on the certificate as it is marked', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const on = (o: Partial<Circuit['ocpd']> & Pick<Circuit['ocpd'], 'type' | 'rating'>, id = 'ring') => addCircuit(p, cu.id, id, { rcd: false, lengthOverride: 40, ocpd: { curve: 'B', ka: 0, ...o } })
    const says = (c: Circuit) => calcCircuit(p, c).issues.map((i) => i.code)
    const cols = (c: Circuit) => {
      const r = circuitRow(p, c)
      return [r.bs, r.type, r.rating, r.ka, r.maxZs]
    }
    const two = on({ type: 'BS3871', curve: '2', rating: 30 })
    expect(calcCircuit(p, two)).toMatchObject({ zsMax: 1.04, checks: { zs: 'pass' } })
    // the earth of old 2.5 mm² twin and earth will do for it, and nothing is said of a breaking capacity nobody has read
    expect(says({ ...two, cpc: 1 })).not.toEqual(expect.arrayContaining([expect.stringMatching(/earth-size|breaking|zs/)]))
    expect(cols(two)).toEqual(['BS 3871', '2', '30', '', '1.04'])
    // nobody but its maker can say for a type 4
    const four = on({ type: 'BS3871', curve: '4', rating: 30, ka: 6 })
    expect(says(four)).toContain('zs-none')
    expect(cols(four)).toEqual(['BS 3871', '4', '30', '6', ''])
    four.ocpd.maxZs = 0.15
    expect(says(four)).not.toContain('zs-none')
    expect(cols(on({ type: 'BS1361', rating: 30, ka: 16.5 }))).toEqual(['BS 1361', '', '30', '16.5', '1.09'])
    expect(cols(on({ type: 'BS3036', rating: 45, ka: 2 }, 'cooker'))).toEqual(['BS 3036', '', '45', '2', '1.51'])
  })

  it('leaves the earth of ordinary twin and earth alone, and speaks up for one that is too small', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const about = (c: ReturnType<typeof addCircuit>) => calcCircuit(p, c).issues.filter((i) => i.reg === '543.1.3')
    for (const id of ['ring', 'radial20', 'radial32', 'lights', 'cooker', 'shower']) expect(about(addCircuit(p, cu.id, id)), id).toEqual([])
    const c = addCircuit(p, cu.id, 'motor', { cable: 'singles70', method: 'B', csa: 25, cpc: 1.5, ocpd: { type: 'MCB', curve: 'C', rating: 63, ka: 10 }, ib: 20 })
    expect(about(c).map((i) => i.level)).toEqual(['warn'])
  })

  it('gives the limit of the RCD where it is the RCD that disconnects', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'radial32', { route: 'direct', rcd: true, rcdIdn: 30, lengthOverride: 90 })
    const r = calcCircuit(p, c)
    expect(r.zsByRcd).toBe(true)
    expect(r.zsMax).toBe(1667)
    expect(r.zsMaxMeasured).toBe(1667)
    // a short one is held to the breaker; a reading above that is one for the RCD, not a failure
    c.lengthOverride = 5
    const s = calcCircuit(p, c)
    expect(s.zsMax).toBe(1.37)
    expect(judgeZs(s, 1)).toBeUndefined()
    expect(judgeZs(s, 1.3)?.level).toBe('warn')
    c.rcd = false
    expect(judgeZs(calcCircuit(p, c), 1.3)?.level).toBe('fail')
  })

  it('holds a circuit with nothing but lights on it to the 3 % for lighting', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'street')
    addPoint(p, 'lamp-post', at(20, 0), c.id)
    expect(calcCircuit(p, c).vdLimit).toBe(3)
    addPoint(p, 'hook-up', at(30, 0), c.id)
    expect(calcCircuit(p, c).vdLimit).toBe(5)
  })
})

describe('a circuit that is not wired', () => {
  it('is neither a pass nor a fail', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'radial20')
    expect(calcCircuit(p, c).status).toBe('open')
    // two sockets joined to each other, and to nothing else
    const a = addPoint(p, 'socket2', at(5, 0), c.id)
    const b = addPoint(p, 'socket2', at(9, 0), c.id)
    expect(calcCircuit(p, c).status).toBe('pass')
    p.cables = p.cables.filter((k) => k.a.t !== 'b' && k.b.t !== 'b')
    expect(p.cables.length).toBe(1)
    const r = calcCircuit(p, c)
    expect(r.status).toBe('open')
    expect(r.issues[0].text).toMatch(/No cable back to the board/)
    // one of them wired: the other is said to be off
    connect(p, c.id, { t: 'b', id: cu.id }, { t: 'p', id: a.id })
    p.cables = p.cables.filter((k) => k.b.id !== b.id)
    expect(calcCircuit(p, c).issues.some((i) => /1 point on this circuit has no cable back/.test(i.text))).toBe(true)
  })
})

describe('the way to a lamp', () => {
  /** A light 10 m out, and its switch 3 m off to the side. */
  function lit(wiring?: 'switch') {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'lights', { route: 'direct', lightWiring: wiring })
    const lamp = addPoint(p, 'light', at(10, 0), c.id)
    const sw = addPoint(p, 'switch1', at(10, 3), c.id)
    p.switching = [{ id: 'g', lights: [lamp.id], switches: [sw.id] }]
    rewireLighting(p, c.id)
    return { p, at, cu, c, lamp, sw }
  }
  const mO = R20[1.5]

  it('goes down to the switch and back where the supply is at the light', () => {
    const { p, c, lamp } = lit()
    expect(p.cables.map((k) => k.role).sort()).toEqual(['feed', 'switch'])
    const r = calcCircuit(p, c)
    const e = pointExpectations(p, r).get(`p:${lamp.id}`)!
    expect(e.routeLength).toBeCloseTo(10, 6)
    expect(e.viaSwitch).toBeCloseTo(6, 6)
    expect(e.r1).toBeCloseTo((16 * mO) / 1000, 6)
    expect(e.r2).toBeCloseTo((10 * R20[1]) / 1000, 6)
    expect(r.r1r2).toBeCloseTo(Math.max(e.r1r2, (13 * (mO + R20[1])) / 1000), 6)
    // measured as it should be, it is not a fault; and with the drop bad, the drop is where it is
    lamp.test.r1r2 = e.r1r2
    expect(locateFault(p, calcCircuit(p, c)).kind).toBe('ok')
    lamp.test.r1r2 = e.r1r2 + 1
    const drop = p.cables.find((k) => k.role === 'switch')!
    expect(locateFault(p, calcCircuit(p, c)).cableIds).toContain(drop.id)
    // and the light is dead with its switch drop broken
    expect(ifBroken(p, r, drop.id).find((x) => x.ref.id === lamp.id)?.after).toBe(Infinity)
  })

  it('goes straight through a switch that the supply comes to', () => {
    const { p, c, lamp } = lit('switch')
    expect(p.cables.map((k) => k.role).sort()).toEqual(['feed', 'switched'])
    const e = pointExpectations(p, calcCircuit(p, c)).get(`p:${lamp.id}`)!
    expect(e.viaSwitch).toBeUndefined()
    expect(e.r1 / e.r2).toBeCloseTo(mO / R20[1], 6)
  })

  it('goes out to the second switch of a two-way pair and back', () => {
    const { p, at, c, lamp, sw } = lit()
    sw.kind = 'switch-2way'
    const far = addPoint(p, 'switch-2way', at(10, 8), c.id)
    p.switching = [{ id: 'g', lights: [lamp.id], switches: [sw.id, far.id] }]
    rewireLighting(p, c.id)
    expect(p.cables.map((k) => k.role).sort()).toEqual(['feed', 'strap', 'switch'])
    const e = pointExpectations(p, calcCircuit(p, c)).get(`p:${lamp.id}`)!
    // 3 m down and back, 5 m across and back
    expect(e.viaSwitch).toBeCloseTo(16, 6)
  })
})

describe('a length typed in', () => {
  it('stretches what is expected all along the circuit to match', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'radial20', { route: 'direct' })
    const a = addPoint(p, 'socket2', at(5, 0), c.id)
    const b = addPoint(p, 'socket2', at(10, 0), c.id)
    c.lengthOverride = 30
    const r = calcCircuit(p, c)
    expect(r.stretch).toBeCloseTo(3, 9)
    const e = pointExpectations(p, r)
    expect(e.get(`p:${b.id}`)!.r1r2).toBeCloseTo(r.r1r2, 9)
    expect(e.get(`p:${a.id}`)!.r1r2).toBeCloseTo(r.r1r2 / 2, 9)
    expect(pointToPoint(r, { t: 'p', id: a.id }, { t: 'p', id: b.id }).routeLength).toBeCloseTo(15, 9)
    // so that good readings are not called faults
    b.test.r1r2 = Math.round(r.r1r2 * 100) / 100
    expect(locateFault(p, calcCircuit(p, c)).kind).toBe('ok')
  })

  it('of a ring is once round it', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'ring', { route: 'direct' })
    for (const [x, y] of [[10, 0], [10, 10], [0, 10]]) addPoint(p, 'socket2', at(x, y), c.id)
    closeRing(p, c.id)
    c.lengthOverride = 60
    const r = calcCircuit(p, c)
    expect(r.ring!.loop).toBeCloseTo(60, 9)
    expect(r.ring!.r1).toBeCloseTo((60 * R20[2.5]) / 1000, 9)
    // half way round, in the drawing and in what was typed
    const mid = p.points[1]
    expect(pointExpectations(p, r).get(`p:${mid.id}`)!.r1r2).toBeCloseTo(r.r1r2, 9)
  })
})

describe('a ring with a break in it', () => {
  function square() {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'ring', { route: 'direct' })
    const pts = [[10, 0], [20, 0], [20, 18], [8, 18], [0, 10]].map(([x, y], i) => addPoint(p, 'socket2', at(x, y), c.id, undefined, { label: `S${i + 1}` }))
    closeRing(p, c.id)
    return { p, at, cu, c, pts }
  }
  const cableOf = (p: Project, a: string, b: string) => p.cables.find((k) => [k.a.id, k.b.id].sort().join() === [a, b].sort().join())!
  /** What every socket reads with one cable left out, for each conductor. */
  function readBroken(p: Project, c: ReturnType<typeof addCircuit>, id: string, what: 'both' | 'earth') {
    const whole = pointExpectations(p, calcCircuit(p, c))
    const q = { ...p, cables: p.cables.filter((k) => k.id !== id) }
    const cut = pointExpectations(q, calcCircuit(q, c))
    for (const pt of p.points) {
      const [w, x] = [whole.get(`p:${pt.id}`)!, cut.get(`p:${pt.id}`)!]
      pt.test.r1r2 = Math.round(((what === 'both' ? x.r1 : w.r1) + x.r2) * 100) / 100
    }
  }

  it.each(['both', 'earth'] as const)('is found on the leg it is on: %s', (what) => {
    const { p, c, pts } = square()
    const bad = cableOf(p, pts[1].id, pts[2].id)
    readBroken(p, c, bad.id, what)
    const f = locateFault(p, calcCircuit(p, c))
    expect(f.kind).toBe('open')
    expect(f.cableIds).toEqual([bad.id])
    expect(f.text).toMatch(what === 'both' ? /ring looks open between S2 and S3|ring looks open between S3 and S2/ : /earth \(cpc\) of the ring looks open/)
  })

  it('narrows it down as far as the readings taken allow', () => {
    const { p, c, pts } = square()
    const bad = cableOf(p, pts[2].id, pts[3].id)
    readBroken(p, c, bad.id, 'both')
    for (const i of [2, 3]) delete pts[i].test.r1r2
    const f = locateFault(p, calcCircuit(p, c))
    expect(f.cableIds).toContain(bad.id)
    expect(f.text).toMatch(/any of 3 cables/)
  })

  it('leaves a spur that reads high to the spur', () => {
    const { p, at, c, pts } = square()
    const spur = addPoint(p, 'socket2', at(25, 0), c.id)
    p.cables = p.cables.filter((k) => k.a.id !== spur.id && k.b.id !== spur.id)
    const k = connect(p, c.id, { t: 'p', id: pts[1].id }, { t: 'p', id: spur.id })!
    const e = pointExpectations(p, calcCircuit(p, c))
    for (const pt of p.points) pt.test.r1r2 = e.get(`p:${pt.id}`)!.r1r2
    spur.test.r1r2! += 0.7
    expect(locateFault(p, calcCircuit(p, c)).cableIds).toEqual([k.id])
  })
})

describe('Zdb to work from', () => {
  it('is one that was measured or entered, never one worked out or left as it started', () => {
    const { p, cu, db } = twoBoards()
    expect(measuredZdb(p, cu)).toBeUndefined()
    p.supply.ze = 0.21
    expect(measuredZdb(p, cu)).toBe(0.21)
    expect(measuredZdb(p, db)).toBeUndefined()
    db.zdb = 0.3
    expect(measuredZdb(p, db)).toBe(0.3)
  })
})

describe('taking a circuit out', () => {
  it('leaves nothing pointing at it', () => {
    const { p, at, cu, db, sub } = twoBoards()
    const c = addCircuit(p, cu.id, 'radial20')
    const other = addCircuit(p, cu.id, 'radial20')
    const s = addPoint(p, 'socket2', at(3, 0), c.id)
    const t = addPoint(p, 'socket2', at(6, 0), other.id)
    connect(p, other.id, { t: 'p', id: t.id }, { t: 'p', id: s.id })
    p.observations.push({ id: 'o', code: 'C3', text: '', where: '', created: '', resolved: false, circuitId: c.id })
    removeCircuit(p, c.id)
    expect(p.points.map((x) => x.id)).toEqual([t.id])
    expect(p.cables.some((k) => k.a.id === s.id || k.b.id === s.id)).toBe(false)
    expect(p.observations[0].circuitId).toBeUndefined()
    removeCircuit(p, sub.id)
    expect(db.fedBy).toBe('origin')
  })

  it('does not join things that are not there', () => {
    const { p, at } = mk()
    const cu = addBoard(p, at(0, 0))
    const c = addCircuit(p, cu.id, 'radial20')
    expect(connect(p, c.id, { t: 'b', id: cu.id }, { t: 'p', id: 'gone' })).toBeUndefined()
    expect(p.cables).toEqual([])
  })
})

describe('results that are kept', () => {
  const saved = (p: Project, f: (d: Project) => void = () => {}) => produce(p, f)
  it('works out again only the circuits an edit touches, and comes to the same as working them all out', () => {
    const { p, at, cu, db } = twoBoards()
    const a = addCircuit(p, cu.id, 'ring', { route: 'direct' })
    for (const [x, y] of [[5, 0], [9, 0], [9, 6], [2, 6]]) addPoint(p, 'socket2', at(x, y), a.id)
    closeRing(p, a.id)
    const b = addCircuit(p, db.id, 'radial20', { route: 'direct' })
    const s = addPoint(p, 'socket2', at(50, 0), b.id)
    let cur = saved(p)
    const first = calcAll(cur)
    // a reading at a socket on the far board: the ring keeps its result
    cur = saved(cur, (d) => void (d.points.find((x) => x.id === s.id)!.test.zs = 0.6))
    const second = calcAll(cur)
    expect(second.get(a.id)).toBe(first.get(a.id))
    expect(second.get(b.id)).not.toBe(first.get(b.id))
    // a bigger sub-main: what is on the far board follows, the ring does not
    cur = saved(cur, (d) => void (d.circuits.find((x) => x.kind === 'distribution')!.csa = 25))
    const third = calcAll(cur)
    expect(third.get(a.id)).toBe(first.get(a.id))
    expect(third.get(b.id)!.zdb).toBeLessThan(second.get(b.id)!.zdb)
    // the board moved: everything on it follows
    cur = saved(cur, (d) => void (d.boards[0].x = -3))
    const fourth = calcAll(cur)
    expect(fourth.get(a.id)!.designLength).toBeGreaterThan(first.get(a.id)!.designLength)
    const plain = JSON.parse(JSON.stringify(cur)) as Project
    for (const c of plain.circuits) {
      const fresh = calcCircuit(plain, c)
      const had = fourth.get(c.id)!
      for (const k of ['Ib', 'Iz', 'designLength', 'vdPct', 'zsDesign', 'zsExpected', 'zsMax', 'status'] as const) expect(had[k], `${c.name} ${k}`).toEqual(fresh[k])
    }
  })
})
