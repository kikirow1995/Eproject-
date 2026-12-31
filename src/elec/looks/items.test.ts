import { freeze } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, v } from '../../geom/geom'
import { addAttic } from '../../model/attic'
import { buildDemo } from '../../model/demo'
import { addAsset, addBoard, addCircuit, addLevel, addOpening, addPoint, addRoom, addStair, newProject } from '../../model/ops'
import { ensureGrounds } from '../../model/site'
import type { Opening, Project, RoomType } from '../../model/types'
import { addUsual, usualFor, usualPlaces } from '../../model/usual'
import { itemLooks } from './items'
import type { LookKind } from './table'

const N = Math.PI / 2
const W = Math.PI
const S = -Math.PI / 2
const DOOR = { kind: 'door', width: 0.8, height: 2, sill: 0 } as const
const WINDOW = { kind: 'window', width: 1.2, height: 1.2, sill: 0.9 } as const

/** A lounge 5 × 4 m with a hall down the right-hand side of it. The door between them is hinged at the top end and opens into the lounge; there is a window on the left. */
function home(premises: Project['premises'] = 'domestic', door: Partial<Opening> = {}) {
  const p = newProject('t')
  p.premises = premises
  const b = p.buildings[0]
  const l = b.levels[0]
  const lounge = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Lounge')!
  const hall = addRoom(p, b.id, l.id, rectPoly(v(5, 0), v(7, 4)), 'hall', 'Hall')!
  const o = addOpening(p, b.id, l.id, { ...DOOR, x: 5, y: 1, angle: N, ...door })!
  const win = addOpening(p, b.id, l.id, { ...WINDOW, x: 0, y: 2, angle: N })!
  const at = (x: number, y: number, h = 0.45, angle = 0) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  return { p, b, l, lounge, hall, o, win, at }
}
/** As the app has a job once it is saved. */
const saved = (p: Project) => freeze(structuredClone(p), true)
const says = (p: Project, ...kinds: LookKind[]) => itemLooks(saved(p)).filter((x) => !kinds.length || kinds.includes(x.kind))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)
/** The job as it is once the button on a line has been pressed. */
const pressed = (p: Project, kind: LookKind) => {
  const d = structuredClone(p)
  says(p, kind)[0].fix!.do(d)
  return d
}

describe('something in a doorway or a window', () => {
  it('is said, by the rooms on each side, and is moved clear of it with one press', () => {
    const { p, o, at } = home()
    const x = addPoint(p, 'socket2', at(5, 0.8, 0.45, W))
    expect(says(p)).toMatchObject([{ key: `io:${x.id}`, level: 'warn', title: 'Double socket', where: 'Lounge · Ground floor', text: 'This is in the doorway between Lounge and Hall, where there is no wall to fix it to.', target: { t: 'point', id: x.id }, mark: { of: [o.id] } }])
    expect(says(pressed(p, 'io'), 'io')).toEqual([])
  })

  it('goes by how high it is: one under the window or over the door is on the wall', () => {
    const { p, at } = home()
    addPoint(p, 'socket2', at(0, 2, 0.45))
    addPoint(p, 'fan-isolator', at(5, 1, 2.1, W))
    expect(says(p)).toEqual([])
    addPoint(p, 'socket2', at(0, 2.2, 1.1))
    expect(texts(p, 'io')).toEqual(['This is in a window of Lounge, where there is no wall to fix it to.'])
  })

  it('is moved no further than the wall of its own room', () => {
    const { p, b, l, at } = home()
    // glass right across the end of the hall: the next piece of that wall is in the lounge
    const wide = addOpening(p, b.id, l.id, { ...WINDOW, width: 1.9, x: 6, y: 0, angle: 0 })!
    addPoint(p, 'socket2', at(5.6, 0, 1.1, N))
    expect(says(p, 'io')[0]).not.toHaveProperty('fix')
    wide.width = 1
    expect(says(pressed(p, 'io'), 'io')).toEqual([])
  })

  it('leaves alone what belongs in one: a fan in the glass, the contact of an alarm, a bell on the door', () => {
    const { p, at } = home()
    addPoint(p, 'extractor', at(0, 2, 1.8))
    addPoint(p, 'door-contact', at(5, 1, 1.9, W))
    addPoint(p, 'doorbell', at(5, 1, 1.2, W))
    expect(says(p)).toEqual([])
  })

  it('is not one that is on the wall beside it, right up in the corner', () => {
    // the door is as far into the corner as it goes, and the socket is on the wall that it opens against
    const { p, at } = home('domestic', { y: 0.45 })
    addPoint(p, 'socket2', at(4.95, 0, 0.45, N))
    expect(says(p, 'io')).toEqual([])
  })
})

describe('a switch', () => {
  it('on the hinge side of a door is said, and one on the side that opens is not', () => {
    const { p, o, at } = home()
    const x = addPoint(p, 'switch1', at(5, 0.4, 1.2, W))
    expect(says(p)).toMatchObject([{ key: `ib:${x.id}`, level: 'info', text: 'This is on the hinge side of the door: the open door is between it and whoever comes in.', mark: { of: [o.id] }, fix: { label: 'Hang the door the other way' } }])
    expect(says(pressed(p, 'ib'))).toEqual([])
    x.y = 1.6
    expect(says(p)).toEqual([])
  })

  it('on the wall that the door opens against is behind it', () => {
    const { p, at } = home('domestic', { y: 0.5 })
    addPoint(p, 'switch1', at(4.5, 0, 1.2, N))
    expect(texts(p)).toEqual(['This is behind the door when it is open.'])
  })

  it('is left where it is for whoever comes in by another door, or has only been in a cupboard', () => {
    const { p, b, l, at } = home()
    addPoint(p, 'switch1', at(5, 0.4, 1.2, W))
    // a second door round the corner, with the switch just past the side of it that opens
    addOpening(p, b.id, l.id, { ...DOOR, x: 4.35, y: 0, angle: 0, hinge: undefined })
    expect(says(p, 'ib')).toHaveLength(1)
    addOpening(p, b.id, l.id, { ...DOOR, x: 5, y: -0.25 + 0.05, angle: N, hinge: undefined, width: 0.7 })
    expect(says(p, 'ib')).toEqual([])
    const other = home()
    addPoint(other.p, 'switch1', other.at(5, 0.4, 1.2, W))
    other.hall.type = 'cupboard'
    expect(says(other.p, 'ib')).toEqual([])
  })

  it('in a hall goes by the front door, and not by those of the rooms along it', () => {
    const { p, b, l, at } = home('domestic', { swing: 'other' })
    // the lounge door opens into the hall now, with this on the hinge side of it
    addPoint(p, 'switch1', at(5, 0.4, 1.2, 0))
    expect(says(p, 'ib')).toEqual([])
    const front = addOpening(p, b.id, l.id, { ...DOOR, x: 5.6, y: 0, angle: 0 })!
    p.points[0].y = 0.5
    expect(says(p, 'ib')).toMatchObject([{ text: 'This is behind the outside door when it is open.', mark: { of: [front.id] } }])
  })
})

describe('something with nothing to hold it', () => {
  it('is said of what goes on a wall and is out in the middle of the floor', () => {
    const { p, at } = home()
    const x = addPoint(p, 'socket2', at(2.5, 2, 0.45))
    expect(says(p)).toMatchObject([{ key: `if:${x.id}`, level: 'warn', text: 'This is meant for a wall, and there is none near it.' }])
  })

  it('is not said on an island, by a hob that stands out from the walls, or on a post in the garden', () => {
    const { p, b, l, at } = home()
    addAsset(p, at(2.5, 2, 0), 'Kitchen island', 'other', { w: 2, d: 1, ht: 0.9 })
    addPoint(p, 'socket2', at(2.5, 1.5, 0.7, S))
    addPoint(p, 'socket-out', at(-3, 2, 0.6))
    addRoom(p, b.id, l.id, rectPoly(v(-6, 0), v(-0.2, 4)), 'outdoor', 'Garden')
    expect(says(p)).toEqual([])
  })

  it('is said of a ceiling light with no ceiling, and not of one under the eaves', () => {
    const { p, at } = home()
    const x = addPoint(p, 'downlight', at(-2, 2, 2.4))
    expect(says(p)).toMatchObject([{ key: `iu:${x.id}`, level: 'warn', text: 'This is outside the building, with no ceiling or floor there to fix it to.' }])
    x.x = -0.5
    expect(says(p, 'iu')).toEqual([])
  })

  it('knows a porch by its name, and the floor above that sticks out over it', () => {
    const { p, b, l, at } = home()
    addPoint(p, 'downlight', at(3.5, -1, 2.4))
    expect(says(p, 'iu')).toHaveLength(1)
    const up = addLevel(p, b.id)!
    const bed = addRoom(p, b.id, up.id, rectPoly(v(0, -1.5), v(7, 4)), 'bedroom')!
    expect(says(p)).toEqual([])
    bed.poly = rectPoly(v(0, 0), v(7, 4))
    addRoom(p, b.id, l.id, rectPoly(v(2, -2), v(5, 0)), 'outdoor', 'Porch')
    expect(says(p)).toEqual([])
  })
})

describe('how high something is', () => {
  it('is no higher than the ceiling, and no lower than the floor', () => {
    const { p, at } = home()
    const x = addPoint(p, 'light', at(2, 2, 2.9))
    expect(says(p)).toMatchObject([{ key: `ih:${x.id}`, text: 'This is 2.90 m up, and the ceiling here is at 2.40 m.' }])
    x.h = 2.45
    expect(says(p)).toEqual([])
    addPoint(p, 'socket2', at(1, 0, -0.3, N))
    addPoint(p, 'jb', at(3, 3, -0.2))
    addPoint(p, 'jb', at(3, 3.5, 2.6))
    expect(texts(p)).toEqual(['This is below the floor.'])
  })

  it('is no matter out of doors, where there is no ceiling, and is in a porch', () => {
    const { p, b, l, at } = home()
    const yard = addRoom(p, b.id, l.id, rectPoly(v(0, -4), v(7, 0)), 'outdoor', 'Driveway')!
    addPoint(p, 'floodlight', at(2, 0, 2.6, S))
    addPoint(p, 'outside-light', at(5, 0, 2.6, S))
    expect(says(p)).toEqual([])
    yard.name = 'Porch'
    expect(texts(p, 'ih')).toEqual(Array(2).fill('This is 2.60 m up, and the ceiling here is at 2.40 m.'))
  })

  it('is said once for a storey where there are many', () => {
    const { p, l, at } = home()
    for (let i = 0; i < 5; i++) addPoint(p, 'downlight', at(1 + i * 0.7, 1, 2.7), undefined, undefined, { label: `Spot ${i + 1}` })
    expect(says(p)).toMatchObject([{ key: `ih:${l.id}`, title: 'Ground floor', text: '5 things on this floor are higher than the ceiling: Spot 1, Spot 2, Spot 3, Spot 4 and Spot 5.' }])
  })

  it('goes by the slope of the roof in an attic', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    addRoom(p, b.id, b.levels[0].id, rectPoly(v(0, 0), v(9, 7)), 'living')
    b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    const attic = addAttic(b)!
    const place = { buildingId: b.id, levelId: attic.id, x: 4.5, angle: 0 }
    addPoint(p, 'light', { ...place, y: 3.5, h: 2.2 })
    expect(says(p)).toEqual([])
    addPoint(p, 'light', { ...place, y: 0.9, h: 2.2 })
    expect(texts(p, 'ih')).toEqual([expect.stringMatching(/^This is 2\.20 m up, and the roof here is at [01]\.\d\d m\.$/)])
  })

  it('in a new home is between 450 mm and 1.2 m, in one line that names the rooms', () => {
    const { p, b, at } = home()
    const [x, y] = [addPoint(p, 'socket2', at(2, 0, 0.3, N)), addPoint(p, 'socket2', at(3, 0, 0.3, N))]
    expect(says(p)).toMatchObject([{ key: `mh:${b.id}`, level: 'info', where: '', text: '2 sockets or switches in Lounge are lower than 450 mm or higher than 1.2 m. In a new home they all go between the two.', mark: { of: [x.id, y.id] } }])
    // one for the television is up on the wall with it
    x.h = 1.4
    x.label = 'TV sockets'
    y.h = 1.5
    addPoint(p, 'tv', at(3.2, 0, 1.5, N))
    expect(says(p)).toEqual([])
  })
})

describe('two in one place', () => {
  it('is said once, and not of the two sides of a wall', () => {
    const { p, at } = home()
    const [x, y] = [addPoint(p, 'socket2', at(5, 3, 0.45, W)), addPoint(p, 'socket2', at(5, 3, 0.45, 0))]
    expect(says(p)).toEqual([])
    y.angle = W
    expect(says(p)).toMatchObject([{ key: `m2:${x.id}:${y.id}`, level: 'warn', text: 'There are 2 of these in the same place. One may have been put in twice.', mark: { of: [x.id, y.id] } }])
    y.kind = 'data'
    expect(texts(p)).toEqual(['Double socket and Data outlet are in the same place. One of them has to move.'])
  })

  it('is not said of a light with a sensor on it, or of a joint box over it', () => {
    const { p, at } = home()
    for (const kind of ['light', 'pir', 'jb', 'smoke']) addPoint(p, kind, at(2.5, 2, 2.4))
    // the sensor and the alarm are two things all the same
    expect(says(p)).toHaveLength(1)
    p.points = p.points.filter((x) => x.kind !== 'smoke')
    expect(says(p)).toEqual([])
  })

  it('is not said of a plate with more than one outlet in it, or of an alarm for smoke and for gas', () => {
    const { p, at } = home()
    for (const kind of ['tv', 'data']) addPoint(p, kind, at(2, 0, 0.45, N))
    for (const kind of ['smoke', 'co']) addPoint(p, kind, at(2.5, 2, 2.4))
    expect(says(p)).toEqual([])
    addPoint(p, 'data', at(2, 0, 0.45, N))
    expect(texts(p)).toEqual(['There are 2 of these in the same place. One may have been put in twice.'])
  })

  it('is one line for a storey that was pasted onto itself', () => {
    const { p, l, at } = home()
    for (let i = 0; i < 6; i++) for (const _ of [0, 1]) addPoint(p, 'socket2', at(1 + i * 0.6, 4, 0.45, S))
    expect(says(p)).toMatchObject([{ key: `m2:${l.id}`, text: 'There are 6 places on this floor with more than one thing in them: Double socket. They may have been put in twice.' }])
  })
})

describe('out in the wet', () => {
  it('an indoor socket on the outside of a wall is said, and made an outdoor one with one press', () => {
    const { p, at } = home()
    const x = addPoint(p, 'socket2', at(2, 0, 0.45, S))
    expect(says(p)).toMatchObject([{ key: `wet:${x.id}`, level: 'warn', reg: '512.2', where: 'Outside · Ground floor' }])
    const d = pressed(p, 'wet')
    expect(d.points[0].kind).toBe('socket-out')
    expect(says(d)).toEqual([])
  })

  it('is said once where there are many, and not of a porch', () => {
    const { p, b, l, at } = home()
    addRoom(p, b.id, l.id, rectPoly(v(0, 4), v(7, 9)), 'outdoor', 'Patio')
    for (let i = 0; i < 4; i++) addPoint(p, 'light', at(1 + i, 7, 2.4))
    expect(says(p)).toMatchObject([{ key: `wet:${b.id}`, title: 'Main building', text: expect.stringMatching(/^4 things out of doors are the indoor kind: /) }])
    l.rooms[2].name = 'Covered patio'
    expect(says(p)).toEqual([])
  })

  it('goes for what is on the grounds of a site as well', () => {
    const { p } = home('site' as Project['premises'])
    p.kind = 'site'
    const g = ensureGrounds(p)
    addPoint(p, 'socket1', { buildingId: g.id, levelId: g.levels[0].id, x: 30, y: 30, h: 0.5, angle: 0 })
    addPoint(p, 'lamp-post', { buildingId: g.id, levelId: g.levels[0].id, x: 33, y: 30, h: 0, angle: 0 })
    expect(says(p).map((x) => x.kind)).toEqual(['wet'])
  })
})

describe('a board', () => {
  it('has to be reached, and kept out of a bathroom', () => {
    const { p, b, l, at } = home()
    const room = addRoom(p, b.id, l.id, rectPoly(v(0, 4), v(3, 7)), 'bathroom')!
    const x = addBoard(p, at(1, 7, 2.1, S))
    expect(says(p)).toMatchObject([
      { key: `bh:${x.id}`, level: 'warn', text: 'The middle of this board is 2.10 m up. Somebody has to be able to reach the switches.', reg: '132.12', target: { t: 'board', id: x.id } },
      { key: `bb:${x.id}`, level: 'warn', text: 'This board is in Bathroom. It has to be outside zones 0, 1 and 2, and is better out of the room.', reg: '701.512.3', mark: { of: [room.id] } },
    ])
    room.type = 'utility'
    x.h = 2.6
    // over the ceiling, that is said of it, and only that
    expect(says(p).map((y) => y.key)).toEqual([`ih:${x.id}`])
    x.h = 1.5
    expect(says(p)).toEqual([])
  })

  it('in the way out of a home is worth a note, unless it is down as metal', () => {
    const { p, at } = home()
    const x = addBoard(p, at(7, 3, 1.6, W))
    expect(says(p)).toMatchObject([{ key: `bc:${x.id}`, level: 'info', reg: '421.1.201', text: expect.stringMatching(/^This board is in Hall, which is the way out in a fire\./) }])
    x.notes = 'Metal case'
    expect(says(p)).toEqual([])
    x.notes = ''
    p.premises = 'commercial'
    expect(says(p)).toEqual([])
  })

  it('under the stairs is in the way out too, whatever the room is called', () => {
    const { p, b, l, at } = home()
    addLevel(p, b.id)
    addStair(p, b.id, l.id, { x: 0.55, y: 0.4, angle: N, width: 0.9 })
    addBoard(p, at(0, 3, 1.4, 0))
    expect(texts(p, 'bc')[0]).toMatch(/^This board is under the stairs, which is the way out in a fire\./)
  })

  it('a battery is kept out of the way out and the bedrooms', () => {
    const { p, at, hall } = home()
    addPoint(p, 'battery', at(7, 2, 0.8, W))
    expect(says(p)).toMatchObject([{ kind: 'mb', level: 'warn', reg: 'PAS 63100', text: expect.stringMatching(/^This battery is in Hall\./) }])
    hall.type = 'garage'
    expect(says(p)).toEqual([])
  })
})

describe('what the app puts in by itself', () => {
  const TYPES: RoomType[] = ['living', 'kitchen', 'dining', 'bedroom', 'bathroom', 'ensuite', 'wc', 'hall', 'landing', 'porch', 'utility', 'cupboard', 'garage', 'office', 'conservatory', 'loft', 'stairs', 'corridor', 'plant', 'store', 'commercial']
  it('is right, in every sort of room, however the door is hung', () => {
    const wrong: string[] = []
    for (const premises of ['domestic', 'commercial'] as const)
      for (const type of TYPES)
        for (const [w, d] of [[5, 4], [2, 2.2], [1.2, 2]])
          for (const hinge of [undefined, 'other'] as const)
            for (const swing of [undefined, 'other'] as const) {
              const p = newProject('t')
              p.premises = premises
              const b = p.buildings[0]
              const l = b.levels[0]
              const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(w, d)), type)!
              addRoom(p, b.id, l.id, rectPoly(v(w, 0), v(w + 1.5, d)), 'hall', 'The way in')
              addOpening(p, b.id, l.id, { ...DOOR, x: w, y: d - 0.6, angle: N, hinge, swing })
              addOpening(p, b.id, l.id, { ...WINDOW, width: 0.9, x: 0, y: d / 2, angle: N })
              addCircuit(p, addBoard(p, { buildingId: b.id, levelId: l.id, x: w + 1.5, y: 1, h: 1.5, angle: W }, { notes: 'steel' }).id, 'ring')
              addUsual(p, b.id, l.id, usualPlaces(p, b, l, r, usualFor(p, l, r).map((x) => ({ ...x, on: true }))).places)
              for (const x of says(p)) wrong.push(`${premises} ${type} ${w} × ${d} ${hinge ?? '-'} ${swing ?? '-'}: ${x.kind} ${x.title}: ${x.text}`)
            }
    expect(wrong).toEqual([])
  })
})

describe('what is looked at', () => {
  it('is nothing on a new job, and nothing twice', () => {
    expect(says(newProject('t'))).toEqual([])
    const keys = says(buildDemo()).map((x) => x.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('is only gone through again once something that it goes by has changed', () => {
    const p = saved(home().p)
    const was = itemLooks(p)
    expect(itemLooks(freeze({ ...p, notes: 'typed', circuits: [...p.circuits] }))).toBe(was)
    expect(itemLooks(freeze({ ...p, points: [...p.points] }))).not.toBe(was)
  })
})
