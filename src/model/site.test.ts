import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { routeOf } from '../elec/routes'
import { rectPoly, v } from '../geom/geom'
import { placeAuto } from './auto'
import { buildSiteDemo } from './demo'
import { addBoard, addBuilding, addRoom, closeRing, connect, newProject, removePoint, ringTail } from './ops'
import { forecast, groups, logDay, overall, percent, startProgress } from './progress'
import { swapKind } from './place'
import { addAssetOfType, addRoad, buildingCode, codeAssets, ensureGrounds, keepRegister, nextAssetCode, notOnRegister, putOnRegister, roadsCrossed, setBuildingCode, staysOn } from './site'
import type { Placed, Project } from './types'

function site() {
  const p = newProject('s')
  p.kind = 'site'
  const a = p.buildings[0]
  addRoom(p, a.id, a.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'commercial', 'A')
  const b = addBuilding(p, 'Block B')
  b.origin = v(20, 0)
  addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(8, 6)), 'commercial', 'B')
  const g = ensureGrounds(p)
  const on = (bd: typeof a, x: number, y: number, h = 0.6): Placed => ({ buildingId: bd.id, levelId: bd.levels[0].id, x, y, h, angle: 0 })
  return { p, a, b, g, on }
}

describe('building and asset codes', () => {
  it('numbers buildings in order, and the open ground on its own', () => {
    const { p, a, b, g } = site()
    expect(buildingCode(p, a)).toBe('B01')
    expect(buildingCode(p, b)).toBe('B02')
    expect(buildingCode(p, g)).toBe('EXT')
    expect(ensureGrounds(p)).toBe(g)
  })

  it('keeps codes tidy and different from one another', () => {
    const { p, a, b } = site()
    setBuildingCode(p, a.id, 'blk a')
    expect(a.code).toBe('BLKA')
    setBuildingCode(p, b.id, 'BLK-A')
    expect(b.code).toBe('BLKA2')
  })

  it('codes each asset for its building and type, counting up', () => {
    const { p, a, b, on } = site()
    setBuildingCode(p, a.id, 'UA')
    const x1 = addAssetOfType(p, on(a, 1, 1), 'distribution-board')
    const x2 = addAssetOfType(p, on(a, 2, 1), 'distribution-board')
    const y1 = addAssetOfType(p, on(b, 1, 1), 'distribution-board')
    const f1 = addAssetOfType(p, on(a, 3, 1), 'fire-panel')
    expect([x1.tag, x2.tag, y1.tag, f1.tag]).toEqual(['UA-DB-001', 'UA-DB-002', 'B02-DB-001', 'UA-FAP-001'])
    expect(nextAssetCode(p, a.id, 'DB')).toBe('UA-DB-003')
    // a code typed in by hand is left alone when the rest are renumbered
    x2.tag = 'LANDLORD-7'
    setBuildingCode(p, a.id, 'A')
    expect(codeAssets(p, true)).toBe(3)
    expect([x1.tag, x2.tag, y1.tag, f1.tag]).toEqual(['A-DB-001', 'LANDLORD-7', 'B02-DB-001', 'A-FAP-001'])
  })
})

describe('out of doors', () => {
  it('puts a lighting column on the register, wired, and keeps the two together', () => {
    const { p, a, g, on } = site()
    addBoard(p, on(a, 0, 3, 1.5))
    const r1 = placeAuto(p, 'lamp-post', on(g, 10, 12))
    const r2 = placeAuto(p, 'lamp-post', on(g, 16, 12))
    keepRegister(p)
    // on a site the board is on the register too, under its own building's code
    expect(p.assets.map((x) => x.tag)).toEqual(['EXT-LC-001', 'EXT-LC-002', 'B01-DB-001'])
    const cols = () => p.assets.filter((x) => x.pointId)
    expect(cols().every((x) => x.kind === 'lighting-column' && x.circuitId === r1.circuitId)).toBe(true)
    expect(p.assets[2].boardId).toBe(p.boards[0].id)
    p.boards[0].name = 'Main panel'
    keepRegister(p)
    expect(p.assets[2].name).toBe('Main panel')
    // one circuit for both, the second looped from the first
    expect(r2.circuitId).toBe(r1.circuitId)
    expect(p.circuits.find((c) => c.id === r1.circuitId)?.cable).toBe('swa90')
    expect(p.cables.some((k) => k.a.id === r1.pointId && k.b.id === r2.pointId)).toBe(true)
    // moved: the record follows
    p.points.find((x) => x.id === r1.pointId)!.x = 11
    keepRegister(p)
    expect(p.assets[0].x).toBe(11)
    // taken away: so is its record
    removePoint(p, r2.pointId)
    keepRegister(p)
    expect(cols().map((x) => x.tag)).toEqual(['EXT-LC-001'])
    // moved indoors, into a building: it takes that building's code
    Object.assign(p.points.find((x) => x.id === r1.pointId)!, { buildingId: a.id, levelId: a.levels[0].id, x: 2, y: 2 })
    keepRegister(p)
    expect(cols()[0].tag).toBe('B01-LC-001')
    expect(p.points.find((x) => x.id === r1.pointId)!.label).toBe('B01-LC-001')
  })

  it('puts panels, cabinets and earth rods on the register of a site, and leaves the one of a house alone', () => {
    const { p, a, g, on } = site()
    const kinds = ['fire-panel', 'data-cabinet', 'alarm-panel', 'air-con']
    const put = () => {
      for (const [i, k] of kinds.entries()) placeAuto(p, k, on(a, 1 + i, 1, 1.5))
      placeAuto(p, 'earth-rod', on(g, 10, 12))
      placeAuto(p, 'boiler', on(a, 6, 1, 1.5))
      keepRegister(p)
    }
    put()
    expect(p.assets.map((x) => [x.name, x.kind])).toEqual([
      ['Fire alarm panel', 'fire-panel'],
      ['Data cabinet', 'comms-rack'],
      ['Intruder alarm panel', 'access-panel'],
      ['Air conditioning unit', 'ahu'],
      ['Earth rod', 'earth-pit'],
    ])
    p.kind = 'house'
    p.assets = []
    p.points = []
    put()
    expect(p.assets).toEqual([])
  })

  it('puts what is drawn in a house on the register once somebody asks, and it stays there until it is taken off', () => {
    const { p, a, on } = site()
    p.kind = 'house'
    addBoard(p, on(a, 0, 3, 1.5))
    for (const [i, k] of ['ev', 'smoke', 'smoke', 'heat', 'boiler', 'socket2', 'shower'].entries()) placeAuto(p, k, on(a, 1 + i, 1, 1.5))
    // the shower may go on it, but is not offered; nobody keeps a record of a socket
    expect(notOnRegister(p).map((x) => [x.kind, x.ids.length])).toEqual([
      ['ev', 1],
      ['heat', 1],
      ['boiler', 1],
      ['smoke', 2],
    ])
    const pt = (kind: string) => p.points.find((x) => x.kind === kind)!
    expect(putOnRegister(p, { pointId: pt('socket2').id })).toBeUndefined()
    const shower = putOnRegister(p, { pointId: pt('shower').id })!
    const boiler = putOnRegister(p, { pointId: pt('boiler').id })!
    expect([shower.name, boiler.name, boiler.tag, boiler.circuitId]).toEqual(['Electric shower', 'Boiler', 'B01-BLR-001', pt('boiler').circuitId])
    // the name on the plan is left as it was, and asking twice makes no second record
    expect(pt('boiler').label).toBe('')
    expect(putOnRegister(p, { pointId: pt('boiler').id })).toBeUndefined()
    keepRegister(p)
    expect(p.assets).toHaveLength(2)
    expect(staysOn(p, boiler)).toBe(false)
    p.assets = p.assets.filter((x) => x.id !== boiler.id)
    keepRegister(p)
    expect(p.assets.map((x) => x.name)).toEqual(['Electric shower'])
    expect(pt('boiler')).toBeDefined()
  })

  it('makes one of an item and the record of it that was placed beside it', () => {
    const { p, a, on } = site()
    p.kind = 'house'
    placeAuto(p, 'ev', on(a, 3, 1, 1.2))
    placeAuto(p, 'smoke', on(a, 6, 4, 2.4))
    const loose = addAssetOfType(p, on(a, 3.4, 1.2), 'ev-post', { make: 'Example EV', serial: 'EV-1' })
    // one placed before the types were listed, for the whole of the alarms
    const system = addAssetOfType(p, on(a, 6, 4.2), 'other', { name: 'Smoke alarm system', category: 'fire', kind: undefined })
    expect(notOnRegister(p).map((x) => x.kind)).toEqual(['smoke'])
    const one = putOnRegister(p, { pointId: p.points[0].id })!
    expect([one.id, one.serial, one.x, one.pointId]).toEqual([loose.id, 'EV-1', 3, p.points[0].id])
    putOnRegister(p, { pointId: p.points[1].id })
    expect(p.assets).toHaveLength(3)
    expect(system.pointId).toBeUndefined()
  })

  it('makes the record of something what that has been changed for', () => {
    const { p, a, g, on } = site()
    placeAuto(p, 'lamp-post', on(g, 10, 12))
    keepRegister(p)
    const pt = p.points[0]
    swapKind(p, pt, 'bollard-light')
    keepRegister(p)
    expect(p.assets.map((x) => [x.name, x.tag, x.kind])).toEqual([['Bollard light', 'EXT-BL-001', 'bollard-light']])
    expect(pt.label).toBe('EXT-BL-001')
    // nobody keeps a record of a socket, unless there is something in it
    placeAuto(p, 'fire-panel', on(a, 1, 1, 1.5))
    placeAuto(p, 'fire-panel', on(a, 2, 1, 1.5))
    keepRegister(p)
    p.assets[1].make = 'Example'
    for (const x of p.points.slice(1)) swapKind(p, x, 'socket2')
    keepRegister(p)
    expect(p.assets.map((x) => [x.name, x.make])).toEqual([
      ['Bollard light', ''],
      ['Double socket', 'Example'],
    ])
    expect(p.points[2].label).toBe('')
  })

  it('has one maker for a board, wherever it is written', () => {
    const { p, a, on } = site()
    addBoard(p, on(a, 0, 3, 1.5))
    const put = (q: Project, fn: (d: Project) => void) =>
      produce(q, (d) => {
        fn(d)
        keepRegister(d)
      })
    const says = (q: Project) => [q.boards[0].make, q.assets[0].make]
    let q = put(p, (d) => void (d.boards[0].make = 'Example'))
    expect(says(q)).toEqual(['Example', 'Example'])
    q = put(q, (d) => void (d.assets[0].make = 'Another'))
    expect(says(q)).toEqual(['Another', 'Another'])
    q = put(q, (d) => void (d.boards[0].make = ''))
    expect(says(q)).toEqual(['', ''])
    // from before the two were one: what is blank is filled in, and what was written differently is left
    const old = (b: string, r: string) => produce(q, (d) => void ((d.boards[0].make = b), (d.assets[0].make = r)))
    expect(says(put(old('', 'Example'), () => {}))).toEqual(['Example', 'Example'])
    expect(says(put(old('Example', 'Example range 2'), () => {}))).toEqual(['Example', 'Example range 2'])
  })

  it('runs a cable between two columns in the ground, and asks how', () => {
    const { p, a, g, on } = site()
    addBoard(p, on(a, 0, 3, 1.5))
    const r1 = placeAuto(p, 'lamp-post', on(g, 10, 12))
    const r2 = placeAuto(p, 'lamp-post', on(g, 16, 12))
    const k = p.cables.find((x) => x.a.id === r1.pointId && x.b.id === r2.pointId)!
    const r = routeOf(p, k, p.circuits.find((c) => c.id === k.circuitId))
    expect(r.outdoor).toBeGreaterThan(5.9)
    expect(r.where).toContain('buried')
    expect(r.issues.map((i) => i.code)).toEqual(['ask-outside'])
    k.outside = 'duct'
    k.outsideAt = 0.6
    expect(routeOf(p, k, p.circuits.find((c) => c.id === k.circuitId)).issues).toEqual([])
  })

  it('knows which roads a run crosses, and wants it deep enough under them', () => {
    const { p, a, g, on } = site()
    const road = addRoad(p, 'road', [v(13, 0), v(13, 30)])
    addRoad(p, 'path', [v(0, 20), v(30, 20)])
    expect(roadsCrossed(p, v(10, 12), v(16, 12)).map((r) => r.id)).toEqual([road.id])
    expect(roadsCrossed(p, v(0, 12), v(9, 12))).toEqual([])
    addBoard(p, on(a, 0, 3, 1.5))
    const r1 = placeAuto(p, 'lamp-post', on(g, 10, 12))
    const r2 = placeAuto(p, 'lamp-post', on(g, 16, 12))
    const k = p.cables.find((x) => x.a.id === r1.pointId && x.b.id === r2.pointId)!
    const c = p.circuits.find((x) => x.id === k.circuitId)
    k.outside = 'buried'
    k.outsideAt = 0.5
    expect(routeOf(p, k, c).issues.map((i) => i.code)).toEqual(['road'])
    k.outside = 'duct'
    k.outsideAt = 0.75
    expect(routeOf(p, k, c).issues).toEqual([])
    k.outside = 'catenary'
    k.outsideAt = 4
    expect(routeOf(p, k, c).issues.map((i) => i.code)).toEqual(['road'])
  })
})

describe('progress on the job', () => {
  it('weighs the stages, and gathers them by building on a site', () => {
    const { p, a, b } = site()
    const pr = startProgress(p, 'install')
    const gs = groups(p)
    expect(gs.map((g) => g.label)).toEqual([a.name, 'Block B', 'Site works'])
    expect(overall(pr)).toBe(0)
    for (const s of gs[0].stages) s.done = 100
    expect(Math.round(groups(p)[0].percent)).toBe(100)
    expect(overall(pr)).toBeGreaterThan(30)
    expect(overall(pr)).toBeLessThan(40)
    expect(percent([{ id: '1', name: 'x', weight: 3, done: 100 }, { id: '2', name: 'y', weight: 1, done: 0 }])).toBe(75)
    void b
  })

  it('logs a day, moves the stages on, and says how long is left at that rate', () => {
    const p = newProject('h')
    const pr = startProgress(p, 'install')
    const [s1, s2] = pr.stages
    logDay(p, { date: '2026-03-02', engineer: 'A', hours: 8, people: 1, notes: 'set up', holdUps: '', stages: { [s1.id]: 100, [s2.id]: 10 } })
    const d1 = overall(pr)
    expect(pr.days).toHaveLength(1)
    expect(pr.days[0].gain).toBeCloseTo(d1, 6)
    logDay(p, { date: '2026-03-03', engineer: 'A', hours: 8, people: 1, notes: 'first fix', holdUps: '', stages: { [s2.id]: 40 } })
    const f = forecast(pr, '2026-03-03')
    expect(f.daysWorked).toBe(2)
    expect(f.hours).toBe(16)
    expect(f.done + f.left).toBeCloseTo(100, 6)
    expect(f.rate).toBeCloseTo(f.done / 2, 6)
    expect(f.daysLeft).toBe(Math.ceil(f.left / f.rate - 1e-9))
    // the finish is counted in working days: weekends are skipped
    expect(new Date(`${f.finish}T12:00:00`).getDay() % 6).not.toBe(0)
    // the same engineer logging the same day again corrects the entry rather than adding one
    logDay(p, { date: '2026-03-03', engineer: 'a', hours: 9, people: 2, notes: 'first fix, more', holdUps: 'no tray', stages: { [s2.id]: 50 } })
    expect(pr.days).toHaveLength(2)
    expect(pr.days[1].hours).toBe(9)
    expect(pr.days[1].overall).toBeCloseTo(overall(pr), 6)
    expect(pr.days[0].gain! + pr.days[1].gain!).toBeCloseTo(overall(pr), 6)
  })
})

describe('the example site', () => {
  it('is wired, coded and free of faults', () => {
    const p = buildSiteDemo()
    expect(p.buildings.filter((b) => b.grounds)).toHaveLength(1)
    expect(p.roads!.length).toBe(4)
    const bad = p.cables.flatMap((k) => routeOf(p, k, p.circuits.find((c) => c.id === k.circuitId)).issues.filter((i) => i.level !== 'info').map((i) => `${p.circuits.find((c) => c.id === k.circuitId)?.name}: ${i.code}`))
    expect(bad).toEqual([])
    // every asset carries a code for its own building
    for (const a of p.assets) expect(a.tag.startsWith(buildingCode(p, p.buildings.find((b) => b.id === a.buildingId)) + '-')).toBe(true)
    expect(p.assets.filter((a) => a.pointId).length).toBe(p.points.filter((pt) => ['lamp-post', 'bollard-light', 'gate-motor', 'ev-post', 'sign-light'].includes(pt.kind)).length)
    expect(overall(p.progress)).toBeGreaterThan(20)
    expect(overall(p.progress)).toBeLessThan(80)
    expect(p.points.every((pt) => !!pt.circuitId)).toBe(true)
  })
})

describe('ring finals', () => {
  it('finds the last socket of an open ring and brings it back to the board', () => {
    const p = newProject('r')
    const b = p.buildings[0]
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(6, 4)), 'living', 'L')
    const on = (x: number, y: number, h = 0.45): Placed => ({ buildingId: b.id, levelId: b.levels[0].id, x, y, h, angle: 0 })
    const cu = addBoard(p, on(0, 1, 1.5))
    const r1 = placeAuto(p, 'socket2', on(2, 0))
    const r2 = placeAuto(p, 'socket2', on(4, 0))
    const id = r1.circuitId!
    // automatic wiring keeps a ring closed
    expect(ringTail(p, id)).toBeUndefined()
    // open it: take away the leg from the second socket back to the board
    p.cables = p.cables.filter((k) => !((k.a.id === r2.pointId && k.b.id === cu.id) || (k.b.id === r2.pointId && k.a.id === cu.id)))
    expect(ringTail(p, id)).toEqual({ t: 'p', id: r2.pointId })
    expect(closeRing(p, id)).toBeTruthy()
    expect(ringTail(p, id)).toBeUndefined()
    // a ring with one socket on it has two legs between that socket and the board
    const q = newProject('one')
    const qb = q.buildings[0]
    const qcu = addBoard(q, { buildingId: qb.id, levelId: qb.levels[0].id, x: 0, y: 1, h: 1.5, angle: 0 })
    const s = placeAuto(q, 'socket2', { buildingId: qb.id, levelId: qb.levels[0].id, x: 2, y: 0, h: 0.45, angle: 0 })
    q.cables = q.cables.slice(0, 1)
    expect(ringTail(q, s.circuitId!)).toEqual({ t: 'p', id: s.pointId })
    expect(connect(q, s.circuitId!, { t: 'p', id: s.pointId }, { t: 'b', id: qcu.id })).toBeUndefined()
    expect(closeRing(q, s.circuitId!)).toBeTruthy()
    expect(q.cables).toHaveLength(2)
  })
})
