// Putting a finish on the walls, the rooms, the roofs and the ground, putting back what was there, and what becomes of it when what it is on
// is moved, copied or taken away.
import { produce } from 'immer'
import { beforeAll, describe, expect, it } from 'vitest'
import { levelWalls, rectPoly, v } from '../geom/geom'
import { defaultRoof, roofForm } from '../geom/roof'
import { goesWith, carryAll, reshapeRoom, takeHold } from './carry'
import { copyFloor, copyRoom } from './copying'
import { followFacings, joined } from './facings'
import { byItself, finishAt, isThere, keyOf, partsOf, placeName, placesOf, putBack, putFinish, reachesOf, seenAt, sideAt, usedFor, type Finish, type FinishOn } from './finishing'
import { addGround } from './ground'
import { loadShelf, shelfNow, sweepLib, usesOf } from './library'
import { addLevel, addLevelLike, addRoom, addWall, newProject, removeRoom, syncSpaces } from './ops'
import { clientCopy } from './share'
import type { Level, Project, Vec2 } from './types'

beforeAll(loadShelf)
const of = (id: string) => shelfNow().get(id) as Finish
/** One of somebody's own, which the job has to take with it. */
const own = (id: string, clear?: number): Finish => ({ ...of('paint-duck-egg'), id, v: 1, name: 'Our own', spec: { ...of('paint-duck-egg').spec, ...(clear ? { clear } : {}) } })

/** Two rooms side by side with a bedroom over both, and a gable roof. */
function house() {
  const p: Project = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const living = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Living room')!
  const kitchen = addRoom(p, b.id, l.id, rectPoly(v(5, 0), v(8, 4)), 'kitchen', 'Kitchen')!
  const up = b.levels[1] ?? addLevel(p, b.id)!
  up.rooms = []
  const bed = addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(8, 4)), 'bedroom', 'Bedroom')!
  b.roof = defaultRoof('gable')
  return { p, b, l, up, living, kitchen, bed }
}
/** What is faced with something of its own on a storey, as from where to where. */
const faced = (l: Level) =>
  levelWalls(l)
    .filter((w) => w.clad)
    .map((w) => `${w.clad} ${[w.a, w.b].map((q) => `${+q.x.toFixed(2)},${+q.y.toFixed(2)}`).sort().join(' to ')}`)
    .sort()
const front = (p: Project, x = 2): FinishOn => sideAt(p.buildings[0], p.buildings[0].levels[0], v(x, 0), v(0, -1))!

describe('the walls of a building', () => {
  it('have one out of the library with the nearest of the five beside it, or one of the five and nothing else', () => {
    const { p, b } = house()
    const on: FinishOn = { t: 'building', id: b.id }
    expect([finishAt(p, on), usedFor(p, on), placeName(p, on), reachesOf(p, on)]).toEqual(['brick', 'outside', 'Outside walls', []])
    putFinish(p, on, of('stone-cotswold'))
    expect([b.clad, b.finish, finishAt(p, on)]).toEqual(['stone-cotswold', 'stone', 'stone-cotswold'])
    putFinish(p, on, of('timber-larch'))
    expect([b.clad, b.finish]).toEqual(['timber-larch', 'timber'])
    putFinish(p, on, 'render')
    expect([b.clad, b.finish, 'clad' in b]).toEqual([undefined, 'render', false])
  })
  it('takes in one that was faced by itself, however that was done', () => {
    const { p, b, l } = house()
    addWall(p, b.id, l.id, v(0, 4), v(8, 4))
    putFinish(p, front(p), of('stone-cotswold'))
    putFinish(p, { t: 'wall', id: l.walls[0].id }, of('render-white'))
    expect(faced(l)).toEqual(['render-white 0,4 to 8,4', 'stone-cotswold 0,0 to 8,0'])
    putFinish(p, { t: 'building', id: b.id }, 'metal')
    expect([faced(l), l.walls[0].clad, l.facings, b.finish]).toEqual([[], undefined, undefined, 'metal'])
  })
  it('gives the job a copy of one that is not the app’s own, and of no other', () => {
    const { p, b } = house()
    putFinish(p, { t: 'building', id: b.id }, own('mine-1'))
    expect(p.lib?.map((x) => x.id)).toEqual(['mine-1'])
    putFinish(p, { t: 'building', id: b.id }, of('brick-red'))
    sweepLib(p)
    expect(p.lib ?? []).toEqual([])
  })
})

describe('one wall of a house that is made of rooms', () => {
  it('is faced from corner to corner, on its own storey or on all of them, and nothing is drawn for it', () => {
    const { p, l, up } = house()
    const on = front(p)
    expect(on).toMatchObject({ t: 'side', a: { x: 0, y: 0 }, b: { x: 8, y: 0 } })
    expect(reachesOf(p, on).map((x) => x.id)).toEqual(['one', 'side', 'storey', 'all'])
    putFinish(p, on, of('stone-cotswold'))
    expect([faced(l), faced(up), l.walls]).toEqual([['stone-cotswold 0,0 to 8,0'], [], []])
    expect(finishAt(p, on)).toBe('stone-cotswold')
    // and it is found again by the place that was pressed
    expect(keyOf(front(p, 7))).toBe(keyOf(on))
    for (const x of placesOf(p, on, 'side')) putFinish(p, x, of('brick-multi'))
    expect([faced(l), faced(up)]).toEqual([['brick-multi 0,0 to 8,0'], ['brick-multi 0,0 to 8,0']])
    expect(usesOf(p)).toEqual(new Set(['brick-multi']))
  })
  it('is one of all those round its storey, which can be done together: brick below and render above', () => {
    const { p, b, l, up } = house()
    putFinish(p, { t: 'building', id: b.id }, of('brick-multi'))
    const on = sideAt(b, up, v(4, 0))!
    for (const x of placesOf(p, on, 'storey')) putFinish(p, x, of('render-white'))
    const sides = (x: Level) => levelWalls(x).filter((w) => w.out).map((w) => w.clad)
    expect([sides(up).every((c) => c === 'render-white'), sides(up).length > 3, sides(l).some((c) => c)]).toEqual([true, true, false])
    expect(seenAt(p, front(p))).toBe('brick-multi')
    // a bungalow has one storey: to say so again is no help
    const low = house()
    low.b.levels = [low.l]
    expect(reachesOf(low.p, front(low.p)).map((x) => x.id)).toEqual(['one', 'all'])
  })
  it('goes back to what the rest of the house has', () => {
    const { p, b, l } = house()
    const on = front(p)
    putFinish(p, { t: 'building', id: b.id }, of('render-white'))
    putFinish(p, on, of('stone-cotswold'))
    expect([finishAt(p, on), seenAt(p, on)]).toEqual(['stone-cotswold', 'stone-cotswold'])
    putFinish(p, on, undefined)
    expect([finishAt(p, on), seenAt(p, on), l.facings, byItself(p, on)]).toEqual([undefined, 'render-white', undefined, 'As the rest'])
  })
  it('is what it was in all else: as many walls, as thick, and no room any different', () => {
    const { p, l } = house()
    const plain = (x: Level) => levelWalls(x).map((w) => ({ ...w, clad: undefined }))
    const [walls, rooms] = [plain(l), JSON.stringify(l.rooms)]
    putFinish(p, front(p), of('stone-cotswold'))
    expect(plain(l)).toEqual(walls)
    syncSpaces(l)
    expect(JSON.stringify(l.rooms)).toBe(rooms)
  })
  it('has it on the walls that were drawn along it, and beside them only where there are none', () => {
    const { p, b, l } = house()
    const w = addWall(p, b.id, l.id, v(0, 0), v(5, 0))!
    putFinish(p, front(p), of('stone-cotswold'))
    expect(l.walls.find((x) => x.id === w.id)?.clad).toBe('stone-cotswold')
    expect(l.facings).toEqual([{ a: { x: 5, y: 0 }, b: { x: 8, y: 0 }, clad: 'stone-cotswold' }])
    expect(faced(l)).toEqual(['stone-cotswold 0,0 to 8,0'])
    putFinish(p, front(p), undefined)
    expect([l.walls[0].clad, l.facings]).toEqual([undefined, undefined])
  })
  it('is not a wall between two rooms, which has no outside', () => {
    const { p, b, l } = house()
    expect(sideAt(b, l, v(5, 2), v(1, 0))).toBeUndefined()
    addWall(p, b.id, l.id, v(5, 0), v(5, 4))
    expect(isThere(p, { t: 'wall', id: l.walls[0].id })).toBe(false)
    expect(isThere(p, front(p))).toBe(true)
  })
})

/** Change a job as the app does, and see what has become of the facings. */
const change = (p: Project, fn: (d: Project) => void): Project =>
  produce(p, (d) => {
    fn(d)
    followFacings(d, p)
  })
const still = (p: Project) => produce(p, () => {})

describe('what a wall is faced with, when the rooms are changed', () => {
  const start = () => {
    const h = house()
    putFinish(h.p, front(h.p), of('stone-cotswold'))
    return { ...h, p: still(JSON.parse(JSON.stringify(h.p)) as Project) }
  }
  const [G, room] = [(p: Project) => p.buildings[0].levels[0], (p: Project, name: string) => p.buildings[0].levels[0].rooms.find((r) => r.name === name)!]
  const move = (d: Project, name: string, by: Vec2) => {
    const [b, l, r] = [d.buildings[0], G(d), room(d, name)]
    const c = goesWith(d, b, l, r)
    r.poly = r.poly.map((q) => v(q.x + by.x, q.y + by.y))
    carryAll(d, l, c, by)
  }
  it('goes with a room that is dragged away, and stays on the one that is not', () => {
    const { p } = start()
    const q = change(p, (d) => move(d, 'Kitchen', v(3, 2)))
    expect(faced(G(q))).toEqual(['stone-cotswold 0,0 to 5,0', 'stone-cotswold 11,2 to 8,2'])
    // and is one again when that is put back
    expect(faced(G(change(q, (d) => move(d, 'Kitchen', v(-3, -2)))))).toEqual(['stone-cotswold 0,0 to 8,0'])
  })
  it('goes with the wall that is pulled out, for as far as that goes', () => {
    const { p } = start()
    const q = change(p, (d) => {
      const [b, l, r] = [d.buildings[0], G(d), room(d, 'Living room')]
      reshapeRoom(d, l, takeHold(d, b, l, r, [0]), [v(0, -1), v(5, -1), v(5, 4), v(0, 4)])
    })
    expect(faced(G(q))).toEqual(['stone-cotswold 0,-1 to 5,-1', 'stone-cotswold 5,0 to 8,0'])
    // a room made longer takes it along to the new corner
    const longer = change(p, (d) => {
      const [b, l, r] = [d.buildings[0], G(d), room(d, 'Kitchen')]
      reshapeRoom(d, l, takeHold(d, b, l, r, [1]), [v(5, 0), v(10, 0), v(10, 4), v(5, 4)])
    })
    expect(faced(G(longer))).toEqual(['stone-cotswold 0,0 to 10,0'])
  })
  it('stays where it is when a corner is put in, or a wall is drawn across the room', () => {
    const { p } = start()
    const corner = change(p, (d) => void room(d, 'Living room').poly.splice(1, 0, v(2, 0)))
    expect(faced(G(corner))).toEqual(['stone-cotswold 0,0 to 8,0'])
    // and with a piece of that pulled out, it is on both
    const bay = change(p, (d) => void room(d, 'Living room').poly.splice(1, 0, v(2, 0), v(2, -1), v(5, -1)))
    expect(faced(G(bay))).toEqual(['stone-cotswold 0,0 to 2,0', 'stone-cotswold 2,-1 to 5,-1', 'stone-cotswold 5,0 to 8,0'])
    const cut = change(p, (d) => {
      addWall(d, d.buildings[0].id, G(d).id, v(2, 0), v(2, 4))
      syncSpaces(G(d))
    })
    expect(G(cut).rooms.length).toBe(3)
    expect(faced(G(cut)).join()).toMatch(/0,0/)
    expect(levelWalls(G(cut)).filter((w) => w.out && w.a.y === 0 && w.b.y === 0).every((w) => w.clad)).toBe(true)
  })
  it('is on every piece of a drawn wall that is cut to let a room out, with how thick that is', () => {
    const { p, b, l, living } = house()
    addWall(p, b.id, l.id, v(0, 0), v(8, 0), 0.3)
    putFinish(p, { t: 'wall', id: l.walls[0].id }, of('stone-cotswold'))
    reshapeRoom(p, l, takeHold(p, b, l, living, [0]), [v(0, -1), v(5, -1), v(5, 4), v(0, 4)])
    expect(l.walls.length).toBeGreaterThan(1)
    expect(l.walls.map((w) => [w.clad, w.thickness])).toEqual(l.walls.map(() => ['stone-cotswold', 0.3]))
    expect(faced(l)).toEqual(expect.arrayContaining(['stone-cotswold 0,-1 to 5,-1', 'stone-cotswold 5,0 to 8,0']))
  })
  it('goes when the room does, and comes along with a copy of it, and up on to a storey that is the same', () => {
    const { p } = start()
    expect(faced(G(change(p, (d) => removeRoom(d, room(d, 'Living room').id))))).toEqual(['stone-cotswold 5,0 to 8,0'])
    const twice = change(p, (d) => void copyRoom(d, room(d, 'Living room').id, { wiring: 'none' }))
    // the copy is put up against it, so that the two have one long front
    expect(faced(G(twice))).toEqual(['stone-cotswold -5,0 to 8,0'])
    const up = change(p, (d) => void copyFloor(d, d.buildings[0].id, G(d).id, { wiring: 'none', mirror: true }))
    expect(faced(up.buildings[0].levels.at(-1)!)).toEqual(['stone-cotswold 0,0 to 8,0'])
    const like = change(p, (d) => void addLevelLike(d, d.buildings[0].id, G(d).id))
    expect(faced(like.buildings[0].levels.at(-1)!)).toEqual(['stone-cotswold 0,0 to 8,0'])
  })
  it('is left as it is by whoever moves nothing, down to the very list', () => {
    const { p } = start()
    expect(change(p, (d) => void (d.name = 'Another'))).toMatchObject({ buildings: p.buildings })
    expect(G(change(p, (d) => void (d.name = 'Another'))).facings).toBe(G(p).facings)
    const other = change(p, (d) => void (d.buildings[0].levels[1].rooms[0].name = 'Big bedroom'))
    expect(G(other).facings).toBe(G(p).facings)
  })
  it('is one where two of the same meet, and two where they are not the same', () => {
    const on = (x0: number, x1: number, clad = 'a', y = 0) => ({ a: v(x0, y), b: v(x1, y), clad })
    expect(joined([on(0, 2), on(2, 5)])).toEqual([on(0, 5)])
    expect(joined([on(0, 2), on(4, 5), on(1.5, 4.5)])).toEqual([on(0, 5)])
    expect(joined([on(0, 2), on(2, 5, 'b'), on(0, 2, 'a', 3)]).length).toBe(3)
  })
})

describe('the rooms', () => {
  it('have a floor, walls and a ceiling, each by itself or on the whole of the storey', () => {
    const { p, l, living, kitchen } = house()
    const terrace = addRoom(p, p.buildings[0].id, l.id, rectPoly(v(0, 4), v(5, 7)), 'outdoor', 'Terrace')!
    terrace.open = true
    expect([partsOf(p, living.id), partsOf(p, terrace.id)]).toEqual([['floor', 'walls', 'ceiling'], ['floor']])
    const floor: FinishOn = { t: 'room', id: living.id, part: 'floor' }
    expect([usedFor(p, floor), usedFor(p, { ...floor, part: 'walls' }), usedFor(p, { ...floor, part: 'ceiling' }), placeName(p, floor)]).toEqual(['floor', 'inside', 'ceiling', 'Living room floor'])
    for (const x of placesOf(p, floor, 'all')) putFinish(p, x, of('floor-oak'))
    expect([living.floor, kitchen.floor, terrace.floor]).toEqual(['floor-oak', 'floor-oak', undefined])
    putFinish(p, { t: 'room', id: living.id, part: 'walls' }, of('paint-duck-egg'))
    putFinish(p, floor, undefined)
    expect([living.floor, living.walls, 'floor' in living, byItself(p, floor)]).toEqual([undefined, 'paint-duck-egg', false, 'None chosen'])
  })
  it('have no ceiling where they are open up to a roof of glass, or are in it', () => {
    const { p, b, bed } = house()
    b.roof!.cover = 'glass-clear'
    expect(partsOf(p, bed.id)).toEqual(['floor', 'walls'])
  })
})

describe('the roofs', () => {
  /** With an extension at the back that has a roof worked out for it. */
  const extended = () => {
    const h = house()
    addRoom(h.p, h.b.id, h.l.id, rectPoly(v(0, 4), v(4, 7)), 'utility', 'Utility room')
    return { ...h, part: roofForm(h.b)!.parts.findIndex((x) => !x.main) }
  }
  it('are covered as the main one is until they are told otherwise', () => {
    const { p, b, part } = extended()
    const [main, back]: FinishOn[] = [{ t: 'roof', id: b.id, part: 0 }, { t: 'roof', id: b.id, part }]
    putFinish(p, main, of('roof-slate'))
    expect(b.roof!.cover).toBe('roof-slate')
    expect([finishAt(p, back), seenAt(p, back), byItself(p, back), b.roofParts]).toEqual([undefined, 'roof-slate', 'As the main roof', undefined])
    // the same again is nothing of its own, and something else is
    putFinish(p, back, of('roof-slate'))
    expect(b.roofParts).toBeUndefined()
    putFinish(p, back, of('metal-seam'))
    expect([finishAt(p, back), b.roofParts?.length, roofForm(b)!.parts[part].cover]).toEqual(['metal-seam', 1, 'metal-seam'])
    // and all of them at once: that one goes by the main one again
    for (const x of placesOf(p, back, 'all')) putFinish(p, x, of('roof-clay'))
    expect(roofForm(b)!.parts.map((x) => x.cover)).toEqual(['roof-clay', 'roof-clay'])
    expect(b.roofParts![0].roof.cover).toBeUndefined()
  })
  it('are flat ones too, which are not covered in tiles because the main one is', () => {
    const { p, b, part } = extended()
    putFinish(p, { t: 'roof', id: b.id, part: 0 }, of('roof-slate'))
    b.roofParts = [{ levelId: b.levels[0].id, at: { x: 2, y: 5.5 }, roof: { kind: 'flat', pitch: 15, overhang: 0.2 } }]
    expect(roofForm(b)!.parts[part].cover).toBeUndefined()
    // but may be told to be
    for (const x of placesOf(p, { t: 'roof', id: b.id, part: 0 }, 'all')) putFinish(p, x, of('roof-slate'))
    expect(roofForm(b)!.parts.map((x) => x.cover)).toEqual(['roof-slate', 'roof-slate'])
  })
  it('say that they are seen through where nobody could tell by the name of it', () => {
    const { p, b } = house()
    const on: FinishOn = { t: 'roof', id: b.id, part: 0 }
    putFinish(p, on, own('mine-glass', 0.3))
    expect([b.roof!.cover, b.roof!.clear]).toEqual(['mine-glass', true])
    putFinish(p, on, of('glass-blue'))
    expect([b.roof!.cover, 'clear' in b.roof!]).toEqual(['glass-blue', false])
    putFinish(p, on, undefined)
    expect(b.roof).toEqual(defaultRoof('gable'))
  })
})

describe('the ground', () => {
  it('has them laid on what is flat, and put up on what stands', () => {
    const { p } = house()
    const area = rectPoly(v(0, 10), v(4, 14))
    const [lawn, patio, fence, other] = [addGround(p, 'lawn', area), addGround(p, 'patio', area), addGround(p, 'fence', [v(0, 9), v(9, 9)]), addGround(p, 'fence', [v(9, 9), v(9, 14)])]
    p.roads = [{ id: 'r', name: 'Drive', kind: 'road', pts: [v(0, 20), v(9, 20)], width: 3 }]
    const on = (id: string): FinishOn => ({ t: 'ground', id })
    expect([usedFor(p, on(lawn.id)), usedFor(p, on(fence.id)), usedFor(p, { t: 'road', id: 'r' }), placeName(p, on(patio.id))]).toEqual(['ground', 'outside', 'ground', 'Patio'])
    putFinish(p, on(patio.id), of('paving-sandstone'))
    putFinish(p, { t: 'road', id: 'r' }, of('tarmac-red'))
    for (const x of placesOf(p, on(fence.id), 'all')) putFinish(p, x, of('timber-fence'))
    expect([lawn.look, patio.look, fence.look, other.look, p.roads[0].look]).toEqual([undefined, 'paving-sandstone', 'timber-fence', 'timber-fence', 'tarmac-red'])
    expect([reachesOf(p, on(fence.id)).length, reachesOf(p, on(lawn.id)).length]).toEqual([2, 0])
  })
})

describe('the copy that a customer has', () => {
  it('has all of it on, with what was made for the job and not who made it', () => {
    const { p, b, l, up, living } = house()
    putFinish(p, { t: 'building', id: b.id }, of('render-white'))
    putFinish(p, front(p), { ...own('mine-1'), made: 'you', by: 'Sam Carter' })
    putFinish(p, sideAt(b, up, v(2, 0))!, of('stone-cotswold'))
    addWall(p, b.id, l.id, v(0, 4), v(8, 4))
    putFinish(p, { t: 'wall', id: l.walls[0].id }, of('timber-larch'))
    for (const part of ['floor', 'walls', 'ceiling'] as const) putFinish(p, { t: 'room', id: living.id, part }, of('floor-oak'))
    putFinish(p, { t: 'roof', id: b.id, part: 0 }, of('roof-slate'))
    addGround(p, 'patio', rectPoly(v(0, 10), v(4, 14))).look = 'paving-sandstone'
    const copy = clientCopy(p, { name: '', phone: '', email: '', website: '', logo: '' })
    expect([copy.buildings, copy.ground]).toEqual([p.buildings, p.ground])
    expect(usesOf(copy)).toEqual(usesOf(p))
    expect(copy.lib?.map((t) => [t.id, t.name, t.made, t.by])).toEqual([['mine-1', 'Our own', undefined, undefined]])
    sweepLib(copy)
    expect(copy.lib).toHaveLength(1)
  })
})

describe('as it was', () => {
  it('puts back everything that was touched, whatever has been done to it since', () => {
    const { p, b, l, living, kitchen } = house()
    addWall(p, b.id, l.id, v(0, 4), v(8, 4))
    putFinish(p, { t: 'building', id: b.id }, own('mine-1'))
    putFinish(p, front(p), of('stone-cotswold'))
    putFinish(p, { t: 'wall', id: l.walls[0].id }, of('render-white'))
    putFinish(p, { t: 'room', id: living.id, part: 'floor' }, of('floor-oak'))
    putFinish(p, { t: 'roof', id: b.id, part: 0 }, of('roof-slate'))
    addGround(p, 'patio', rectPoly(v(0, 10), v(4, 14))).look = 'paving-sandstone'
    const was = still(JSON.parse(JSON.stringify(p)) as Project)
    const on: FinishOn[] = [{ t: 'building', id: b.id }, front(p), { t: 'wall', id: l.walls[0].id }, { t: 'room', id: living.id, part: 'floor' }, { t: 'room', id: kitchen.id, part: 'floor' }, { t: 'roof', id: b.id, part: 0 }, { t: 'ground', id: p.ground![0].id }]
    // one after another, as somebody trying them would
    for (const first of [on, [...on].reverse()]) {
      const tried = produce(was, (d) => {
        for (const x of first) putFinish(d, x, of('brick-red'))
        for (const x of first) putFinish(d, x, undefined)
        for (const x of first) putFinish(d, x, of('metal-seam'))
        sweepLib(d)
      })
      expect(tried).not.toEqual(was)
      const back = produce(tried, (d) => {
        for (const x of placesOf(d, on[1], 'all')) putBack(d, x, was)
        for (const x of on.slice(1)) putBack(d, x, was)
      })
      expect(back).toEqual(was)
    }
  })
  it('is one wall at a time, with the rest left alone', () => {
    const { p, b, l } = house()
    const was = still(JSON.parse(JSON.stringify(p)) as Project)
    const [f, side] = [front(was), sideAt(was.buildings[0], was.buildings[0].levels[0], v(0, 2), v(-1, 0))!]
    const q = produce(was, (d) => {
      putFinish(d, f, of('stone-cotswold'))
      putFinish(d, side, of('brick-red'))
    })
    expect(faced(produce(q, (d) => putBack(d, f, was)).buildings[0].levels[0])).toEqual(['brick-red 0,0 to 0,4'])
    expect([b.clad, l.facings]).toEqual([undefined, undefined])
  })
})
