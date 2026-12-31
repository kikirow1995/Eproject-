import { beforeAll, describe, expect, it } from 'vitest'
import { bbox, closestOnSeg, dist, fromSite, levelWalls, toSite } from '../geom/geom'
import { openRoof, solidTo } from '../geom/glass'
import { overlap, regionArea } from '../geom/regions'
import { POINT_KIND } from '../model/catalog'
import { conservatoryOf, CONSERVATORIES, DOORS_OUT, GLASS_ROOFS } from '../model/conservatory'
import { loadShelf } from '../model/library'
import { newProject } from '../model/ops'
import { BUILDING } from '../model/shelf/parts'
import type { Level, Project } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { describeFloor } from './describe'
import { glassAsked } from './glass'
import { readPlan } from './plan'
import { partNamed, partsFound } from './readymade'
import { refsOf } from './refs'
import { roomNamed } from './where'

/** A house of two storeys with its front door at the top of the page and a pair of doors to the garden at the bottom of it. */
const ROOMS = [
  { name: 'Living room', box: [0, 0, 3.9, 4.2] },
  { name: 'Hall', box: [4, 0, 1.9, 4.2] },
  { name: 'Kitchen', box: [0, 4.3, 5.9, 3] },
]
const INSIDE = [{ between: ['Hall', 'outside'], wall: 'top' }, { between: ['Hall', 'Kitchen'] }, { between: ['Hall', 'Living room'] }]
const DOORS = [...INSIDE, { between: ['Kitchen', 'outside'], wall: 'bottom', kind: 'patio', at: [2, 7.3] }]
const WINDOWS = [{ room: 'Living room', wall: 'top', width: 1.8 }, { room: 'Kitchen', wall: 'bottom', along: 4.6, width: 1.2 }]

function house(more: object = {}, turn = 0, wiring = 'none') {
  const p = newProject('Glass')
  const ground = { name: 'Ground floor', rooms: ROOMS, doors: DOORS, windows: WINDOWS, stairs: [{ room: 'Hall', at: [5.4, 0.9], towards: 'bottom' }], ...more }
  const first = { name: 'First floor', rooms: [{ name: 'Bedroom', box: [0, 0, 3.9, 7.3] }, { name: 'Landing', box: [4, 0, 1.9, 7.3] }], doors: [{ between: ['Bedroom', 'Landing'] }] }
  const { plan, wrong } = readPlan({ wiring, buildings: [{ name: 'House', turn, roof: { kind: 'gable' }, floors: [ground, first] }] })
  const was = buildPlan(p, plan)
  return { p, wrong, b: p.buildings[0], l: p.buildings[0].levels[0], ...was }
}
const glazed = (l: Level) => l.rooms.filter((r) => r.make && !r.open)
const size = (r: { poly: { x: number; y: number }[] }) => {
  const b = bbox(r.poly)
  return [b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY].map((n) => Math.round(n * 100) / 100)
}
const tell = (p: Project, id: string, set: object) => applyChanges(p, [{ id, set }])

beforeAll(() => loadShelf())

describe('a conservatory asked for in one line', () => {
  it('goes over the doors to the garden, with a roof and doors of its own', () => {
    for (const said of [{}, { style: 'edwardian' }, true]) {
      const { l, b, look, made, wrong } = house({ conservatories: [said] })
      expect([wrong, look]).toEqual([[], []])
      const [r] = glazed(l)
      expect(glazed(l)).toHaveLength(1)
      expect(r).toMatchObject({ name: 'Conservatory', type: 'conservatory' })
      expect(size(r).slice(2)).toEqual([4, 3])
      // the doors that were there open into it
      expect(size(r)[1]).toBeCloseTo(7.3, 2)
      const back = l.openings.find((o) => dist(o, { x: 2, y: 7.35 }) < 0.2)!
      expect(back.x > size(r)[0] && back.x < size(r)[0] + 4).toBe(true)
      expect(openRoof(b, l, r)?.room).toBe(r.id)
      expect(conservatoryOf(l, r)).toMatchObject({ style: 'edwardian', doors: 'french', roof: 'glass', dwarf: 0.6 })
      expect(made.join('\n')).toMatch(/Conservatory \[.*bottom wall of Kitchen.*glass walls on a low wall 0\.6 m high, edwardian roof of glass, french doors/)
    }
  })
  it('is each of them, the size and the colour that was said, however it was said', () => {
    for (const s of CONSERVATORIES)
      for (const d of DOORS_OUT) {
        const { l, look } = house({ conservatories: [{ style: s.id, width: '3600mm', depth: 2.6, low_wall: 0, roof: 'poly', doors: d.id, colour: 'anthracite' }] })
        expect(look).toEqual([])
        expect(conservatoryOf(l, glazed(l)[0]), `${s.id} ${d.id}`).toMatchObject({ style: s.id, dwarf: 0, roof: 'poly', doors: d.id, colour: '#383e42' })
        expect(size(glazed(l)[0]).slice(2)).toEqual([3.6, 2.6])
      }
    for (const g of GLASS_ROOFS) expect(conservatoryOf(house({ conservatories: [{ roof: g.id }] }).l, glazed(house({ conservatories: [{ roof: g.id }] }).l)[0]).roof).toBe(g.id)
    expect(['Lean-to', 'Victorian', 'a gable end', 'Georgian', 'mediterranean'].map((x) => (glassAsked(x) || {}).style)).toEqual(['leanto', 'victorian', 'gable', 'edwardian', 'leanto'])
    expect([glassAsked('none'), glassAsked(false), glassAsked('brick'), glassAsked(true), glassAsked('lovely'), glassAsked(4)]).toEqual([false, false, false, {}, undefined, undefined])
  })
  it('goes against the wall that was said, on a house that is turned as well', () => {
    for (const turn of [0, 30, -45]) {
      for (const [wall, room, at] of [['right', 'Kitchen', [5.95, 4.3, 1]], ['left', 'Living room', [-0.05, 0, 1]], ['bottom', 'Kitchen', [0, 7.35, 0]]] as const) {
        const { l, look } = house({ conservatories: [{ room, wall, width: 2.4, depth: 2 }] }, turn)
        expect(look.filter((x) => !/no door from the house/.test(x)), `${wall} ${turn}`).toEqual([])
        const [x, y, w, h] = size(glazed(l)[0])
        expect(Math.min(Math.abs(at[2] ? x - at[0] : y - at[1]), Math.abs(at[2] ? x + w - at[0] : y + h - at[1]))).toBeLessThan(0.15)
        expect([w, h].sort()).toEqual([2, 2.4])
      }
    }
  })
  it('says so where there is no way into it, and hangs the door that was asked for between the two', () => {
    const wall = { room: 'Kitchen', wall: 'right', width: 2.4, depth: 2, name: 'Sun room' }
    expect(house({ conservatories: [wall] }).look.join()).toContain('There is no door from the house into Sun room yet')
    const { l, look } = house({ conservatories: [wall], doors: [...DOORS, { between: ['Kitchen', 'Sun room'], kind: 'door', style: 'glazed' }] })
    expect(l.openings.some((o) => o.style === 'glazed' && Math.abs(o.x - 5.95) < 0.15)).toBe(true)
    expect(look).toEqual([])
  })
  it('is the room of that name where one was given as well, and not another beside it', () => {
    const more = { rooms: [...ROOMS, { name: 'Conservatory', box: [1, 7.4, 3.5, 2.8] }], doors: [...INSIDE, { between: ['Kitchen', 'Conservatory'], kind: 'patio' }], conservatories: [{ style: 'victorian', roof: 'poly' }] }
    const { l, look, made } = house(more)
    expect(look).toEqual([])
    expect(l.rooms.filter((r) => r.type === 'conservatory')).toHaveLength(1)
    expect(conservatoryOf(l, glazed(l)[0])).toMatchObject({ style: 'victorian', roof: 'poly' })
    expect(made.join()).toContain('victorian roof of polycarbonate')
  })
  it('says in words what is in the way of one', () => {
    const said = (x: object) => house({ conservatories: [x] }).look.join()
    expect(said({ room: 'Ballroom' })).toMatch(/not put up: there is no room called "Ballroom" on the Ground floor \(it has Living room, Hall and Kitchen\)/)
    expect(said({ room: 'Kitchen', wall: 'top' })).toMatch(/the top wall of Kitchen is not an outside wall \(its outside walls: (?=.*left)(?=.*right)(?=.*bottom)/)
    expect(said({ width: 9 })).toMatch(/Conservatory is .* and not 9 m by 3 m: that is all the room there is/)
    // nothing that is told to an AI is about what to tap
    for (const x of [{ room: 'Hall', wall: 'top', width: 30 }, { at: [40, 40] }, { room: 'Hall', wall: 'left' }]) expect(said(x)).not.toMatch(/\btap\b/i)
  })
  it('has nothing that is worked by electricity on its glass', () => {
    for (const low_wall of [0, 0.3, 0.6, 0.9]) {
      const { p, l } = house({ conservatories: [{ low_wall }], usual: true, items: [{ kind: 'socket2', room: 'Conservatory', wall: 'bottom', count: 2 }, { kind: 'switch1', room: 'Conservatory' }] }, 0, 'items')
      const walls = levelWalls(l)
      let n = 0
      for (const x of p.points.filter((q) => q.levelId === l.id && POINT_KIND[q.kind].mount !== 'ceiling')) {
        const near = walls.map((w) => ({ w, d: closestOnSeg(x, w.a, w.b).d })).filter((q) => q.d < 0.2).sort((a, c) => a.d - c.d)[0]?.w
        if (!near) continue
        n++
        expect(x.h, `${x.kind} on glass over ${low_wall} m of wall`).toBeLessThan(solidTo(near, l.height))
      }
      expect(n).toBeGreaterThan(8)
    }
  })
})

describe('a room that is there', () => {
  const ref = (p: Project, l: Level, name: string) => refsOf(p)('room', roomNamed(l, name)!.id)
  it('is made of glass, altered, and given its brick walls back', () => {
    const { p, b, l } = house({ rooms: [...ROOMS, { name: 'Garden room', box: [1, 7.4, 3.5, 2.8] }] })
    const id = ref(p, l, 'Garden room')
    const room = () => roomNamed(l, 'Garden room')!
    const got = tell(p, id, { conservatory: { style: 'gable', low_wall: 0.45, roof: 'poly', doors: 'bifold', colour: 'black' } })
    expect(got.wrong).toEqual([])
    expect(got.done.join()).toMatch(/glass walls on a low wall 0\.45 m high, gable roof of polycarbonate, bi-fold doors, frames #1d1e20/)
    expect(conservatoryOf(l, room())).toMatchObject({ style: 'gable', dwarf: 0.45, roof: 'poly', doors: 'bifold' })
    expect(openRoof(b, l, room())?.room).toBe(room().id)
    // and it is read back as what it is
    expect(describeFloor(p, b, l)).toMatch(/ROOM r:\w+ Garden room \([^)]*glass walls on a low wall 0\.45 m high/)
    // one thing about it is changed, and the rest is as it was
    expect(tell(p, id, { conservatory: { low_wall: 0 } }).done.join()).toContain('glass walls down to the floor, gable roof of polycarbonate')
    expect(tell(p, id, { conservatory: 'leanto' }).wrong).toEqual([])
    expect(conservatoryOf(l, room())).toMatchObject({ style: 'leanto', dwarf: 0, roof: 'poly', doors: 'bifold' })
    expect(tell(p, id, { conservatory: { width: 3, depth: 2.4 } }).wrong).toEqual([])
    expect(size(room()).slice(2).sort()).toEqual([2.4, 3])
    expect(tell(p, id, { conservatory: 'none' }).done.join()).toContain('its walls are solid again')
    expect(room().make).toBeUndefined()
    expect(room().roof).toBeUndefined()
    expect(tell(p, id, { conservatory: 'none' }).wrong.join()).toContain('its walls are not glass')
    expect(tell(p, id, { conservatory: 'lovely' }).wrong.join()).toContain('conservatory is what it is to be')
  })
  it('says what cannot be done to it', () => {
    const { p, l } = house()
    // with a bedroom on top of it there is no roof of its own to have
    const got = tell(p, ref(p, l, 'Kitchen'), { conservatory: { style: 'gable' } })
    expect(got.wrong.join()).toContain('there is a floor on top of it')
    expect(roomNamed(l, 'Kitchen')!.make).toBeTruthy()
    const zone = house({ rooms: [...ROOMS, { name: 'Patio', type: 'area', box: [0, 7.4, 3, 3] }] })
    for (const r of zone.l.rooms.filter((q) => q.source === 'zone' || q.open)) expect(tell(zone.p, refsOf(zone.p)('room', r.id), { conservatory: true }).wrong.join()).toContain('only a room that has walls')
  })
})

describe('what is ready-made in the library, by name', () => {
  const some = (parts: (string | object)[], more: object = {}, turn = 0) => house({ parts, ...more }, turn)
  it('is found by its name, by some words of it, or by the names that come near', () => {
    for (const t of BUILDING) expect(partNamed(BUILDING as never, t.name), t.name).toBe(t)
    for (const [said, id] of [['open porch', 'porch-open'], ['timber garden room', 'garden-room'], ['carport', 'carport'], ['CARPORT', 'carport'], ['orangery', 'orangery'], ['red front door', 'door-front-red'], ['double garage', 'garage-double']]) expect((partNamed(BUILDING as never, said) as { id: string }).id, said).toBe(id)
    expect(partNamed(BUILDING as never, 'inflatable garage')).toEqual(expect.arrayContaining([expect.stringMatching(/garage/i)]))
    expect(partNamed(BUILDING as never, 'xylophone')).toEqual([])
    expect(partsFound(null, 'porch', []).length).toBeGreaterThan(3)
    expect(partsFound(null, 'xylophone', [])).toEqual([])
  })
  it('every one of them goes in where one of those goes, or says why it did not', () => {
    for (const turn of [0, 30])
      for (const t of BUILDING) {
        const { p, l, look, made } = some([t.name], {}, turn)
        if (t.spec.t !== 'part') continue
        const at = `${t.name} ${turn}`
        if (t.spec.of === 'wall' || /^(inside|shop)/i.test(t.group)) continue
        if (t.spec.of === 'piece' || t.spec.of === 'conservatory') {
          expect(made.length, `${at}: ${look.join()}`).toBeGreaterThan(0)
          expect(made.join(), at).not.toMatch(/undefined|NaN/)
          const open = t.spec.of === 'piece' && t.spec.against === 'open'
          expect(p.buildings, at).toHaveLength(open ? 2 : 1)
          if (!open) expect(l.rooms.some((r) => r.built === t.id), at).toBe(true)
        } else expect(made.length + look.length, at).toBeGreaterThan(0)
        expect(look.join(), at).not.toMatch(/undefined|NaN|\btap\b/i)
      }
  })
  it('puts a porch over the front door, a garage beside the house, and a shed down the garden', () => {
    const { l } = some(['open porch'])
    const porch = l.rooms.find((r) => r.built === 'porch-open')!
    const front = l.openings.find((o) => o.kind === 'door' && Math.abs(o.y + 0.05) < 0.1)!
    const [x, , w] = size(porch)
    expect(front.x > x && front.x < x + w).toBe(true)
    for (const [name, turn] of [['Detached garage', 0], ['Garden shed', 0], ['Detached garage', 30], ['Garden shed', 30]] as const) {
      const { p, b } = some([name], {}, turn)
      const made = p.buildings.find((q) => q !== b)!
      expect(made.name).toBe(name)
      // nothing of it is in the house, or in front of it
      const of = (q: typeof b) => q.levels[0].rooms.flatMap((r) => r.poly.map((c) => toSite(q, c))).map((c) => fromSite(b, c))
      const [mine, its] = [bbox(of(b)), bbox(of(made))]
      expect(its.minX > mine.maxX || its.maxX < mine.minX || its.minY > mine.maxY, `${name} ${turn}`).toBe(true)
      expect(its.minY).toBeGreaterThan(mine.minY - 0.2)
    }
  })
  it('goes somewhere else where the likeliest place is taken, and stands in a row with what is there', () => {
    const { p, b, l, look } = some(['Garden shed', 'Walk-in greenhouse', 'Timber garden room', 'Detached garage', 'Carport', 'Garage built on', 'Edwardian conservatory'])
    expect(look).toEqual([])
    expect(l.rooms.filter((r) => r.built).map((r) => r.built).sort()).toEqual(['carport', 'cons-edwardian', 'garage-attached'])
    for (const [i, r] of l.rooms.entries()) for (const q of l.rooms.slice(i + 1)) expect(regionArea(overlap([[r.poly]], [[q.poly]])), `${r.name} and ${q.name}`).toBe(0)
    const [shed, greenhouse, room] = p.buildings.filter((q) => q !== b)
    expect([shed, greenhouse, room].map((q) => [q.name, q.rotation])).toEqual([['Garden shed', 180], ['Walk-in greenhouse', 180], ['Timber garden room', 180]])
    const all = p.buildings.map((q) => q.levels[0].rooms.map((r) => [r.poly.map((c) => toSite(q, c))]))
    for (const [i, x] of all.entries()) for (const y of all.slice(i + 1)) expect(regionArea(overlap(x, y))).toBe(0)
  })
  it('is the building that was given a name and nothing else', () => {
    const p = newProject('Glass')
    const floors = (...parts: string[]) => [{ name: 'Ground floor', parts }]
    const { plan, wrong } = readPlan({ wiring: 'none', buildings: [{ name: 'Garage', floors: floors('Double garage') }, { name: 'Tool store', at: [12, 0], floors: floors('Garden shed') }, { floors: floors('Timber garden room') }] })
    expect([wrong, buildPlan(p, plan).look]).toEqual([[], []])
    expect(p.buildings.map((b) => [b.name, b.levels[0].rooms.length])).toEqual([['Garage', 1], ['Tool store', 1], ['Timber garden room', 1]])
  })
  it('knows a front door from a back one, and changes the doors inside all together', () => {
    const at = (parts: object | string, of: string, more: object = {}) => some([parts as object], more).l.openings.filter((o) => o.lib === of).map((o) => [o.x, o.y].map((n) => Math.round(n * 10) / 10))
    expect(at('Grey back door', 'door-back-grey')).toEqual([[2, 7.3]])
    expect(at('Bi-fold doors, 3 m, grey', 'door-bifold-grey')).toEqual([[2, 7.3]])
    expect(at('Oak flush door', 'door-inside-oak')).toHaveLength(2)
    expect(at({ part: 'Oak flush door', between: ['Hall', 'Kitchen'] }, 'door-inside-oak')).toHaveLength(1)
    expect(at({ part: 'Oak flush door', between: ['Living room', 'Kitchen'] }, 'door-inside-oak')).toHaveLength(1)
    expect(at({ part: 'White back door', between: ['Kitchen', 'outside'], wall: 'right' }, 'door-back-white')[0][0]).toBeCloseTo(5.9, 0)
    // a garage door is for the garage, where there is one
    const garage = { rooms: [...ROOMS, { name: 'Garage', box: [6, 0, 3, 5] }] }
    expect(at('Roller door, grey', 'garage-roller-grey', garage)).toHaveLength(1)
    expect(some(['Roller door, grey']).look.join()).toContain('say which room it goes in')
    expect(some([{ part: 'Oak flush door', between: ['Hall', 'Attic'] }]).look.join()).toContain('there is no room called "Attic"')
    // each window of the room that was named, and no other
    expect(some([{ part: 'Sash window with bars', room: 'Kitchen' }]).l.openings.filter((o) => o.lib).map((o) => o.lib)).toEqual(['window-sash-bars'])
  })
  it('makes the door that is there into one of them, and puts one in where there is none', () => {
    const { l, look, made } = some([{ part: 'Red front door', room: 'Hall' }, { part: 'open porch' }])
    expect(look).toEqual([])
    expect(l.openings.filter((o) => o.lib === 'door-front-red')).toHaveLength(1)
    expect(l.openings.filter((o) => o.kind === 'door')).toHaveLength(4)
    expect(made[0]).toMatch(/The door in the top wall of Hall at .* is now/)
    const { l: m, look: no } = some([{ part: 'door-front-red', room: 'Living room', wall: 'left' }])
    expect(no).toEqual([])
    const o = m.openings.find((x) => x.lib === 'door-front-red')!
    expect(Math.abs(o.x + 0.05)).toBeLessThan(0.1)
    expect(some(['Sash window']).look.join()).toMatch(/say which room it goes in|nothing ready-made/)
  })
  it('makes one that is on the plan into one of them, with change', () => {
    const { p, l } = house()
    const o = l.openings.find((x) => x.kind === 'door' && x.style === 'french')!
    const id = refsOf(p)('opening', o.id)
    expect(tell(p, id, { part: 'Red front door' }).wrong).toEqual([])
    expect(o.lib).toBe('door-front-red')
    expect(tell(p, id, { part: 'open porch' }).wrong.join()).toContain('is no door or window')
    expect(tell(p, id, { part: 'portcullis' }).wrong.join()).toContain('there is nothing ready-made called "portcullis"')
  })
  it('says what it did not find, and goes on with the rest', () => {
    const { l, look } = some(['portcullis', 'carport', { part: '' }])
    expect(look.join()).toContain('portcullis was not put in: there is nothing ready-made called "portcullis"')
    expect(l.rooms.some((r) => r.built === 'carport')).toBe(true)
  })
})
