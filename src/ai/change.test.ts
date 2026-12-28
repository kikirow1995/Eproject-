import { describe, expect, it } from 'vitest'
import { buildDemo } from '../model/demo'
import { defaultSettings } from '../model/store'
import { groupOfLight, groupsOfSwitch } from '../model/lighting'
import { addCircuit, addPoint, isRingClosed } from '../model/ops'
import type { Project } from '../model/types'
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
      { id: 'job', set: { name: 'The Mill', premises: 'commercial', colour: 'red' } },
      { id: 'i:nothere', delete: true },
      { id: refsOf(p)('circuit', p.circuits[0].id), set: { csa: 3 } },
    ])
    expect(p.supply).toMatchObject({ earthing: 'TT', ze: 21, fuseRating: 80 })
    expect([p.name, p.premises]).toEqual(['The Mill', 'commercial'])
    expect(r.wrong.join('\n')).toContain('colour')
    expect(r.wrong.join('\n')).toContain('nothing on the job called "i:nothere"')
    expect(r.wrong.join('\n')).toContain('3 mm² is not a size of cable')
  })
  it('takes out a floor, but never the last one', () => {
    const p = house()
    const ref = refsOf(p)
    const { b } = floor(p)
    const real = b.levels.filter((l) => !l.attic)
    const r = applyChanges(p, real.map((l) => ({ id: ref('floor', l.id), delete: true })))
    expect(b.levels.filter((l) => !l.attic)).toHaveLength(1)
    expect(r.done.join()).toContain('it is the only floor there is')
  })
})
