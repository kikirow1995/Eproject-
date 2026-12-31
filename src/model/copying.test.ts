import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { add, bbox, dist, rectPoly, v } from '../geom/geom'
import { floorArea } from '../geom/regions'
import { startAgain } from './again'
import { placeAuto } from './auto'
import { carryAll, goesWith } from './carry'
import { copyBuilding, copyFloor, copyRoom } from './copying'
import { facedOn, followFacings } from './facings'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from './library'
import { groupLetter, groupOfLight } from './lighting'
import { faceStretch } from './refacing'
import { putOnRegister } from './site'
import { addAsset, addBoard, addBuilding, addCircuit, addLevel, addOpening, addPoint, addRoom, addStair, addWall, closeRing, connect, isRingClosed, newProject, syncSpaces } from './ops'
import type { Building, Level, Project } from './types'

const S = Math.PI / 2

/** A bedroom with a door, a light and its switch and two sockets, on a floor with a board in the hall. */
function flat() {
  const p = newProject('Flat')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  const bed = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(4, 3)), 'bedroom')!
  addRoom(p, b.id, l.id, rectPoly(v(0, 3), v(4, 5)), 'hall')
  addOpening(p, b.id, l.id, { kind: 'window', x: 1, y: 0, angle: 0, width: 1, height: 1.2, sill: 0.9 })
  addOpening(p, b.id, l.id, { kind: 'door', x: 3, y: 3, angle: 0, width: 0.8, height: 2, sill: 0 })
  addBoard(p, { buildingId: b.id, levelId: l.id, x: 0, y: 4, h: 1.6, angle: 0 })
  const at = { buildingId: b.id, levelId: l.id }
  const put = (kind: string, x: number, y: number, angle: number, h: number) => placeAuto(p, kind, { ...at, x, y, angle, h }).pointId
  const a = put('socket2', 0, 1, 0, 0.45)
  const c = put('socket2', 3, 0, S, 0.45)
  const lamp = put('light', 2, 1.5, 0, 2.4)
  const sw = put('switch1', 2.3, 3, -S, 1.2)
  return { p, b, l, bed, ids: { a, c, lamp, sw } }
}
const reaches = (p: Project, id: string, boardId: string) => {
  const c = p.circuits.find((x) => x.id === p.points.find((q) => q.id === id)!.circuitId)!
  const seen = new Set([boardId])
  for (let grew = true; grew; ) {
    grew = false
    for (const k of p.cables.filter((x) => x.circuitId === c.id)) if (seen.has(k.a.id) !== seen.has(k.b.id)) grew = !!seen.add(k.a.id).add(k.b.id)
  }
  return seen.has(id)
}
const roomOf = (l: Level, id?: string) => l.rooms.find((r) => r.id === id)!
const floorOf = (b: Building, id?: string) => b.levels.find((l) => l.id === id)!
/** Nothing that was there has moved, or been rewired. */
const same = (p: Project, ids: string[]) => JSON.stringify(p.points.filter((x) => ids.includes(x.id)))

describe('copying a room', () => {
  it('puts another beside it, with its window and what is in it, on the same circuits', () => {
    const { p, l, bed, ids } = flat()
    const was = same(p, Object.values(ids))
    const circuits = p.circuits.length
    const nid = copyRoom(p, bed.id, { wiring: 'same' })!
    const made = l.rooms.find((r) => r.id === nid)!
    expect(bbox(made.poly)).toMatchObject({ minX: 4, maxX: 8, minY: 0, maxY: 3 })
    expect(made.name).toBe('Bedroom 2')
    expect(l.openings.filter((o) => o.kind === 'window').map((o) => o.x)).toEqual([1, 5])
    expect(p.points).toHaveLength(8)
    expect(p.circuits).toHaveLength(circuits)
    expect(same(p, Object.values(ids))).toBe(was)
    for (const x of p.points) expect(reaches(p, x.id, p.boards[0].id)).toBe(true)
    // its switch works its own light
    const lamps = p.points.filter((x) => x.kind === 'light')
    const sets = lamps.map((x) => p.switching.find((g) => g.lights.includes(x.id))!)
    expect(sets[0].id).not.toBe(sets[1].id)
    expect(sets.map((g) => g.switches.length)).toEqual([1, 1])
  })

  it('gives what stands in it numbers of their own, and none of its history', () => {
    const { p, b, l, bed } = flat()
    const at = { buildingId: b.id, levelId: l.id, angle: 0, h: 0 }
    const put = (name: string, y: number, more: object) => addAsset(p, { ...at, x: 1, y }, name, 'other', { lib: 'x', plain: true, w: 0.5, d: 0.5, ht: 0.9, ...more })
    const chair = (n: number) => put('Dining chair', 0.5 + n * 0.6, { tag: `CHR-00${n + 1}` })
    const chairs = [chair(0), chair(1), chair(2)]
    const kettle = put('Kettle', 2.4, { category: 'appliance', plain: undefined, tag: 'APP-001', serial: 'K1', pat: [{ date: '2026-01-05', cls: 'I', visual: true, result: 'pass', by: 'Sam Carter', note: '' }], missed: { on: '2026-12-01', why: 'In use' } })
    const nid = copyRoom(p, bed.id, { wiring: 'none' })!
    const made = p.assets.filter((a) => a.x > 4)
    expect(roomOf(l, nid)).toBeTruthy()
    // six of a chair are told apart by their numbers, and all go on being called a chair
    expect(made.map((a) => a.name)).toEqual(['Dining chair', 'Dining chair', 'Dining chair', 'Kettle'])
    expect(new Set(p.assets.map((a) => a.tag)).size).toBe(8)
    expect(chairs.map((a) => a.tag)).toEqual(['CHR-001', 'CHR-002', 'CHR-003'])
    const k = made.find((a) => a.name === 'Kettle')!
    expect([k.pat, k.serial, k.missed]).toEqual([[], '', undefined])
    expect(kettle.pat).toHaveLength(1)
    // the same house somewhere else begins with nothing tested, and nothing that could not be
    startAgain(p, {})
    expect(p.assets.every((a) => !a.pat.length && !a.missed)).toBe(true)
  })

  it('turns it over for a mirror image', () => {
    const { p, l, bed } = flat()
    const nid = copyRoom(p, bed.id, { mirror: true, wiring: 'none' })!
    expect(p.points).toHaveLength(4)
    expect(l.rooms.find((r) => r.id === nid)).toBeTruthy()
    // the window was 1 m from the left-hand end: it is 1 m from the right-hand one
    expect(l.openings.filter((o) => o.kind === 'window').map((o) => o.x)).toEqual([1, 7])
    const doors = l.openings.filter((o) => o.kind === 'door')
    expect(doors).toHaveLength(2)
    expect(doors[1].x).toBe(5)
  })

  it('makes a mirror image face the right way', () => {
    const { p, bed } = flat()
    copyRoom(p, bed.id, { mirror: true, wiring: 'same' })
    const made = p.points.slice(4)
    // the socket on the left-hand wall looked right: its copy is on the right-hand wall and looks left
    const left = made.find((x) => x.kind === 'socket2' && Math.abs(x.y - 1) < 0.01)!
    expect(left.x).toBeCloseTo(8)
    expect(Math.cos(left.angle)).toBeCloseTo(-1)
    const top = made.find((x) => x.kind === 'socket2' && x.y === 0)!
    expect(top.x).toBeCloseTo(5)
    expect(Math.sin(top.angle)).toBeCloseTo(1)
  })

  it('goes where there is space, and never over another room', () => {
    const { p, b, l, bed } = flat()
    addRoom(p, b.id, l.id, rectPoly(v(4, 0), v(7, 5)), 'kitchen')
    const made = roomOf(l, copyRoom(p, bed.id, { wiring: 'none' }))
    expect(bbox(made.poly).maxX).toBeCloseTo(0)
  })

  it('works for a space between drawn walls', () => {
    const p = newProject('Walls')
    const b = p.buildings[0]
    const l = b.levels[0]
    l.rooms = []
    const pts = [v(0, 0), v(4, 0), v(4, 3), v(0, 3)]
    pts.forEach((q, i) => addWall(p, b.id, l.id, q, pts[(i + 1) % 4]))
    syncSpaces(l)
    addOpening(p, b.id, l.id, { kind: 'door', x: 2, y: 3, angle: 0, width: 0.8, height: 2, sill: 0 })
    const made = roomOf(l, copyRoom(p, l.rooms[0].id, { wiring: 'same' }))
    expect(bbox(made.poly)).toMatchObject({ minX: 4, maxX: 8 })
    expect(l.openings.map((o) => o.x)).toEqual([2, 6])
    expect(l.rooms).toHaveLength(2)
  })
})

describe('what comes with a room that is copied', () => {
  /** Two lights on a gang each of the one plate, in a bedroom, and a ring of eight sockets of which three are in it. */
  function two() {
    const f = flat()
    const { p, b, l } = f
    const at = { buildingId: b.id, levelId: l.id }
    const c = p.circuits.find((x) => x.id === p.points.find((q) => q.id === f.ids.lamp)!.circuitId)!
    const other = placeAuto(p, 'light', { ...at, x: 1, y: 1.5, angle: 0, h: 2.4 }).pointId
    // the second light on a gang of its own
    for (const g of p.switching) g.lights = g.lights.filter((id) => id !== other)
    p.switching.push({ id: 'second', lights: [other], switches: [f.ids.sw] })
    p.points.find((x) => x.id === f.ids.sw)!.kind = 'switch2'
    return { ...f, c, other }
  }

  it('is which gang works which light, on the same circuit or on a new one', () => {
    for (const wiring of ['same', 'new'] as const) {
      const { p, bed, ids, other } = two()
      const was = p.switching.map((g) => [...g.lights, ...g.switches])
      const had = new Set(p.points.map((x) => x.id))
      copyRoom(p, bed.id, { wiring })
      const made = p.points.filter((x) => !had.has(x.id))
      const lamps = made.filter((x) => x.kind === 'light')
      expect(lamps).toHaveLength(2)
      const letters = lamps.map((x) => groupLetter(p, groupOfLight(p, x.id)!))
      expect(new Set(letters).size).toBe(2)
      const plate = made.find((x) => x.kind === 'switch2')!
      expect(lamps.map((x) => groupOfLight(p, x.id)!.switches)).toEqual([[plate.id], [plate.id]])
      // and the ones that were there are as they were
      expect(p.switching.slice(0, 2).map((g) => [...g.lights, ...g.switches])).toEqual(was)
      expect(groupOfLight(p, ids.lamp)).not.toBe(groupOfLight(p, other))
      for (const x of made) expect(reaches(p, x.id, p.boards[0].id)).toBe(true)
    }
  })

  it('is switching on every circuit, where the lights are on two of them', () => {
    const { p, bed, b, l } = flat()
    const c2 = addCircuit(p, p.boards[0].id, 'lights', { name: 'Lights 2' })
    const at = { buildingId: b.id, levelId: l.id }
    const lamp = addPoint(p, 'light', { ...at, x: 1, y: 1, angle: 0, h: 2.4 }, c2.id)
    const sw = addPoint(p, 'switch1', { ...at, x: 2.6, y: 3, angle: -S, h: 1.2 }, c2.id)
    expect(groupOfLight(p, lamp.id)!.switches).toEqual([sw.id])
    const had = new Set(p.points.map((x) => x.id))
    copyRoom(p, bed.id, { wiring: 'new' })
    const lamps = p.points.filter((x) => !had.has(x.id) && x.kind === 'light')
    expect(lamps.map((x) => groupOfLight(p, x.id)?.switches.length)).toEqual([1, 1])
    expect(new Set(lamps.map((x) => x.circuitId)).size).toBe(2)
  })

  it('is a ring that comes back to the board, though only part of it was in the room', () => {
    const { p, b, l, bed } = flat()
    const at = { buildingId: b.id, levelId: l.id, h: 0.45 }
    const ring = addCircuit(p, p.boards[0].id, 'ring', { name: 'Ring' })
    // out through the hall, round the bedroom, back through the hall, into the bedroom once more and home
    const spots = [[0, 4.5, 0], [0, 2, 0], [0, 1, 0], [2, 0, S], [4, 4.5, Math.PI], [4, 1, Math.PI], [3, 5, -S]]
    for (const [x, y, angle] of spots) addPoint(p, 'socket2', { ...at, x, y, angle }, ring.id)
    closeRing(p, ring.id)
    expect(isRingClosed(p, ring.id)).toBe(true)
    copyRoom(p, bed.id, { wiring: 'new' })
    const made = p.circuits.at(-1)!
    expect(made.kind).toBe('ring')
    expect(p.points.filter((x) => x.circuitId === made.id)).toHaveLength(4)
    expect(isRingClosed(p, made.id)).toBe(true)
    // every socket on it has a leg in and a leg out: none is on the end of a spur
    for (const x of p.points.filter((q) => q.circuitId === made.id)) expect(p.cables.filter((k) => k.circuitId === made.id && (k.a.id === x.id || k.b.id === x.id))).toHaveLength(2)
  })

  it('is a whole ring too where both ends of it at the board were in the room, or it has a spur', () => {
    const { p, b, l, bed } = flat()
    const at = { buildingId: b.id, levelId: l.id, h: 0.45 }
    const ring = addCircuit(p, p.boards[0].id, 'ring', { name: 'Ring' })
    const spots = [[0, 1, 0], [2, 0, S], [4, 4.5, Math.PI], [0, 4.5, 0], [4, 1, Math.PI]]
    const s = spots.map(([x, y, angle]) => addPoint(p, 'socket2', { ...at, x, y, angle }, ring.id))
    closeRing(p, ring.id)
    // off the second one, and the last to be wired
    addPoint(p, 'socket1', { ...at, x: 3, y: 0, angle: S }, ring.id, { t: 'p', id: s[1].id })
    copyRoom(p, bed.id, { wiring: 'new' })
    const made = p.circuits.at(-1)!
    const mine = p.points.filter((x) => x.circuitId === made.id)
    expect(mine).toHaveLength(4)
    expect(isRingClosed(p, made.id)).toBe(true)
    const legs = (id: string) => p.cables.filter((k) => k.circuitId === made.id && (k.a.id === id || k.b.id === id)).length
    expect(legs(p.boards[0].id)).toBe(2)
    // the spur is still a spur, off the one it came off
    expect(mine.map((x) => legs(x.id)).sort()).toEqual([1, 2, 2, 3])
    expect(legs(mine.find((x) => x.kind === 'socket1')!.id)).toBe(1)
  })

  it('takes what was a spur off a socket outside the room into the ring in its place', () => {
    const { p, b, l, bed } = flat()
    const at = { buildingId: b.id, levelId: l.id, h: 0.45 }
    const ring = addCircuit(p, p.boards[0].id, 'ring', { name: 'Ring' })
    const s = [[0, 4.5, 0], [4, 4.5, Math.PI]].map(([x, y, angle]) => addPoint(p, 'socket2', { ...at, x, y, angle }, ring.id))
    closeRing(p, ring.id)
    addPoint(p, 'socket2', { ...at, x: 4, y: 1, angle: Math.PI }, ring.id, { t: 'p', id: s[1].id })
    copyRoom(p, bed.id, { wiring: 'new' })
    const made = p.circuits.at(-1)!
    const only = p.points.filter((x) => x.circuitId === made.id)
    expect(only).toHaveLength(1)
    // out to it and back
    expect(p.cables.filter((k) => k.circuitId === made.id && [k.a.id, k.b.id].includes(only[0].id))).toHaveLength(2)
    expect(isRingClosed(p, made.id)).toBe(true)
  })

  it('is the wall that stands in it, a cupboard, a bathroom and the name of a part of it', () => {
    const { p, b, l, bed } = flat()
    addWall(p, b.id, l.id, v(2, 0), v(2, 1))
    addOpening(p, b.id, l.id, { kind: 'gap', x: 2, y: 0.5, angle: S, width: 0.6, height: 2, sill: 0 })
    addRoom(p, b.id, l.id, rectPoly(v(3, 0), v(4, 1.5)), 'bathroom', 'Shower room')
    l.rooms.push({ id: 'z', name: 'Dressing area', type: 'other', poly: rectPoly(v(0, 2), v(1, 3)), source: 'zone' })
    const walls = l.walls.length
    const n = l.rooms.length
    const nid = copyRoom(p, bed.id, { mirror: true, wiring: 'none' })!
    expect(l.walls).toHaveLength(walls + 1)
    const nib = l.walls.at(-1)!
    expect([nib.a.x, nib.b.x]).toEqual([6, 6])
    expect(l.openings.filter((o) => o.kind === 'gap').map((o) => o.x)).toEqual([2, 6])
    expect(l.rooms.slice(n).map((r) => [r.name, r.source, bbox(r.poly).minX, Math.round(floorArea(l, r) * 10) / 10])).toEqual([
      ['Bedroom 2', undefined, 4, 10.5],
      ['Shower room 2', undefined, 4, 1.5],
      ['Dressing area 2', 'zone', 7, 1],
    ])
    expect(l.rooms[n].id).toBe(nid)
  })
})

describe('a room that is copied, and dragged to where it goes', () => {
  /** A living room with a kitchen behind it, doors in every outside wall of the first, and built on to the end of them a garage with a door for the car in its far end and one at the side. */
  function house() {
    const p = newProject('House')
    const b = p.buildings[0]
    const l = b.levels[0]
    l.rooms = []
    const at = (kind: 'door' | 'window', x: number, y: number, angle: number, style?: 'upover' | 'bifold') => addOpening(p, b.id, l.id, { kind, x, y, angle, width: style === 'upover' ? 2.1 : 0.9, height: 2, sill: kind === 'window' ? 0.9 : 0, ...(style && { style }) })!.id
    const living = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(5, 4)), 'living')!
    const kitchen = addRoom(p, b.id, l.id, rectPoly(v(0, 4), v(5, 7)), 'kitchen')!
    const garage = addRoom(p, b.id, l.id, rectPoly(v(-5.5, 0), v(0, 3.2)), 'garage')!
    garage.roof = { kind: 'flat', pitch: 5, overhang: 0.2 }
    at('door', 5, 2, S, 'bifold')
    at('window', 2, 0, 0)
    at('door', 2, 4, 0)
    at('window', 5, 5, S)
    at('door', -5.5, 1.6, S, 'upover')
    at('door', -3, 3.2, 0)
    syncSpaces(l)
    return { p, b, l, living, kitchen, garage }
  }
  /** The storey once a room of it has been dragged right away from the others, as it is on the plan. */
  const off = (p: Project, id: string) =>
    produce(p, (d) => {
      const l = d.buildings[0].levels[0]
      const r = roomOf(l, id)
      const by = v(30, 30)
      const c = goesWith(d, d.buildings[0], l, r)
      r.poly = r.poly.map((q) => add(q, by))
      carryAll(d, l, c, by)
      syncSpaces(l)
      followFacings(d, p)
    }).buildings[0].levels[0]
  const inIt = (l: Level) => l.openings.filter((o) => o.x > 15).map((o) => o.style ?? o.kind).sort()

  it('has every door and window that the first one has, and the first keeps its own', () => {
    for (const mirror of [false, true])
      for (const [which, doors] of [['living', ['bifold', 'door', 'window']], ['kitchen', ['door', 'window']], ['garage', ['door', 'upover']]] as const) {
        const { p, l, ...rooms } = house()
        const was = JSON.stringify(l.openings)
        const n = l.openings.length
        const now = off(p, copyRoom(p, rooms[which].id, { mirror, wiring: 'none' })!)
        expect(inIt(now), `${which} ${mirror}`).toEqual(doors)
        expect(JSON.stringify(now.openings.slice(0, n)), `${which} ${mirror}`).toBe(was)
      }
  })

  it('has a window of its own in each side of a porch, and leaves the door of the house where it is', () => {
    for (const mirror of [false, true]) {
      const { p, b, l } = house()
      const porch = addRoom(p, b.id, l.id, rectPoly(v(1.2, -1.5), v(3, 0)), 'porch')!
      porch.roof = { kind: 'gable', pitch: 30, overhang: 0.2 }
      addOpening(p, b.id, l.id, { kind: 'window', x: 1.2, y: -0.7, angle: S, width: 0.6, height: 1, sill: 0.9 })
      addOpening(p, b.id, l.id, { kind: 'window', x: 3, y: -0.7, angle: S, width: 0.6, height: 1, sill: 0.9 })
      const was = JSON.stringify(l.openings)
      const n = l.openings.length
      const now = off(p, copyRoom(p, porch.id, { mirror, wiring: 'none' })!)
      expect(inIt(now)).toEqual(['window', 'window'])
      expect(JSON.stringify(now.openings.slice(0, n))).toBe(was)
    }
  })

  it('does not leave its stone on the first one, or take any from it', () => {
    for (const mirror of [false, true])
      for (const x of [0, 5]) {
        const { p, l, kitchen } = house()
        l.openings = []
        faceStretch(l, { a: v(x, 4), b: v(x, 7) }, 'stone-cotswold')
        const was = JSON.stringify(facedOn(l))
        const now = facedOn(off(p, copyRoom(p, kitchen.id, { mirror, wiring: 'none' })!))
        expect(JSON.stringify(now.filter((f) => f.a.x < 15))).toBe(was)
        expect(now.filter((f) => f.a.x > 15)).toHaveLength(1)
      }
  })

  it('is not put in front of a garage door', () => {
    for (const mirror of [false, true])
      for (const which of ['living', 'garage'] as const) {
        const { p, l, ...rooms } = house()
        const [car, r] = [l.openings.find((o) => o.style === 'upover')!, bbox(roomOf(l, copyRoom(p, rooms[which].id, { mirror, wiring: 'none' })).poly)]
        expect(r.maxX < car.x - 1 || r.minX > car.x || r.maxY < car.y || r.minY > car.y, `${which} ${mirror}`).toBe(true)
      }
  })
})

describe('what stands in a copy', () => {
  it('is the other hand of itself in a mirror image, where it comes in two', async () => {
    await loadShelf()
    const { p, b, l, bed } = flat()
    const put = (id: string, x: number, more = {}) => p.assets.push({ id, tag: `T-${id}`, ...assetFrom(shelfNow().get(id) as LibThing & { spec: ModelSpec }), pat: [], buildingId: b.id, levelId: l.id, x, y: 1, h: 0, angle: 0, ...more } as unknown as Project['assets'][number])
    put('corner-sofa-left', 1)
    put('bath-right', 2, { name: 'The old bath' })
    put('coffee-table', 3)
    const made = (o: { mirror?: boolean }) => {
      const n = p.assets.length
      copyRoom(p, bed.id, { ...o, wiring: 'none' })
      return p.assets.slice(n).map((a) => [a.lib, a.name])
    }
    expect(made({ mirror: true })).toEqual([['corner-sofa-right', 'Corner sofa, right'], ['bath', 'The old bath'], ['coffee-table', 'Coffee table']])
    expect(made({})).toEqual([['corner-sofa-left', 'Corner sofa, left'], ['bath-right', 'The old bath'], ['coffee-table', 'Coffee table']])
  })

  it('is not said to be worn because the first one is', () => {
    const { p, b, l, bed } = flat()
    const at = { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0, angle: 0 }
    Object.assign(addAsset(p, at, 'Table lamp', 'appliance'), { make: 'Acme', condition: 'poor', notes: 'Flex is worn' })
    copyRoom(p, bed.id, { wiring: 'none' })
    expect(p.assets.map((a) => [a.make, a.condition, a.notes])).toEqual([['Acme', 'poor', 'Flex is worn'], ['Acme', 'good', '']])
  })

  it('is on the register as the first one is where that is wired in, by a number of its own', () => {
    for (const copy of ['room', 'floor'] as const) {
      const { p, b, l, bed } = flat()
      const pt = addPoint(p, 'boiler', { buildingId: b.id, levelId: l.id, x: 1, y: 0.2, h: 1.4, angle: S })
      const a = putOnRegister(p, { pointId: pt.id })!
      Object.assign(a, { make: 'Acme', model: 'Combi 30', serial: 'B1', notes: 'Flue is loose', condition: 'poor' })
      pt.label = a.tag
      p.boards[0].notes = 'The lid is cracked'
      if (copy === 'room') copyRoom(p, bed.id, { wiring: 'same' })
      else copyFloor(p, b.id, l.id, { wiring: 'new' })
      const made = p.points.filter((x) => x.kind === 'boiler')[1]
      expect(p.assets.map((x) => [x.pointId, x.name, x.make, x.model, x.serial, x.notes, x.condition])).toEqual([
        [pt.id, 'Boiler', 'Acme', 'Combi 30', 'B1', 'Flue is loose', 'poor'],
        [made.id, copy === 'room' ? 'Boiler 2' : 'Boiler', 'Acme', 'Combi 30', '', '', 'good'],
      ])
      // each goes by the number that is on its own record
      expect([pt.label, made.label]).toEqual(p.assets.map((x) => x.tag))
      expect(made.label).not.toBe(pt.label)
      // and what was written about the one board is not said of the other
      expect(p.boards.map((x) => x.notes)).toEqual(copy === 'room' ? ['The lid is cracked'] : ['The lid is cracked', ''])
    }
  })
})

describe('copying a floor', () => {
  it('adds one on top with circuits of its own from a board of its own', () => {
    const { p, b, l, ids } = flat()
    const was = same(p, Object.values(ids))
    const cables = JSON.stringify(p.cables)
    const n = { circuits: p.circuits.length, cables: p.cables.length }
    const up = floorOf(b, copyFloor(p, b.id, l.id, { wiring: 'new' }))
    expect(up.elevation).toBeGreaterThan(l.elevation + l.height)
    expect(up.rooms.map((r) => r.name)).toEqual(l.rooms.map((r) => r.name))
    expect(up.openings).toHaveLength(2)
    expect(p.boards).toHaveLength(2)
    expect(p.circuits).toHaveLength(n.circuits * 2)
    expect(p.cables).toHaveLength(n.cables * 2)
    // what was there is just as it was
    expect(same(p, Object.values(ids))).toBe(was)
    expect(JSON.stringify(p.cables.slice(0, n.cables))).toBe(cables)
    const made = p.points.filter((x) => x.levelId === up.id)
    expect(made).toHaveLength(4)
    for (const x of made) expect(reaches(p, x.id, p.boards[1].id)).toBe(true)
  })

  it('brings each circuit from the board when the board is on another floor', () => {
    const { p, b, l } = flat()
    const first = floorOf(b, copyFloor(p, b.id, l.id, { wiring: 'none' }))
    expect(p.points).toHaveLength(4)
    expect(p.boards).toHaveLength(1)
    // two on the first floor, off the board downstairs
    const at = { buildingId: b.id, levelId: first.id, y: 1, h: 0.45, angle: 0 }
    const x1 = placeAuto(p, 'fcu', { ...at, x: 0 }).pointId
    const c = p.circuits.find((q) => q.id === p.points.find((q) => q.id === x1)!.circuitId)!
    const x2 = placeAuto(p, 'fcu', { ...at, x: 0, y: 2 }).pointId
    connect(p, c.id, { t: 'p', id: x1 }, { t: 'p', id: x2 })
    copyFloor(p, b.id, first.id, { mirror: true, wiring: 'new' })
    const made = p.points.slice(6)
    expect(made).toHaveLength(2)
    for (const x of made) {
      expect(x.x).toBeCloseTo(4)
      expect(reaches(p, x.id, p.boards[0].id)).toBe(true)
    }
  })

  it('keeps a mirror image on the same footprint', () => {
    const { p, b, l } = flat()
    const up = floorOf(b, copyFloor(p, b.id, l.id, { mirror: true, wiring: 'none' }))
    expect(bbox(up.rooms.flatMap((r) => r.poly))).toEqual(bbox(l.rooms.flatMap((r) => r.poly)))
    const door = up.openings.find((o) => o.kind === 'door')!
    expect(dist(v(door.x, door.y), v(1, 3))).toBeLessThan(0.01)
  })
})

describe('what a copy is called', () => {
  it('is after the room it is in now, and never the same as another on the floor', () => {
    const { p, b, l, bed, ids } = flat()
    const label = (id: string, x: string) => void (p.points.find((q) => q.id === id)!.label = x)
    label(ids.a, 'Bedroom left of bed')
    label(ids.c, 'By the desk')
    label(ids.lamp, 'bedroom light')
    addPoint(p, 'tv', { buildingId: b.id, levelId: l.id, x: 4, y: 1, h: 1.4, angle: Math.PI }, undefined, undefined, { label: 'Bedrooms aerial' })
    addAsset(p, { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 0, angle: 0 }, 'Bedroom fan', 'other')
    copyRoom(p, bed.id, { wiring: 'same' })
    expect(p.points.slice(5).map((x) => x.label)).toEqual(['Bedroom 2 left of bed', 'By the desk 2', 'Bedroom 2 light', '', 'Bedrooms aerial 2'])
    expect(p.assets.map((x) => x.name)).toEqual(['Bedroom fan', 'Bedroom 2 fan'])
    // and a copy of the copy is after that one again
    copyRoom(p, l.rooms.find((r) => r.name === 'Bedroom 2')!.id, { wiring: 'none' })
    copyRoom(p, l.rooms.find((r) => r.name === 'Bedroom 2')!.id, { wiring: 'same' })
    expect(p.points.at(-5)!.label).toBe('Bedroom 4 left of bed')
  })

  it('stays as it was on a floor of its own, but for the name of the floor', () => {
    const { p, b, l, ids } = flat()
    p.points.find((q) => q.id === ids.a)!.label = 'By the desk'
    p.points.find((q) => q.id === ids.c)!.label = 'Ground floor cleaner'
    const up = floorOf(b, copyFloor(p, b.id, l.id, { wiring: 'new' }))
    expect(p.points.filter((x) => x.levelId === up.id).map((x) => x.label)).toEqual(['By the desk', 'First floor cleaner', '', ''])
  })

  it('says of a circuit which floor it is for, whether the board has been copied with it or not', () => {
    const { p, b, l } = flat()
    p.circuits.forEach((c, i) => (c.name = i ? 'Lighting, ground floor' : 'Sockets, ground floor'))
    const up = copyFloor(p, b.id, l.id, { wiring: 'new' })!
    expect(p.circuits.map((c) => c.name)).toEqual(['Sockets, ground floor', 'Lighting, ground floor', 'Sockets, first floor', 'Lighting, first floor'])
    // off the one board, for the storey over that
    for (const x of p.points) if (x.levelId === up) x.circuitId = p.circuits[x.kind.startsWith('socket') ? 0 : 1].id
    p.circuits.splice(2)
    p.boards.splice(1)
    p.circuits[0].name = 'Sockets, first floor'
    copyFloor(p, b.id, up, { wiring: 'new' })
    expect(p.circuits.map((c) => c.name)).toEqual(['Sockets, first floor', 'Lighting, ground floor', 'Sockets, second floor', 'Lighting, ground floor, Second floor'])
  })
})

describe('copying a building', () => {
  /** Two floors with a stair between them, and a ring that goes up from the board and round both. */
  function house() {
    const f = flat()
    const { p, b, l } = f
    const up = addLevel(p, b.id)!
    addRoom(p, b.id, up.id, rectPoly(v(0, 0), v(4, 3)), 'bedroom')
    const live = b.levels.find((x) => x.id === up.id)!
    addStair(p, b.id, l.id, { x: 1, y: 4.8, angle: 0, turns: [{ after: 3, dir: 'left', steps: 3 }] })
    b.roof = { kind: 'mono', pitch: 20, overhang: 0.3, turn: 1 }
    b.roofParts = [{ levelId: up.id, at: v(1, 1), roof: { kind: 'gable', pitch: 35, overhang: 0.2 } }]
    live.attic = undefined
    const ring = addCircuit(p, p.boards[0].id, 'ring', { name: 'All sockets' })
    const put = (levelId: string, x: number, y: number) => addPoint(p, 'socket2', { buildingId: b.id, levelId, x, y, h: 0.45, angle: 0 }, ring.id)
    put(l.id, 0, 2)
    put(live.id, 0, 1)
    put(live.id, 0, 2)
    closeRing(p, ring.id)
    return { ...f, up: live, ring }
  }

  const another = (p: Project, id: string, o: Parameters<typeof copyBuilding>[2]) => {
    const made = copyBuilding(p, id, o)
    return p.buildings.find((x) => x.id === made)!
  }

  it('makes another beside it with everything on every floor, each circuit once and from its own board', () => {
    const { p, b, ring } = house()
    const was = JSON.stringify([p.points, p.cables, p.circuits, p.boards, b])
    const n = { points: p.points.length, circuits: p.circuits.length, cables: p.cables.length }
    const made = another(p, b.id, { wiring: 'new' })
    expect(JSON.stringify([p.points.slice(0, n.points), p.cables.slice(0, n.cables), p.circuits.slice(0, n.circuits), p.boards.slice(0, 1), b])).toBe(was)
    expect(made.name).toBe(`${b.name} 2`)
    expect([made.origin.x - b.origin.x, made.origin.y - b.origin.y]).toEqual([6, 0])
    expect(made.levels.map((x) => [x.name, x.elevation, x.rooms.map((r) => r.name), x.stairs.length])).toEqual(b.levels.map((x) => [x.name, x.elevation, x.rooms.map((r) => r.name), x.stairs.length]))
    expect(new Set([...b.levels, ...made.levels].map((x) => x.id)).size).toBe(4)
    expect(made.roofParts![0].levelId).toBe(made.levels[1].id)
    expect(p.boards).toHaveLength(2)
    expect(p.points).toHaveLength(n.points * 2)
    expect(p.circuits).toHaveLength(n.circuits * 2)
    expect(p.cables).toHaveLength(n.cables * 2)
    const own = p.points.filter((x) => x.buildingId === made.id)
    expect(new Set(own.map((x) => x.levelId))).toEqual(new Set(made.levels.map((x) => x.id)))
    for (const x of own) expect(reaches(p, x.id, p.boards[1].id)).toBe(true)
    const again = p.circuits.find((c) => c.id !== ring.id && c.name === 'All sockets')!
    expect(again.boardId).toBe(p.boards[1].id)
    expect(isRingClosed(p, again.id)).toBe(true)
  })

  it('turns it over and joins it on for a pair, with the stairs and the roof turned over too', () => {
    const { p, b } = house()
    const made = another(p, b.id, { wiring: 'none', mirror: true })
    expect(p.points.every((x) => x.buildingId === b.id)).toBe(true)
    // joined on, wall to wall
    expect(made.origin.x - b.origin.x).toBeCloseTo(4)
    expect(made.levels[0].openings.find((o) => o.kind === 'window')!.x).toBeCloseTo(3)
    const [was, is] = [b.levels[0].stairs[0], made.levels[0].stairs[0]]
    expect(is.x).toBeCloseTo(4 - was.x)
    expect(Math.cos(is.angle)).toBeCloseTo(-1)
    expect(is.turns).toEqual([{ after: 3, dir: 'right', steps: 3 }])
    expect(was.turns[0].dir).toBe('left')
    // it fell to the right: its pair falls to the left
    expect(made.roof).toMatchObject({ kind: 'mono', turn: 3 })
    expect(made.roofParts![0].at.x).toBeCloseTo(3)
  })

  it('goes where there is room, whichever way the building is turned, and numbers on', () => {
    const { p, b } = house()
    b.rotation = 90
    const next = another(p, b.id, { wiring: 'none' })
    expect(next.rotation).toBe(90)
    expect([next.origin.x - b.origin.x, next.origin.y - b.origin.y].map((n) => Math.round(n * 100) / 100)).toEqual([0, 6])
    const third = another(p, b.id, { wiring: 'none' })
    expect(third.name).toBe(`${b.name} 3`)
    expect(third.origin.y - b.origin.y).toBeCloseTo(-6)
    expect(copyBuilding(p, 'nowhere', { wiring: 'none' })).toBeUndefined()
  })

  it('takes the feed of a board in it from the board it came from, by a way of its own', () => {
    const { p, b } = flat()
    const shed = addBuilding(p, 'Workshop')
    addRoom(p, shed.id, shed.levels[0].id, rectPoly(v(0, 0), v(3, 3)), 'garage')
    const feed = addCircuit(p, p.boards[0].id, 'submain', { name: 'Workshop feed' })
    const db = addBoard(p, { buildingId: shed.id, levelId: shed.levels[0].id, x: 0, y: 1, h: 1.5, angle: 0 }, { fedBy: feed.id })
    connect(p, feed.id, { t: 'b', id: p.boards[0].id }, { t: 'b', id: db.id })
    const made = copyBuilding(p, shed.id, { wiring: 'new' })
    const board = p.boards.find((x) => x.buildingId === made)!
    const own = p.circuits.find((c) => c.id === board.fedBy)!
    expect(own.id).not.toBe(feed.id)
    expect(own.boardId).toBe(p.boards[0].id)
    expect(own.name).toBe('Workshop feed, Workshop 2')
    expect(p.cables.some((k) => k.circuitId === own.id && [k.a.id, k.b.id].includes(board.id))).toBe(true)
    expect(p.boards.filter((x) => x.buildingId === b.id)).toHaveLength(1)
  })
})
