import { describe, expect, it } from 'vitest'
import { bbox, toSite } from '../geom/geom'
import { OVERHANG, PITCH } from '../geom/roof'
import { buildDemo } from '../model/demo'
import { defaultSettings } from '../model/store'
import { groupOfLight, groupsOfSwitch } from '../model/lighting'
import { addBoard, addCircuit, addPoint, isRingClosed } from '../model/ops'
import { addAssetOfType, putOnRegister } from '../model/site'
import type { Board, Project } from '../model/types'
import { applyChanges } from './change'
import { describeCircuit, describeElectrics, describeFloor, describeJob, describeMaterials, describeNotes, describeOutside, describeRegister } from './describe'
import { refTo, refsOf } from './refs'

const house = (): Project => structuredClone(buildDemo())
const floor = (p: Project) => {
  const b = p.buildings.find((x) => !x.grounds)!
  return { b, l: b.levels.find((x) => /ground/i.test(x.name))! }
}

describe('what things go by', () => {
  it('gives each thing on a job one that leads back to it and to nothing else', () => {
    const p = house()
    const ref = refsOf(p)
    for (const x of p.points) expect(refTo(p, ref('item', x.id))).toEqual({ t: 'item', id: x.id })
    for (const c of p.circuits) expect(refTo(p, ref('circuit', c.id))?.id).toBe(c.id)
    expect(refTo(p, 'i:zz')).toBeUndefined()
    expect(refTo(p, undefined)).toBeUndefined()
  })
  it('takes one that was copied out in brackets, or without its letter', () => {
    const p = house()
    const id = p.circuits[0].id
    expect(refTo(p, `[c:${id.slice(0, 6)}]`)?.id).toBe(id)
    expect(refTo(p, id)?.id).toBe(id)
  })
})

describe('a job in words', () => {
  it('says what there is in few words, and not who it is for', () => {
    const p = house()
    p.client.name = 'Somebody Private'
    p.siteAddress = '1 Private Road'
    const all = [describeJob(p, defaultSettings()), describeFloor(p, floor(p).b, floor(p).l), describeElectrics(p), describeOutside(p), describeNotes(p), describeRegister(p), describeMaterials(p), describeCircuit(p, p.circuits[0])]
    for (const x of all) expect(x).not.toMatch(/Private|undefined|NaN|\[object/)
    expect(all[0]).toContain('BUILDING h:')
    expect(all[0]).toMatch(/way 1 /)
    expect(all[1]).toMatch(/ROOM r:\w+ Kitchen/)
    expect(all[1]).toMatch(/DOOR o:\w+ between/)
    expect(all[7]).toContain('Sums: Ib')
    // a television point is not waiting to be wired
    addPoint(p, 'tv', { buildingId: floor(p).b.id, levelId: floor(p).l.id, x: 0, y: 1, h: 0.45, angle: 0 })
    expect(describeFloor(p, floor(p).b, floor(p).l)).toMatch(/ TV .*\(goes on no circuit\)/)
    // what a whole house comes to
    expect(all[1].length).toBeLessThan(14000)
    expect(all[0].length).toBeLessThan(5000)
  })
})

describe('small changes', () => {
  it('moves an item along its wall, and takes its cables with it', () => {
    const p = house()
    const ref = refsOf(p)
    const pt = p.points.find((x) => x.kind === 'socket2' && x.levelId === floor(p).l.id)!
    const cables = p.cables.length
    const r = applyChanges(p, [{ id: ref('item', pt.id), move: { h: 1.1 }, set: { label: 'Worktop', kind: 'socket-usb' } }])
    expect(r.wrong).toEqual([])
    expect([pt.h, pt.label, pt.kind]).toEqual([1.1, 'Worktop', 'socket-usb'])
    expect(p.cables).toHaveLength(cables)
  })
  it('puts one in another room, by its name', () => {
    const p = house()
    const { l } = floor(p)
    const pt = p.points.find((x) => x.kind === 'socket2' && x.levelId === l.id)!
    const to = l.rooms.find((r) => r.type === 'kitchen')!
    const r = applyChanges(p, [{ id: refsOf(p)('item', pt.id), move: { room: to.name, wall: 'top', along: 1 } }])
    expect(r.wrong).toEqual([])
    expect(pt.y).toBeCloseTo(Math.min(...to.poly.map((q) => q.y)), 2)
  })
  it('moves a machine, and says of the record of something wired that it goes where that goes', () => {
    const p = house()
    const { b, l } = floor(p)
    const to = l.rooms.find((r) => r.type === 'kitchen')!
    const from = l.rooms.find((r) => r.type === 'living')!
    const centre = (r: typeof to) => ({ x: r.poly.reduce((s, q) => s + q.x, 0) / r.poly.length, y: r.poly.reduce((s, q) => s + q.y, 0) / r.poly.length })
    const motor = addPoint(p, 'motor', { buildingId: b.id, levelId: l.id, ...centre(from), h: 0.3, angle: 0 })
    const of = [putOnRegister(p, { pointId: motor.id })!, putOnRegister(p, { boardId: p.boards[0].id })!]
    const loose = addAssetOfType(p, { buildingId: b.id, levelId: l.id, x: centre(from).x + 1, y: centre(from).y, h: 0, angle: 0 }, 'machine')
    const was = structuredClone(of)
    const ref = refsOf(p)
    const r = applyChanges(p, [...of, loose].map((a) => ({ id: ref('asset', a.id), move: { room: to.name, wall: 'top' } })))
    expect(r.wrong).toEqual([
      `${ref('asset', of[0].id)}: it is the record of an item on the plan and is where that is: move the item`,
      `${ref('asset', of[1].id)}: it is the record of a board on the plan and is where that is: move the board`,
    ])
    expect(of).toEqual(was)
    expect(r.done).toHaveLength(1)
    expect(r.done[0]).toMatch(/moved/)
    expect(loose.y).toBeLessThan(centre(to).y)
  })
  it('changes the device, the cable and the readings of a circuit', () => {
    const p = house()
    const c = p.circuits.find((x) => x.kind === 'ring')!
    const r = applyChanges(p, [{ id: refsOf(p)('circuit', c.id), set: { name: 'Kitchen ring', device: 'RCBO', curve: 'B', rating: 32, csa: 2.5, cpc: 1.5, readings: { r1: 0.42, rn: 0.43, r2: 0.7, zs: 0.61, ir_le: 200, polarity: true } } }])
    expect(r.wrong).toEqual([])
    expect(c.name).toBe('Kitchen ring')
    expect(c.ocpd).toMatchObject({ type: 'RCBO', curve: 'B', rating: 32 })
    expect(c.test).toMatchObject({ r1: 0.42, rn: 0.43, r2: 0.7, zs: 0.61, irLE: 200, polarity: true })
  })
  it('gives some of a ring one of its own, and both of them come back to the board', () => {
    const p = house()
    const ref = refsOf(p)
    const old = p.circuits.find((x) => x.kind === 'ring')!
    const own = addCircuit(p, old.boardId, 'ring', { name: 'Kitchen ring' })
    const some = p.points.filter((x) => x.circuitId === old.id).slice(0, 4)
    const r = applyChanges(p, some.map((x) => ({ id: ref('item', x.id), wire: 'Kitchen ring' })))
    expect(r.wrong).toEqual([])
    expect(some.every((x) => x.circuitId === own.id)).toBe(true)
    expect(isRingClosed(p, own.id) && isRingClosed(p, old.id)).toBe(true)
  })
  it('takes a ring that is open back to the board', () => {
    const p = house()
    const c = p.circuits.find((x) => x.kind === 'ring')!
    p.cables.splice(p.cables.findIndex((k) => k.circuitId === c.id && (k.a.id === c.boardId || k.b.id === c.boardId)), 1)
    expect(isRingClosed(p, c.id)).toBe(false)
    const close = () => applyChanges(p, [{ id: refsOf(p)('circuit', c.id), set: { close: true } }])
    expect(close()).toMatchObject({ wrong: [], done: [expect.stringContaining('a whole ring now')] })
    expect(isRingClosed(p, c.id)).toBe(true)
    const cables = p.cables.length
    close()
    expect(p.cables).toHaveLength(cables)
  })
  it('takes a circuit off, leaving what was on it to be wired again', () => {
    const p = house()
    const c = p.circuits.find((x) => x.kind === 'ring')!
    const on = p.points.filter((x) => x.circuitId === c.id).map((x) => x.id)
    applyChanges(p, [{ id: refsOf(p)('circuit', c.id), delete: true }])
    expect(p.circuits.some((x) => x.id === c.id)).toBe(false)
    expect(p.points.filter((x) => on.includes(x.id)).every((x) => !x.circuitId)).toBe(true)
    applyChanges(p, [{ id: 'unwired' }])
    expect(p.points.filter((x) => on.includes(x.id)).every((x) => !!x.circuitId)).toBe(true)
  })
  it('makes two switches work one light', () => {
    const p = house()
    const ref = refsOf(p)
    const sw = p.points.filter((x) => x.kind === 'switch1' && groupsOfSwitch(p, x.id).length === 1)
    const light = groupsOfSwitch(p, sw[0].id)[0].lights
    const same = sw.find((x) => x.id !== sw[0].id && x.circuitId === sw[0].circuitId)!
    const r = applyChanges(p, [{ id: ref('item', same.id), set: { works: light.map((x) => ref('item', x)) } }])
    expect(r.wrong).toEqual([])
    expect(groupOfLight(p, light[0])?.switches.sort()).toEqual([sw[0].id, same.id].sort())
  })
  it('changes the job and the supply, and says what it could not make out', () => {
    const p = house()
    const r = applyChanges(p, [
      { id: 'supply', set: { earthing: 'TT', ze: 21, main_fuse: 80 } },
      { id: 'build', set: { name: 'The Mill', premises: 'commercial', colour: 'red' } },
      { id: 'i:nothere', delete: true },
      { id: refsOf(p)('circuit', p.circuits[0].id), set: { csa: 3 } },
    ])
    expect(p.supply).toMatchObject({ earthing: 'TT', ze: 21, fuseRating: 80 })
    expect([p.name, p.premises]).toEqual(['The Mill', 'commercial'])
    expect(r.wrong.join('\n')).toContain('colour')
    expect(r.wrong.join('\n')).toContain('nothing on the build called "i:nothere"')
    expect(r.wrong.join('\n')).toContain('3 mm² is not a size of cable')
  })
  it('says that a thing was changed only where it was, by looking', () => {
    const p = house()
    const ref = refsOf(p)
    const { b, l } = floor(p)
    p.ground = [{ id: 'patio1', kind: 'patio', name: 'Patio', pts: [{ x: 0, y: 12 }, { x: 4, y: 12 }, { x: 4, y: 15 }, { x: 0, y: 15 }], level: 0 } as never]
    p.notebook = [{ id: 'note1', text: 'Sticks', kind: 'note', on: { t: 'job' }, created: '', updated: '', done: false } as never]
    const door = l.openings.find((o) => o.kind === 'door')!
    const asked: [string, object][] = [
      ['build', { colour: 'red', client: { mobile: '1' } }], ['build', { client: 'Sam Carter' }], ['supply', { earthing: 'magic' }], [ref('board', p.boards[0].id), { ways: -3 }], [ref('building', b.id), { height: 9 }], [ref('ground', 'patio1'), { width: 9 }],
      [ref('note', 'note1'), { colour: 'red' }], [ref('opening', door.id), { style: 'porthole' }], [ref('stairs', l.stairs[0].id), { shape: 'helix' }], [ref('circuit', p.circuits[0].id), { readings: { zz: 1 } }],
    ]
    for (const [id, set] of asked) {
      const was = JSON.stringify(p)
      const r = applyChanges(p, [{ id, set }])
      expect([r.done, r.wrong.length > 0], id).toEqual([[], true])
      expect(JSON.stringify({ ...p, notebook: 0 })).toBe(JSON.stringify({ ...JSON.parse(was), notebook: 0 }))
    }
    // and one that is like that already is said to be, for whoever asked to know that nothing came of it
    expect(applyChanges(p, [{ id: ref('opening', door.id), set: { width: door.width } }])).toEqual({ done: [], wrong: [expect.stringContaining('it is like that already')] })
    expect(applyChanges(p, [{ id: ref('opening', door.id) }]).wrong.join()).toContain('nothing was said of what to change')
    const r = applyChanges(p, [{ id: 'build', delete: true }, { id: ref('board', p.boards[0].id), set: { ways: p.boards[0].ways + 1, zz: 1 } }])
    expect(r.wrong[0]).toMatch(/^build: it is not deleted from here/)
    expect(r.done).toEqual([expect.stringMatching(/: changed$/)])
  })
  it('tells how a door is hung, so that it can be hung the other way', () => {
    const p = house()
    const { b, l } = floor(p)
    const o = l.openings.find((x) => x.kind === 'door')!
    const id = refsOf(p)('opening', o.id)
    const line = () => describeFloor(p, b, l).split('\n').find((x) => x.includes(id))!
    delete o.hinge
    delete o.swing
    expect(line()).not.toMatch(/hung_other|opens_other/)
    expect(applyChanges(p, [{ id, set: { hung_other_side: true, opens_other_way: true } }]).done.join()).toContain('hung_other_side, opens_other_way')
    expect(line()).toContain('hung_other_side, opens_other_way')
    // a second time is not the other side again
    expect(applyChanges(p, [{ id, set: { hung_other_side: true } }]).wrong.join()).toContain('it is like that already')
    applyChanges(p, [{ id, set: { hung_other_side: false } }])
    expect(o.hinge).toBeUndefined()
  })
  it('gives a road the line that it runs along, whichever way that is said', () => {
    const p = house()
    p.roads = [{ id: 'road1', kind: 'road', name: 'Road', code: 'R1', width: 5, pts: [{ x: 0, y: 32.5 }, { x: 20, y: 32.5 }] } as never, { id: 'yard1', kind: 'parking', name: 'Yard', code: 'CP1', width: 0, pts: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }] } as never]
    const id = refsOf(p)('road', 'road1')
    const [road, yard] = p.roads!
    expect(applyChanges(p, [{ id, set: { box: [0, 30, 25, 5] } }])).toEqual({ done: ['Road: changed'], wrong: [] })
    expect([road.pts, road.width]).toEqual([[{ x: 0, y: 32.5 }, { x: 25, y: 32.5 }], 5])
    applyChanges(p, [{ id, set: { line: [[0, 40], [10, 40], [10, 60]], width: 4 } }])
    expect([road.pts.length, road.width]).toEqual([3, 4])
    applyChanges(p, [{ id, set: { box: [0, 0, 1.2, 9], width: 2 } }])
    expect([road.pts, road.width]).toEqual([[{ x: 0.6, y: 0 }, { x: 0.6, y: 9 }], 2])
    // what is parked on is an area
    applyChanges(p, [{ id: refsOf(p)('road', 'yard1'), set: { box: [0, 0, 6, 5] } }])
    expect(yard.pts).toHaveLength(4)
  })
  it('puts a board on what feeds it by the name of the circuit or of the board, and leaves it where neither is there', () => {
    const p = house()
    const main = p.boards[0]
    const garage = addBoard(p, { buildingId: main.buildingId, levelId: main.levelId, x: 1, y: 1, h: 1.6, angle: 0 }, { name: 'Garage board' })
    const sub = addCircuit(p, main.id, 'submain', { name: 'Garage submain' })
    const id = refsOf(p)('board', garage.id)
    const by = (fed_by: string) => applyChanges(p, [{ id, set: { fed_by } }])
    expect([by('garage submain').wrong, garage.fedBy]).toEqual([[], sub.id])
    const r = by('Garden feed')
    expect(r).toEqual({ done: [], wrong: [expect.stringContaining('there is no circuit or board called "Garden feed", so it is fed as it was')] })
    expect(garage.fedBy).toBe(sub.id)
    // it is fed from there already
    const n = p.circuits.length
    by(main.name)
    expect([garage.fedBy, p.circuits.length]).toEqual([sub.id, n])
    by('supply')
    expect(garage.fedBy).toBe('origin')
    by(main.name)
    expect(p.circuits.find((c) => c.id === garage.fedBy)).toMatchObject({ boardId: main.id, name: 'Sub-main to Garage board' })
    // and never from itself, round about
    for (const x of ['Garage board', main.name]) expect(applyChanges(p, [{ id: refsOf(p)('board', main.id), set: { fed_by: x } }]).wrong.join()).toContain(`it cannot be fed from ${x}`)
    expect([main.fedBy, p.circuits.length]).toEqual(['origin', n + 1])
  })
  it('puts a board on the one that has part of that for its name, and says what is left of the way that it was fed before', () => {
    const p = house()
    p.boards[0].name = 'Main board'
    const [main] = p.boards
    const board = (name: string, x: number) => addBoard(p, { buildingId: main.buildingId, levelId: main.levelId, x, y: 1, h: 1.6, angle: 0 }, { name })
    const [annexe, workshop] = [board('Annexe board', 1), board('Workshop board', 2)]
    const by = (b: Board, fed_by: string) => applyChanges(p, [{ id: refsOf(p)('board', b.id), set: { fed_by } }])
    const feeder = (b: Board) => p.circuits.find((c) => c.id === b.fedBy)
    expect(by(annexe, 'main').done).toEqual(['Annexe board: changed'])
    by(workshop, 'Main')
    const old = feeder(workshop)!
    expect([feeder(annexe), old]).toMatchObject([{ boardId: main.id, name: 'Sub-main to Annexe board' }, { boardId: main.id, name: 'Sub-main to Workshop board' }])
    // the wiring stays as it was drawn, and what goes nowhere now is said, by what it can be taken out by
    const cables = p.cables.filter((k) => k.circuitId === old.id).length
    expect(cables).toBeGreaterThan(0)
    const { done } = by(workshop, 'annexe')
    expect(feeder(workshop)).toMatchObject({ boardId: annexe.id })
    expect(done.join()).toContain(`Sub-main to Workshop board (${refsOf(p)('circuit', old.id)}) on Main board, which fed it before, is still there with its cable, and feeds nothing now`)
    expect(p.cables.filter((k) => k.circuitId === old.id)).toHaveLength(cables)
    // a circuit that has something else on it is not one that is left over
    p.points[0].circuitId = feeder(annexe)!.id
    expect(by(annexe, 'supply').done).toEqual(['Annexe board: changed'])
  })
  it('puts an item on the circuit of its own building where two boards have one of that name, and says on which board that is', () => {
    const p = house()
    const [main] = p.boards
    const other = p.buildings.find((b) => b.id !== main.buildingId && !b.grounds)!
    const garage = addBoard(p, { buildingId: other.id, levelId: other.levels[0].id, x: 1, y: 1, h: 1.6, angle: 0 }, { name: 'Second board' })
    const [a, b] = [main, garage].map((q) => addCircuit(p, q.id, 'lighting', { name: 'Spare lights' }))
    const put = (at: { buildingId: string; levelId: string }, circuit: string) => {
      const pt = addPoint(p, 'light', { ...at, x: 2, y: 2, h: 2.4, angle: 0 })
      const { done } = applyChanges(p, [{ id: refsOf(p)('item', pt.id), wire: circuit }])
      return [p.points.find((x) => x.id === pt.id)!.circuitId, done.join()]
    }
    expect(put({ buildingId: other.id, levelId: other.levels[0].id }, 'Spare lights')).toEqual([b.id, expect.stringContaining('on Spare lights on Second board')])
    expect(put({ buildingId: main.buildingId, levelId: main.levelId }, 'spare lights')).toEqual([a.id, expect.stringContaining(`on Spare lights on ${main.name}`)])
    // by its reference it is that one, wherever the item is
    expect(put({ buildingId: main.buildingId, levelId: main.levelId }, refsOf(p)('circuit', b.id))[0]).toBe(b.id)
  })
  it('gives a fence, a hedge or a garden wall the line that it runs along', () => {
    const p = house()
    p.ground = [{ id: 'fence1', kind: 'fence', name: 'Back fence', level: 1.8, pts: [{ x: 0, y: 9 }, { x: 9, y: 9 }] }, { id: 'lawn1', kind: 'lawn', name: 'Lawn', level: 0, pts: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }] }]
    const [fence, lawn] = p.ground
    const to = (id: string, set: unknown) => applyChanges(p, [{ id: refsOf(p)('ground', id), set }])
    expect(to('fence1', { line: [[0, 9], [12, 9], [12, 14]] })).toEqual({ done: ['Back fence: changed'], wrong: [] })
    expect(fence.pts).toEqual([{ x: 0, y: 9 }, { x: 12, y: 9 }, { x: 12, y: 14 }])
    // a line has two ends, and a lawn is no line
    for (const [id, line] of [['fence1', [[3, 3]]], ['lawn1', [[0, 0], [5, 0]]]] as const) expect(to(id, { line }).wrong.join(), id).toContain('these were not understood and were left: line')
    expect([fence.pts.length, lawn.pts.length]).toEqual([3, 3])
  })
  it('turns a building about its own middle, wherever on the site that is', () => {
    const p = house()
    const { b, l } = floor(p)
    const middle = () => {
      const q = bbox(b.levels.flatMap((x) => x.rooms.flatMap((r) => r.poly)))
      return toSite(b, { x: (q.minX + q.maxX) / 2, y: (q.minY + q.maxY) / 2 })
    }
    const was = middle()
    const r = applyChanges(p, [{ id: refsOf(p)('building', b.id), set: { turn: 90 } }])
    expect(r.wrong).toEqual([])
    expect(b.rotation).toBe(90)
    expect(l.rooms.length).toBeGreaterThan(2)
    expect(middle().x).toBeCloseTo(was.x, 1)
    expect(middle().y).toBeCloseTo(was.y, 1)
  })
  it('makes a door a window of the size that was asked for, in one go', () => {
    const p = house()
    const { l } = floor(p)
    const o = l.openings.find((x) => x.kind === 'door')!
    const tell = (set: object) => applyChanges(p, [{ id: refsOf(p)('opening', o.id), set }]).wrong
    expect(tell({ height: 1.4, sill: 0.6, kind: 'window' })).toEqual([])
    expect([o.kind, o.height, o.sill]).toEqual(['window', 1.4, 0.6])
    // and no higher than there is wall for
    expect(tell({ height: 5, sill: 1 })).toEqual([])
    expect(o.sill + o.height).toBeCloseTo(l.height)
    expect(tell({ sill: 0 })).toEqual([])
    expect(tell({ height: 20 })).toEqual([])
    expect([o.sill, o.height]).toEqual([0, l.height])
  })
  it('gives a roof the slope and the eaves that it can be built with', () => {
    const p = house()
    const { b } = floor(p)
    expect(applyChanges(p, [{ id: refsOf(p)('building', b.id), set: { roof: { kind: 'flat', overhang: 4 } } }]).wrong).toEqual([])
    expect(b.roof).toMatchObject({ kind: 'flat', overhang: 4 })
    applyChanges(p, [{ id: refsOf(p)('building', b.id), set: { roof: { kind: 'gable', pitch: 73, overhang: 40 } } }])
    expect(b.roof).toMatchObject({ kind: 'gable', pitch: 73, overhang: OVERHANG })
    applyChanges(p, [{ id: refsOf(p)('building', b.id), set: { roof: { pitch: 2 } } }])
    expect(b.roof!.pitch).toBe(PITCH.least)
  })
  it('takes a date as it is written on a job, and says so of one that it cannot read', () => {
    const p = house()
    const { b, l } = floor(p)
    const a = addAssetOfType(p, { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0, angle: 0 }, 'boiler')
    const id = refsOf(p)('asset', a.id)
    expect(applyChanges(p, [{ id, set: { next_due: '2027-03-01' } }]).wrong).toEqual([])
    expect(a.nextDue).toBe('2027-03-01')
    expect(applyChanges(p, [{ id, set: { next_due: 'next March', installed: '2020-05-05' } }]).wrong.join()).toContain('next_due')
    expect(a).toMatchObject({ nextDue: '2027-03-01', installed: '2020-05-05' })
  })
  it('takes out a room and says that what stood in it is there yet, as it is when that is done by hand', () => {
    const p = house()
    const { l } = floor(p)
    const [all, r] = [p.points.length + p.assets.length, l.rooms.find((x) => x.type === 'kitchen')!]
    expect(applyChanges(p, [{ id: refsOf(p)('room', r.id), delete: true }]).done).toEqual([`Took out ${r.name}. What was in it is still there`])
    expect(l.rooms).not.toContain(r)
    expect(p.points.length + p.assets.length).toBe(all)
  })
  it('takes out a floor, but never the last one', () => {
    const p = house()
    const ref = refsOf(p)
    const { b } = floor(p)
    const real = b.levels.filter((l) => !l.attic)
    const r = applyChanges(p, real.map((l) => ({ id: ref('floor', l.id), delete: true })))
    expect(b.levels.filter((l) => !l.attic)).toHaveLength(1)
    expect(r.wrong.join()).toContain('it is the only floor there is')
    expect(r.done.join()).not.toContain('stays')
  })
})
