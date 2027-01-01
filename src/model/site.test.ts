import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { routeOf } from '../elec/routes'
import { rectPoly, v } from '../geom/geom'
import { placeAuto } from './auto'
import { buildSiteDemo } from './demo'
import { addBoard, addBuilding, addRoom, closeRing, connect, newProject, removeBuilding, removePoint, ringTail } from './ops'
import { forecast, groups, logDay, overall, percent, startProgress } from './progress'
import { swapKind } from './place'
import { addAssetOfType, addRoad, answersTo, buildingCode, codeAssets, codeParts, codeWhereItIs, ensureGrounds, keepRegister, nextAssetCode, notOnRegister, numbersFor, numberTyped, putOnRegister, roadsCrossed, setBuildingCode, staysOn, typeCode, uncoded, whoHas } from './site'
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

  it('leaves each building the code that is on its labels when another is taken off the site, and gives a new one none that is in use', () => {
    const { p, a, b, on } = site()
    const [c, d] = [addBuilding(p, 'Block C'), addBuilding(p, 'Block D')]
    const tag = (x: typeof a) => addAssetOfType(p, on(x, 1, 1), 'distribution-board').tag
    expect([a, b, c, d].map(tag)).toEqual(['B01-DB-001', 'B02-DB-001', 'B03-DB-001', 'B04-DB-001'])
    removeBuilding(p, b.id)
    const codes = () => p.buildings.map((x) => buildingCode(p, x))
    expect(codes()).toEqual(['B01', 'B03', 'B04', 'EXT'])
    const e = addBuilding(p, 'Block E')
    expect([...codes(), tag(e)]).toEqual(['B01', 'B03', 'B04', 'B05', 'EXT', 'B05-DB-001'])
    const f = addBuilding(p, 'Block F')
    expect(buildingCode(p, f)).toBe('B06')
    // one that is called by the code of another that has none of its own does not have the two the same
    const q = site()
    setBuildingCode(q.p, q.a.id, 'B02')
    expect(q.p.buildings.map((x) => buildingCode(q.p, x))).toEqual(['B02', 'B03', 'EXT'])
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

  it('numbers a thing out of the library with letters of its own, and keeps them where the library is not here to ask', () => {
    const { p, a, on } = site()
    const sofa = { id: 'our-sofa', v: 1, kind: 'item', name: 'Our sofa', group: 'Seating', spec: { t: 'model', w: 2, d: 0.9, ht: 0.8, stands: 'floor', code: 'SOF', parts: [] } }
    const put = (tag: string) => Object.assign(addAssetOfType(p, on(a, 1, 1), 'other', { lib: 'our-sofa', plain: true }), { tag })
    // nothing has been read, so nobody is told what it is: only its number says so
    p.lib = [sofa] as unknown as Project['lib']
    const [one, two, mine] = [put('B01-SOF-001'), put('B01-SOF-002'), put('Reception sofa')]
    expect([typeCode(one, p), typeCode(mine, p), typeCode({ category: 'other' }), typeCode({ kind: 'boiler', category: 'hvac' }, p)]).toEqual(['SOF', 'EQ', 'EQ', 'BLR'])
    setBuildingCode(p, a.id, 'A')
    codeAssets(p, true)
    expect([one.tag, two.tag, mine.tag]).toEqual(['A-SOF-001', 'A-SOF-002', 'Reception sofa'])
  })
})

describe('the numbers of furniture and of what plugs in', () => {
  const things = (...tags: string[]) => {
    const s = site()
    const put = (tag: string, b = s.a) => Object.assign(addAssetOfType(s.p, s.on(b, 1, 1), 'other', { lib: 'gone', plain: true }), { tag })
    return { ...s, put, list: tags.map((t) => put(t)) }
  }
  /** A change to the job as the app makes one. */
  const change = (p: Project, fn: (d: Project) => void) => produce(p, (d) => {
    fn(d)
    keepRegister(d)
  })

  it('runs through the whole job, each set of letters by itself', () => {
    const { p, a, b, put } = things('B01-OCH-001', 'B01-OCH-2')
    put('B02-OCH-007', b)
    expect(nextAssetCode(p, a.id, 'OCH')).toBe('B01-OCH-008')
    expect(nextAssetCode(p, b.id, 'SOF')).toBe('B02-SOF-001')
    expect(nextAssetCode(p, b.id, 'APP')).toBe('B02-APP-001')
    // what the app lists itself starts again in every building
    addAssetOfType(p, { buildingId: a.id, levelId: a.levels[0].id, x: 1, y: 1, h: 0, angle: 0 }, 'boiler')
    expect([nextAssetCode(p, a.id, 'BLR'), nextAssetCode(p, b.id, 'BLR')]).toEqual(['B01-BLR-002', 'B02-BLR-001'])
    // many at once, the job looked through once
    const next = numbersFor(p)
    expect([next(a.id, 'OCH'), next(b.id, 'OCH'), next(a.id, 'SOF'), next(a.id, 'OCH')]).toEqual(['B01-OCH-008', 'B02-OCH-009', 'B01-SOF-001', 'B01-OCH-010'])
  })

  it('is not given again once the thing that had it has gone', () => {
    const { p, a } = things('B01-OCH-001', 'B01-OCH-002', 'B01-OCH-003')
    // one from the middle, which nothing would be given anyway, and then the last
    const one = change(p, (d) => void (d.assets = d.assets.filter((x) => x.tag !== 'B01-OCH-002')))
    const two = change(one, (d) => void d.assets.splice(d.assets.findIndex((x) => x.tag === 'B01-OCH-003'), 1))
    expect(two.assets.map((x) => x.tag)).toEqual(['B01-OCH-001'])
    expect(nextAssetCode(two, a.id, 'OCH')).toBe('B01-OCH-004')
    const none = change(two, (d) => void (d.assets = []))
    expect(nextAssetCode(none, a.id, 'OCH')).toBe('B01-OCH-004')
    // nothing is kept for a change that takes nothing away
    expect(change(p, (d) => void (d.assets[0].x = 5)).numbered).toBeUndefined()
    // one put in and another taken out in the one change
    const swapped = change(p, (d) => {
      d.assets = d.assets.filter((x) => x.tag !== 'B01-OCH-003')
      d.assets.push({ ...d.assets[0], id: 'new', tag: 'B01-SOF-001' })
    })
    expect(nextAssetCode(swapped, a.id, 'OCH')).toBe('B01-OCH-004')
  })

  it('goes with the thing to another building, and gives way where somebody has it there', () => {
    const { p, b, list, put } = things('B01-OCH-001', 'B01-OCH-002', 'Chair by the door')
    list.forEach((x) => (x.buildingId = b.id))
    put('B02-OCH-002', b)
    list.forEach((x) => codeWhereItIs(p, x))
    expect(list.map((x) => x.tag)).toEqual(['B02-OCH-001', 'B02-OCH-003', 'Chair by the door'])
  })

  it('is found in use however it is written, so that none is there twice', () => {
    const { p, list } = things('B01-OCH-001', 'B01-OCH-012', 'Chair by the door')
    expect(whoHas(p, ' b01-och-1 ')?.id).toBe(list[0].id)
    expect(whoHas(p, 'chair by the DOOR')?.id).toBe(list[2].id)
    expect(whoHas(p, 'B01-OCH-001', list[0].id)).toBeUndefined()
    expect([whoHas(p, ''), whoHas(p, 'B01-OCH-002')]).toEqual([undefined, undefined])
    // there is one run of them for the whole job, so it is the same number in whatever building it is said to be, or in none
    for (const t of ['B02-OCH-001', 'och-1', 'OCH 001', 'B01–OCH–001', 'och—1']) expect(whoHas(p, t)?.id, t).toBe(list[0].id)
    expect(codeParts('ua-app-0040')).toEqual({ building: 'UA', letters: 'APP', n: 40, run: 'APP' })
    expect([codeParts('B01-DB-3')?.run, codeParts('LANDLORD-7'), codeParts('')]).toEqual(['B01-DB', undefined, undefined])
  })

  it('is made out however it is typed', () => {
    const och = { building: undefined, letters: 'och', n: 3 }
    for (const q of ['OCH-003', 'och3', ' Och 3 ', 'och.3', 'och/3', 'och_3', 'och#3', 'OCH–003', 'och—3', 'och no 3', 'och no. 3', 'och number 3', 'OCH-OO3', '“och 3”', 'och3.']) expect(numberTyped(q), q).toEqual(och)
    for (const q of ['3', '#3', 'no. 3', 'No3', '(3)', '003', 'O3']) expect(numberTyped(q), q).toEqual({ n: 3 })
    for (const q of ['B01-OCH-003', 'b01och3', 'B01 – OCH – 003']) expect(numberTyped(q), q).toEqual({ building: 'b01', letters: 'och', n: 3 })
    expect(numberTyped('b1 och 3')).toEqual({ building: 'b1', letters: 'och', n: 3 })
    // a breaker, a cable, a phone number and a fraction are what they are
    expect(numberTyped('b16')).toEqual({ letters: 'b', n: 16 })
    for (const q of ['', 'och', '2.5', '2.5mm', '16a', '01632 960123', '1/2', 'och 3 4', 'BS 7671:2018']) expect(numberTyped(q), q).toBeUndefined()

    const how = (tag: string, q: string) => answersTo(tag, numberTyped(q)!)
    expect(['och3', 'ochr 3', 'oc3', '3', 'b1och3', 'b01-och-3'].map((q) => how('B01-OCH-003', q))).toEqual([3, 2, 2, 1, 3, 3])
    expect(['och13', 'och30', 'o3', 'sof3', 'b2 och 3', '30'].map((q) => how('B01-OCH-003', q))).toEqual([0, 0, 1, 0, 0, 0])
    // and one that was typed in by hand
    expect([how('K-07', 'k7'), how('2024/0017', '17'), how('Chair by the door', '3'), how('', '3')]).toEqual([3, 1, 0, 0])
    // all of it in one, in a building that has letters of its own, with or without a figure in them
    expect(['hhoch003', 'HHOCH3', 'hhochr3', 'ho och 3', 'hhoch30', 'hhsof3'].map((q) => how('HH-OCH-003', q))).toEqual([3, 3, 0, 0, 0, 0])
    expect(['PLOT1OCH003', 'plot1och3', 'plot2och3'].map((q) => how('PLOT1-OCH-003', q))).toEqual([3, 3, 0])
    expect(['och-o1o', 'och 1o', 'OCH-O10'].map((q) => how('B01-OCH-010', q))).toEqual([3, 3, 3])
  })

  it('leaves alone those of a job from when each building had numbers of its own for everything', () => {
    const { p, b, put } = things('B01-APP-001', 'B01-APP-002')
    put('B02-APP-001', b)
    put('B02-APP-002', b)
    expect(uncoded(p)).toEqual([])
    expect(codeAssets(p)).toBe(0)
    expect(p.assets.map((x) => x.tag)).toEqual(['B01-APP-001', 'B01-APP-002', 'B02-APP-001', 'B02-APP-002'])
    // the next goes on from the highest, wherever that is
    expect(nextAssetCode(p, b.id, 'APP')).toBe('B02-APP-003')
    // one that is there twice in the same building is still one too many, however it was typed
    put('B02-APP-0002', b)
    expect(uncoded(p).map((x) => x.tag)).toEqual(['B02-APP-0002'])
  })

  it('is put right where two have the same one, and stays as it is where the rest are numbered again', () => {
    const { p, a, b, put } = things('B01-OCH-001', 'B01-OCH-001', '', 'Chair by the door', 'B01-OCH-005', 'Chair by the door')
    expect(uncoded(p)).toHaveLength(2)
    expect(codeAssets(p)).toBe(2)
    // what somebody typed in is left as it was, twice or not
    expect(p.assets.map((x) => x.tag)).toEqual(['B01-OCH-001', 'B01-OCH-006', 'B01-EQ-001', 'Chair by the door', 'B01-OCH-005', 'Chair by the door'])
    expect(codeAssets(p)).toBe(0)
    // the letters of a building are changed: every one keeps its number, and only one that is there twice in the run has another
    setBuildingCode(p, a.id, 'North')
    put('B02-OCH-005', b)
    codeAssets(p, true)
    expect(p.assets.map((x) => x.tag)).toEqual(['NORTH-OCH-001', 'NORTH-OCH-006', 'NORTH-EQ-001', 'Chair by the door', 'NORTH-OCH-005', 'Chair by the door', 'B02-OCH-007'])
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

describe('progress on the build', () => {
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
