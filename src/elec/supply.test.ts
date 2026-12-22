import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { rewireLighting } from '../model/lighting'
import { addBoard, addCircuit, addPoint, closeRing, connect, feedBoard, newProject, removeCircuit, setBoardPhases } from '../model/ops'
import type { Placed, Project } from '../model/types'
import { mvPerAm, R20, tempFactor } from './bs7671'
import { boardDemand, boardZdb, calcAll, calcCircuit, designCurrent, judgeZs, locateFault, pointExpectations } from './calc'
import { ifBroken } from './readings'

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

describe('taking a circuit out', () => {
  it('leaves nothing pointing at it', () => {
    const { p, at, cu, db, sub } = twoBoards()
    const c = addCircuit(p, cu.id, 'radial20')
    const other = addCircuit(p, cu.id, 'radial20')
    const s = addPoint(p, 'socket2', at(3, 0), c.id)
    const t = addPoint(p, 'socket2', at(6, 0), other.id)
    connect(p, other.id, { t: 'p', id: t.id }, { t: 'p', id: s.id })
    p.observations.push({ id: 'o', code: 'C3', text: '', where: '', photoIds: [], created: '', resolved: false, circuitId: c.id })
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
