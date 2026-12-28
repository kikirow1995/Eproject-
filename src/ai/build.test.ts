import { describe, expect, it } from 'vitest'
import { pointInPoly, roomForItem, stairLayout, stairCount, stairRise, v } from '../geom/geom'
import { isRingClosed, newProject } from '../model/ops'
import type { Level, Project } from '../model/types'
import { pointsByRoom } from '../model/usual'
import { buildPlan } from './build'
import { kindOf, outlineOf, readPlan, roomTypeOf, sideOf } from './plan'
import { snapTogether } from './snap'
import { between, roomNamed } from './where'

const make = (input: unknown, p: Project = newProject('Test')) => {
  const { plan, wrong } = readPlan(input)
  return { p, wrong, ...buildPlan(p, plan) }
}
const floor = (p: Project, n = 0): Level => p.buildings[0].levels[n]
const box = (l: Level, name: string) => {
  const r = roomNamed(l, name)!
  const [xs, ys] = [r.poly.map((q) => q.x), r.poly.map((q) => q.y)]
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** A small two-storey house, as it would be read off an agent's floor plan: inside sizes, with the walls left between. */
const HOUSE = {
  scale: true,
  wiring: 'wired',
  buildings: [
    {
      name: 'House',
      walls: 'brick',
      roof: { kind: 'gable', pitch: 38 },
      floors: [
        {
          name: 'Ground floor',
          height: 2.4,
          rooms: [
            { name: 'Living room', box: [0, 0, 3.9, 4.2] },
            { name: 'Hall', box: [4.0, 0, 1.9, 4.2] },
            { name: 'Kitchen / diner', box: [0, 4.3, 5.9, 3.0] },
          ],
          doors: [
            { between: ['Hall', 'outside'], wall: 'top', width: 0.9 },
            { between: ['Hall', 'Living room'], at: [3.95, 3.2] },
            { between: ['Hall', 'Kitchen / diner'] },
            { between: ['Kitchen / diner', 'outside'], wall: 'bottom', kind: 'patio', at: [2, 7.3] },
          ],
          windows: [
            { room: 'Living room', wall: 'top', width: 1.8 },
            { room: 'Kitchen / diner', wall: 'bottom', along: 4.6, width: 1.2 },
          ],
          stairs: [{ room: 'Hall', at: [5.4, 0.9], towards: 'bottom' }],
          boards: [{ name: 'Consumer unit', room: 'Hall', wall: 'left', along: 0.6, ways: 10 }],
          items: [
            { kind: 'socket2', room: 'Living room', wall: 'left', along: 1.0, label: 'By the window' },
            { kind: 'socket2', room: 'Living room', wall: 'bottom', count: 2 },
            { kind: 'light', room: 'Living room' },
            { kind: 'switch1', room: 'Living room' },
            { kind: 'outside-light', room: 'Hall' },
          ],
          usual: ['Kitchen / diner', 'Hall'],
        },
        {
          name: 'First floor',
          rooms: [
            { name: 'Bedroom 1', box: [0, 0, 3.9, 4.2] },
            { name: 'Landing', box: [4.0, 0, 1.9, 4.2] },
            { name: 'Bathroom', box: [4.0, 4.3, 1.9, 3.0] },
            { name: 'Bedroom 2', box: [0, 4.3, 3.9, 3.0] },
          ],
          doors: [{ between: ['Landing', 'Bedroom 1'] }, { between: ['Landing', 'Bathroom'] }, { between: ['Bedroom 1', 'Bedroom 2'] }],
          windows: [{ room: 'Bedroom 1', wall: 'top' }, { room: 'Bathroom', wall: 'bottom' }, { room: 'Bedroom 2', wall: 'bottom' }],
          usual: 'all',
        },
      ],
    },
  ],
}

describe('a property built from a description', () => {
  it('brings rooms read off a floor plan together on the walls between them', () => {
    const { p, wrong, look } = make(HOUSE)
    expect(wrong).toEqual([])
    const g = floor(p)
    expect(box(g, 'Living room')).toEqual([0, 0, 3.95, 4.25])
    expect(box(g, 'Hall')).toEqual([3.95, 0, 5.9, 4.25])
    expect(box(g, 'Kitchen / diner')).toEqual([0, 4.25, 5.9, 7.3])
    expect(between(g, roomNamed(g, 'Hall')!, roomNamed(g, 'Living room')!)).toHaveLength(1)
    expect(look).toEqual([])
  })

  it('puts the doors between the rooms that were said, hung to open into the room', () => {
    const { p } = make(HOUSE)
    const g = floor(p)
    expect(g.openings.filter((o) => o.kind !== 'window')).toHaveLength(4)
    const living = g.openings.find((o) => o.kind === 'door' && Math.abs(o.x - 3.95) < 0.01)!
    expect(living.y).toBeCloseTo(3.2, 1)
    const into = v(living.x - Math.sin(living.angle) * (living.swing ? -0.3 : 0.3), living.y + Math.cos(living.angle) * (living.swing ? -0.3 : 0.3))
    expect(pointInPoly(into, roomNamed(g, 'Living room')!.poly)).toBe(true)
    // the front door is in the outside wall along the top
    expect(g.openings.some((o) => o.kind === 'door' && o.y === 0 && o.x > 3.95)).toBe(true)
  })

  it('keeps the stairs inside the room they are in, and up to a room', () => {
    const { p } = make(HOUSE)
    const b = p.buildings[0]
    const s = floor(p).stairs[0]
    const lay = stairLayout(s, stairCount(s, stairRise(b, b.levels[0], s)))
    for (const q of lay.outline) expect(q.y).toBeLessThanOrEqual(4.3)
    expect(pointInPoly(lay.head, roomNamed(b.levels[1], 'Landing')!.poly)).toBe(true)
  })

  it('wires what it puts in, on circuits of the right sort', () => {
    const { p } = make(HOUSE)
    expect(p.boards).toHaveLength(1)
    expect(p.boards[0].ways).toBe(10)
    expect(p.points.length).toBeGreaterThan(40)
    expect(p.points.filter((x) => !x.circuitId && x.kind !== 'tv' && x.kind !== 'data')).toEqual([])
    const ring = p.circuits.find((c) => c.kind === 'ring')!
    expect(isRingClosed(p, ring.id)).toBe(true)
    const near = p.points.find((x) => x.label === 'By the window')!
    expect([near.x, near.y]).toEqual([0, 1])
    expect(roomForItem(floor(p), near)?.name).toBe('Living room')
  })

  it('puts everything in and wires nothing where that is what is wanted', () => {
    const { p, made } = make({ ...HOUSE, wiring: 'items' })
    expect(p.points.length).toBeGreaterThan(40)
    expect(p.cables).toEqual([])
    expect(p.circuits).toEqual([])
    expect(p.points.every((x) => !x.circuitId)).toBe(true)
    expect(made.join('\n')).toContain('left unwired, as asked')
  })

  it('builds the building alone where no electrics are wanted', () => {
    const { p } = make({ ...HOUSE, wiring: 'none' })
    expect(p.points).toEqual([])
    expect(p.boards).toEqual([])
    expect(p.buildings[0].levels.filter((l) => !l.attic)).toHaveLength(2)
  })

  it('takes a drawing that is not to scale for what it is', () => {
    expect(make({ ...HOUSE, scale: false }).p.away?.loose).toBe(true)
    expect(make(HOUSE).p.away).toBeUndefined()
  })

  it('says in words what could not be done as it was described', () => {
    const { p, look } = make({
      wiring: 'items',
      buildings: [
        {
          floors: [
            {
              name: 'Ground floor',
              rooms: [
                { name: 'Lounge', box: [0, 0, 4, 4] },
                { name: 'Kitchen', box: [3, 1, 4, 4] },
                { name: 'Shed', box: [12, 0, 2, 2] },
              ],
              doors: [{ between: ['Lounge', 'Shed'] }, { between: ['Lounge', 'Study'] }],
              items: [{ kind: 'socket2', room: 'Bar' }],
            },
          ],
        },
      ],
    })
    const all = look.join('\n')
    expect(all).toContain('The door between Lounge and Shed was not put in: they have no wall between them')
    expect(all).toContain('there is no room called "Study"')
    expect(all).toContain('lie over each other by 3')
    expect(all).toContain('Double socket in Bar')
    expect(all).toContain('There is no door to')
    expect(p.points).toEqual([])
  })

  it('puts a consumer unit in where the wiring is wanted and nobody said where it is', () => {
    const { p, look } = make({ buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'Hall', box: [0, 0, 2, 4] }, { name: 'Lounge', box: [2, 0, 4, 4] }], doors: [{ between: ['Hall', 'Lounge'] }, { between: ['Hall', 'outside'] }], usual: 'all' }] }] })
    expect(p.boards).toHaveLength(1)
    expect(look.join()).toContain('one was put in Hall')
  })

  it('puts in as many as were asked for in a room, and what is usual for the rest', () => {
    const items = [
      { kind: 'socket2', room: 'Lounge', count: 4 },
      { kind: 'downlight', room: 'Kitchen', count: 8 },
    ]
    const { p } = make({ wiring: 'items', buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'Lounge', box: [0, 0, 6, 5] }, { name: 'Kitchen', box: [6, 0, 6, 4] }], doors: [{ between: ['Lounge', 'Kitchen'] }, { between: ['Kitchen', 'outside'] }], items, usual: 'all' }] }] })
    const l = p.buildings[0].levels[0]
    const inRoom = (name: string, kinds: string[]) => (pointsByRoom(p, l).get(l.rooms.find((r) => r.name === name)!.id) ?? []).filter((x) => kinds.includes(x.kind)).length
    expect(inRoom('Lounge', ['socket1', 'socket2'])).toBe(4)
    expect(inRoom('Kitchen', ['downlight', 'light'])).toBe(8)
    // and nothing was said of these
    expect(inRoom('Lounge', ['light', 'downlight'])).toBeGreaterThan(0)
    expect(inRoom('Kitchen', ['socket1', 'socket2', 'socket-appliance'])).toBeGreaterThan(2)
    expect(inRoom('Kitchen', ['switch1', 'switch2'])).toBe(1)
  })

  it('makes the circuits that were read off the board, and puts on them what is said to be', () => {
    const { p } = make({
      circuits: [
        { name: 'Upstairs lights', type: 'lights', way: 3, rating: 6, device: 'MCB', csa: 1.0, cpc: 1.0 },
        { name: 'Downstairs sockets', type: 'ring', way: 1, rating: 32, device: 'RCBO' },
        { name: 'Cooker', type: '', way: 2, rating: 32 },
      ],
      buildings: [{ floors: [{ name: 'Ground floor', rooms: [{ name: 'Lounge', box: [0, 0, 5, 4] }], doors: [{ between: ['Lounge', 'outside'] }], boards: [{ room: 'Lounge' }], items: [{ kind: 'socket2', room: 'Lounge', count: 3, circuit: 'Downstairs sockets' }] }] }],
    })
    expect(p.circuits.map((c) => [c.name, c.way, c.kind, c.ocpd.rating])).toEqual([
      ['Upstairs lights', 3, 'lighting', 6],
      ['Downstairs sockets', 1, 'ring', 32],
      ['Cooker', 2, 'cooker', 32],
    ])
    const ring = p.circuits[1]
    expect(p.points.filter((x) => x.circuitId === ring.id)).toHaveLength(3)
    expect(isRingClosed(p, ring.id)).toBe(true)
  })

  it('adds to what is there, changes a room it knows, and starts a floor again when told to', () => {
    const { p } = make({ ...HOUSE, wiring: 'items' })
    const had = p.points.length
    make({ wiring: 'none', buildings: [{ name: 'House', floors: [{ name: 'Ground floor', rooms: [{ name: 'Porch', box: [4.2, -1.3, 1.5, 1.3] }], doors: [{ between: ['Porch', 'outside'], wall: 'top' }] }] }] }, p)
    expect(p.buildings).toHaveLength(1)
    expect(roomNamed(floor(p), 'Porch')).toBeTruthy()
    expect(p.points).toHaveLength(had)
    make({ wiring: 'none', buildings: [{ name: 'House', floors: [{ name: 'Ground floor', rooms: [{ name: 'Kitchen / diner', box: [0, 4.25, 5.9, 4] }] }] }] }, p)
    expect(box(floor(p), 'Kitchen / diner')).toEqual([0, 4.25, 5.9, 8.25])
    // what was on the far wall has gone out with it
    expect(floor(p).openings.some((o) => Math.abs(o.y - 8.25) < 0.01)).toBe(true)
    make({ wiring: 'none', buildings: [{ name: 'House', floors: [{ name: 'Ground floor', replace: true, rooms: [{ name: 'One room', box: [0, 0, 5.9, 7.3] }] }] }] }, p)
    expect(floor(p).rooms.map((r) => r.name)).toEqual(['One room'])
    expect(p.points.every((x) => x.levelId !== floor(p).id)).toBe(true)
  })

  it('puts a second building beside the first, and lays out the garden', () => {
    const { p } = make({ ...HOUSE, buildings: [...HOUSE.buildings, { name: 'Garage', at: [9, 1], roof: 'flat', floors: [{ rooms: [{ name: 'Garage', box: [0, 0, 3, 5.5] }], doors: [{ between: ['Garage', 'outside'], wall: 'bottom', kind: 'garage' }] }] }], outside: [{ kind: 'patio', box: [0, 7.3, 5.9, 2] }, { kind: 'fence', line: [[0, 7.3], [0, 15], [6, 15]] }, { kind: 'path', box: [6, 0, 1, 7] }] })
    expect(p.buildings.filter((b) => !b.grounds).map((b) => b.name)).toEqual(['House', 'Garage'])
    expect(p.buildings[1].origin).toEqual(v(9, 1))
    expect(p.buildings[1].roof?.kind).toBe('flat')
    expect(p.ground?.map((g) => g.kind)).toEqual(['patio', 'fence'])
    expect(p.roads).toHaveLength(1)
  })

  it('builds a loft room under the roof, and a basement under the ground', () => {
    const { p } = make({ wiring: 'none', buildings: [{ name: 'House', roof: { kind: 'gable', pitch: 45 }, floors: [{ name: 'Basement', rooms: [{ name: 'Cellar', box: [0, 0, 6, 8] }] }, { name: 'Ground floor', rooms: [{ name: 'Living room', box: [0, 0, 6, 8] }] }, { name: 'Loft', rooms: [{ name: 'Loft bedroom', type: 'bedroom', box: [1.5, 0, 3, 8] }] }] }] })
    const b = p.buildings[0]
    const byName = Object.fromEntries(b.levels.map((l) => [l.name, l]))
    expect(byName.Basement.elevation).toBeLessThan(-2)
    expect(byName['Ground floor'].elevation).toBe(0)
    const attic = b.levels.find((l) => l.attic)!
    expect(attic.rooms.map((r) => r.name).sort()).toEqual(['Eaves', 'Eaves 2', 'Loft bedroom'])
  })
})

describe('reading what was sent', () => {
  it('takes the everyday words for things', () => {
    expect(roomTypeOf(undefined, 'Master bedroom')).toBe('bedroom')
    expect(roomTypeOf(undefined, 'En-suite')).toBe('ensuite')
    expect(roomTypeOf('lounge', 'Front')).toBe('living')
    expect(roomTypeOf(undefined, 'Downstairs WC')).toBe('wc')
    expect(kindOf('double socket')).toBe('socket2')
    expect(kindOf('spotlight')).toBe('downlight')
    expect(kindOf('socket2')).toBe('socket2')
    expect(kindOf('flux capacitor')).toBeUndefined()
    expect(sideOf('North')).toBe('top')
  })
  it('makes out an outline either way it is given', () => {
    expect(outlineOf({ box: [1, 2, 3, 4] })).toHaveLength(4)
    expect(outlineOf({ box: ['1', '2', '3 m', 4] })).toHaveLength(4)
    expect(outlineOf({ corners: [[0, 0], [2, 0], [2, 2], [0, 0]] })).toHaveLength(3)
    expect(outlineOf({ box: [1, 2, 0, 4] })).toBeUndefined()
  })
  it('says what it could not make out', () => {
    const { wrong } = readPlan({ buildings: [{ floors: [{ rooms: [{ name: 'Hall' }], doors: [{ width: 1 }], items: [{ kind: 'flux capacitor' }] }] }] })
    expect(wrong).toHaveLength(3)
    expect(readPlan({}).wrong[0]).toContain('nothing to build')
    expect(readPlan('rubbish').wrong[0]).toContain('nothing to build')
  })
})

describe('rooms brought together', () => {
  const rect = (x: number, y: number, w: number, d: number) => [v(x, y), v(x + w, y), v(x + w, y + d), v(x, y + d)]
  it('never closes a narrow room up', () => {
    const [, cupboard] = snapTogether([rect(0, 0, 3, 3), rect(3.1, 0, 0.3, 3), rect(3.5, 0, 3, 3)])
    expect(Math.max(...cupboard.map((q) => q.x)) - Math.min(...cupboard.map((q) => q.x))).toBeGreaterThan(0.25)
  })
  it('comes to what is there already, and leaves that where it is', () => {
    const [porch, house] = snapTogether([rect(0.05, -1.6, 2, 1.5), rect(0, 0, 6, 6)], 1)
    expect(porch.map((q) => q.y)).toContain(0)
    expect(house).toEqual(rect(0, 0, 6, 6))
  })
  it('keeps the shape of a room with more corners', () => {
    const l = [v(0, 0), v(4, 0), v(4, 2), v(2, 2), v(2, 4), v(0, 4)]
    const [a, b] = snapTogether([l, rect(2.1, 2.1, 1.9, 1.9)])
    expect(a).toHaveLength(6)
    expect(a[3]).toEqual(v(2.05, 2.05))
    expect(b[0]).toEqual(v(2.05, 2.05))
  })
})
