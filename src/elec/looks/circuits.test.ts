import { freeze } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../../geom/geom'
import { copyFloor } from '../../model/copying'
import { addBoard, addBuilding, addCircuit, addLevel, addPoint, addRoom, closeRing, connect, newProject } from '../../model/ops'
import type { Circuit, NodeRef, Point, Project } from '../../model/types'
import { calcAll } from '../calc'
import { circuitLooks } from './circuits'
import type { LookKind } from './table'

/** A place with one room of so many metres each way, a board in the corner of it, and nothing else. */
function place(w = 9, d = 8, premises: Project['premises'] = 'domestic') {
  const p = newProject('t')
  p.premises = premises
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(w, d)), premises === 'domestic' ? 'living' : 'office')
  const at = (x: number, y: number, h = 0.45) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle: 0 })
  const cu = addBoard(p, at(0.2, 0.2, 1.5))
  return { p, b, l, at, cu }
}
/** As the app has a job once it is saved. */
const saved = (p: Project) => freeze(structuredClone(p), true)
const says = (p: Project, ...kinds: LookKind[]) => circuitLooks(saved(p)).filter((x) => kinds.includes(x.kind))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)
const pt = (x: Point): NodeRef => ({ t: 'p', id: x.id })

/** A ring with so many double sockets on it, a metre apart. */
function ring({ p, at, cu }: ReturnType<typeof place>, n: number, patch: Partial<Circuit> = {}) {
  const c = addCircuit(p, cu.id, 'ring', patch)
  const on = Array.from({ length: n }, (_, i) => addPoint(p, 'socket2', at(1 + i, 1), c.id))
  closeRing(p, c.id)
  return { c, on }
}

describe('a cable in the ground', () => {
  it('is told where its circuit is down by another method, with one press that says which it is', () => {
    const p = newProject('s')
    const a = p.buildings[0]
    addRoom(p, a.id, a.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'commercial', 'A')
    const b = addBuilding(p, 'Block B')
    b.origin = v(20, 0)
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'commercial', 'B')
    const on = (bd: typeof a, x: number) => ({ buildingId: bd.id, levelId: bd.levels[0].id, x, y: 3, h: 0.6, angle: 0 })
    const cu = addBoard(p, on(a, 8))
    const c = addCircuit(p, cu.id, 'submain', { csa: 16, cpc: 16, ib: 40, ocpd: { type: 'BS88-2', curve: 'B', rating: 63, ka: 80 } })
    const k = connect(p, c.id, { t: 'b', id: cu.id }, { t: 'b', id: addBoard(p, on(b, 0), { fedBy: c.id }).id })!
    // how it goes has not been said, or it goes along a wall
    expect(says(p, 'km')).toEqual([])
    k.outside = 'surface'
    expect(says(p, 'km')).toEqual([])
    k.outside = 'duct'
    const [x] = says(p, 'km')
    expect(x).toMatchObject({ key: `km:${c.id}`, level: 'warn', reg: 'Appendix 4', text: 'A good part of this is drawn in a duct in the ground, and the circuit is down as method C. In a duct in the ground is D1, and a certificate says which it is.' })
    x.fix!.do(p)
    expect(c.method).toBe('D1')
    expect(says(p, 'km')).toEqual([])
    // straight in the soil is another again
    k.outside = 'buried'
    expect(texts(p, 'km')).toEqual([expect.stringMatching(/^A good part of this is drawn straight in the ground, and the circuit is down as method D1\. Straight in the ground is D2,/)])
    c.method = 'D2'
    expect(says(p, 'km')).toEqual([])
    // too small for the ground is the thing to say of it then, and its own checks say that
    Object.assign(c, { method: 'C', ocpd: { ...c.ocpd, rating: 100 } })
    expect(says(p, 'km')).toEqual([])
  })
})

describe('what is on a circuit', () => {
  it('a ring with more spurs than points on it is told so, and one with as many is not', () => {
    const s = place()
    const { c, on } = ring(s, 3)
    for (const x of on) addPoint(s.p, 'socket1', s.at(x.x, 2), c.id, pt(x))
    expect(says(s.p, 'cn')).toEqual([])
    addPoint(s.p, 'socket1', s.at(1, 0.4), c.id, pt(on[0]))
    expect(says(s.p, 'cn')).toMatchObject([{ key: `cn:${c.id}`, level: 'info', title: '1. Sockets', text: 'It has 4 spurs with no fuse in them, and only 3 points on the ring itself. One spur for each point on the ring is the usual most.', mark: { n: [4, 3] } }])
  })
  it('a spur that starts with a fused outlet is not counted among them', () => {
    const s = place()
    const { c, on } = ring(s, 1)
    addPoint(s.p, 'socket1', s.at(1, 2), c.id, pt(on[0]))
    for (const y of [3, 4, 5]) addPoint(s.p, 'socket1', s.at(2, y), c.id, pt(addPoint(s.p, 'fcu', s.at(1, y), c.id, pt(on[0]))))
    expect(says(s.p, 'cn')).toEqual([])
  })

  it('something heavy on a ring, or with sockets on a radial, by its name and once', () => {
    const s = place()
    const { c, on } = ring(s, 2)
    const x = addPoint(s.p, 'immersion', s.at(2, 3), c.id, pt(on[1]))
    expect(says(s.p, 'ch')).toMatchObject([{ key: `ch:${c.id}`, level: 'warn', target: { t: 'point', id: x.id }, where: 'Living room · Ground floor', text: expect.stringMatching(/^Immersion heater is on this ring\. /) }])
    const r = addCircuit(s.p, s.cu.id, 'radial32')
    addPoint(s.p, 'socket2', s.at(5, 5), r.id)
    addPoint(s.p, 'shower', s.at(6, 5), r.id)
    expect(texts(s.p, 'ch')[1]).toMatch(/^Electric shower is on the same circuit as sockets\. /)
  })
  it('not a cooker on a circuit of its own with a socket on its switch, nor an oven that comes with a plug', () => {
    const s = place()
    const k = addCircuit(s.p, s.cu.id, 'cooker')
    addPoint(s.p, 'cooker-switch', s.at(1, 1), k.id)
    addPoint(s.p, 'hob', s.at(2, 1), k.id)
    addPoint(s.p, 'socket1', s.at(2, 2), k.id)
    const { c, on } = ring(s, 2)
    const oven = addPoint(s.p, 'hob', s.at(4, 4), c.id, pt(on[1]), { label: 'Oven', kw: 2.9 })
    expect(says(s.p, 'ch')).toEqual([])
    oven.kw = 7
    expect(texts(s.p, 'ch')).toEqual([expect.stringMatching(/^Oven is on this ring/)])
  })
  it('a cooker switch and its outlet with no cooker put in are the one cooker', () => {
    const s = place()
    const { c, on } = ring(s, 2)
    const sw = addPoint(s.p, 'cooker-switch', s.at(4, 4), c.id, pt(on[1]))
    addPoint(s.p, 'cooker-outlet', s.at(5, 4), c.id, pt(sw))
    expect(texts(s.p, 'ch')).toEqual([expect.stringMatching(/^Cooker outlet is on this ring|^Cooker connection outlet is on this ring/)])
  })

  it('two sizes of cable on one circuit, until its remarks say so: one press puts them there', () => {
    const s = place()
    const { c } = ring(s, 2)
    c.kind = 'radial'
    c.ocpd.rating = 16
    s.p.cables = s.p.cables.slice(0, 2)
    expect(says(s.p, 'mx')).toEqual([])
    s.p.cables[1].spec = { type: 'te', csa: 4 }
    const [x] = says(s.p, 'mx')
    expect(x).toMatchObject({ key: `mx:${c.id}`, level: 'info', text: 'Its cables are in 2 sizes: 2.5 and 4 mm². A certificate has room for one, so say so in its remarks.', mark: { of: ['2.5', '4'] } })
    c.test.remarks = 'Socket 4 and 5 not found.'
    expect(says(s.p, 'mx')).toHaveLength(1)
    x.fix!.do(s.p)
    expect(c.test.remarks).toBe('Socket 4 and 5 not found. Cables of 2.5 and 4 mm².')
    expect(says(s.p, 'mx')).toEqual([])
    c.test.remarks = 'Last leg in 4mm2 SWA'
    expect(says(s.p, 'mx')).toEqual([])
  })
  it('and where all of it is another size than the circuit is down as, which the certificate would have wrong', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'radial20')
    addPoint(s.p, 'socket2', s.at(2, 1), c.id)
    addPoint(s.p, 'socket2', s.at(3, 1), c.id)
    for (const k of s.p.cables) k.spec = { type: 'te', csa: 4 }
    expect(says(s.p, 'mx')).toMatchObject([{ key: `mx:${c.id}`, level: 'info', mark: { of: ['4', '2.5'] }, text: 'Its cable is 4 mm² all the way, but the circuit is down as 2.5 mm², and that is what a certificate gives. Make the two the same.' }])
    expect(says(s.p, 'mx')[0].fix).toBeUndefined()
    c.csa = 4
    expect(says(s.p, 'mx')).toEqual([])
  })
  it('not where the checks of the circuit say that one of the sizes is too small', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'radial32')
    addPoint(s.p, 'socket2', s.at(2, 1), c.id)
    addPoint(s.p, 'socket2', s.at(3, 1), c.id)
    s.p.cables[1].spec = { type: 'te', csa: 1.5 }
    expect(says(s.p, 'mx')).toEqual([])
  })

  it('lights on more than 16 A: a circuit of them, or some on one for sockets with no fuse before them', () => {
    const s = place()
    const l = addCircuit(s.p, s.cu.id, 'lights')
    addPoint(s.p, 'light', s.at(4, 4, 2.4), l.id)
    const { c, on } = ring(s, 2)
    expect(says(s.p, 'cl')).toEqual([])
    l.ocpd.rating = 16
    expect(says(s.p, 'cl')).toEqual([])
    l.ocpd.rating = 20
    expect(says(s.p, 'cl')).toMatchObject([{ key: `cl:${l.id}`, level: 'warn', reg: '559.5.1.204', text: 'A lighting circuit is limited to 16 A with ordinary lampholders, and this one is 20 A.' }])
    l.ocpd.rating = 6
    const fused = addPoint(s.p, 'fcu', s.at(5, 5), c.id, pt(on[0]))
    addPoint(s.p, 'outside-light', s.at(6, 5, 2.2), c.id, pt(fused))
    expect(says(s.p, 'cl')).toEqual([])
    addPoint(s.p, 'outside-light', s.at(7, 5, 2.2), c.id, pt(on[1]), { label: 'Garage light' })
    expect(texts(s.p, 'cl')).toEqual(['Garage light is on this 32 A circuit with no fuse before it. Ordinary lampholders are limited to 16 A: a fused spur with a 3 A fuse is usual.'])
  })
  it('not lamp posts, which have a fuse in the foot of each', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'site-power')
    addPoint(s.p, 'lamp-post', s.at(5, 5), c.id)
    expect(says(s.p, 'cl')).toEqual([])
  })

  it('the phases of a circuit: more than its board has, and what only goes on one', () => {
    const s = place()
    const m = addCircuit(s.p, s.cu.id, 'motor')
    expect(says(s.p, 'c3')).toEqual([])
    m.phase = '3P'
    expect(says(s.p, 'c3')).toMatchObject([{ key: `c3:${m.id}`, level: 'warn', text: 'This circuit is three-phase, and Consumer unit is a single-phase board. One of the two is out.' }])
    s.cu.phases = 3
    addPoint(s.p, 'commando', s.at(3, 3), m.id)
    expect(says(s.p, 'c3')).toEqual([])
    const x = addPoint(s.p, 'socket2', s.at(4, 3), m.id)
    expect(says(s.p, 'c3')).toMatchObject([{ target: { t: 'point', id: x.id }, text: 'Double socket is on this three-phase circuit. A 13 A socket goes on a circuit of one phase.' }])
    const { c } = ring(s, 2)
    c.phase = '3P'
    // in twin and earth its own checks have said so
    expect(calcAll(saved(s.p)).get(c.id)!.issues.map((i) => i.code)).toContain('method')
    expect(says(s.p, 'c3').map((q) => q.circuitId)).toEqual([m.id])
    Object.assign(c, { cable: 'singles70', method: 'B' })
    expect(texts(s.p, 'c3')).toContain('This ring is down as three-phase. A ring for 13 A sockets is on one phase.')
  })
})

describe('chargers, and what gives power back', () => {
  it('a charger with something else on its circuit, and not with the switch beside it', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'ev')
    const iso = addPoint(s.p, 'isolator', s.at(2, 2), c.id)
    addPoint(s.p, 'ev', s.at(3, 2), c.id, pt(iso))
    expect(says(s.p, 'e2', 'e3')).toEqual([])
    const l = addPoint(s.p, 'outside-light', s.at(4, 2), c.id, pt(iso), { label: 'Car port light' })
    expect(says(s.p, 'e2', 'e3')).toMatchObject([{ key: `e3:${c.id}`, level: 'warn', reg: '722.311', target: { t: 'point', id: l.id }, text: 'The charge point shares its circuit with Car port light. A car charger needs a circuit to itself.' }])
  })
  it('two chargers on one circuit, once there is an RCD for them at all', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'ev')
    addPoint(s.p, 'ev', s.at(3, 2), c.id)
    addPoint(s.p, 'ev', s.at(5, 2), c.id)
    expect(says(s.p, 'e2')).toMatchObject([{ key: `e2:${c.id}`, level: 'info', text: '2 charge points are on this circuit. Each one needs a 30 mA RCD and a breaker of its own, unless it has them built in.' }])
    // with none, its own checks say that first
    c.rcd = false
    expect(says(s.p, 'e2')).toEqual([])
  })
  it('one RCD for a charger and for other circuits is said once for the board, and not where the charger has its own', () => {
    const s = place()
    Object.assign(s.cu, { mainType: 'rcd', mainIdn: 30, mainRcdType: 'A' })
    const c = addCircuit(s.p, s.cu.id, 'ev', { rcd: false })
    addPoint(s.p, 'ev', s.at(3, 2), c.id)
    expect(says(s.p, 'e2')).toEqual([])
    const r = addCircuit(s.p, s.cu.id, 'radial20', { rcd: false })
    addPoint(s.p, 'socket2', s.at(4, 4), r.id)
    expect(says(s.p, 'e2')).toMatchObject([{ key: `e2:${s.cu.id}`, mark: { of: [c.id] }, text: 'One RCD covers a charge point and 1 other circuit. Each charge point needs a 30 mA RCD of its own, unless it has one built in.' }])
    // a sub-main counts as what is on the board it goes to
    const sub = addCircuit(s.p, s.cu.id, 'submain')
    const g = addBoard(s.p, s.at(8, 7, 1.5), { fedBy: sub.id })
    addCircuit(s.p, g.id, 'lights', { rcd: false })
    expect(texts(s.p, 'e2')).toEqual([expect.stringMatching(/^One RCD covers a charge point and 2 other circuits\. /)])
    c.rcd = true
    expect(says(s.p, 'e2')).toEqual([])
  })
  it('an RCD on the way to a garage with nothing in it but the charger is its own', () => {
    const s = place()
    const sub = addCircuit(s.p, s.cu.id, 'submain', { rcd: true })
    const g = addBoard(s.p, s.at(8, 7, 1.5), { fedBy: sub.id })
    addPoint(s.p, 'ev', s.at(3, 2), addCircuit(s.p, g.id, 'ev', { rcd: false }).id)
    expect(says(s.p, 'e2')).toEqual([])
    addPoint(s.p, 'light', s.at(4, 4, 2.4), addCircuit(s.p, g.id, 'lights', { rcd: false }).id)
    expect(says(s.p, 'e2')).toMatchObject([{ key: `e2:${s.cu.id}:${sub.id}`, target: { t: 'circuit', id: sub.id } }])
  })
  it('solar on a circuit with sockets, and not with the battery beside it', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'solar')
    addPoint(s.p, 'inverter', s.at(2, 2), c.id)
    addPoint(s.p, 'battery', s.at(3, 2), c.id)
    expect(says(s.p, 'e3')).toEqual([])
    addPoint(s.p, 'socket2', s.at(4, 2), c.id)
    expect(says(s.p, 'e3')).toMatchObject([{ key: `e3:${c.id}`, level: 'warn', reg: '551.7.2', text: 'PV inverter and Battery storage share their circuit with Double socket. The cable can then carry more than its breaker lets by, so a circuit of its own is usual.' }])
  })
})

describe('the floor that a circuit goes over', () => {
  /** So many sockets on one circuit, spread along a room. */
  const sockets = (s: ReturnType<typeof place>, c: Circuit, n: number, y = 1) => Array.from({ length: n }, (_, i) => addPoint(s.p, 'socket2', s.at(1 + i * 1.5, y), c.id))
  it('is too much for one ring over 100 m², and for one radial over 75 or 50', () => {
    const s = place(12, 10)
    const c = addCircuit(s.p, s.cu.id, 'ring')
    sockets(s, c, 4)
    expect(says(s.p, 'ca')).toMatchObject([{ key: `ca:${c.id}`, level: 'warn', measured: true, text: 'This ring serves about 120 m² of floor. 100 m² is the usual most for one.' }])
    const small = place(9.9, 10)
    sockets(small, addCircuit(small.p, small.cu.id, 'ring'), 4)
    expect(says(small.p, 'ca')).toEqual([])
    small.p.circuits[0].kind = 'radial'
    expect(texts(small.p, 'ca')).toEqual(['This radial serves about 99 m² of floor. 75 m² is the usual most for one.'])
    small.p.circuits[0].ocpd.rating = 20
    expect(texts(small.p, 'ca')).toEqual(['This radial serves about 99 m² of floor. 50 m² is the usual most for one.'])
  })
  it('is shared by the circuits that have sockets in the same room', () => {
    const s = place(15, 12)
    const [a, b] = [addCircuit(s.p, s.cu.id, 'ring'), addCircuit(s.p, s.cu.id, 'ring')]
    sockets(s, a, 4)
    expect(says(s.p, 'ca')).toHaveLength(1)
    sockets(s, b, 4, 5)
    expect(says(s.p, 'ca')).toEqual([])
  })
  it('goes by the floor whichever way round the room was drawn', () => {
    const s = place(12, 10)
    sockets(s, addCircuit(s.p, s.cu.id, 'ring'), 4)
    const was = texts(s.p, 'ca')
    s.l.rooms[0].poly.reverse()
    expect(was).toHaveLength(1)
    expect(texts(s.p, 'ca')).toEqual(was)
  })
  it('leaves out what another room takes up in the middle of it', () => {
    const s = place(12, 10)
    sockets(s, addCircuit(s.p, s.cu.id, 'ring'), 4)
    expect(says(s.p, 'ca')).toHaveLength(1)
    addRoom(s.p, s.b.id, s.l.id, rectPoly(v(5, 4), v(10, 9)), 'store')
    expect(says(s.p, 'ca')).toEqual([])
  })
  it('is only good to know in an office, where the load is what counts, and is nothing for one socket by itself', () => {
    const s = place(15, 10, 'commercial')
    const c = addCircuit(s.p, s.cu.id, 'ring')
    sockets(s, c, 4)
    expect(says(s.p, 'ca')).toMatchObject([{ level: 'info', text: 'This ring serves about 150 m² of floor. In a home 100 m² is the usual most for one. Here it goes by what will be plugged in.' }])
    const one = place(12, 10)
    sockets(one, addCircuit(one.p, one.cu.id, 'radial20'), 1)
    expect(says(one.p, 'ca')).toEqual([])
  })
})

describe('the circuits of a board together', () => {
  it('sockets behind a type AC RCD: one line for the board, and none for one with nothing but an immersion', () => {
    const s = place()
    const im = addCircuit(s.p, s.cu.id, 'immersion', { rcdType: 'AC' })
    addPoint(s.p, 'immersion', s.at(1, 1), im.id)
    expect(says(s.p, 'rt')).toEqual([])
    const [a, b] = [ring(s, 2, { rcdType: 'AC', name: 'Kitchen' }).c, ring(s, 2, { rcdType: 'AC', name: 'Upstairs' }).c]
    expect(says(s.p, 'rt')).toMatchObject([{ key: `rt:${s.cu.id}`, level: 'warn', reg: '531.3.3', mark: { of: [a.id, b.id] }, text: expect.stringMatching(/^A type AC RCD covers the sockets of 2 circuits here: Kitchen and Upstairs\. /) }])
  })
  it('a type B RCD behind one of another type', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'ev', { rcdType: 'B' })
    addPoint(s.p, 'ev', s.at(3, 2), c.id)
    expect(says(s.p, 'rt')).toEqual([])
    Object.assign(s.cu, { mainType: 'rcd', mainIdn: 100, mainRcdType: 'A' })
    expect(says(s.p, 'rt')).toMatchObject([{ key: `rt:${c.id}`, level: 'warn', text: expect.stringMatching(/^Its type B RCD is behind one of type A, /) }])
    s.cu.mainRcdType = 'B'
    expect(says(s.p, 'rt')).toEqual([])
  })
  it('a hook-up on the earth of a PME supply, once somebody has said it is one, and not with a rod beside it', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'site-power')
    for (const x of [2, 3]) addPoint(s.p, 'hook-up', s.at(x, 5), c.id)
    expect(says(s.p, 'hk')).toEqual([])
    s.p.supply.said = ['earthing']
    expect(says(s.p, 'hk')).toMatchObject([{ key: `hk:${s.cu.id}`, level: 'info', reg: '708.411.4', text: 'If 2 × Socket pedestal are for caravans, the earth of this PME supply must not go to them: use an earth electrode (TT), and a 30 mA RCD for each.' }])
    s.p.premises = 'commercial'
    expect(says(s.p, 'hk')).toMatchObject([{ level: 'warn' }])
    addPoint(s.p, 'earth-rod', s.at(4, 5))
    expect(says(s.p, 'hk')).toEqual([])
  })
  it('circuits with nothing on them, once most of the board has been drawn', () => {
    const s = place()
    const [a] = [addCircuit(s.p, s.cu.id, 'ring'), addCircuit(s.p, s.cu.id, 'cooker')]
    // both are empty yet: somebody has only just begun
    expect(says(s.p, 'c0')).toEqual([])
    addPoint(s.p, 'socket2', s.at(1, 1), a.id)
    expect(says(s.p, 'c0')).toMatchObject([{ key: `c0:${s.cu.id}`, level: 'info', text: 'Nothing is drawn on 1 of its 2 circuits: Cooker. Put what it feeds on the plan, or name a spare way Spare.' }])
    const cooker = s.p.circuits[1]
    // one whose name has been rubbed out goes by its number
    cooker.name = ''
    expect(says(s.p, 'c0')[0].text).toContain('1 of its 2 circuits: Circuit 2. ')
    cooker.name = 'Spare'
    expect(says(s.p, 'c0')).toEqual([])
    Object.assign(cooker, { name: 'Cooker', test: { zs: 0.5 } })
    expect(says(s.p, 'c0')).toEqual([])
    Object.assign(cooker, { test: {}, lengthOverride: 12 })
    expect(says(s.p, 'c0')).toEqual([])
  })
  it('one that feeds another board has that on it', () => {
    const s = place()
    addPoint(s.p, 'socket2', s.at(1, 1), addCircuit(s.p, s.cu.id, 'ring').id)
    const sub = addCircuit(s.p, s.cu.id, 'submain')
    expect(says(s.p, 'c0')).toHaveLength(1)
    addBoard(s.p, s.at(8, 7, 1.5), { fedBy: sub.id })
    expect(says(s.p, 'c0')).toEqual([])
  })
})

describe('something to turn it off with', () => {
  it('one line for a building, for all that has nothing within reach on its own circuit', () => {
    const s = place()
    const h = addCircuit(s.p, s.cu.id, 'heating')
    addPoint(s.p, 'boiler', s.at(2, 2, 1.4), h.id)
    const w = addCircuit(s.p, s.cu.id, 'shower')
    addPoint(s.p, 'shower', s.at(7, 6, 1.8), w.id)
    expect(says(s.p, 'mi')).toMatchObject([{ key: `mi:${s.b.id}`, level: 'info', text: 'Nothing is drawn beside Boiler supply and Electric shower to turn each of them off. A switch or a fused spur within reach is usual.' }])
    addPoint(s.p, 'fcu', s.at(2.5, 2, 1.2), h.id)
    // on another circuit it turns off something else
    const cord = addPoint(s.p, 'pull-cord-45', s.at(6, 6, 2.4), h.id)
    expect(texts(s.p, 'mi')).toEqual(['Nothing is drawn beside Electric shower to turn it off. A switch or a fused spur within reach is usual.'])
    cord.circuitId = w.id
    expect(says(s.p, 'mi')).toEqual([])
    cord.x = 1
    expect(says(s.p, 'mi')).toHaveLength(1)
  })
  it('nothing about what is not wired yet, or what plugs in', () => {
    const s = place()
    addPoint(s.p, 'boiler', s.at(2, 2, 1.4))
    const { c, on } = ring(s, 2)
    addPoint(s.p, 'extractor', s.at(2, 3, 2), c.id, pt(on[0]))
    expect(says(s.p, 'mi')).toEqual([])
  })
})

describe('all of them', () => {
  /** A house with a good deal wrong with it. */
  const wrong = () => {
    const s = place(12, 10)
    const { c, on } = ring(s, 3, { rcdType: 'AC' })
    addPoint(s.p, 'immersion', s.at(5, 5), c.id, pt(on[0]))
    addPoint(s.p, 'ev', s.at(6, 5), c.id, pt(on[1]))
    addPoint(s.p, 'outside-light', s.at(6, 6), c.id, pt(on[2]))
    addCircuit(s.p, s.cu.id, 'lights10', { name: 'Loft' })
    return s
  }
  it('have a key each, of the rule and what it is about, that a new name, a move or a new figure does not change', () => {
    const { p, b, l } = wrong()
    copyFloor(p, b.id, l.id, { wiring: 'new' })
    addLevel(p, b.id)
    const was = circuitLooks(saved(p))
    const ids = new Set([...p.buildings, ...p.boards, ...p.circuits, ...p.points].map((x) => x.id))
    expect(was.length).toBeGreaterThan(5)
    expect(new Set(was.map((x) => x.key)).size).toBe(was.length)
    for (const x of was) {
      const [kind, ...about] = x.key.split(':')
      expect(kind).toBe(x.kind)
      expect(about.every((id) => ids.has(id)), x.key).toBe(true)
      expect(x.text.length, x.text).toBeLessThanOrEqual(175)
    }
    for (const x of p.circuits) Object.assign(x, { name: `${x.name} again`, color: '#123456' })
    for (const x of p.points) x.x += 0.05
    b.levels[0].rooms[0].name = 'Lounge'
    expect(circuitLooks(saved(p)).map((x) => x.key)).toEqual(was.map((x) => x.key))
  })
  it('say nothing of a new job, of one with only walls, or of a board with nothing on it', () => {
    expect(circuitLooks(saved(newProject('t')))).toEqual([])
    const s = place()
    expect(circuitLooks(saved(s.p))).toEqual([])
    s.p.boards = []
    expect(circuitLooks(saved(s.p))).toEqual([])
  })
  it('go by the job as it is now: what is put right is gone, and a circuit taken off takes its own with it', () => {
    const { p } = wrong()
    const before = circuitLooks(saved(p))
    const ring = p.circuits[0]
    ring.rcdType = 'A'
    const after = circuitLooks(saved(p))
    expect(before.filter((x) => x.kind === 'rt')).toHaveLength(1)
    expect(after.filter((x) => x.kind === 'rt')).toEqual([])
    p.points = p.points.filter((x) => x.kind.startsWith('socket'))
    p.cables = []
    connect(p, ring.id, { t: 'b', id: ring.boardId }, pt(p.points[0]))
    p.circuits = [ring]
    expect(circuitLooks(saved(p)).map((x) => x.kind)).toEqual(['ca'])
  })
})
