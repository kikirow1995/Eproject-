import { freeze, produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { rectPoly, toSite, v } from '../../geom/geom'
import { addAttic } from '../../model/attic'
import { copyBuilding, copyFloor } from '../../model/copying'
import { buildDemo } from '../../model/demo'
import { addAsset, addBoard, addBuilding, addCircuit, addLevel, addOpening, addPoint, addRoom, addWall, connect, newProject } from '../../model/ops'
import { ensureGrounds } from '../../model/site'
import type { Board, Cable, Circuit, Leg, NodeRef, Opening, Point, Project, RoomType, Vec2 } from '../../model/types'
import { cableLooks } from './cables'
import { LOOK, type LookKind } from './table'

const N = Math.PI / 2
const DOOR = { kind: 'door', width: 0.8, height: 2, sill: 0 } as const
const WINDOW = { kind: 'window', width: 1.2, height: 1.2, sill: 0.9 } as const

/** Two rooms side by side, each 4 × 6 m, on a solid floor: a hall and a kitchen. The board is on the left-hand wall of the first, and the wall between the two is 4 m along. */
function home(premises: Project['premises'] = 'domestic', types: [RoomType, string][] = [['hall', 'Hall'], ['kitchen', 'Kitchen']]) {
  const p = newProject('t')
  p.premises = premises
  const b = p.buildings[0]
  const l = b.levels[0]
  types.forEach(([type, name], i) => addRoom(p, b.id, l.id, rectPoly(v(4 * i, 0), v(4 * i + 4, 6)), type, name))
  const at = (x: number, y: number, h = 0.45, levelId = l.id) => ({ buildingId: b.id, levelId, x, y, h, angle: 0 })
  const cu = addBoard(p, at(0, 1, 1.6))
  const put = (o: Partial<Opening>) => addOpening(p, b.id, l.id, { ...DOOR, x: 4, y: 3, angle: N, ...o })!
  /** What a circuit starts as has a 30 mA RCD in its own breaker. */
  const on = (template: string, more: Partial<Circuit> = {}) => addCircuit(p, cu.id, template, more)
  const bare = (template: string, more: Partial<Circuit> = {}) => on(template, { rcd: false, ocpd: { type: 'MCB', curve: 'B', rating: 16, ka: 6 }, ...more })
  /** Something on a circuit, and not wired to it yet. */
  const item = (kind: string, x: number, y: number, h = 0.45, c?: Circuit, more: Partial<Point> = {}) => addPoint(p, kind, at(x, y, h), undefined, undefined, { ...(c && { circuitId: c.id }), ...more })
  const run = (c: Circuit, a: Point | Board, z: Point | Board, more: Partial<Cable> = {}) => Object.assign(connect(p, c.id, end(a), end(z))!, more)
  return { p, b, l, at, cu, put, on, bare, item, run, in: { over: { in: 'ceiling', levelId: l.id } as Leg, wall: (h: number): Leg => ({ in: 'wall', levelId: l.id, h }), face: (h: number): Leg => ({ in: 'direct', levelId: l.id, h }) } }
}
const end = (x: Point | Board): NodeRef => ({ t: 'ways' in x ? 'b' : 'p', id: x.id })
/** One drawn by hand: its corners, and where each of its stretches is run. */
const byHand = (via: Vec2[], ...legs: Leg[]): Partial<Cable> => ({ manual: true, via, legs })

/** As the app has a job once it is saved. */
const saved = (p: Project) => freeze(structuredClone(p), true)
/** What is said of it, but for what most homes of one storey have with a cable over the ceiling or in an outside wall, which is asked for by name. */
const says = (p: Project, ...kinds: LookKind[]) => cableLooks(saved(p)).filter((x) => (kinds.length ? kinds.includes(x.kind) : x.kind !== 'ki' && x.kind !== 'kl'))
const texts = (p: Project, ...kinds: LookKind[]) => says(p, ...kinds).map((x) => x.text)
const kindsOf = (p: Project) => says(p).map((x) => x.kind)
/** The job as it is once the button on a line has been pressed. */
const pressed = (p: Project, kind: LookKind) => {
  const d = structuredClone(p)
  says(p, kind)[0].fix!.do(d)
  return d
}

describe('a cable across a door or a window', () => {
  /** Two sockets on the wall between the hall and the kitchen, one on each side of what is in the middle of it, and a cable drawn along that wall at a height. */
  const along = (h: number, o: Partial<Opening> = {}) => {
    const s = home()
    const c = s.on('radial20')
    const k = s.run(c, s.item('socket2', 4, 1, 0.45, c), s.item('socket2', 4, 5, 0.45, c), byHand([], s.in.wall(h)))
    return { ...s, c, k, o: s.put(o) }
  }

  it('is said, with what it is across, how high up, where to go to and the usual way for it', () => {
    const { p, b, l, k, o, c } = along(1.2)
    expect(says(p, 'kx')).toMatchObject([
      {
        key: `kx:${k.id}:${o.id}`,
        level: 'warn',
        title: 'Cable: Double socket to Double socket',
        where: 'Sockets · Hall to Kitchen · Ground floor',
        text: 'This cable runs across the doorway between Hall and Kitchen, 1.20 m up. Take it over the top or under the floor.',
        target: { t: 'cable', id: k.id, at: { buildingId: b.id, levelId: l.id, x: 4, y: 3, h: 1.2 } },
        circuitId: c.id,
        cableIds: [k.id],
        fix: { label: 'Run it the usual way' },
      },
    ])
  })

  it('goes by how high that is, and is quiet over the top of it, under a window, and in the floor', () => {
    expect(texts(along(1.2, { kind: 'gap', height: 2.1 }).p, 'kx')).toEqual(['This cable runs across the archway between Hall and Kitchen, 1.20 m up. Take it over the top or under the floor.'])
    expect(texts(along(1.2, WINDOW).p, 'kx')).toEqual(['This cable runs across the window between Hall and Kitchen, 1.20 m up. Take it round, over the top or under the floor.'])
    for (const { p } of [along(2.1), along(0.45, WINDOW), along(0), along(1.2, { y: 0.4 })]) expect(says(p, 'kx')).toEqual([])
  })

  it('says of one that goes up through it to take it up beside it, and says it once', () => {
    const s = home()
    s.put({ x: 2, y: 0, angle: 0 })
    const c = s.on('radial20')
    s.run(c, s.cu, s.item('socket2', 3, 0, 0.45, c), byHand([v(2, 1), v(2, 0)], s.in.over, s.in.over, s.in.wall(0.45)))
    expect(texts(s.p, 'kx')).toEqual(['This cable goes up or down across a doorway of Hall. Take it up beside it.'])
    // that there is nothing on the wall to show it would be the same thing over again
    expect(says(s.p, 'kz')).toEqual([])
  })

  it('leaves it to what is in the doorway or the window itself, where the cable goes to that', () => {
    const s = home()
    s.put({ ...WINDOW, x: 2, y: 0, angle: 0 })
    const c = s.on('radial20')
    s.run(c, s.cu, s.item('extractor', 2, 0, 1.6, c), byHand([v(2, 1)], s.in.over, s.in.over))
    expect(kindsOf(s.p)).toEqual([])
  })

  it('is not said of one that the app has run, and one press runs one that way', () => {
    const { p, k } = along(1.2)
    const d = pressed(p, 'kx')
    expect(d.cables[0]).toMatchObject({ id: k.id, manual: false, via: [] })
    expect(kindsOf(d)).toEqual([])
  })

  it('is said of each that it goes across, by a key of its own', () => {
    const s = home()
    const c = s.on('radial20')
    for (const x of [2, 6]) s.put({ ...WINDOW, x, y: 0, angle: 0 })
    s.run(c, s.item('socket2', 1, 0, 0.45, c), s.item('socket2', 7, 0, 0.45, c), byHand([], s.in.wall(1.2)))
    const both = says(s.p, 'kx')
    expect([both.length, new Set(both.map((x) => x.key)).size]).toEqual([2, 2])
  })

  it('has no button where the usual way would have the same the matter with it, or something else', () => {
    const s = home()
    const store = addBuilding(s.p, 'Store')
    addRoom(s.p, store.id, store.levels[0].id, rectPoly(v(0, 0), v(3, 6)), 'store', 'Store')
    const g = ensureGrounds(s.p)
    const c = s.on('garden')
    const far = store.origin.x + 6
    const lamp = addPoint(s.p, 'spike-light', { buildingId: g.id, levelId: g.levels[0].id, x: far, y: 3, h: 0.2, angle: 0 }, undefined, undefined, { circuitId: c.id })
    s.put({ ...WINDOW, x: 2, y: 0, angle: 0 })
    // along the wall at the height of the board, and across the window with it, out of the house, and round the store
    const k = s.run(c, s.cu, lamp, byHand([v(0, 0), v(4, 0), v(4, -2), v(far, -2)], s.in.wall(1.6), s.in.wall(1.6)))
    k.outside = 'buried'
    expect(says(s.p).map((x) => [x.kind, !!x.fix])).toEqual([['kx', false]])
    // with no store in the way the app would run it as well
    s.p.buildings = s.p.buildings.filter((b) => b !== store)
    expect(says(s.p).map((x) => [x.kind, !!x.fix])).toEqual([['kx', true]])
    // and would still have to be told how it is run outside
    delete k.outside
    expect(says(s.p).map((x) => [x.kind, !!x.fix])).toEqual([['r:ask-outside', false], ['kx', true]])
  })
})

describe('a cable up or down a wall', () => {
  /** Down the far wall of the hall at so many metres along, and along it from there at the height of the socket that it goes to. */
  const down = (x: number, more: Partial<Circuit> = {}, y = 6) => {
    const s = home()
    const c = s.on('radial20', more)
    const k = s.run(c, s.cu, s.item('socket2', 3.4, 6, 0.45, c), byHand([v(x, 1), v(x, y), v(x, 6)], s.in.over, s.in.over, s.in.wall(0.45), s.in.wall(0.45)))
    return { ...s, c, k }
  }

  it('where nothing shows that it is there is said, with the place', () => {
    const { p, k } = down(2)
    expect(says(p)).toMatchObject([{ key: `kz:${k.id}`, kind: 'kz', level: 'warn', reg: '522.6.202', where: 'Sockets · Hall · Ground floor', text: expect.stringMatching(/^Nothing on the wall shows/), target: { at: { x: 2, y: 6 } } }])
    // a place is not a figure to be checked against: moved a little, it is still the same cable that has been looked at
    expect(says(p)[0].mark).toBeUndefined()
    expect(kindsOf(pressed(p, 'kz'))).toEqual([])
  })

  it('is as it should be in a corner, over a switch, behind a socket of the room next door, and in armour', () => {
    expect(kindsOf(down(0.12).p)).toEqual([])
    const over = down(2)
    over.item('switch1', 2, 6, 1.2)
    expect(kindsOf(over.p)).toEqual([])
    expect(kindsOf(down(2, { cable: 'swa90', csa: 2.5, cpc: 2.5 }).p)).toEqual([])
    // on the wall between two rooms what is on the far side of it shows it as well
    const s = home()
    const c = s.on('radial20')
    s.run(c, s.cu, s.item('socket2', 4, 5, 0.45, c), byHand([v(4, 1), v(4, 2)], s.in.over, s.in.over, s.in.wall(0.45)))
    expect(kindsOf(s.p)).toEqual(['kz'])
    s.item('socket2', 4.06, 2, 1.1)
    expect(kindsOf(s.p)).toEqual([])
  })

  it('is on show on the wall of a garage or a store, which is not plastered', () => {
    const { p, b } = down(2)
    const hall = b.levels[0].rooms.find((r) => r.name === 'Hall')!
    for (const [type, said] of [['garage', 0], ['store', 0], ['bedroom', 1]] as const) {
      hall.type = type
      expect(says(p, 'kz'), type).toHaveLength(said)
    }
  })

  it('is on show on the outer face of the house', () => {
    const s = home()
    const c = s.on('radial20')
    s.run(c, s.cu, s.item('outside-light', 3, 6.15, 2, c), byHand([v(2, 6.15)], s.in.over, s.in.wall(2)))
    expect(says(s.p, 'kz')).toEqual([])
  })
})

describe('a cable up into a room in the roof', () => {
  it('comes up behind the low wall at the eaves, and is not said to be in it', () => {
    const s = home('domestic', [['bedroom', 'Bedroom']])
    s.b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const attic = addAttic(s.b)!
    attic.rooms = []
    addRoom(s.p, s.b.id, attic.id, rectPoly(v(0.8, 0.8), v(3.2, 5.2)), 'bedroom', 'Loft room')
    const c = s.on('lights')
    const lamp = addPoint(s.p, 'light', s.at(2, 3, 1.9, attic.id), undefined, undefined, { circuitId: c.id })
    s.run(c, s.item('light', 2, 3, 2.4, c), lamp)
    expect(says(s.p, 'kz')).toEqual([])
    // up the middle of the gable by hand, where the wall is as high as in any other room, it is
    s.p.cables[0] = { ...s.p.cables[0], ...byHand([v(2, 0.8), v(2, 0.8)], { in: 'floor', levelId: attic.id }, { in: 'wall', levelId: attic.id, h: 1.9 }, { in: 'ceiling', levelId: attic.id }) }
    expect(says(s.p, 'kz')).toMatchObject([{ where: 'Lighting · Loft room · Attic', fix: { label: 'Run it the usual way' } }])
  })
})

describe('a cable with nothing to fix it to', () => {
  const two = (premises: Project['premises'] = 'domestic') => {
    const s = home(premises)
    const up = addLevel(s.p, s.b.id, 'First floor')!
    addRoom(s.p, s.b.id, up.id, rectPoly(v(0, 0), v(8, 6)), 'bedroom', 'Bedroom')
    const c = s.on('lights')
    const lamp = addPoint(s.p, 'light', s.at(6, 3, 2.4, up.id), undefined, undefined, { circuitId: c.id })
    const k = s.run(c, s.cu, lamp, byHand([v(2, 3)], s.in.over, { in: 'ceiling', levelId: up.id }))
    return { ...s, up, c, k, lamp }
  }

  it('in the middle of a room upstairs is said, by how much of it there is', () => {
    const { p, k } = two()
    expect(says(p)).toMatchObject([{ key: `ko:${k.id}`, kind: 'ko', level: 'warn', measured: true, reg: '522.8.4', where: 'Lighting · Bedroom · First floor', text: '2.40 m of this cable stands in the middle of the room, with nothing to fix it to. Take it to a wall.', fix: { label: 'Run it the usual way' } }])
    expect(kindsOf(pressed(p, 'ko'))).toEqual([])
  })

  it('has the column that it goes up, where there is one', () => {
    const { p, at, up } = two()
    addAsset(p, at(2.1, 3, 0, up.id), 'Column', 'other', { w: 0.3, d: 0.3, ht: 2.4 })
    expect(kindsOf(p)).toEqual([])
  })

  it('strung across the room is said, and along a wall or the ceiling it is not', () => {
    const across = (h: number, premises?: Project['premises'], via = [v(1, 3), v(3, 3)]) => {
      const s = home(premises)
      s.l.height = 3
      const c = s.on('radial20')
      s.run(c, s.cu, s.item('socket2', 4, 5, 0.45, c), byHand(via, s.in.over, s.in.face(h), s.in.over))
      return texts(s.p, 'ko')
    }
    // a metre at a time, with what comes down to it and goes up from it
    expect(across(1.5)).toEqual([expect.stringMatching(/^\d\.\d\d m of this cable is strung across the open room, with nothing to fix it to\. Take it along a wall, over the ceiling or under the floor\.$/)])
    expect(across(1.5, 'domestic', [v(0.1, 0.1), v(3.8, 0.1)])).toEqual([])
    expect(across(2.9)).toEqual([])
    // on a tray over everybody's heads
    expect(across(2.6)).toHaveLength(1)
    expect(across(2.6, 'commercial')).toEqual([])
  })

  it('is its own drop, to what hangs in the room or stands out on the floor of it', () => {
    const s = home()
    const c = s.on('radial20')
    s.run(c, s.cu, s.item('socket-floor', 2, 4, 0, c))
    s.run(c, s.cu, s.item('light', 2, 2, 1.6, c))
    s.run(c, s.cu, s.item('socket2', 6, 3, 0.9, c), byHand([v(6, 1)], s.in.over, s.in.over))
    expect(says(s.p, 'ko', 'kz')).toEqual([])
  })
})

describe('a cable that goes past something', () => {
  it('up the glass of a conservatory is said, and on the low wall under it is not', () => {
    const glazed = (dwarf: number | undefined, more: Partial<Cable>) => {
      const s = home()
      addRoom(s.p, s.b.id, s.l.id, rectPoly(v(2, 6), v(6, 9)), 'conservatory', 'Conservatory')!.make = { glass: true, ...(dwarf !== undefined && { dwarf }) }
      const c = s.on('radial20')
      s.run(c, s.cu, s.item('socket2', 5, 9, 0.45, c), more)
      return s.p
    }
    const down = byHand([v(4, 6.2), v(4, 9)], { in: 'ceiling' }, { in: 'ceiling' }, { in: 'wall', h: 0.45 })
    expect(says(glazed(0.6, down), 'kg')).toMatchObject([{ level: 'warn', where: 'Sockets · Conservatory · Ground floor', text: 'This cable runs up the glass of Conservatory. Take it up the frame, or bring it in at the low wall.', fix: {} }])
    // the app brings it in by the wall of the house and along under the glass
    expect(kindsOf(glazed(0.6, {}))).toEqual([])
  })

  it('through a fireplace is said, once for each', () => {
    const s = home()
    const c = s.on('radial20')
    const k = s.run(c, s.item('socket2', 1, 6, 0.45, c), s.item('socket2', 3, 6, 0.45, c), byHand([], s.in.wall(0.45)))
    const fire = addAsset(s.p, s.at(2, 5.8, 0), 'Fireplace', 'other', { lib: 'a-fireplace', tag: 'B01-FIR-001', w: 1.2, d: 0.4, ht: 1.1 })
    expect(says(s.p)).toMatchObject([{ key: `kc:${k.id}:${fire.id}`, level: 'warn', reg: '528.3.1', text: 'This cable goes through the fireplace or right behind it, where it gets hot. Take it round.', fix: {} }])
    // up in the chimney breast over it, as to a television, it is clear of it
    k.legs = [s.in.wall(1.4)]
    expect(says(s.p, 'kc')).toEqual([])
  })

  it('on the face of the wall over a hob is said, and under the plaster, or to the hob, is not', () => {
    const s = home()
    const c = s.on('radial20')
    const hob = s.item('hob', 6, 0.3, 0.9, s.on('cooker'))
    const k = s.run(c, s.item('socket2', 5, 0, 1.1, c), s.item('socket2', 7, 0, 1.1, c), byHand([], s.in.face(1.5)))
    expect(says(s.p, 'kh')).toEqual([])
    hob.y = 0.25
    expect(says(s.p, 'kh')).toMatchObject([{ key: `kh:${k.id}:${hob.id}`, level: 'warn', reg: '522.2.1', text: 'This cable is on the face of the wall 600 mm over the hob / oven, in the heat of it. Take it round.' }])
    k.legs = [s.in.wall(1.5)]
    expect(says(s.p, 'kh')).toEqual([])
  })

  it('in the ground under a building that it has nothing to do with is said, and to one that it feeds is not', () => {
    const s = home()
    s.b.name = 'House'
    const store = addBuilding(s.p, 'Store')
    addRoom(s.p, store.id, store.levels[0].id, rectPoly(v(0, 0), v(3, 6)), 'store', 'Store')
    const g = ensureGrounds(s.p)
    const c = s.on('garden')
    const lamp = addPoint(s.p, 'spike-light', { buildingId: g.id, levelId: g.levels[0].id, x: store.origin.x + 6, y: 3, h: 0.2, angle: 0 }, undefined, undefined, { circuitId: c.id })
    const k = s.run(c, s.cu, lamp, { outside: 'buried', outsideAt: 0.6 })
    expect(says(s.p)).toMatchObject([{ key: `ub:${k.id}:${store.id}`, level: 'warn', where: 'Garden lighting · Store', text: 'This cable goes under Store. Take it round: in the ground under a building it can never be dug up.', target: { at: { buildingId: g.id, levelId: g.levels[0].id, h: 0 } } }])
    // it is where the cable is drawn, under the edge of the store that it comes to first
    expect(Math.abs(toSite(g, (says(s.p)[0].target as { at: Vec2 }).at).x - store.origin.x)).toBeLessThan(0.5)
    k.outside = 'catenary'
    expect(says(s.p, 'ub')).toEqual([])
    // nobody has said yet that it is in the ground
    delete k.outside
    expect(kindsOf(s.p)).toEqual(['r:ask-outside'])
    const sub = addBoard(s.p, { buildingId: store.id, levelId: store.levels[0].id, x: 3, y: 3, h: 1.5, angle: 0 })
    s.p.cables = []
    s.run(c, s.cu, sub, { outside: 'buried', outsideAt: 0.6 })
    expect(says(s.p, 'ub')).toEqual([])
  })
})

describe('what was on the plan before: how a cable is run', () => {
  it('has the keys that it had there, so that what was put away stays so', () => {
    const s = home()
    addRoom(s.p, s.b.id, s.l.id, rectPoly(v(8, 0), v(16, 6)), 'outdoor', 'Garden')
    const c = s.on('radial20')
    const socket = s.item('socket2', 4, 5, 0.45, c)
    const k = s.run(c, s.cu, socket, { route: 'floor' })
    expect(says(s.p)).toMatchObject([{ key: `r:${k.id}:solid`, kind: 'r:solid', level: 'fail', title: 'Cable: Consumer unit to Double socket', where: 'Sockets', text: expect.stringMatching(/solid floor/) }])
    // with no name to its board or its circuit it goes by what the one is and by the number of the other
    const bare = structuredClone(s.p)
    bare.boards[0].name = ''
    bare.circuits[0].name = ' '
    expect(says(bare)).toMatchObject([{ title: 'Cable: Consumer unit to Double socket', where: 'Circuit 1' }])
    Object.assign(k, { route: 'auto' }, byHand([], s.in.wall(0.8)))
    s.p.cables = [Object.assign(k, { a: end(s.item('socket2', 4, 1, 0.45, c)) })]
    expect(says(s.p).map((x) => x.key)).toEqual([`r:${k.id}:height`])
    // out over the floor and called "in the wall" it is another thing, with a key of its own
    Object.assign(k, byHand([v(2, 1), v(2, 5)], s.in.wall(0.45), s.in.wall(0.45), s.in.wall(0.45)))
    expect(says(s.p).map((x) => x.key)).toEqual([`r:${k.id}:zone`])
  })

  it('asks how one out of doors is run, which is only not finished', () => {
    const s = home()
    addRoom(s.p, s.b.id, s.l.id, rectPoly(v(8, 0), v(16, 6)), 'outdoor', 'Garden')
    const c = s.on('garden')
    const k = s.run(c, s.cu, s.item('spike-light', 13, 3, 0.2, c))
    expect(says(s.p)).toMatchObject([{ key: `r:${k.id}:ask-outside`, level: 'info' }])
    expect(LOOK['r:ask-outside'].group).toBe('unfinished')
    Object.assign(k, { outside: 'buried', outsideAt: 0.3 })
    expect(says(s.p)).toMatchObject([{ key: `r:${k.id}:shallow`, level: 'warn', reg: '522.8.10' }])
    // nobody has said that one in twin and earth is buried: it is asked, and not told off for it
    Object.assign(c, { cable: 'te', csa: 2.5, cpc: 1.5 })
    k.outside = undefined
    expect(says(s.p).map((x) => x.key)).toEqual([`r:${k.id}:ask-outside`])
    Object.assign(k, { outside: 'buried', outsideAt: 0.6 })
    expect(says(s.p)).toMatchObject([{ key: `r:${k.id}:armour`, level: 'fail', reg: '522.8.10' }])
  })
})

describe('cables in walls with no 30 mA RCD', () => {
  /** A cooker on a circuit of its own, wired from the board by way of the ceiling. */
  const cooker = (s: ReturnType<typeof home>, more: Partial<Circuit> = {}) => {
    const c = s.bare('cooker', more)
    s.run(c, s.cu, s.item('cooker-switch', 6, 6, 1.1, c))
    return c
  }

  it('are said of a home once for a board, however many of its circuits it is true of', () => {
    const s = home()
    const c = cooker(s)
    expect(says(s.p)).toMatchObject([
      { key: `cr:${s.cu.id}`, level: 'warn', reg: '522.6.202', title: '1. Cooker', where: 'Consumer unit', target: { t: 'circuit', id: c.id }, text: 'Its cables go in the walls with no 30 mA RCD. They need one unless they are over 50 mm deep, armoured, or in earthed metal conduit.', mark: { of: [c.id] } },
    ])
    const d = s.bare('immersion')
    s.run(d, s.cu, s.item('immersion', 7.9, 6, 1.2, d))
    expect(says(s.p)).toMatchObject([{ key: `cr:${s.cu.id}`, title: 'Consumer unit', where: 'Hall · Ground floor', target: { t: 'board', id: s.cu.id }, text: expect.stringMatching(/^2 circuits here go in the walls with no 30 mA RCD: Cooker and Immersion heater\. /), mark: { of: [c.id, d.id] } }])
  })

  it('are only good to know in a workplace, where they may be in trunking', () => {
    const s = home('commercial', [['office', 'Office'], ['office', 'Meeting room']])
    cooker(s)
    expect(says(s.p)).toMatchObject([{ kind: 'cr', level: 'info', text: 'Its cables have no 30 mA RCD. Where the cable is less than 50 mm deep in a wall it needs one, or armour, or earthed metal conduit.' }])
  })

  it('are left alone where they have one, are armoured, or are on the face of a bare wall', () => {
    const with30 = home()
    cooker(with30, { rcd: true, ocpd: { type: 'RCBO', curve: 'B', rating: 32, ka: 6 } })
    expect(kindsOf(with30.p)).toEqual([])
    const tough = home()
    cooker(tough, { cable: 'swa90', csa: 6, cpc: 6 })
    expect(kindsOf(tough.p)).toEqual([])
    const garage = home('domestic', [['garage', 'Garage'], ['garage', 'Workshop']])
    cooker(garage)
    expect(says(garage.p, 'cr')).toEqual([])
  })

  it('are not spoken of where the circuit has been told already: for its sockets, its lights, its charge point or its bathroom', () => {
    for (const [template, kind, types] of [
      ['radial20', 'socket2', undefined],
      ['lights', 'light', undefined],
      ['cooker', 'cooker-switch', [['hall', 'Hall'], ['bathroom', 'Bathroom']]],
    ] as [string, string, [RoomType, string][] | undefined][]) {
      const s = home('domestic', types)
      const c = s.bare(template)
      s.run(c, s.cu, s.item(kind, 6, 6, 1.1, c))
      expect([template, says(s.p, 'cr', 'kb')]).toEqual([template, []])
    }
  })

  it('by a bath are said of the bathroom, though nothing on the circuit is in it', () => {
    const s = home('domestic', [['hall', 'Hall'], ['bathroom', 'Bathroom'], ['bedroom', 'Bedroom']])
    const c = s.bare('cooker')
    const k = s.run(c, s.cu, s.item('cooker-switch', 8.05, 5, 1.1, c, { angle: 0 }))
    const room = s.l.rooms[1]
    expect(says(s.p)).toMatchObject([{ key: `kb:${c.id}:${room.id}`, level: 'warn', reg: '701.411.3.3', title: '1. Cooker', text: 'A cable of this circuit runs in a wall of Bathroom, and has no 30 mA RCD. Near a bath or a shower it needs one, even when it only passes through.', cableIds: [k.id] }])
    // where the bath is drawn it goes by that
    const bath = addAsset(s.p, s.at(4.9, 5.6, 0), 'Bath', 'other', { lib: 'a-bath', tag: 'B01-BTH-001', plain: true, w: 1.7, d: 0.7, ht: 0.55 })
    expect(kindsOf(s.p)).toEqual(['cr'])
    bath.x = 7.1
    expect(kindsOf(s.p)).toEqual(['kb'])
  })
})

describe('the cable of a fire alarm', () => {
  it('has to stand a fire in a workplace, and has no RCD there on purpose', () => {
    const s = home('commercial', [['office', 'Office'], ['office', 'Meeting room']])
    const c = s.bare('smoke')
    const k = s.run(c, s.cu, s.item('smoke', 6, 3, 2.4, c))
    expect(says(s.p)).toMatchObject([{ key: `cf:${c.id}`, level: 'warn', reg: 'BS 5839-1', title: '1. Smoke & heat alarms', cableIds: [k.id], mark: { of: [k.id] } }])
    c.cable = 'fp'
    expect(kindsOf(s.p)).toEqual([])
    c.cable = 'te'
    // the smoke alarms of a house are another thing, and so are those of one on a site
    s.l.rooms[1].type = 'bedroom'
    expect(says(s.p, 'cf')).toEqual([])
  })
})

describe('what a cable would carry with insulation round it', () => {
  /** Two sockets on the far wall, one in each room, and both of them wired from the board. */
  const walled = (s: ReturnType<typeof home>, template: string, more: Partial<Circuit> = {}) => {
    const c = s.on(template, more)
    for (const x of [6, 2]) s.run(c, s.cu, s.item('socket2', x, 6, 0.45, c))
    return c
  }

  it('is said of what is in the outside walls, where that would be less than its breaker lets by', () => {
    const s = home()
    const c = walled(s, 'radial32')
    const said = (m: number, amps: string) => `About ${m} m of its cable is in outside walls. With insulation round it (method A) it carries ${amps}. See what is in them.`
    expect(says(s.p, 'ki')).toMatchObject([{ key: `ki:${s.b.id}`, level: 'warn', measured: true, title: '1. Sockets', where: 'Consumer unit', target: { t: 'circuit', id: c.id }, reg: '523.9', text: said(6, '26 A, less than its 32 A breaker'), mark: { of: [c.id] } }])
    Object.assign(c, { csa: 6, cpc: 2.5, ocpd: { type: 'BS3036', curve: 'B', rating: 30, ka: 1 } })
    expect(texts(s.p, 'ki')).toEqual([said(6, '23.2 A, less than its 30 A fuse')])
    // what is by it in the wall takes from it as well
    Object.assign(c, { kind: 'ring', csa: 2.5, cpc: 1.5, grouped: 2, ocpd: { type: 'MCB', curve: 'B', rating: 32, ka: 6 } })
    expect(texts(s.p, 'ki')).toEqual([said(6, '16 A, less than the 20 A a ring needs')])
  })

  it('is one line for a building, and names the circuits', () => {
    const s = home()
    const [c, d] = [walled(s, 'radial32', { name: 'Kitchen sockets' }), walled(s, 'radial32', { name: 'Hall sockets' })]
    expect(says(s.p, 'ki')).toMatchObject([
      { key: `ki:${s.b.id}`, title: s.b.name, where: '', target: { t: 'building', id: s.b.id }, text: 'About 11 m of the cable of Kitchen sockets and Hall sockets is in outside walls. With insulation round it (method A) it carries too little. See what is in them.', mark: { of: [c.id, d.id] } },
    ])
  })

  it('is nothing to look at where it carries enough either way, is worked out for it already, or is too small as it is', () => {
    for (const [kind, template, more] of [
      ['ki', 'radial20', {}],
      ['ki', 'ring', {}],
      ['ki', 'radial32', { method: 'A' }],
      ['ki', 'radial32', { insulationMm: 100 }],
      ['ki', 'radial32', { csa: 2.5 }],
      ['ki', 'ev', {}],
      ['kl', 'lights', { method: 'C' }],
      ['kl', 'immersion', {}],
      ['kl', 'ring', { method: '100' }],
    ] as [LookKind, string, Partial<Circuit>][]) {
      const s = home()
      walled(s, template, more)
      expect([template, more, says(s.p, kind)]).toEqual([template, more, []])
    }
    // one with a size of its own is not the circuit's cable, and one that comes back to the board is a ring
    const own = home()
    walled(own, 'radial32')
    for (const k of own.p.cables) k.spec = { csa: 6, cpc: 2.5 }
    expect(says(own.p, 'ki')).toEqual([])
    const round = home()
    walled(round, 'radial32')
    const [a, z] = round.p.points
    round.run(round.p.circuits[0], a, z)
    expect(says(round.p, 'ki')).toEqual([])
  })

  it('is said of what is over the top ceiling of a home, and with a floor over that it is not', () => {
    const s = home()
    const c = s.on('ring')
    s.run(c, s.cu, s.item('light', 6, 3, 2.4, c))
    expect(says(s.p, 'kl')).toMatchObject([
      { key: `kl:${s.b.id}`, level: 'info', measured: true, reg: '523.9', title: '1. Sockets', text: 'About 8 m of its cable is over the top ceiling. Under more than 100 mm of insulation (method 101) it carries 17 A, less than the 20 A a ring needs. Lay it on top of that.' },
    ])
    const up = addLevel(s.p, s.b.id)!
    addRoom(s.p, s.b.id, up.id, rectPoly(v(0, 0), v(8, 6)), 'bedroom')
    expect(says(s.p, 'kl')).toEqual([])
    const unit = home('commercial', [['office', 'Office'], ['office', 'Meeting room']])
    const d = unit.on('ring')
    unit.run(d, unit.cu, unit.item('light', 6, 3, 2.4, d))
    expect(says(unit.p, 'kl')).toEqual([])
  })

  it('is not said of a conservatory, which has glass over it and nothing to lay on a cable', () => {
    const s = home('domestic', [['kitchen', 'Kitchen'], ['conservatory', 'Conservatory']])
    const c = s.on('ring')
    // 4 m over the kitchen, and 4 m under the glass
    s.run(c, s.cu, s.item('light', 8, 1, 2.4, c))
    expect(texts(s.p, 'kl')).toEqual([expect.stringMatching(/^About 4 m of its cable is over the top ceiling\. /)])
    s.l.rooms[1].type = 'dining'
    expect(texts(s.p, 'kl')).toEqual([expect.stringMatching(/^About 8 m of its cable is over the top ceiling\. /)])
  })

  it('is only as much as comes out from under the floor above, to the very place, however the house lies on its plot', () => {
    // the outside wall of the bedroom is over it as well, and what is close to that is taken for under it: 0.4 m past the line of the room
    for (const [wide, much] of [[1.05, 7], [1.1, 7], [1.15, 6], [2.1, 6], [2.15, 5], [4.5, 3]]) {
      const s = home()
      const c = s.on('ring')
      s.run(c, s.cu, s.item('light', 8, 1, 2.4, c))
      addRoom(s.p, s.b.id, addLevel(s.p, s.b.id)!.id, rectPoly(v(0, 0), v(wide, 6)), 'bedroom')
      for (const turn of [0, 30, 45, 90, 137, 211.7, 300]) {
        s.b.rotation = turn
        expect(texts(s.p, 'kl'), `${wide} m of it under a bedroom, turned by ${turn}`).toEqual([expect.stringMatching(`^About ${much} m of its cable is over the top ceiling\\. `)])
      }
    }
  })

  it('is as much however the house lies on its plot, where it runs along the top of the outside walls', () => {
    const s = home()
    const c = s.on('ring')
    s.run(c, s.cu, s.item('light', 6.7, 5.5, 2.4, c), byHand([v(0, 1), v(0, 6), v(8, 6), v(8, 5.5)], s.in.over, s.in.over, s.in.over, s.in.over, s.in.over))
    const was = texts(s.p, 'kl')
    expect(was).toEqual([expect.stringMatching(/^About 15 m of its cable is over the top ceiling\. /)])
    // somebody has drawn it up there, and it is not only where the app lays it by itself
    expect(says(s.p, 'kl')).toMatchObject([{ level: 'warn' }])
    for (const turn of [30, 45, 90, 137, 217, 300]) {
      s.b.rotation = turn
      expect(texts(s.p, 'kl'), `${turn}`).toEqual(was)
    }
  })
})

describe('from the garage into the house', () => {
  it('is one line for all of them, and names no cable that stays on one side', () => {
    const s = home('domestic', [['kitchen', 'Kitchen'], ['garage', 'Garage']])
    const c = s.on('radial20')
    const [one, two] = [s.item('socket2', 6, 6, 0.45, c), s.item('socket2', 6, 0, 0.45, c)]
    const k = s.run(c, s.cu, one)
    s.run(c, one, two)
    expect(says(s.p, 'fz')).toMatchObject([{ key: `fz:${s.b.id}`, level: 'info', reg: '527.2.1', text: '1 cable goes between the garage and the house. Seal round it where it goes through, with something that stops fire.', target: { t: 'cable', id: k.id }, cableIds: [k.id], mark: { of: [k.id] } }])
    const d = s.on('radial20')
    s.run(d, s.cu, two)
    expect(texts(s.p, 'fz')).toEqual(['2 cables go between the garage and the house. Seal round them where they go through, with something that stops fire.'])
  })
})

describe('lights on two circuits', () => {
  it('are said where the switch is on another than they are', () => {
    const s = home()
    const [a, z] = [s.on('lights'), s.on('lights')]
    const lamp = s.item('light', 2, 3, 2.4, a)
    const plate = s.item('switch1', 0, 4, 1.2, z)
    s.p.switching = [{ id: 'one', lights: [lamp.id], switches: [plate.id] }]
    expect(says(s.p, 'cb')).toMatchObject([{ key: 'cb:one', level: 'warn', reg: '314.4', title: 'Ceiling light', where: 'Hall · Ground floor', target: { t: 'point', id: lamp.id }, text: expect.stringMatching(/^This light and its switches are on 2 circuits: Lighting and Lighting 2\. With one off, /) }])
    plate.circuitId = a.id
    expect(says(s.p, 'cb')).toEqual([])
  })

  it('are not where one plate has switches for the lights of two floors', () => {
    const s = home()
    const [a, z] = [s.on('lights'), s.on('lights')]
    const [down, up] = [s.item('light', 2, 3, 2.4, a), s.item('light', 6, 3, 2.4, z)]
    const plate = s.item('switch2w', 0, 4, 1.2, a)
    s.p.switching = [{ id: 'one', lights: [down.id], switches: [plate.id] }, { id: 'two', lights: [up.id], switches: [plate.id] }]
    expect(says(s.p, 'cb')).toEqual([])
  })
})

describe('a cable with nothing on the end', () => {
  it('is only not finished, and goes to where it stops', () => {
    const s = home()
    const lamp = s.item('light', 2, 3, 2.4, s.on('lights'))
    s.p.tails = [{ id: 'loose', from: end(lamp), pts: [{ at: v(3, 3), leg: null }], end: null }]
    expect(says(s.p)).toMatchObject([{ key: 'kt:loose', level: 'info', title: 'Cable from Ceiling light', where: 'Hall · Ground floor', target: { t: 'point', id: lamp.id, at: { buildingId: s.b.id, levelId: s.l.id, x: 3, y: 3 } } }])
    expect(LOOK.kt.group).toBe('unfinished')
  })
})

describe('any job', () => {
  /** A house with something of most kinds the matter with it. */
  const bad = () => {
    const s = home()
    const [c, d] = [s.on('radial20'), s.bare('cooker')]
    s.put({})
    s.run(c, s.item('socket2', 4, 1, 0.45, c), s.item('socket2', 4, 5, 0.45, c), byHand([], s.in.wall(1.2)))
    s.run(c, s.cu, s.item('socket2', 3.4, 6, 0.45, c), byHand([v(2, 1), v(2, 6)], s.in.over, s.in.over, s.in.wall(0.45)))
    s.run(d, s.cu, s.item('cooker-switch', 6, 6, 1.1, d))
    return s
  }

  it('comes to nothing where there is nothing: an empty one, walls and no rooms, an open garden, a storey with nothing on it', () => {
    expect(says(newProject('t'))).toEqual([])
    const p = newProject('t')
    const b = p.buildings[0]
    addLevel(p, b.id)
    addWall(p, b.id, b.levels[0].id, v(0, 0), v(4, 0))
    const cu = addBoard(p, { buildingId: b.id, levelId: b.levels[0].id, x: 0, y: 0, h: 1.5, angle: 0 })
    const c = addCircuit(p, cu.id, 'radial20')
    addPoint(p, 'socket2', { buildingId: b.id, levelId: b.levels[0].id, x: 3, y: 0, h: 0.45, angle: 0 }, c.id)
    ensureGrounds(p)
    expect(says(p)).toEqual([])
    // one end gone, or its circuit
    p.cables.push({ id: 'x', circuitId: 'gone', a: { t: 'b', id: cu.id }, b: { t: 'p', id: 'gone' }, route: 'auto', via: [], role: 'feed' })
    expect(says(p)).toEqual([])
  })

  it('says the same of a house that stands at an angle, and of a copy of it with keys of its own', () => {
    const { p, b } = bad()
    const was = texts(p)
    expect(kindsOf(p)).toEqual(['r:height', 'kx', 'kz', 'cr'])
    b.rotation = Math.PI / 6
    expect(texts(p)).toEqual(was)
    copyBuilding(p, b.id, { wiring: true, items: true, assets: true } as never)
    const all = says(p)
    expect(new Set(all.map((x) => x.key)).size).toBe(all.length)
    expect(all.length).toBeGreaterThan(was.length)
  })

  it('is as quiet about the storeys that a copy of one makes, and about a room in the roof', () => {
    const p = buildDemo()
    const b = p.buildings[0]
    copyFloor(p, b.id, b.levels[1].id, { wiring: true } as never)
    expect(addAttic(b)).toBeDefined()
    const said = says(p, 'kx', 'kz', 'ko', 'kg', 'kc')
    expect(said).toEqual([])
  })

  it('has the same answer, and not only an equal one, once a reading is typed or a line is put away', () => {
    const p = saved(bad().p)
    const was = cableLooks(p)
    expect(was.length).toBeGreaterThan(3)
    expect(cableLooks(freeze({ ...p, circuits: p.circuits.map((c) => ({ ...c, test: { zs: 0.5 }, notes: 'Seen' })), away: { one: { [was[0].key]: { title: was[0].title, text: was[0].text, at: '2027-02-01' } } } }, true))).toBe(was)
    expect(cableLooks(freeze({ ...p, circuits: p.circuits.map((c) => ({ ...c, cable: 'swa90' as const })) }, true))).not.toBe(was)
  })

  it('is gone through again for whatever it goes by', () => {
    const { p: made, b, l, at } = bad()
    const p = saved(made)
    const plain = (q: Project) => JSON.stringify(cableLooks(q))
    const edits: Record<string, (d: Project) => void> = {
      premises: (d) => void (d.premises = 'commercial'),
      room: (d) => void (d.buildings[0].levels[0].rooms[1].type = 'bathroom'),
      door: (d) => void Object.assign(d.buildings[0].levels[0].openings[0], { x: 7, y: 0, angle: 0 }),
      point: (d) => void addPoint(d, 'switch1', at(2, 6, 1.2)),
      board: (d) => void Object.assign(d.boards[0], { mainType: 'rcd', mainIdn: 30, mainRcdType: 'A' }),
      circuit: (d) => void (d.circuits[1].cable = 'swa90'),
      cable: (d) => void (d.cables[0].legs = [{ in: 'wall', levelId: l.id, h: 2.2 }]),
      asset: (d) => void addAsset(d, at(4, 4.5, 0), 'Fireplace', 'other', { lib: 'a-fireplace', tag: 'B01-FIR-001', w: 0.4, d: 0.4, ht: 1.3 }),
      switching: (d) => void (d.switching = [{ id: 'one', lights: [d.points[0].id], switches: [d.points[3].id] }]),
      tails: (d) => void (d.tails = [{ id: 'loose', from: end(d.points[0]), pts: [{ at: v(3, 3), leg: null }], end: null }]),
      building: (d) => void addWall(d, b.id, l.id, v(2, 0), v(2, 6)),
    }
    for (const [name, edit] of Object.entries(edits)) {
      const was = plain(p)
      const q = produce(p, edit)
      expect([name, plain(q)]).not.toEqual([name, was])
      expect([name, plain(q)]).toEqual([name, plain(saved(q))])
    }
  })

  it('is said in few words, with a place in the table for each', () => {
    for (const x of cableLooks(saved(bad().p))) {
      expect(LOOK[x.kind]).toBeDefined()
      // what is said of how one is run was on the plan before, in the words that it has there
      if (!x.kind.startsWith('r:')) expect(x.text.length).toBeLessThanOrEqual(170)
    }
  })
})
