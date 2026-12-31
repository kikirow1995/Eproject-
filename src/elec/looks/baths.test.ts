import { freeze } from 'immer'
import { beforeAll, describe, expect, it } from 'vitest'
import { rectPoly, v } from '../../geom/geom'
import { loadShelf, type LibThing } from '../../model/library'
import { addArea, addAsset, addPoint, addRoom, newProject } from '../../model/ops'
import { box, family } from '../../model/shelf/write'
import type { Asset, Project, RoomType } from '../../model/types'
import { bathLooks } from './baths'
import type { LookKind } from './table'

const N = Math.PI / 2
const W = Math.PI

type Size = [number, number, number]
/** Something for the library of a job: its letters, what it is called, and how big it is. */
const make = (code: string, name: string, size: Size, more: Parameters<ReturnType<typeof family>>[4] = {}): LibThing =>
  family('item', 'Bathroom', code)(`own-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`, name, '', size, more, [box([size[0], size[2], size[1]], [0, size[2] / 2, 0], '#e8e8e4')])
const BATH = make('BTH', 'Bath, straight, 1700', [1.7, 0.7, 0.65], { solid: true })
const SHOWER = make('SHR', 'Shower enclosure, square', [0.9, 0.9, 2], { solid: true })
const SEAT = make('SHR', 'Shower seat, folding', [0.4, 0.4, 0.21], { stands: 'wall', h: 0.45 })
const BASIN = make('BSN', 'Basin, on a pedestal', [0.56, 0.46, 0.95])
const SINK = make('SNK', 'Sink unit, bowl and drainer', [1, 0.6, 1.25], { solid: true })
const COOKER = make('APP', 'Gas cooker', [0.6, 0.6, 0.91], { solid: true })
const SLOW = make('APP', 'Slow cooker', [0.5, 0.4, 0.9], {})
const INSET = make('APP', 'Gas hob, five burners', [0.75, 0.51, 0.09], { stands: 'top' })
const RANGE = make('SST', 'Cooker for a restaurant, six gas burners', [0.9, 0.79, 1.02], { solid: true })
const STEEL = make('SST', 'Steel sink, one bowl and drainer', [1.2, 0.65, 1.2], { solid: true })

beforeAll(loadShelf)

/** One room of so many metres each way, from the corner of the plan. */
function room(type: RoomType, w: number, d: number, name?: string) {
  const p = newProject('t')
  const b = p.buildings[0]
  const l = b.levels[0]
  const r = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(w, d)), type, name)!
  const at = (x: number, y: number, h = 0.45, angle = 0) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  return { p, b, l, r, at }
}
type Place = ReturnType<ReturnType<typeof room>['at']>
function put(p: Project, thing: LibThing, at: Place, h = 0): Asset {
  const lib = (p.lib ??= [])
  if (!lib.some((t) => t.id === thing.id)) lib.push(thing)
  const { w, d, ht } = thing.spec as { w: number; d: number; ht: number }
  return addAsset(p, { ...at, h }, thing.name, 'other', { lib: thing.id, w, d, ht })
}
/** As the app has a job once it is saved. */
const saved = (p: Project) => freeze(structuredClone(p), true)
const says = (p: Project, ...kinds: LookKind[]) => bathLooks(saved(p)).filter((x) => !kinds.length || kinds.includes(x.kind))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)

describe('a socket in a bathroom', () => {
  it('is 2.5 m or more from the edge of the bath, and not from the middle of it', () => {
    const { p, at } = room('bathroom', 5, 3)
    const x = addPoint(p, 'socket2', at(3.5, 0, 0.45, N))
    // along the wall on the left, so that its edge is 0.81 m out
    put(p, BATH, at(0.46, 1.2, 0, N))
    expect(says(p)).toEqual([])
    x.x = 2.8
    expect(says(p)).toMatchObject([{ key: `sb:${x.id}`, level: 'fail', where: 'Bathroom · Ground floor', text: 'This is about 2.0 m from the bath. A socket in a room with a bath or a shower has to be 2.5 m or more from the edge of it.', reg: '701.512.3', measured: true }])
  })

  it('with no bath drawn, is said only where there is no room for that anywhere', () => {
    const { p, at, r } = room('ensuite', 2, 2.2)
    addPoint(p, 'socket1', at(1, 0, 0.45, N))
    expect(says(p)).toMatchObject([{ kind: 'sb', level: 'fail', text: 'A socket in En-suite has to be 2.5 m or more from the edge of the bath or the shower, and there is no room for that here.' }])
    r.poly = rectPoly(v(0, 0), v(6, 3))
    expect(says(p)).toEqual([])
    // an electric shower on the wall is where the shower is
    addPoint(p, 'shower', at(0, 1, 1.4, 0))
    expect(says(p)).toHaveLength(1)
  })

  it('is any shower, whatever the room is called, and not a shaver point', () => {
    const { p, r, at } = room('bedroom', 4, 4)
    addPoint(p, 'socket2', at(2.6, 0, 0.45, N))
    expect(says(p)).toEqual([])
    put(p, SHOWER, at(0.6, 0.6))
    put(p, SEAT, at(2.4, 0.3), 0.45)
    expect(texts(p, 'sb')).toEqual(['This is about 1.6 m from the shower. A socket in a room with a bath or a shower has to be 2.5 m or more from the edge of it.'])
    p.points[0].kind = 'shaver'
    expect(says(p)).toEqual([])
    r.type = 'bathroom'
    expect(says(p)).toEqual([])
  })
})

describe('the zones of a bath', () => {
  it('have no switch in them', () => {
    const { p, at } = room('bathroom', 4, 3)
    const x = addPoint(p, 'switch1', at(0, 2.4, 1.2, 0))
    put(p, BATH, at(0.46, 1.2, 0, N))
    expect(says(p)).toMatchObject([{ key: `zw:${x.id}`, level: 'warn', text: 'This is about 350 mm from the bath, in zone 2. A switch goes outside the zones: a pull cord, or one outside the door.', reg: '701.512.3', measured: true }])
    x.y = 1.2
    expect(texts(p)).toEqual(['This is over the bath, in zone 1. A switch goes outside the zones: a pull cord, or one outside the door.'])
    x.y = 2.9
    expect(says(p)).toEqual([])
    Object.assign(x, { kind: 'pull-cord', y: 1.2, h: 2.4 })
    expect(says(p)).toEqual([])
  })

  it('are not known of until there is a bath, so that a wall switch is only worth a note', () => {
    const { p, at } = room('bathroom', 4, 3)
    addPoint(p, 'switch1', at(0, 2.4, 1.2, 0))
    addPoint(p, 'extractor', at(2, 0, 2.1, N))
    expect(says(p)).toMatchObject([{ kind: 'zw', level: 'info', text: 'A wall switch in Bathroom has to be out of zones 0, 1 and 2. A pull cord, or one outside the door, is usual.' }])
  })

  it('are said once for a bath, of all the lights and fans in them', () => {
    const { p, r, at } = room('bathroom', 4, 3)
    const tub = put(p, BATH, at(0.46, 1.2, 0, N))
    const [fan, lamp] = [addPoint(p, 'extractor', at(0, 1, 2.1, 0), undefined, undefined, { label: 'Fan' }), addPoint(p, 'wall-light', at(0, 1.6, 1.9, 0), undefined, undefined, { label: 'Mirror light' })]
    // up in the ceiling it is out of them, and over by the door as well
    addPoint(p, 'downlight', at(0.5, 1.2, 2.4))
    addPoint(p, 'wall-light', at(4, 1.6, 1.9, W))
    expect(says(p)).toMatchObject([{ key: `zi:${tub.id}`, level: 'info', title: 'Bathroom', text: 'Fan and Mirror light are in zone 1 or 2 of the bath. They have to be IPX4 or better, and right for the zone.', reg: '701.512.2', mark: { of: [fan.id, lamp.id] }, target: { t: 'point', id: fan.id } }])
    expect(r.name).toBe('Bathroom')
  })

  it('are said once of a shower that was put in as its tray and its screen', () => {
    const { p, at } = room('bathroom', 4, 3)
    const tray = put(p, make('SHR', 'Shower tray, 1200 by 800', [1.2, 0.8, 0.04]), at(0.66, 0.46))
    put(p, make('SHR', 'Shower screen, for a wet room', [1.2, 0.05, 2]), at(0.66, 0.88))
    addPoint(p, 'extractor', at(0.6, 0, 2.1, N))
    expect(says(p).map((x) => x.key)).toEqual([`zi:${tray.id}`])
  })
})

describe('by a sink', () => {
  it('goes along the wall, from the edge of it', () => {
    const { p, b, l, at } = room('kitchen', 4, 3)
    const x = addPoint(p, 'socket2', at(2.7, 0, 1.1, N))
    put(p, SINK, at(2, 0.42))
    expect(says(p)).toMatchObject([{ key: `hs:${x.id}`, level: 'warn', text: 'This is about 200 mm from the sink. 300 mm or more to the side of it is usual.', measured: true }])
    expect(says(p)[0].reg).toBeUndefined()
    // marked out as an area of its own, the end that the sink is in is still the kitchen
    addArea(p, b.id, l.id, rectPoly(v(1.5, 0), v(4, 1.5)))
    expect(says(p)).toHaveLength(1)
    x.x = 2.8
    expect(says(p)).toEqual([])
    // what the dishwasher plugs into is under the worktop
    Object.assign(x, { x: 2.4, h: 0.45 })
    expect(says(p)).toEqual([])
  })

  it('has nothing to do with what is on the other side of the wall', () => {
    const { p, b, l, at } = room('utility', 3, 3)
    addRoom(p, b.id, l.id, rectPoly(v(3, 0), v(6, 3)), 'living')
    put(p, BASIN, at(2.72, 1.5, 0, N))
    addPoint(p, 'socket2', at(3, 1.5, 1, 0))
    expect(says(p)).toEqual([])
    addPoint(p, 'switch1', at(3, 1.5, 1.2, W))
    expect(says(p)).toMatchObject([{ kind: 'hs', level: 'info', text: 'This is right over the basin. 300 mm or more to the side of it is usual.' }])
  })
})

describe('by a hob', () => {
  it('nothing is over it, or right beside it', () => {
    const { p, at } = room('kitchen', 4, 3)
    addPoint(p, 'hob', at(2, 0, 0.9, N))
    const x = addPoint(p, 'socket2', at(2, 0, 1.1, N))
    expect(says(p)).toMatchObject([{ key: `hh:${x.id}`, level: 'warn', text: 'This is over the hob, in the heat and the steam, and has to be reached across it. Put it to the side.', measured: true }])
    x.x = 2.35
    expect(texts(p)).toEqual(['This is about 50 mm from the side of the hob. 100 mm or more is usual, and 300 mm is better.'])
    x.x = 2.45
    expect(says(p)).toEqual([])
    // for the hood, up by the ceiling, and for the oven, down behind it
    Object.assign(x, { x: 2, h: 2.1 })
    expect(says(p)).toEqual([])
    x.h = 0.45
    expect(says(p)).toEqual([])
  })

  it('knows a cooker from the library by what it is called', () => {
    const { p, at } = room('kitchen', 4, 3)
    put(p, COOKER, at(2, 0.42))
    put(p, SLOW, at(3.2, 0.42))
    addPoint(p, 'cooker-switch', at(2.1, 0, 1.2, N))
    addPoint(p, 'socket2', at(3.2, 0, 1.1, N))
    expect(texts(p)).toEqual([expect.stringMatching(/^This is over the hob/)])
    // one that is let into the worktop is as much a hob as one that stands on the floor
    put(p, INSET, at(1.2, 0.35), 0.9)
    addPoint(p, 'socket2', at(1.3, 0, 1.2, N))
    expect(texts(p)).toHaveLength(2)
  })

  it('knows those of a café, and its sinks', () => {
    const { p, at } = room('kitchen', 6, 3)
    put(p, RANGE, at(1, 0.5))
    put(p, STEEL, at(4, 0.42))
    addPoint(p, 'socket2', at(1.2, 0, 1.1, N))
    addPoint(p, 'socket2', at(4.75, 0, 1.1, N))
    expect(texts(p)).toEqual(['This is about 150 mm from the sink. 300 mm or more to the side of it is usual.', expect.stringMatching(/^This is over the hob/)])
  })
})

it('has nothing to say of a new job, or of one with a bathroom and nothing in it', () => {
  expect(says(newProject('t'))).toEqual([])
  expect(says(room('bathroom', 2, 2).p)).toEqual([])
})
