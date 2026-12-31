import { freeze, produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../../geom/geom'
import { ROOM_TYPE } from '../../model/catalog'
import { addAsset, addBoard, addCircuit, addLevel, addOpening, addPoint, addRoom, addStair, connect, newProject } from '../../model/ops'
import { ensureGrounds } from '../../model/site'
import type { Project } from '../../model/types'
import { circuitName, circuitsBut, circuitTitle, floorSpots, held, inOpening, look, metres, mm, nameOf, onBoard, openingName, outOf, roomsBy, some, tenth, the, thingsOf, whole } from './kit'

/** A kitchen and a hall with a door between them, and a garden. */
function job() {
  const p = newProject('t')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'kitchen', 'Kitchen')
  addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(6, 3)), 'hall', 'Hall')
  addRoom(p, b.id, l.id, rectPoly(v(0, 3), v(6, 9)), 'outdoor', 'Garden')
  const at = (x: number, y: number, h = 0.45, angle = 0) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  const door = addOpening(p, b.id, l.id, { kind: 'door', x: 4, y: 1, angle: Math.PI / 2, width: 0.8, height: 2, sill: 0 })!
  const cu = addBoard(p, at(4, 2.5, 1.5, Math.PI))
  const c = addCircuit(p, cu.id, 'radial20')
  const s = addPoint(p, 'socket2', at(2, 0, 0.45, Math.PI / 2), undefined, undefined, { circuitId: c.id })
  return { p, b, l, at, door, cu, c, s }
}
const saved = (p: Project) => freeze(structuredClone(p), true)

describe('a family', () => {
  const count = () => {
    let n = 0
    const rule = held((p) => [p.points, circuitsBut(p)], (p) => ({ n: ++n, points: p.points.length }))
    return { rule, times: () => n }
  }

  it('is gone through once for as long as what it goes by is the same, whatever else is done to the job', () => {
    const { rule, times } = count()
    const p = saved(job().p)
    const was = rule(p)
    expect(rule(p)).toBe(was)
    expect(rule(produce(p, (d) => void (d.name = 'Another name')))).toBe(was)
    // readings are typed all day long, and it said that it does not look at them
    const typed = produce(p, (d) => void Object.assign(d.circuits[0], { test: { zs: 0.4 }, notes: 'By the door' }))
    expect(rule(typed)).toBe(was)
    expect(times()).toBe(1)
    expect(rule(produce(typed, (d) => void (d.circuits[0].csa = 4)))).not.toBe(was)
    expect(rule(produce(p, (d) => void (d.points[0].x += 0.1)))).not.toBe(was)
    expect(times()).toBe(3)
  })

  it('is gone through each time for a job that is still being put together', () => {
    const { rule } = count()
    const { p, at } = job()
    expect(rule(p).points).toBe(1)
    addPoint(p, 'socket2', at(3, 0))
    expect(rule(p).points).toBe(2)
  })
})

describe('the key of a look', () => {
  it('is its kind and what it is about, and no more than its kind where there is nothing to name', () => {
    const says = { level: 'warn', title: 'A', text: 'B', where: '', target: { t: 'project', id: '' } } as never
    expect(look('kz', 'one', says)).toMatchObject({ key: 'kz:one', kind: 'kz', title: 'A' })
    expect(look('kx', ['one', 'two'], says).key).toBe('kx:one:two')
    expect(look('af', [], says).key).toBe('af')
  })
})

describe('the job, sorted', () => {
  it('has each thing by where it is and what it is on', () => {
    const { p, b, l, cu, c, s, at } = job()
    const k = connect(p, c.id, { t: 'b', id: cu.id }, { t: 'p', id: s.id })!
    const lamp = addPoint(p, 'light', at(5, 1, 2.4))
    const post = addPoint(p, 'spike-light', at(3, 6, 0.2))
    const box = addAsset(p, at(1, 1, 0), 'Freezer', 'appliance')
    const g = ensureGrounds(p)
    const t = thingsOf(saved(p))
    // the open ground of a site is no storey, and the garden is no room
    expect(t.storeys).toHaveLength(1)
    expect(t.storey(l.id)!.rooms.map((r) => r.name)).toEqual(['Kitchen', 'Hall'])
    expect(t.storey(g.levels[0].id)).toBeUndefined()
    expect([t.point(s.id)?.kind, t.board(cu.id)?.name, t.asset(box.id)?.name, t.circuit(c.id)?.name, t.building(b.id)?.id, t.circuit(undefined)]).toEqual(['socket2', 'Consumer unit', 'Freezer', 'Sockets', b.id, undefined])
    expect([t.pointsOn(c.id).map((x) => x.id), t.cablesOn(c.id).map((x) => x.id), t.circuitsOn(cu.id).map((x) => x.id), t.pointsOn('none')]).toEqual([[s.id], [k.id], [c.id], []])
    // what is on a wall is in the room that it looks into
    expect([s, cu, lamp].map((x) => t.room(x)?.name)).toEqual(['Kitchen', 'Kitchen', 'Hall'])
    expect([s, lamp, post].map((x) => t.where(x))).toEqual(['Kitchen · Ground floor', 'Hall · Ground floor', 'Garden · Ground floor'])
    // a room whose name has been rubbed out goes by what sort of room it is, and never leaves a gap
    for (const name of ['', '  ']) {
      for (const r of l.rooms) r.name = name
      const bare = thingsOf(saved(p))
      expect([s, lamp].map((x) => bare.where(x))).toEqual(['Kitchen · Ground floor', 'Hall · Ground floor'])
      expect(bare.whereIn(bare.storey(l.id)!, l.rooms[0])).toBe('Kitchen · Ground floor')
    }
  })

  it('knows a home from its garage, and what has been wired from what has not', () => {
    const { p, b } = job()
    const t = thingsOf(saved(p))
    expect([t.home(t.building(b.id)!), t.begun(t.building(b.id)!)]).toEqual([true, true])
    for (const r of b.levels[0].rooms) if (r.type === 'kitchen') r.type = 'garage'
    p.points = []
    const u = thingsOf(saved(p))
    expect([u.home(u.building(b.id)!), u.begun(u.building(b.id)!)]).toEqual([false, false])
    p.premises = 'commercial'
    b.levels[0].rooms[0].type = 'kitchen'
    const w = thingsOf(saved(p))
    expect(w.home(w.building(b.id)!)).toBe(false)
  })

  it('is sorted once for each state of it', () => {
    const p = saved(job().p)
    expect(thingsOf(p)).toBe(thingsOf(p))
    expect(thingsOf(produce(p, (d) => void (d.points[0].x = 3)))).not.toBe(thingsOf(p))
  })

  it('is nothing for a job with nothing in it, or a storey with no rooms', () => {
    const p = newProject('t')
    addLevel(p, p.buildings[0].id)
    const t = thingsOf(saved(p))
    expect(t.storeys.map((s) => [s.rooms.length, s.walls.length, s.points.length])).toEqual([[0, 0, 0], [0, 0, 0]])
    expect(t.home(t.building(p.buildings[0].id)!)).toBe(false)
  })
})

describe('a door, and the rooms by it', () => {
  it('goes by the rooms on either side, or by the one where the other side is out of doors', () => {
    const { p, b, l, door } = job()
    expect(roomsBy(l, door).map((r) => r.name).sort()).toEqual(['Hall', 'Kitchen'])
    expect(openingName(l, door)).toMatch(/^(Hall to Kitchen|Kitchen to Hall)$/)
    const out = addOpening(p, b.id, l.id, { kind: 'door', x: 1, y: 3, angle: 0, width: 0.8, height: 2, sill: 0 })!
    expect(openingName(l, out)).toBe('Kitchen')
  })

  it('measures along it and out from it, and back again', () => {
    const o = { x: 4, y: 1, angle: Math.PI / 6 }
    const q = outOf(o, 0.3, -0.7)
    const { u, w } = inOpening(o, q)
    expect([u, w].map((n) => Math.round(n * 1000) / 1000)).toEqual([0.3, -0.7])
  })

  it('has places all over the floor of a room, however small', () => {
    const { l } = job()
    const spots = floorSpots(l.rooms[0])
    expect(spots.length).toBeGreaterThan(80)
    expect(spots.every((q) => q.x > 0 && q.x < 4 && q.y > 0 && q.y < 3)).toBe(true)
    expect(floorSpots({ ...l.rooms[0], poly: rectPoly(v(0, 0), v(0.1, 0.1)) })).toHaveLength(1)
  })
})

describe('the words', () => {
  it('name a few and count the rest, each once', () => {
    expect(some([])).toBe('')
    expect(some(['Hall'])).toBe('Hall')
    expect(some(['Hall', 'Hall', 'Kitchen'])).toBe('Hall and Kitchen')
    // one more is said by its name: "and 1 more" is no shorter
    expect(some(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C, D and E')
    expect(some(['A', 'B', 'C', 'D', 'E', 'F'])).toBe('A, B, C, D and 2 more')
    expect(some(['A', 'B', 'C', 'D'], 2)).toBe('A, B and 2 more')
  })

  it('call a thing what it is where it has no name, or its name has been rubbed out', () => {
    const { p, b, l } = job()
    const at = { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0.45, angle: 0 }
    const socket = addPoint(p, 'socket2', at)
    expect(nameOf(socket)).toBe('Double socket')
    expect(nameOf({ ...socket, label: ' Fridge ' })).toBe('Fridge')
    expect(nameOf({ ...addBoard(p, at), kind: 'consumer-unit', name: '  ' })).toBe('Consumer unit')
    expect(nameOf({ ...addAsset(p, at, 'Kettle', 'other'), name: '' })).toBe('Item')
    // and so are a room, a floor, a building and a flight of stairs
    expect([l.rooms[0], l, b, addStair(p, b.id, l.id, { x: 1, y: 2 })!].map((x) => nameOf({ ...x, name: ' ' }))).toEqual([ROOM_TYPE[l.rooms[0].type].label, 'Floor', 'Building', 'Stairs'])
  })

  it('call a circuit by its number where its name has been rubbed out', () => {
    const { p, cu, c } = job()
    c.way = 4
    expect([circuitName(p, c), circuitTitle(p, c), onBoard(cu)]).toEqual([c.name, `4. ${c.name}`, cu.name])
    for (const name of ['', '  ']) expect([circuitName(p, { ...c, name }), circuitTitle(p, { ...c, name })]).toEqual(['Circuit 4', 'Circuit 4'])
    // on a three-phase board a way has three, and its number says which
    cu.phases = 3
    expect(circuitName(p, { ...c, name: '', phase: 'L2' })).toBe('Circuit 4L2')
    expect([onBoard({ ...cu, name: ' ' }), onBoard(undefined)]).toEqual(['Consumer unit', ''])
  })

  it('go into the middle of a sentence, but for a name that is not a word', () => {
    expect([the('Kitchen sink'), the('TV'), the('EV charger'), the('Freezer'), the('Wood-burning stove')]).toEqual(['the kitchen sink', 'the TV', 'the EV charger', 'the freezer', 'the wood-burning stove'])
  })

  it('say a length to the nearest that a drawing says it', () => {
    expect([mm(0.123), metres(0.45), metres(1), metres(1.337), metres(12)]).toEqual(['120 mm', '450 mm', '1.00 m', '1.35 m', '12.00 m'])
    expect(metres(0.996)).toBe('1.00 m')
  })

  it('say it the same whichever way the building lies, where it is half way between two', () => {
    // a turned building has its corners out by a millionth of a millionth of a metre
    for (const off of [-1e-12, 0, 1e-12]) expect([mm(0.125 + off), metres(1.025 + off), tenth(2.25 + off), whole(6.5 + off), metres(1 + off)]).toEqual(['130 mm', '1.05 m', 2.3, 7, '1.00 m'])
  })
})
