import { freeze } from 'immer'
import { beforeAll, describe, expect, it } from 'vitest'
import { headAt } from '../../geom/attic'
import { bbox, rectPoly, v } from '../../geom/geom'
import { addAttic } from '../../model/attic'
import { addConservatory, USUAL } from '../../model/conservatory'
import { buildDemo } from '../../model/demo'
import { loadShelf, type LibThing } from '../../model/library'
import { addAsset, addBoard, addCircuit, addOpening, addPoint, addRoom, addStair, addWall, newProject, removeWall } from '../../model/ops'
import { addAssetOfType, ensureGrounds } from '../../model/site'
import { box, family } from '../../model/shelf/write'
import type { Asset, Elec, Opening, Project, Room } from '../../model/types'
import type { LookKind } from './table'
import { thingLooks } from './things'

const N = Math.PI / 2
const W = Math.PI
const DOOR = { kind: 'door', width: 0.8, height: 2, sill: 0 } as const
const PLUG: Elec = { cls: 'I', fuse: 13, watts: 100, sort: 'movable' }

type Size = [number, number, number]
/** Something for the library of a job: its letters, what it is called, how big it is, and what more there is to say of it. */
const make = (code: string, name: string, size: Size, more: Parameters<ReturnType<typeof family>>[4] = {}, group = 'Storage'): LibThing =>
  family('item', group, code)(`own-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`, name, '', size, more, [box([size[0], size[2], size[1]], [0, size[2] / 2, 0], '#8a5a3c')])
const SOFA = make('SOF', 'Sofa, three seats', [2.1, 0.9, 0.85], {}, 'Seating')
const CHAIR = make('CHR', 'Dining chair', [0.45, 0.5, 0.9], {}, 'Seating')
const TABLE = make('TBL', 'Dining table', [1.6, 0.9, 0.75], { top: true }, 'Tables and desks')
const WARDROBE = make('WRD', 'Wardrobe, two doors', [1, 0.58, 2], { solid: true })
const CHEST = make('CHD', 'Chest of three drawers', [0.8, 0.42, 0.78], { top: true })
const TV_UNIT = make('CBD', 'TV unit, tall, with shelves', [2.4, 0.42, 1.9], { solid: true })
const RADIATOR = make('RAD', 'Radiator, 1000 mm', [1.114, 0.1, 0.75], {}, 'Heating and water')
const RUG = make('RUG', 'Rug, large', [2.4, 1.7, 0.02], {}, 'Decor')
const BED = make('BED', 'Bed, double', [1.47, 2, 1.07], { solid: true }, 'Beds')
const TV = make('APP', 'TV, 55 inch, on a stand', [1.23, 0.25, 0.78], { elec: PLUG }, 'Screens')
const FRIDGE = make('APP', 'Fridge-freezer', [0.6, 0.67, 1.86], { solid: true, elec: { ...PLUG, sort: 'stationary' } }, 'Kitchen appliances')
const KETTLE = make('APP', 'Kettle', [0.23, 0.17, 0.25], { stands: 'top', elec: { ...PLUG, sort: 'portable' } }, 'Kitchen appliances')
const CAR = make('VEH', 'Car, hatchback', [1.94, 4.3, 1.46], { solid: true }, 'Vehicles')
const BENCH = make('GDN', 'Garden bench', [1.49, 0.58, 0.9], {}, 'Garden')
const SHED = make('SHD', 'Shed, 8 x 6 ft', [2, 2.6, 2.17], { solid: true }, 'Garden')
const SHELVES = make('SHF', 'Shelving, boltless', [1.2, 0.45, 2.2], { solid: true })

beforeAll(loadShelf)

/** A lounge 5 × 4 m with a hall down the right-hand side of it. The door between them is hinged at the top end and opens into the lounge. */
function home(door: Partial<Opening> = {}) {
  const p = newProject('t')
  const b = p.buildings[0]
  const l = b.levels[0]
  const lounge = addRoom(p, b.id, l.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Lounge')!
  const hall = addRoom(p, b.id, l.id, rectPoly(v(5, 0), v(7, 4)), 'hall', 'Hall')!
  const o = addOpening(p, b.id, l.id, { ...DOOR, x: 5, y: 1, angle: N, ...door })!
  const at = (x: number, y: number, h = 0.45, angle = 0) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
  return { p, b, l, lounge, hall, o, at }
}
type Place = ReturnType<ReturnType<typeof home>['at']>
/** Stand something somewhere, its front down the plan unless it is turned. */
function put(p: Project, thing: LibThing, at: Place, h = 0): Asset {
  const lib = (p.lib ??= [])
  if (!lib.some((t) => t.id === thing.id)) lib.push(thing)
  const { w, d, ht } = thing.spec as { w: number; d: number; ht: number }
  return addAsset(p, { ...at, h }, thing.name, 'other', { lib: thing.id, w, d, ht })
}
/** As the app has a job once it is saved. */
const saved = (p: Project) => freeze(structuredClone(p), true)
const says = (p: Project, ...kinds: LookKind[]) => thingLooks(saved(p)).filter((x) => !kinds.length || kinds.includes(x.kind))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)

describe('in front of a board', () => {
  it('has to be left clear for as far as somebody needs to stand there', () => {
    const { p, at } = home()
    const cu = addBoard(p, at(7, 3, 1.5, W))
    // the face of the board is about 0.2 m out from the middle of its wall
    const x = put(p, WARDROBE, at(6.2, 3, 0, N))
    expect(says(p)).toMatchObject([{ key: `bf:${cu.id}`, level: 'warn', title: 'Consumer unit', where: 'Hall · Ground floor', text: 'Wardrobe stands in front of this, 300 mm away. It has to be possible to get at it.', reg: '132.12', measured: true, target: { t: 'board', id: cu.id }, mark: { of: [x.id], n: [300] } }])
    x.x = 5.65
    expect(says(p, 'bf')).toEqual([])
    // it is right up against it, or a little to the side
    x.x = 6.55
    expect(texts(p, 'bf')).toEqual(['Wardrobe stands right in front of this. It has to be possible to get at it.'])
    x.y = 3.85
    expect(says(p, 'bf')).toEqual([])
  })

  it('goes for a fire panel, and not for what can be reached over, moved away, or has the board inside it', () => {
    const { p, at } = home()
    addPoint(p, 'fire-panel', at(7, 3, 1.5, W))
    put(p, CHEST, at(6.6, 3, 0, N))
    put(p, CHAIR, at(6.3, 2.8, 0))
    put(p, make('APP', 'Floor lamp with a shade', [0.6, 0.6, 1.6], { elec: { ...PLUG, sort: 'portable' } }, 'Lamps'), at(6.4, 3, 0))
    put(p, RUG, at(6, 2.5, 0))
    expect(says(p, 'bf')).toEqual([])
    put(p, make('CBD', 'Tall cupboard', [0.6, 0.4, 1.9], { solid: true }), at(6.75, 3, 0, N))
    expect(says(p, 'bf')).toEqual([])
    put(p, FRIDGE, at(6.2, 3, 0, N))
    expect(texts(p, 'bf')).toEqual([expect.stringMatching(/^Fridge-freezer stands in front of this, \d+ mm away\./)])
  })
})

describe('in front of a socket or a switch', () => {
  it('a radiator is to be seen to, and one just under a socket is worth knowing', () => {
    const { p, at } = home()
    const x = addPoint(p, 'socket2', at(2, 0, 0.45, N), undefined, undefined, { label: 'Lounge socket' })
    const r = put(p, RADIATOR, at(2.3, 0.18), 0)
    expect(says(p)).toMatchObject([{ key: `bo:${r.id}`, level: 'warn', title: 'Radiator, 1000 mm', text: 'This is in front of Lounge socket: the heat is bad for it, and a plug will not go in.', mark: { of: [x.id] } }])
    x.h = 0.9
    expect(says(p)).toMatchObject([{ key: `bo:${r.id}`, level: 'info', text: 'Lounge socket is just over this: the leads plugged in there will hang on the hot metal.' }])
    x.h = 1.2
    expect(says(p)).toEqual([])
    Object.assign(x, { h: 0.45, x: 3.2 })
    expect(says(p)).toEqual([])
  })

  it('a wardrobe is one line for all that is behind it', () => {
    const { p, at } = home()
    const by = [addPoint(p, 'socket2', at(2, 0, 0.45, N)), addPoint(p, 'switch1', at(2.2, 0, 1.2, N))]
    const x = put(p, WARDROBE, at(2.1, 0.42))
    expect(says(p)).toMatchObject([{ key: `bo:${x.id}`, level: 'info', text: expect.stringMatching(/^This stands in front of .+ and .+, which cannot be reached without moving it\.$/), mark: { of: by.map((y) => y.id) } }])
  })

  it('is not said of what is put there for it, or can be reached over', () => {
    const { p, at } = home()
    addPoint(p, 'socket2', at(2, 0, 0.45, N))
    addPoint(p, 'socket-appliance', at(3.6, 0, 0.45, N))
    addPoint(p, 'socket2', at(0, 2, 0.45, 0))
    put(p, TV_UNIT, at(1.8, 0.34))
    put(p, FRIDGE, at(3.6, 0.5))
    put(p, SOFA, at(0.6, 2, 0, -N))
    expect(says(p)).toEqual([])
  })
})

describe('in the way of a door', () => {
  it('says how much is left to get through', () => {
    const { p, o, at } = home()
    const x = put(p, WARDROBE, at(5.4, 1.3, 0, N))
    expect(says(p)).toMatchObject([{ key: `fd:${o.id}:${x.id}`, level: 'warn', title: 'Door between Lounge and Hall', text: 'Wardrobe stands right in front of this doorway, with about 200 mm left to get through.', target: { t: 'asset', id: x.id }, mark: { of: [x.id] } }])
    x.x = 5.1
    expect(texts(p)).toEqual(['Wardrobe stands in this doorway, with about 200 mm left to get through.'])
    // out in the hall, there is room to go round it
    x.x = 6.3
    expect(says(p)).toEqual([])
  })

  it('says how far one opens', () => {
    const { p, at } = home()
    const x = put(p, CHEST, at(4.3, 1.05, 0, -N))
    expect(says(p)).toMatchObject([{ kind: 'fd', level: 'warn', text: expect.stringMatching(/^This door opens about (a third of the|half) way: it meets the chest of three drawers\.$/) }])
    // against the wall that it opens on to, it is as good as open
    Object.assign(x, { x: 4.35, y: 0.27, angle: 0 })
    expect(says(p)).toEqual([])
    // a door that slides needs none of that
    const slides = home({ style: 'sliding' })
    put(slides.p, CHEST, slides.at(4.3, 1.05, 0, -N))
    expect(says(slides.p)).toEqual([])
  })

  it('is not said of a rug, or of a chair that is pushed aside', () => {
    const { p, at } = home()
    put(p, RUG, at(4.6, 1, 0))
    put(p, CHAIR, at(4.35, 1.2, 0))
    expect(says(p)).toEqual([])
  })

  it('is not said of what goes in one: a gate, or a ramp over the step', () => {
    const { p, at } = home({ kind: 'gap' })
    put(p, make('GDN', 'Garden gate', [0.78, 0.12, 1.2], {}, 'Garden'), at(5, 1, 0, N))
    put(p, make('MED', 'Ramp for a wheelchair', [0.78, 1.2, 0.19], {}, 'Health and beauty'), at(4.5, 1, 0, N))
    expect(says(p, 'fd')).toEqual([])
  })

  it('leaves a car alone behind the way in that was made for it', () => {
    const { p, b, l, at } = home()
    addRoom(p, b.id, l.id, rectPoly(v(7, 0), v(10, 6)), 'garage')
    addOpening(p, b.id, l.id, { kind: 'gap', width: 2.4, height: 2.1, sill: 0, x: 8.5, y: 0, angle: 0 })
    put(p, CAR, at(8.5, 2.4, 0))
    expect(says(p)).toEqual([])
  })
})

describe('through a wall', () => {
  it('is one line for a room, of what stands well into the wall', () => {
    const { p, lounge, at } = home()
    const x = put(p, SOFA, at(2.5, 0.2))
    put(p, WARDROBE, at(1, 3.85, 0, W))
    expect(says(p)).toMatchObject([{ key: `tw:${lounge.id}`, level: 'warn', title: 'Lounge', text: 'Sofa and Wardrobe go through a wall of this room.', target: { t: 'asset', id: x.id } }])
    x.y = 0.58
    p.assets.pop()
    expect(says(p)).toEqual([])
  })

  it('is not said of a mark for something that hangs on the wall, or of what a door has been said of', () => {
    const { p, at } = home()
    // the boiler that somebody put on the register: a plain box, in the middle of its wall
    addAssetOfType(p, at(2, 0, 1.4), 'boiler')
    put(p, make('TNK', 'Gas meter box', [0.5, 0.23, 0.6], { stands: 'wall' }, 'Heating and water'), at(3.5, 0), 0.45)
    expect(says(p)).toEqual([])
    const x = put(p, SOFA, at(5, 1.6, 0, 0))
    expect(says(p).map((y) => y.key)).toEqual([expect.stringContaining(`:${x.id}`)])
  })
})

describe('in one another', () => {
  it('goes by how much, and by what they are', () => {
    const { p, lounge, at } = home()
    const [x, y] = [put(p, SOFA, at(1.6, 2)), put(p, WARDROBE, at(3, 2))]
    expect(says(p)).toMatchObject([{ key: `f2:${lounge.id}`, level: 'info', text: 'Sofa and Wardrobe stand in one another by about 150 mm.', mark: { of: [x.id, y.id], n: [150] } }])
    y.x = 3.11
    expect(says(p)).toEqual([])
    // side by side at an angle, only their corners are in the same square of the plan
    Object.assign(x, { x: 1.6, y: 1.6, angle: N / 2 })
    Object.assign(y, { x: 2.6, y: 3, angle: N / 2 })
    expect(says(p)).toEqual([])
  })

  it('leaves alone what is always so: chairs at a table, a car in its garage, what is kept in a shed', () => {
    const { p, b, l, at } = home()
    put(p, TABLE, at(2.5, 2))
    put(p, CHAIR, at(2.2, 1.5))
    put(p, CHAIR, at(2.8, 2.5, 0, W))
    put(p, RUG, at(2.5, 2))
    put(p, KETTLE, at(2.5, 2), 0.75)
    addRoom(p, b.id, l.id, rectPoly(v(0, 4), v(7, 10)), 'outdoor', 'Garden')
    put(p, SHED, at(2, 7))
    put(p, FRIDGE, at(1.6, 7.4))
    put(p, BENCH, at(5, 7))
    // behind the car that pulls it
    put(p, CAR, at(-6, 2))
    put(p, make('VEH', 'Caravan, touring', [2.3, 6.5, 2.57], { solid: true }, 'Vehicles'), at(-6, 7.2))
    expect(says(p)).toEqual([])
  })

  it('says the same thing twice in one place, and one line where there are many', () => {
    const { p, at } = home()
    put(p, CHAIR, at(2, 2))
    put(p, CHAIR, at(2, 2))
    expect(texts(p)).toEqual(['Two things called Dining chair are in the same place. One may have been put in twice.'])
    put(p, SOFA, at(2, 3.2))
    put(p, WARDROBE, at(3, 3.2))
    expect(texts(p)).toEqual(['2 pairs of things here stand in one another: Dining chair with another and Sofa with Wardrobe.'])
  })
})

describe('something to plug it into', () => {
  it('is asked for once there is a socket in the room', () => {
    const { p, lounge, at } = home()
    put(p, TV, at(4, 3.5, 0, W))
    expect(says(p)).toEqual([])
    addPoint(p, 'socket2', at(0, 2, 0.45, 0))
    expect(says(p)).toMatchObject([{ key: `pl:${lounge.id}`, level: 'info', text: 'There is no socket within 3 m of TV. Most leads are no longer than 2 m.' }])
    // two of a name are counted, and not named twice over
    put(p, TV, at(4, 0.6, 0, W))
    expect(texts(p)).toEqual(['There is no socket within 3 m of 2 × TV. Most leads are no longer than 2 m.'])
    p.assets.pop()
    addPoint(p, 'socket2', at(2.4, 4, 0.45, -N))
    expect(says(p)).toEqual([])
  })

  it('is not asked for by what is carried about, or is wired', () => {
    const { p, at } = home()
    addPoint(p, 'socket2', at(0, 2, 0.45, 0))
    put(p, KETTLE, at(4.5, 3.5), 0.9)
    put(p, make('APP', 'Laptop', [0.36, 0.25, 0.02], { stands: 'top', elec: PLUG }, 'Computers and office machines'), at(4.5, 3), 0.75)
    const c = addCircuit(p, addBoard(p, at(7, 3, 1.5, W)).id, 'radial20')
    put(p, FRIDGE, at(4, 3.5, 0, W)).circuitId = c.id
    expect(says(p, 'pl')).toEqual([])
  })
})

describe('where it was not made for', () => {
  it('an appliance in the garden is said, unless there is something over it', () => {
    const { p, b, l, at } = home()
    addRoom(p, b.id, l.id, rectPoly(v(0, 4), v(7, 10)), 'outdoor', 'Garden')
    const x = put(p, FRIDGE, at(2, 7))
    put(p, BENCH, at(5, 7))
    expect(says(p)).toMatchObject([{ key: `ao:${b.id}`, level: 'info', text: 'Fridge-freezer is out in the weather. Things made for indoors have to be kept dry.', target: { t: 'asset', id: x.id } }])
    put(p, SHED, at(2, 7))
    expect(says(p)).toEqual([])
  })

  it('what is for the garden is said in a room that is lived in, and not in the garage', () => {
    const { p, lounge, at } = home()
    put(p, BENCH, at(2, 2))
    put(p, make('TRE', 'Christmas tree', [1.2, 1.2, 1.9], {}, 'Plants and trees'), at(4, 3.2))
    addPoint(p, 'lamp-post', at(3, 1, 0))
    expect(says(p)).toMatchObject([{ key: `oi:${lounge.id}`, level: 'info', text: expect.stringMatching(/^Garden bench and .+ are for out of doors, and are drawn in this room\.$/) }])
    lounge.type = 'garage'
    expect(says(p)).toEqual([])
  })

  it('what is behind the low walls of a room in the roof is through the wall, and not out in the weather', () => {
    const { p, b } = home()
    b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    const attic = addAttic(b)!
    attic.rooms = []
    addRoom(p, b.id, attic.id, rectPoly(v(0.5, 1), v(6.5, 3)), 'bedroom', 'Loft room')
    put(p, BED, { buildingId: b.id, levelId: attic.id, x: 3.5, y: 0.8, h: 0, angle: 0 })
    expect(says(p, 'tw', 'ao').map((x) => x.kind)).toEqual(['tw'])
  })

  it('a bed is said where the roof comes down over it', () => {
    const { p, b } = home()
    b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    const attic = addAttic(b)!
    addRoom(p, b.id, attic.id, rectPoly(v(0, 0), v(7, 4)), 'bedroom', 'Loft room')
    const x = put(p, BED, { buildingId: b.id, levelId: attic.id, x: 3.5, y: 2, h: 0, angle: 0 })
    expect(says(p, 'hd')).toEqual([])
    x.y = 0.8
    x.angle = N
    expect(says(p, 'hd')).toMatchObject([{ key: `hd:${x.id}`, level: 'info', text: expect.stringMatching(/^There is only about [01]\.\d+ m of headroom over this bed\. Somebody would hit their head on the roof\.$/) }])
  })

  it('what hung on a wall that has been taken away is said to have none, once for the room', () => {
    const { p, b, l, lounge, at } = home()
    const PICTURE = make('PIC', 'Picture', [0.8, 0.03, 0.6], { stands: 'wall', h: 1.2 }, 'Decor')
    const wall = addWall(p, b.id, l.id, v(0, 2), v(3.5, 2))!
    const [one, two, far] = [put(p, PICTURE, at(1, 2.08), 1.2), put(p, PICTURE, at(2.2, 1.92, 0, W), 1.2), put(p, PICTURE, at(3, 0.13), 1.2)]
    // one on the back of a bookcase out in the room, and lights on a string from one side of it to the other
    put(p, SHELVES, at(3.9, 3, 0.45, N))
    put(p, PICTURE, at(4.17, 3, 0, -N), 1.2)
    put(p, make('APP', 'String of lights, 3 m', [3, 0.06, 0.3], { stands: 'wall', h: 2, elec: PLUG }, 'Lamps'), at(2.4, 1), 2)
    expect(says(p, 'if')).toEqual([])
    removeWall(p, wall.id)
    expect(says(p, 'if')).toMatchObject([{ key: `if:${lounge.id}`, level: 'info', text: '2 × Picture are meant for a wall, and there is none near them.', target: { t: 'asset', id: one.id } }])
    p.assets = p.assets.filter((x) => x !== two)
    expect(says(p, 'if').map((x) => x.text)).toEqual(['Picture is meant for a wall, and there is none near it.'])
    expect(far.h).toBe(1.2)
  })

  it('what is higher than the room goes up through the ceiling, and that is said once for the room', () => {
    const { p, l, lounge, at } = home()
    const tall = (name: string, ht: number) => make('RCK', name, [1, 0.6, ht], {}, 'Storage')
    put(p, tall('Low rack', l.height + 0.05), at(1.5, 1))
    expect(says(p, 'ct')).toEqual([])
    const x = put(p, tall('Racking', 4), at(3, 1))
    expect(says(p, 'ct')).toMatchObject([{ key: `ct:${lounge.id}`, level: 'info', text: expect.stringMatching(/^Racking goes up to 4\.00 m, and the ceiling here is at 2\.\d+ m\.$/), target: { t: 'asset', id: x.id } }])
    put(p, tall('Racking', 3), at(4.5, 1))
    expect(says(p, 'ct').map((k) => k.text)).toEqual([expect.stringMatching(/^2 × Racking go up to 4\.00 m/)])
    // out of doors there is none
    lounge.open = true
    expect(says(p, 'ct')).toEqual([])
  })

  it('goes by the roof where a room is open to that: a tree in the middle of a conservatory, and not at the side of it', () => {
    const { p, b, l } = home()
    const r = addConservatory(p, { buildingId: b.id, levelId: l.id, at: v(3.5, 4.6) }, { ...USUAL, width: 4, depth: 3.5 }) as Room
    const box = bbox(r.poly)
    const at = { buildingId: b.id, levelId: l.id, x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, h: 0, angle: 0 }
    const x = put(p, make('PLT', 'Olive tree', [0.4, 0.4, l.height + 0.15], {}, 'Garden'), at)
    expect(headAt(b, l, at)).toBeGreaterThan(l.height + 0.3)
    expect(says(p, 'ct')).toEqual([])
    x.x = box.minX + 0.4
    expect(says(p, 'ct')).toMatchObject([{ key: `ct:${x.id}`, text: expect.stringMatching(/ under the roof where it stands\.$/) }])
  })

  it('and what goes through the slope of a roof is said of each', () => {
    const { p, b } = home()
    b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    const attic = addAttic(b)!
    addRoom(p, b.id, attic.id, rectPoly(v(0, 0), v(7, 4)), 'bedroom', 'Loft room')
    const x = put(p, make('SHF', 'Bookcase', [0.8, 0.3, 1.2], {}, 'Storage'), { buildingId: b.id, levelId: attic.id, x: 3.5, y: 2, h: 0, angle: 0 })
    expect(says(p, 'ct')).toEqual([])
    x.y = 0.7
    expect(says(p, 'ct')).toMatchObject([{ key: `ct:${x.id}`, text: expect.stringMatching(/^This goes up to 1\.20 m, and there is only about \d+ mm under the roof where it stands\.$/) }])
  })
})

describe('a garage door', () => {
  /** A garage 3 × 6 m at the end of the house, with a door at the top of the plan. */
  function garage(style: Opening['style']) {
    const h = home()
    const room = addRoom(h.p, h.b.id, h.l.id, rectPoly(v(7, 0), v(10, 6)), 'garage')!
    const door = addOpening(h.p, h.b.id, h.l.id, { kind: 'door', style, width: 2.4, height: 2.1, sill: 0, x: 8.5, y: 0, angle: 0 })!
    return { ...h, room, door }
  }

  it('that swings has to have nothing in front of it, and one that rolls up does not mind', () => {
    const { p, door, at } = garage('upover')
    const x = put(p, CAR, at(8.5, -2.7))
    expect(says(p, 'gw')).toMatchObject([{ key: `gw:${door.id}:${x.id}`, level: 'info', text: 'Car is in the way of this door, which swings out as it opens. Leave about 1 m clear.', target: { t: 'asset', id: x.id } }])
    x.y = -3.4
    expect(says(p, 'gw')).toEqual([])
    const rolls = garage('roller')
    put(rolls.p, CAR, rolls.at(8.5, -2.7))
    expect(says(rolls.p)).toEqual([])
  })

  it('that goes up under the ceiling has to have nothing as high as that inside', () => {
    const { p, door, at } = garage('sectional')
    const x = put(p, SHELVES, at(9.6, 1.2, 0, N))
    put(p, WARDROBE, at(7.5, 1.2, 0, -N))
    const lamp = addPoint(p, 'batten', at(8.5, 1.4, 2.4))
    addPoint(p, 'batten', at(8.5, 4, 2.4))
    expect(says(p)).toMatchObject([
      { key: `gw:${door.id}:${x.id}`, level: 'warn', text: 'Shelving stands where this door goes when it is open: along under the ceiling, about 2.1 m in.' },
      { key: `gt:${door.id}`, level: 'info', text: expect.stringMatching(/ is right over this door when it is open, so the door covers it or knocks it\.$/), mark: { of: [lamp.id] } },
    ])
  })

  it('that goes up in sections has to have a garage as long as its tracks are, and one that rolls up does not mind', () => {
    const { p, room, door } = garage('sectional')
    const long = (y: number) => void (room.poly = rectPoly(v(7, 0), v(10, y)))
    for (const y of [2.8, 4]) {
      long(y)
      expect(says(p, 'gs'), `${y}`).toEqual([])
    }
    long(2)
    const said = [{ key: `gs:${door.id}`, level: 'warn', text: 'There is only about 1.80 m behind this door to the next wall, and its tracks need about 2.45 m. It would not open all the way: a roller door needs next to no room behind it.' }]
    expect(says(p)).toMatchObject(said)
    // whichever way it was drawn
    door.angle = Math.PI
    expect(says(p)).toMatchObject(said)
    for (const style of ['roller', 'upover'] as const) {
      door.style = style
      expect(says(p), style).toEqual([])
    }
  })

  it('cannot shut on what stands under it', () => {
    const { p, door, at } = garage('sectional')
    const x = put(p, CAR, at(8.5, 1.6))
    expect(says(p)).toMatchObject([{ key: `fd:${door.id}:${x.id}`, level: 'warn', text: 'Car stands in this doorway, so the door cannot shut.' }])
  })
})

describe('on the open ground', () => {
  it('goes by the walls of the buildings, wherever they have been turned to', () => {
    const { p, b } = home()
    p.kind = 'site'
    Object.assign(b, { origin: v(20, 10), rotation: 90 })
    const g = ensureGrounds(p)
    const on = (x: number, y: number) => ({ buildingId: g.id, levelId: g.levels[0].id, x, y, h: 0, angle: 0 })
    // the building is turned a quarter round its corner, so that it goes from 16 to 20 across, and from 10 to 17 down
    const x = put(p, CAR, on(20, 13))
    expect(says(p)).toMatchObject([{ key: `tw:${g.levels[0].id}`, level: 'warn', text: 'Car goes through the wall of a building.' }])
    x.x = 22
    expect(says(p)).toEqual([])
    put(p, CAR, on(23.5, 14))
    expect(says(p)).toMatchObject([{ key: `f2:${g.levels[0].id}`, text: 'Car and another stand in one another by about 440 mm.' }])
  })

  it('goes for the doors of them too: a car across one is in the way, and a canopy over it is not', () => {
    const { p, b, l } = home()
    p.kind = 'site'
    Object.assign(b, { origin: v(20, 10), rotation: 90 })
    const front = addOpening(p, b.id, l.id, { ...DOOR, x: 0, y: 2, angle: N })!
    const g = ensureGrounds(p)
    // the door is at 18 across and 10 down, and goes out towards the top of the site
    const on = (y: number) => ({ buildingId: g.id, levelId: g.levels[0].id, x: 18, y, h: 0, angle: N })
    const x = put(p, CAR, on(8.8))
    expect(says(p)).toMatchObject([{ key: `fd:${front.id}:${x.id}`, level: 'warn', text: 'Car stands right in front of this doorway.', target: { t: 'asset', id: x.id } }])
    x.y = 8
    expect(says(p)).toEqual([])
    put(p, make('GDN', 'Canopy over a door', [1.6, 0.9, 2.4], { solid: true }, 'Garden'), { ...on(9.4), angle: 0 })
    expect(says(p)).toEqual([])
  })

  it('goes by the trunk of a tree at a door, and not by the branches over everybody’s heads', () => {
    const { p, b, l } = home()
    p.kind = 'site'
    Object.assign(b, { origin: v(20, 10), rotation: 90 })
    const front = addOpening(p, b.id, l.id, { ...DOOR, x: 0, y: 2, angle: N })!
    const g = ensureGrounds(p)
    // the door is at 18 across and 10 down. Beside the path to it, with the branches over that
    const x = put(p, make('TRE', 'Tree', [4.17, 4.17, 5.4], {}, 'Plants and trees'), { buildingId: g.id, levelId: g.levels[0].id, x: 19, y: 9, h: 0, angle: 0 })
    expect(says(p, 'fd')).toEqual([])
    Object.assign(x, { x: 18.1, y: 9.6 })
    expect(says(p, 'fd')).toMatchObject([{ key: `fd:${front.id}:${x.id}`, level: 'warn', text: 'Tree stands right in front of this doorway, with about 250 mm left to get through.' }])
  })
})

describe('what is looked at', () => {
  it('is nothing on a new job, on what is only drawn, or on one with things that nobody can read yet', () => {
    expect(says(newProject('t'))).toEqual([])
    const { p, b, l, at } = home()
    addStair(p, b.id, l.id, { x: 5.6, y: 3.5 })
    expect(says(p)).toEqual([])
    addAsset(p, at(5, 1, 0), 'Something', 'other', { lib: 'gone' })
    expect(says(p, 'bo', 'f2', 'pl', 'ao', 'oi')).toEqual([])
  })

  it('is the same with the building turned, and nothing is said twice', () => {
    const { p, b, at } = home()
    put(p, WARDROBE, at(5.4, 1.3, 0, N))
    put(p, SOFA, at(2.5, 0.2))
    put(p, SOFA, at(3.5, 0.4))
    const was = says(p)
    expect(was.length).toBeGreaterThan(2)
    expect(new Set(was.map((x) => x.key)).size).toBe(was.length)
    Object.assign(b, { origin: v(12, -7), rotation: 30 })
    expect(says(p)).toEqual(was)
  })

  it('finds nothing amiss in the house that everybody is shown', () => {
    expect(says(buildDemo())).toEqual([])
  })
})
