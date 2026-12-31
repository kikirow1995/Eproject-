import { freeze } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, rot, v } from '../../geom/geom'
import { addAsset, addBoard, addCircuit, addPoint, addRoom, newBuilding, newProject } from '../../model/ops'
import type { Asset, Board, PatRecord, Project, Supply } from '../../model/types'
import { siteFaults } from '../faults'
import { boardChecks, boardLooks } from './boards'
import type { LookKind } from './table'

/** A place with one room, and a board in it that somebody has said the main switch of. */
function place(premises: Project['premises'] = 'domestic', main: Partial<Board> = { mainType: 'switch', mainRating: 100 }) {
  const p = newProject('t')
  p.premises = premises
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(9, 8)), 'living')
  const at = (x: number, y: number, h = 0.45) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle: 0 })
  const cu = addBoard(p, at(0.2, 0.2, 1.5), main)
  return { p, b, l, at, cu }
}
const saved = (p: Project) => freeze(structuredClone(p), true)
const says = (p: Project, ...kinds: LookKind[]) => boardLooks(saved(p)).filter((x) => kinds.includes(x.kind))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)
/** Somebody has put these in. */
const supply = (p: Project, x: Partial<Supply>, said: Supply['said'] = ['earthing', 'phases', 'ze', 'pfc', 'fuse', 'tailsCsa', 'earthCsa', 'bondCsa']) => Object.assign(p.supply, { said, bondWater: true, ...x })
/** Another building across the garden, with a board in it fed from the first. */
function garage(s: ReturnType<typeof place>, feed: { cpc?: number; rating?: number } = {}, main: Partial<Board> = {}) {
  const b = newBuilding('Garage', v(20, 0))
  s.p.buildings.push(b)
  addRoom(s.p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(5, 3)), 'garage')
  const sub = addCircuit(s.p, s.cu.id, 'submain')
  sub.cpc = feed.cpc ?? 16
  sub.ocpd.rating = feed.rating ?? 63
  const g = addBoard(s.p, { buildingId: b.id, levelId: b.levels[0].id, x: 1, y: 0.2, h: 1.5, angle: 0 }, { name: 'Garage board', fedBy: sub.id, ...main })
  return { b, sub, g }
}

describe('what a board comes to', () => {
  it('has the keys and the words that the page of the circuits has always had', () => {
    const { p, cu } = place()
    cu.spd = false
    cu.ways = 2
    expect(boardChecks(p, cu)).toEqual([])
    for (const t of ['shower', 'cooker', 'ev', 'shower']) addCircuit(p, cu.id, t, { way: t === 'cooker' ? 1 : undefined } as never)
    p.circuits.forEach((c, i) => (c.way = [1, 1, 2, 3][i]))
    const [demand, ways, spd, twice] = boardChecks(p, cu)
    expect(demand).toMatchObject({ key: `b:demand:${cu.id}`, kind: 'b:demand', level: 'warn', reg: '311.1' })
    expect(demand.text).toMatch(/^Estimated demand \d+ A is above the 100 A that feeds this board\.$/)
    expect(demand.more).toMatch(/^The estimate uses simple On-Site Guide style diversity, which is cautious\. Assess the real load\. The car charger is counted in full: /)
    expect(ways).toMatchObject({ key: `b:ways:${cu.id}`, level: 'warn', text: '3 ways are used, and this board has 2.', more: 'Fit a bigger board, or put the number of ways right on it.' })
    expect(spd).toMatchObject({ key: `b:spd:${cu.id}`, level: 'info', reg: '443.4.1' })
    expect(twice).toMatchObject({ key: `b:twice:${cu.id}`, level: 'info', text: 'Way 1 has more than one circuit. Open a circuit to give it a number of its own.' })
    // the list has each of them too, without what there is only room for on the page
    const all = says(p, 'b:demand', 'b:ways', 'b:spd', 'b:twice')
    expect(all.map((x) => x.key)).toEqual([demand, ways, spd, twice].map((x) => x.key))
    expect(all.every((x) => !('more' in x) && x.title === cu.name)).toBe(true)
  })
  it('a charger that turns itself down is only good to know, once that is enough', () => {
    const { p, cu } = place()
    for (const t of ['shower', 'cooker']) addCircuit(p, cu.id, t)
    const c = addCircuit(p, cu.id, 'ev')
    const over = says(p, 'b:demand').length
    c.loadManaged = true
    p.supply.fuseRating = 80
    expect(over).toBe(0)
    expect(says(p, 'b:demand')).toEqual([])
    expect(says(p, 'b:managed')).toMatchObject([{ key: `b:managed:${cu.id}`, level: 'info', text: expect.stringMatching(/^Car charger (turned down to \d+ A|paused) when everything else is on/) }])
  })
  it('uneven phases: only a good deal of load, a good way apart', () => {
    const { p, cu } = place('commercial', { phases: 3, mainRating: 100 })
    const on = (phase: 'L1' | 'L2' | 'L3', rating: number) => addCircuit(p, cu.id, 'radial32', { phase, ib: rating, kind: 'other' })
    on('L1', 30)
    on('L2', 10)
    expect(says(p, 'pb')).toEqual([])
    on('L1', 30)
    on('L3', 12)
    // on a supply of one phase it is that which is to be put right, and it has been said
    expect(says(p, 'pb', 'ph').map((x) => x.kind)).toEqual(['ph'])
    p.supply.phases = 3
    expect(says(p, 'pb')).toMatchObject([{ key: `pb:${cu.id}`, level: 'info', mark: { n: [50] }, text: 'The load is uneven: about 60 A on L1, 10 A on L2 and 12 A on L3. Moving a circuit or two would even it out.' }])
    on('L2', 25)
    on('L3', 20)
    expect(says(p, 'pb')).toEqual([])
  })
})

describe('the RCDs of a board', () => {
  it('one of 30 mA over all of three circuits or more: to check at the supply, good to know on the board of a garage', () => {
    const s = place('domestic', { mainType: 'rcd', mainRating: 80, mainIdn: 30 })
    addCircuit(s.p, s.cu.id, 'ring', { rcd: false })
    addCircuit(s.p, s.cu.id, 'lights', { rcd: false })
    expect(says(s.p, 'br')).toEqual([])
    const c = addCircuit(s.p, s.cu.id, 'cooker', { rcd: false })
    expect(says(s.p, 'br')).toMatchObject([{ key: `br:${s.cu.id}`, level: 'warn', reg: '314.1', text: 'One RCD covers every circuit on this board: when it trips, everything goes off, the lights with it.' }])
    c.rcd = true
    expect(says(s.p, 'br')).toEqual([])
    c.rcd = false
    s.cu.mainIdn = 100
    expect(says(s.p, 'br')).toEqual([])
    // with no figure put in it is not known to be of 30 mA
    delete s.cu.mainIdn
    expect(says(s.p, 'br')).toEqual([])
    const { g } = garage(s, {}, { mainType: 'rcd', mainRating: 63, mainIdn: 30 })
    for (const t of ['ring', 'radial20', 'immersion']) addCircuit(s.p, g.id, t, { rcd: false })
    expect(says(s.p, 'br')).toMatchObject([{ key: `br:${g.id}`, level: 'info', text: 'One RCD covers every circuit on this board: when it trips, everything goes off.' }])
  })
  it('one behind another that is no bigger, or bigger and not delayed: one line for the board', () => {
    const s = place('domestic', { mainType: 'rcd', mainRating: 80, mainIdn: 30 })
    const [a, b] = [addCircuit(s.p, s.cu.id, 'ring', { rcd: false, name: 'Sockets' }), addCircuit(s.p, s.cu.id, 'shower', { rcd: false })]
    expect(says(s.p, 'bs')).toEqual([])
    a.rcd = true
    expect(says(s.p, 'bs')).toMatchObject([{ key: `bs:${s.cu.id}`, level: 'info', reg: '536.4.1.4', mark: { of: [a.id], n: [30] }, text: 'Sockets has a 30 mA RCD of its own behind another of 30 mA. Either may trip first, and the one further back takes more off with it.' }])
    b.rcd = true
    expect(texts(s.p, 'bs')).toEqual([expect.stringMatching(/^2 circuits here have a 30 mA RCD of their own behind another of 30 mA\. /)])
    s.cu.mainIdn = 100
    expect(texts(s.p, 'bs')).toEqual([expect.stringMatching(/ behind one of 100 mA with no time delay down for it\. /)])
    s.cu.mainDelay = 130
    expect(says(s.p, 'bs')).toEqual([])
  })
  it('the button of the main one, where its time is down', () => {
    const s = place('domestic', { mainType: 'rcd', mainRating: 80, mainIdn: 30 })
    const c = addCircuit(s.p, s.cu.id, 'ring', { rcd: false })
    expect(says(s.p, 'bt')).toEqual([])
    c.test.rcdMs = 24
    expect(says(s.p, 'bt')).toMatchObject([{ key: `bt:${s.cu.id}`, level: 'info' }])
    c.test.rcdButton = false
    expect(says(s.p, 'bt')).toEqual([])
  })
})

describe('a board and what feeds it', () => {
  it('three phases on a supply of one', () => {
    const s = place('commercial', { phases: 3, mainRating: 100 })
    expect(texts(s.p, 'ph')).toEqual(['This board is three-phase, and the supply is worked out as single-phase until somebody says. Put in which it is, under Supply.'])
    supply(s.p, { phases: 1 })
    expect(says(s.p, 'ph')).toMatchObject([{ key: `ph:${s.cu.id}`, level: 'warn', text: 'This board is three-phase, and the supply is down as single-phase. One of the two is out.' }])
    s.p.supply.phases = 3
    expect(says(s.p, 'ph')).toEqual([])
  })
  it('a main switch smaller than what is before it, where both are somebody’s word', () => {
    const s = place('domestic', { mainType: 'rcd', mainRating: 63, mainIdn: 30 })
    // the 100 A that a new job starts with is nobody's
    expect(says(s.p, 'ms')).toEqual([])
    supply(s.p, { fuseRating: 80 })
    expect(says(s.p, 'ms')).toMatchObject([{ key: `ms:${s.cu.id}`, level: 'warn', reg: '536.4.202', text: 'The main RCD is 63 A, and the main fuse of 80 A would not protect it from overload. It is usually rated at no less than the fuse or breaker before it.' }])
    s.cu.mainRating = 80
    expect(says(s.p, 'ms')).toEqual([])
    s.cu.mainRating = 63
    s.cu.said = false
    expect(says(s.p, 'ms')).toEqual([])
    // what is typed in for a switch-fuse is the fuse in it, whatever its main switch was left as
    Object.assign(s.cu, { said: true, kind: 'switch-fuse', mainType: 'switch' })
    expect(says(s.p, 'ms', 'sm')).toEqual([])
  })
  it('a switch in a garage that is bigger than what feeds it is as it should be; a breaker there never trips first', () => {
    const s = place()
    const { g } = garage(s, { rating: 40 }, { mainType: 'switch', mainRating: 100 })
    expect(says(s.p, 'ms', 'sm')).toEqual([])
    g.mainRating = 32
    expect(texts(s.p, 'ms', 'sm')).toEqual([expect.stringMatching(/^The main switch is 32 A, and the 40 A that feeds this board would not protect it from overload\./)])
    Object.assign(g, { mainType: 'mcb', mainRating: 63 })
    expect(says(s.p, 'ms', 'sm')).toMatchObject([{ key: `sm:${g.id}`, level: 'info', text: 'The main breaker is 63 A, and the 40 A that feeds this board is smaller, so it always trips first. What the board can carry goes by the smaller one.' }])
    // what it is set to is what counts
    g.mainFuse = 40
    expect(says(s.p, 'ms', 'sm')).toEqual([])
  })
  it('a breaker that feeds a board, no bigger than the biggest on it', () => {
    const s = place()
    const { g } = garage(s, { rating: 32 })
    addCircuit(s.p, g.id, 'radial20')
    expect(says(s.p, 'gr')).toEqual([])
    addCircuit(s.p, g.id, 'radial32', { name: 'Shed sockets' })
    expect(says(s.p, 'gr')).toMatchObject([{ key: `gr:${g.id}`, level: 'info', mark: { n: [32, 32] }, text: 'The 32 A that feeds this board is no bigger than the 32 A of Shed sockets. A fault on that may take the whole board off.' }])
    expect(says(s.p, 'gr')[0].reg).toBeUndefined()
  })
  it('a thin earth to another building on a PME supply, unless it has an electrode', () => {
    const s = place()
    const { sub, b } = garage(s, { cpc: 6 })
    expect(says(s.p, 'ob')).toEqual([])
    supply(s.p, { earthing: 'TN-C-S (PME)' })
    expect(says(s.p, 'ob')).toMatchObject([{ level: 'info', reg: '544.1.1', text: expect.stringMatching(/^The supply is PME, and the earth to this building is 6 mm²\. /) }])
    const rod = addPoint(s.p, 'earth-rod', { buildingId: s.b.id, levelId: s.l.id, x: 18, y: 1, h: 0.1, angle: 0 })
    // three metres from the board, across the garden
    expect(says(s.p, 'ob')).toEqual([])
    rod.x = 0
    expect(says(s.p, 'ob')).toHaveLength(1)
    sub.cpc = 10
    expect(says(s.p, 'ob')).toEqual([])
    // on a board of the same building it is an earth like any other
    sub.cpc = 6
    s.p.points = []
    expect(says(s.p, 'ob')).toHaveLength(1)
    b.origin = v(0, 0)
    s.p.boards[1].buildingId = s.b.id
    s.p.boards[1].levelId = s.l.id
    expect(says(s.p, 'ob')).toEqual([])
  })
  it('long tails, measured along the walls whichever way the building stands, and up or down', () => {
    const s = place()
    const meter = addBoard(s.p, s.at(0, 0, 1.5), { kind: 'meter', name: 'Meter' })
    s.p.boards.reverse()
    s.cu.x = 2.9
    s.cu.y = 0
    expect(says(s.p, 'mt')).toEqual([])
    Object.assign(s.cu, { x: 3, y: 2.5, h: 1.8 })
    expect(says(s.p, 'mt')).toMatchObject([{ key: `mt:${s.cu.id}`, level: 'info', measured: true, text: 'The tails from the meter to this board are about 5.8 m. Over 3 m or so most distributors want a switch-fuse at the meter.' }])
    const straight = texts(s.p, 'mt')
    for (const x of [meter, s.cu]) Object.assign(x, rot(v(x.x, x.y), Math.PI / 6), { angle: x.angle + Math.PI / 6 })
    expect(texts(s.p, 'mt')).toEqual(straight)
    const fuse = addBoard(s.p, s.at(0.3, 0, 1.5), { kind: 'switch-fuse', name: 'Switch-fuse' })
    expect(says(s.p, 'mt')).toEqual([])
    fuse.kind = 'consumer-unit'
    expect(says(s.p, 'mt').map((x) => x.key)).toEqual([`mt:${s.cu.id}`])
  })
})

describe('the readings on a board', () => {
  it('some of its circuits tested and some not, with things on them: once for the board', () => {
    const s = place()
    const [a, b, , d] = ['ring', 'cooker', 'immersion', 'lights'].map((t) => addCircuit(s.p, s.cu.id, t))
    addPoint(s.p, 'socket2', s.at(1, 1), a.id)
    addPoint(s.p, 'cooker-switch', s.at(2, 1), b.id)
    addPoint(s.p, 'light', s.at(2, 2, 2.4), d.id)
    expect(says(s.p, 'nt')).toEqual([])
    a.test.zs = 0.6
    expect(says(s.p, 'nt')).toMatchObject([{ key: `nt:${s.cu.id}`, level: 'info', mark: { of: [b.id, d.id] }, target: { t: 'circuit', id: b.id }, text: '2 of its 4 circuits have no readings yet: Cooker and Lighting.' }])
    // a figure carried over as what to expect is nobody's reading, and N/A is an answer
    Object.assign(b.test, { zs: 0.5, expected: ['zs'] })
    d.test.marks = { zs: 'LIM' }
    expect(texts(s.p, 'nt')).toEqual(['1 of its 4 circuits has no readings yet: Cooker.'])
    delete b.test.expected
    expect(says(s.p, 'nt')).toEqual([])
  })
})

describe('the supply', () => {
  it('nothing about what a new job starts with', () => {
    const { p } = place()
    expect(boardLooks(saved(p)).filter((x) => x.kind.startsWith('s:') || x.kind === 'eb')).toEqual([])
  })
  it('a Ze or an Ipf that does not go with the earthing', () => {
    const { p, cu } = place()
    const ze = (x: Partial<Supply>) => (supply(p, { electrodeRa: undefined, pfc: 1.6, ...x }), says(p, 's:ze-high', 's:ze-low', 's:ze-ra', 's:ipf').map((q) => [q.key, q.level]))
    expect(ze({ earthing: 'TN-C-S (PME)', ze: 0.35 })).toEqual([])
    expect(ze({ earthing: 'TN-C-S (PME)', ze: 0.62 })).toEqual([['s:ze-high', 'warn']])
    expect(says(p, 's:ze-high')).toMatchObject([{ title: 'Supply', target: { t: 'board', id: cu.id }, mark: { n: [0.62], of: ['TN-C-S (PME)'] }, text: 'Ze 0.62 Ω is more than the 0.35 Ω that a TN-C-S (PME) supply should come to. Tell the distributor if it reads that again.' }])
    expect(ze({ earthing: 'TN-S', ze: 0.62 })).toEqual([])
    expect(ze({ earthing: 'TN-S', ze: 0 })).toEqual([['s:ze-low', 'warn']])
    expect(ze({ earthing: 'TT', ze: 0.3 })).toEqual([['s:ze-low', 'warn']])
    expect(ze({ earthing: 'TT', ze: 90, electrodeRa: 20 })).toEqual([['s:ze-ra', 'info']])
    expect(ze({ earthing: 'TT', ze: 24, electrodeRa: 20 })).toEqual([])
    expect(ze({ earthing: 'TN-S', ze: 0.4, pfc: 1600 })).toEqual([['s:ipf', 'warn']])
    expect(ze({ earthing: 'TN-S', ze: 0.1, pfc: 0.6 })).toEqual([['s:ipf', 'warn']])
    expect(ze({ earthing: 'TT', ze: 20, pfc: 0.01 })).toEqual([['s:ipf', 'warn']])
  })
  it('an electrode over 200 Ω is said once, whether it is down as Ra, as Ze or as both', () => {
    const { p } = place()
    supply(p, { earthing: 'TT', ze: 240, electrodeRa: undefined, pfc: 1.6 })
    expect(says(p, 's:ze-high', 's:tt', 's:ze-ra').map((x) => x.key)).toEqual(['s:ze-high'])
    p.supply.electrodeRa = 238
    expect(says(p, 's:ze-high', 's:tt', 's:ze-ra').map((x) => x.key)).toEqual(['s:tt'])
  })
  it('the tails, the earth and the bonding, with the words of the sheet for the supply', () => {
    const { p } = place()
    supply(p, { earthing: 'TN-C-S (PME)', fuseRating: 100, tailsCsa: 16, earthCsa: 6, bondCsa: 6, ze: 0.2 })
    const had = siteFaults(saved(p)).filter((x) => x.key.startsWith('s:'))
    expect(had).toHaveLength(3)
    expect(says(p, 's:tails', 's:earth', 's:bond').map(({ key, text, level, reg, title }) => ({ key, text, level, reg, title }))).toEqual(had.map(({ key, text, level, reg, title }) => ({ key, text, level, reg, title })))
  })
  it('nothing down as bonded, once the supply has been gone into', () => {
    const { p } = place()
    supply(p, { bondWater: false })
    expect(says(p, 'eb')).toMatchObject([{ key: 'eb:job', level: 'info', reg: '411.3.1.2' }])
    p.supply.bondOther = 'None: plastic pipes'
    expect(says(p, 'eb')).toEqual([])
    // on a job from before there was such a box
    delete (p.supply as Partial<Supply>).bondOther
    expect(says(p, 'eb')).toHaveLength(1)
    Object.assign(p.supply, { bondOther: '', bondGas: true })
    expect(says(p, 'eb')).toEqual([])
  })
})

describe('the job as a whole', () => {
  it('a second source of power wants its labels, once for the job', () => {
    const s = place()
    const inv = addPoint(s.p, 'inverter', s.at(1, 1))
    addPoint(s.p, 'battery', s.at(2, 1))
    addAsset(s.p, s.at(3, 1), 'Standby generator', 'plant', { kind: 'generator' })
    expect(says(s.p, 'du')).toMatchObject([{ key: 'du:job', level: 'info', reg: '514.15.1', target: { t: 'point', id: inv.id }, text: 'Power comes from more than the supply here: PV inverter, Battery storage and Standby generator. Dual supply labels go at the meter, at the board, and where each can be turned off.' }])
    s.p.points = []
    expect(says(s.p, 'du')).toMatchObject([{ target: { t: 'asset' } }])
    s.p.assets = []
    expect(says(s.p, 'du')).toEqual([])
  })
  it('no AFDD on any of the socket circuits of a home', () => {
    const s = place()
    const c = addCircuit(s.p, s.cu.id, 'ring')
    expect(says(s.p, 'af')).toEqual([])
    addPoint(s.p, 'socket2', s.at(1, 1), c.id)
    expect(says(s.p, 'af')).toMatchObject([{ key: 'af:job', level: 'info', reg: '421.1.7' }])
    c.afdd = true
    expect(says(s.p, 'af')).toEqual([])
    c.afdd = false
    s.p.premises = 'commercial'
    expect(says(s.p, 'af')).toEqual([])
  })
})

describe('a test of an appliance', () => {
  const kettle = (s: ReturnType<typeof place>, rec: Partial<PatRecord>, opts: Partial<Asset> = {}) =>
    addAsset(s.p, s.at(4, 4), 'Kettle', 'appliance', { tag: 'APP-01', pat: [{ date: '2026-05-01', cls: 'I', visual: true, earthOhm: 0.08, irMOhm: 200, result: 'pass', by: 'SC', note: '', ...rec }], ...opts })
  it('that is down as a pass with readings that fail', () => {
    const s = place()
    const a = kettle(s, {})
    expect(says(s.p, 'pi')).toEqual([])
    a.pat[0].irMOhm = 0.3
    expect(says(s.p, 'pi')).toMatchObject([{ key: `pi:${a.id}`, level: 'warn', title: 'APP-01 Kettle', target: { t: 'asset', id: a.id }, mark: { n: [0.3], of: [] }, text: 'This is down as a pass with insulation of 0.3 MΩ, where 1 MΩ is the least.' }])
    // a heater of 3 kW or more is let off with less
    a.elec = { cls: 'I', watts: 3000 }
    expect(says(s.p, 'pi')).toEqual([])
    Object.assign(a.pat[0], { irMOhm: 200, visual: false, polarity: false, fuse: '13' })
    a.elec = { cls: 'I', fuse: 3 }
    expect(texts(s.p, 'pi')).toEqual(['This is down as a pass with a visual inspection that it failed, and its polarity crossed.'])
    // once it has been read off its plate
    a.elec.read = { fuse: true }
    expect(texts(s.p, 'pi')).toEqual(['This is down as a pass with a 13 A fuse, where it needs 3 A, and a visual inspection that it failed.'])
    a.pat[0].result = 'fail'
    expect(says(s.p, 'pi')).toEqual([])
  })
  it('its earth is held to 0.1 Ω and the length of its own lead', () => {
    const s = place()
    const a = kettle(s, { earthOhm: 0.45 })
    expect(says(s.p, 'pi')).toEqual([])
    a.elec = { cls: 'I', lead: { m: 2, csa: 1 } }
    expect(says(s.p, 'pi')).toEqual([])
    a.elec.read = { lead: true }
    expect(texts(s.p, 'pi')).toEqual(['This is down as a pass with an earth of 0.45 Ω, where 0.1 Ω and its lead (0.04 Ω) is the most.'])
    a.elec.lead = { m: 20, csa: 1 }
    expect(says(s.p, 'pi')).toEqual([])
  })
  it('class I with no reading of its earth: one line for the building, however many there are', () => {
    const s = place()
    for (let i = 0; i < 6; i++) kettle(s, { earthOhm: undefined }, { name: `Kettle ${i + 1}` })
    kettle(s, { cls: 'II', earthOhm: undefined }, { name: 'Lamp' })
    expect(says(s.p, 'pi')).toMatchObject([{ key: `pi:${s.b.id}`, level: 'info', text: 'Kettle 1, Kettle 2, Kettle 3 and 3 more are class I and have passed with no earth reading down. Put it in, or say that they have no metal to earth.' }])
  })
})

describe('all of them', () => {
  it('say nothing of a new job, or of one with nothing but walls and a board', () => {
    expect(boardLooks(saved(newProject('t')))).toEqual([])
    expect(boardLooks(saved(place().p))).toEqual([])
  })
  it('have a key each, with nothing in it but the rule and what it is about, and words that fit', () => {
    const s = place('domestic', { mainType: 'rcd', mainRating: 63, mainIdn: 30, phases: 3, spd: false, ways: 1 })
    supply(s.p, { earthing: 'TT', ze: 0.2, pfc: 30, fuseRating: 100, bondWater: false })
    for (const t of ['shower', 'cooker', 'ev', 'ring', 'lights']) addPoint(s.p, 'socket2', s.at(2, 2), addCircuit(s.p, s.cu.id, t, { way: 1, phase: 'L1' }).id)
    s.p.circuits[1].test.rcdMs = 20
    garage(s, { rating: 20, cpc: 2.5 }, { mainType: 'mcb', mainRating: 63 })
    addCircuit(s.p, s.p.boards[1].id, 'radial32')
    addPoint(s.p, 'battery', s.at(3, 3))
    const all = boardLooks(saved(s.p))
    const ids = new Set([...s.p.buildings, ...s.p.boards, ...s.p.circuits, ...s.p.assets].map((x) => x.id))
    expect(all.length).toBeGreaterThan(12)
    expect(new Set(all.map((x) => x.key)).size).toBe(all.length)
    for (const x of all) {
      expect(x.key.startsWith(x.kind), x.key).toBe(true)
      const about = x.key.slice(x.kind.length + 1)
      expect(about === '' || about === 'job' || ids.has(about), x.key).toBe(true)
      expect(x.text.length, x.text).toBeLessThanOrEqual(190)
      expect(x.target.id, x.key).toBeTruthy()
    }
  })
  it('stand for as long as nothing they go by has changed: a reading typed is not all of it over again', () => {
    const s = place()
    addPoint(s.p, 'socket2', s.at(1, 1), addCircuit(s.p, s.cu.id, 'ring').id)
    const was = saved(s.p)
    const [first] = boardLooks(was)
    const next = freeze({ ...was, circuits: was.circuits.map((c) => ({ ...c, test: { ...c.test, zs: 0.5 } })) }, true) as Project
    expect(first.kind).toBe('af')
    expect(boardLooks(next)[0]).toBe(first)
    expect(boardLooks(freeze({ ...next, premises: 'commercial' as const }, true) as Project)).toEqual([])
  })
})
