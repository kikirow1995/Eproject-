import { describe, expect, it } from 'vitest'
import { centroid, dist, pointInPoly, rectPoly, roomForItem, stairCount, stairLayout, stairRise, v } from '../geom/geom'
import { groupOfLight } from './lighting'
import { asStyle } from './openstyles'
import { addBoard, addLevel, addOpening, addPoint, addRoom, addStair, newProject } from './ops'
import { addUsual, changeUsual, evenly, pointsByRoom, spread, stillToGo, usualFor, usualHeight, usualPlaces, usualWords, type Spot, type UsualLine } from './usual'
import type { Opening, Project, Room, RoomType, Settings, Vec2 } from './types'

const N = Math.PI / 2
const DOOR = { kind: 'door', width: 0.8, height: 2, sill: 0 } as const
const WINDOW = { kind: 'window', width: 1.2, height: 1.2, sill: 0.9 } as const

/** A room 5 × 4 m with a hall along its right-hand side, a door between them, a window on the left and a consumer unit in the hall. */
function house(type: RoomType, poly: Vec2[] = rectPoly(v(0, 0), v(5, 4)), door: Partial<Opening> = {}) {
  const p = newProject('t')
  const b = p.buildings[0]
  const l = b.levels[0]
  const r = addRoom(p, b.id, l.id, poly, type)!
  addRoom(p, b.id, l.id, rectPoly(v(5, 0), v(7, 4)), 'hall')
  // hinged at the top end of it, and opening into the room
  addOpening(p, b.id, l.id, { ...DOOR, x: 5, y: 1, angle: N, ...door })
  addOpening(p, b.id, l.id, { ...WINDOW, x: 0, y: 2, angle: N })
  addBoard(p, { buildingId: b.id, levelId: l.id, x: 7, y: 3, h: 1.6, angle: Math.PI })
  return { p, b, l, r }
}
type House = ReturnType<typeof house>

const put = ({ p, b, l, r }: House, lines = usualFor(p, l, r)) => {
  const got = usualPlaces(p, b, l, r, lines)
  return { ...got, on: addUsual(p, b.id, l.id, got.places) }
}
const counts = (p: Project) => p.points.reduce<Record<string, number>>((n, x) => ({ ...n, [x.kind]: (n[x.kind] ?? 0) + 1 }), {})
const wants = (lines: UsualLine[]) => Object.fromEntries(lines.filter((x) => x.on).map((x) => [x.kind, x.n]))

describe('the list for a room', () => {
  it('goes by the kind of room and how big it is', () => {
    const h = house('living')
    expect(wants(usualFor(h.p, h.l, h.r))).toEqual({ socket2: 6, light: 1, switch1: 1, tv: 1, data: 1 })
    const small = house('living', rectPoly(v(1, 0), v(5, 3)))
    expect(wants(usualFor(small.p, small.l, small.r)).socket2).toBe(4)
    const big = house('living', rectPoly(v(-3, 0), v(5, 4)))
    expect(wants(usualFor(big.p, big.l, big.r))).toMatchObject({ socket2: 8, light: 2 })
  })

  it('has no sockets for a bathroom, and nothing at all for a garden', () => {
    const h = house('bathroom', rectPoly(v(3, 0), v(5, 2.5)))
    expect(wants(usualFor(h.p, h.l, h.r))).toEqual({ downlight: 4, 'pull-cord': 1, extractor: 1, 'fan-isolator': 1 })
    const out = house('outdoor')
    expect(usualFor(out.p, out.l, out.r)).toEqual([])
  })

  it('goes by the area at work', () => {
    const h = house('office', rectPoly(v(-5, 0), v(5, 6)))
    expect(wants(usualFor(h.p, h.l, h.r))).toMatchObject({ socket2: 6, light: 2 })
    h.p.premises = 'commercial'
    expect(wants(usualFor(h.p, h.l, h.r))).toMatchObject({ socket2: 12, data: 12, 'panel-light': 12, 'emergency-light': 2, smoke: 1 })
  })

  it('is said in words', () => {
    const h = house('bedroom')
    expect(usualWords(usualFor(h.p, h.l, h.r).filter((x) => x.on))).toBe('4 double sockets, 1 ceiling light and 1 light switch')
    // of two names for one thing, the first
    expect(usualWords([{ kind: 'batten', n: 2 }, { kind: 'cooker', n: 0 }])).toBe('2 LED battens')
  })
})

describe('what somebody has changed on a list', () => {
  const line = (h: House, kind: string, s: Pick<Settings, 'usual'>) => usualFor(h.p, h.l, h.r, s.usual).find((x) => x.kind === kind)!

  it('is there for the next room of the kind, by as many more or fewer', () => {
    const s: Pick<Settings, 'usual'> = {}
    const h = house('bedroom')
    changeUsual(s, 'bedroom', line(h, 'socket2', s), { n: 5 })
    changeUsual(s, 'bedroom', line(h, 'tv', s), { on: true })
    expect(wants(usualFor(h.p, h.l, h.r, s.usual))).toEqual({ socket2: 5, light: 1, switch1: 1, tv: 1 })
    const small = house('bedroom', rectPoly(v(2, 0), v(5, 3)))
    expect(wants(usualFor(small.p, small.l, small.r, s.usual)).socket2).toBe(4)
    // no other kind of room is changed by it
    const other = house('living')
    expect(wants(usualFor(other.p, other.l, other.r, s.usual)).socket2).toBe(6)
  })

  it('can have things of their own on it', () => {
    const s: Pick<Settings, 'usual'> = {}
    const h = house('bedroom')
    changeUsual(s, 'bedroom', { kind: 'socket-usb', n: 1, on: true }, { n: 2 })
    expect(wants(usualFor(h.p, h.l, h.r, s.usual))['socket-usb']).toBe(2)
    changeUsual(s, 'bedroom', line(h, 'socket-usb', s), { on: false })
    expect(wants(usualFor(h.p, h.l, h.r, s.usual))['socket-usb']).toBeUndefined()
  })

  it('is forgotten once it is put back to how it started', () => {
    const s: Pick<Settings, 'usual'> = {}
    const h = house('bedroom')
    changeUsual(s, 'bedroom', line(h, 'socket2', s), { n: 6 })
    changeUsual(s, 'bedroom', line(h, 'tv', s), { on: true })
    expect(s.usual).toEqual({ bedroom: { socket2: { by: 2 }, tv: { on: true } } })
    changeUsual(s, 'bedroom', line(h, 'socket2', s), { n: 4 })
    changeUsual(s, 'bedroom', line(h, 'tv', s), { on: false })
    expect(s.usual).toEqual({})
  })
})

describe('what is there already', () => {
  it('is taken off, whatever it is that does the job', () => {
    const h = house('living')
    const at = { buildingId: h.b.id, levelId: h.l.id, h: 0.45 }
    addPoint(h.p, 'socket1', { ...at, x: 2, y: 0, angle: N })
    addPoint(h.p, 'socket2', { ...at, x: 2, y: 4, angle: -N })
    addPoint(h.p, 'dimmer', { ...at, x: 4, y: 0, h: 1.2, angle: N })
    // and what is on the other side of the wall is not
    addPoint(h.p, 'socket2', { ...at, x: 5, y: 3, angle: 0 })
    const left = stillToGo(h.r, usualFor(h.p, h.l, h.r), pointsByRoom(h.p, h.l).get(h.r.id))
    expect(left.filter((x) => x.line.on).map((x) => [x.line.kind, x.there, x.add])).toEqual([['socket2', 2, 4], ['light', 0, 1], ['switch1', 1, 0], ['tv', 0, 1], ['data', 0, 1]])
    put(h)
    expect(h.p.points.filter((x) => roomForItem(h.l, x)?.id === h.r.id && x.kind.startsWith('socket'))).toHaveLength(6)
    expect(counts(h.p).switch1).toBeUndefined()
    // a second go has nothing to add
    expect(put(h).places).toEqual([])
  })

  it('is counted apart over a worktop and under it', () => {
    const h = house('kitchen')
    const at = { buildingId: h.b.id, levelId: h.l.id, y: 0, angle: N }
    for (const x of [1, 2, 3]) addPoint(h.p, 'socket2', { ...at, x, h: 1.1 })
    addPoint(h.p, 'socket1', { ...at, x: 4, h: 0.45 })
    const left = stillToGo(h.r, usualFor(h.p, h.l, h.r), pointsByRoom(h.p, h.l).get(h.r.id))
    expect(left.find((x) => x.line.kind === 'socket2')).toMatchObject({ there: 3, add: 3 })
    expect(left.find((x) => x.line.kind === 'socket-appliance')).toMatchObject({ there: 1, add: 2 })
  })

  it('is not used twice over by two lines that would do the same', () => {
    const h = house('living')
    for (const x of [1, 2]) addPoint(h.p, 'socket-usb', { buildingId: h.b.id, levelId: h.l.id, x, y: 0, h: 0.45, angle: N })
    const lines: UsualLine[] = [{ kind: 'socket2', n: 4, on: true }, { kind: 'socket-usb', n: 1, on: true }]
    expect(stillToGo(h.r, lines, pointsByRoom(h.p, h.l).get(h.r.id)).map((x) => [x.there, x.add])).toEqual([[1, 3], [1, 0]])
  })
})

describe('where it all goes', () => {
  const clearOfDoor = (h: House, of = h.p.points) => {
    for (const x of of) {
      if (x.kind === 'fan-isolator') continue
      // the doorway itself, and the wall the door opens back against
      if (x.x === 5) expect(x.y < 0.45 || x.y > 1.54, `${x.kind} at ${x.x}, ${x.y}`).toBe(true)
    }
  }

  it('is on the walls of the room, looking into it, clear of the door, the window and the corners', () => {
    const h = house('living')
    const { places, short } = put(h)
    expect(short).toBe(0)
    expect(places).toHaveLength(10)
    for (const x of h.p.points) expect(roomForItem(h.l, x)?.id).toBe(h.r.id)
    clearOfDoor(h)
    const sockets = h.p.points.filter((x) => x.kind === 'socket2')
    for (const s of sockets) {
      for (const c of h.r.poly) expect(dist(s, c)).toBeGreaterThan(0.34)
      for (const o of h.p.points) if (o !== s && Math.abs(o.h - s.h) < 0.2) expect(dist(s, o)).toBeGreaterThan(0.29)
    }
    // on every wall of it, not all along one
    expect(new Set(sockets.map((s) => s.angle.toFixed(2))).size).toBe(4)
  })

  it('has the switch at the handle side of the door, and the light worked by it', () => {
    const h = house('living')
    put(h)
    const sw = h.p.points.find((x) => x.kind === 'switch1')!
    // the door is 0.6 to 1.4 m down the wall, hinged at the top
    expect([sw.x, sw.y]).toEqual([5, 1.55])
    const light = h.p.points.find((x) => x.kind === 'light')!
    expect([light.x, light.y]).toEqual([2.5, 2])
    expect(groupOfLight(h.p, light.id)?.switches).toEqual([sw.id])
    expect(h.p.circuits.map((c) => c.kind).sort()).toEqual(['lighting', 'ring'])
    const other = house('living', undefined, { hinge: 'other' })
    put(other)
    expect(other.p.points.find((x) => x.kind === 'switch1')!.y).toBe(0.45)
  })

  it('has the switch round the corner where there is no wall beside the door', () => {
    const h = house('bedroom', undefined, { y: 0.45, hinge: 'other' })
    put(h)
    const sw = h.p.points.find((x) => x.kind === 'switch1')!
    expect(sw.y).toBe(0)
    expect(sw.x).toBeGreaterThan(4.5)
  })

  it('has nothing behind a pair of doors either, but may have behind one that slides, folds or goes up', () => {
    /** How near to the corner beside the doorway anything goes, on the wall that a leaf would stand open in front of. */
    const near = (door: Partial<Opening>) => {
      const h = house('bedroom', undefined, { y: 0.95, width: 1.8, ...door })
      put(h, usualFor(h.p, h.l, h.r).map((x) => (x.kind === 'socket2' ? { ...x, n: 14 } : x)))
      return 5 - Math.max(...h.p.points.filter((x) => x.kind !== 'light' && x.y === 0).map((x) => x.x))
    }
    const pair = near({})
    expect(pair).toBeGreaterThan(0.75)
    for (const id of ['sliding', 'bifold', 'roller'] as const) expect(near({ ...asStyle(id), width: 1.8 }), id).toBeLessThan(pair)
  })

  it('has nothing behind the door', () => {
    // hinged in the corner, so that it opens back against the top wall
    const h = house('bedroom', undefined, { y: 0.45 })
    put(h, usualFor(h.p, h.l, h.r).map((x) => (x.kind === 'socket2' ? { ...x, n: 9 } : x)))
    for (const x of h.p.points) if (x.kind !== 'light' && x.y === 0) expect(x.x).toBeLessThan(4.2)
  })

  it('has a cooker with its switch beside it, and no sockets over it', () => {
    const h = house('kitchen')
    const { short } = put(h)
    expect(short).toBe(0)
    const of = (k: string) => h.p.points.filter((x) => x.kind === k)
    const [out, sw] = [of('cooker-outlet')[0], of('cooker-switch')[0]]
    expect(dist(out, sw)).toBeGreaterThanOrEqual(0.4)
    expect(dist(out, sw)).toBeLessThanOrEqual(2)
    expect(sw.circuitId).toBe(out.circuitId)
    for (const s of [...of('socket2'), ...of('socket-appliance')]) expect(dist(s, out)).toBeGreaterThanOrEqual(0.59)
    expect(of('socket2').map((x) => x.h)).toEqual([1.1, 1.1, 1.1, 1.1, 1.1, 1.1])
    // nothing over the window, which is from 0.9 m up
    for (const s of of('socket2')) if (s.x === 0) expect(Math.abs(s.y - 2)).toBeGreaterThan(0.7)
    clearOfDoor(h)
  })

  it('has the cord just inside a bathroom, the fan in an outside wall and its switch over the door', () => {
    const h = house('bathroom', rectPoly(v(2.5, 0), v(5, 2.5)))
    put(h)
    const of = (k: string) => h.p.points.find((x) => x.kind === k)!
    expect(dist(of('pull-cord'), v(5, 1))).toBeLessThan(0.8)
    expect(pointInPoly(of('pull-cord'), h.r.poly)).toBe(true)
    expect(of('fan-isolator')).toMatchObject({ x: 5, y: 1, h: 2.12 })
    expect(of('extractor').x).not.toBe(5)
    expect(counts(h.p).socket2).toBeUndefined()
    // the cord works the lights and the fan
    const light = of('downlight')
    expect(groupOfLight(h.p, light.id)?.switches).toEqual([of('pull-cord').id])
    expect(groupOfLight(h.p, light.id)?.lights).toHaveLength(5)
  })

  it('is left for later where there is no board, and says what there was no room for', () => {
    const h = house('cupboard', rectPoly(v(4.4, 0.4), v(5, 1.6)))
    h.p.boards = []
    const lines: UsualLine[] = [{ kind: 'socket2', n: 9, on: true }]
    const { places, short } = usualPlaces(h.p, h.b, h.l, h.r, lines)
    expect(places.length + short).toBe(9)
    expect(short).toBeGreaterThan(3)
    expect(addUsual(h.p, h.b.id, h.l.id, places)).toEqual([])
    expect(h.p.points.every((x) => !x.circuitId)).toBe(true)
  })

  it('keeps off the stairs, and has the switch where they come up', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    const f = addLevel(p, b.id)!
    // a hall 2 m wide with a straight flight up the left of it, and the landing over it
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(2, 5)), 'hall')
    addStair(p, b.id, g.id, { x: 0.45, y: 1, angle: N, going: 0.22, width: 0.85 })
    const up = addRoom(p, b.id, f.id, rectPoly(v(0, 0), v(2, 5)), 'landing')!
    addRoom(p, b.id, f.id, rectPoly(v(2, 0), v(5, 5)), 'bedroom')
    addOpening(p, b.id, f.id, { ...DOOR, x: 2, y: 0.8, angle: N })
    const stair = g.stairs[0]
    const lay = stairLayout(stair, stairCount(stair, stairRise(b, g, stair)))
    for (const l of [g, f]) {
      const r = l.rooms[0]
      const { places } = usualPlaces(p, b, l, r, usualFor(p, l, r))
      for (const x of places) expect(pointInPoly(v(x.x + Math.cos(x.angle) * 0.1, x.y + Math.sin(x.angle) * 0.1), lay.outline), `${l.name}: ${x.kind} at ${x.x}, ${x.y}`).toBe(false)
      if (r === up) expect(dist(places.find((x) => x.kind === 'switch1')!, lay.head)).toBeLessThan(1)
    }
  })

  it('does as well with no door drawn yet', () => {
    const h = house('living')
    h.l.openings = []
    expect(put(h)).toMatchObject({ short: 0 })
  })
})

describe('spreading things out', () => {
  const wall = (n: number): Spot[] => Array.from({ length: n }, (_, i) => ({ side: 0, s: i * 0.1, t: i * 0.1, x: i * 0.1, y: 0 }))

  it('goes evenly along what wall there is', () => {
    expect(spread(wall(101), 4).map((x) => Math.round(x.t * 10) / 10)).toEqual([1.2, 3.7, 6.2, 8.7])
  })
  it('fills the longest gap between those that are there', () => {
    const at = spread(wall(101), 2, [1, 2]).map((x) => x.t)
    expect(at.every((t) => t > 2 || t < 1)).toBe(true)
    expect(Math.abs(at[0] - at[1])).toBeGreaterThan(2)
  })
  it('never puts two on top of each other', () => {
    const at = spread(wall(11), 9).map((x) => x.t).sort((a, b) => a - b)
    expect(at.length).toBeGreaterThan(2)
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThan(0.29)
  })

  it('asks about no more of the places round a big hall than it has to', () => {
    let asked = 0
    const places = wall(1000).map((q) => Object.defineProperty({ ...q }, 'x', { get: () => (asked++, q.x) }))
    expect(spread(places, 60)).toHaveLength(60)
    expect(asked).toBeLessThan(20000)
  })

  it('sets lights out in even rows', () => {
    const at = evenly(rectPoly(v(0, 0), v(4, 3)), 6)
    expect(at.map((q) => [q.x, q.y].map((n) => Math.round(n * 100) / 100))).toEqual([[0.67, 0.75], [2, 0.75], [3.33, 0.75], [3.33, 2.25], [2, 2.25], [0.67, 2.25]])
    expect(evenly(rectPoly(v(0, 0), v(1, 5)), 2).map((q) => q.y)).toEqual([1.25, 3.75])
  })
  it('keeps them inside a room that is not square', () => {
    const ell: Room['poly'] = [v(0, 0), v(6, 0), v(6, 2), v(2, 2), v(2, 6), v(0, 6)]
    for (const n of [1, 2, 3, 4, 6, 9, 12]) {
      const at = evenly(ell, n)
      expect(at).toHaveLength(n)
      for (const q of at) expect(pointInPoly(q, ell)).toBe(true)
    }
    expect(evenly(ell, 1)).toEqual([pointInPoly(centroid(ell), ell) ? centroid(ell) : expect.anything()])
  })
})

describe('how high the next one goes', () => {
  /** On the wall at the top of the room, looking down into it. */
  const at = ({ b, l }: House) => ({ buildingId: b.id, levelId: l.id, x: 2, y: 0, angle: N })
  const high = (h: House, kind = 'socket2', like?: { kind: string; h: number }) => usualHeight(h.p, at(h), kind, like)
  const on = (h: House, height: number, x = 1) => addPoint(h.p, 'socket2', { ...at(h), x, h: height })

  it('is as usual for what it is, and over the worktop in a kitchen', () => {
    expect(high(house('living'))).toBeCloseTo(0.45)
    expect(high(house('kitchen'))).toBeCloseTo(1.1)
    expect(high(house('kitchen'), 'switch1')).toBeCloseTo(1.2)
  })

  it('goes by those in the room once two of them agree', () => {
    const h = house('living')
    on(h, 1.2)
    expect(high(h)).toBeCloseTo(0.45)
    on(h, 1.2, 3)
    expect(high(h)).toBeCloseTo(1.2)
    // as many the one way as the other says nothing
    on(h, 0.45, 4)
    on(h, 0.45, 4.5)
    expect(high(h)).toBeCloseTo(0.45)
  })

  it('goes by the rooms like it where it has none of its own', () => {
    const h = house('bedroom')
    const other = addRoom(h.p, h.b.id, h.l.id, rectPoly(v(0, 4), v(5, 8)), 'bedroom')!
    for (const x of [1, 3]) addPoint(h.p, 'socket2', { ...at(h), x, y: 8, angle: -N, h: 0.6 })
    expect(pointsByRoom(h.p, h.l).get(other.id)).toHaveLength(2)
    expect(high(h)).toBeCloseTo(0.6)
    h.r.type = 'living'
    expect(high(h)).toBeCloseTo(0.45)
  })

  it('is that of the one it is to be like, whatever the room', () => {
    const h = house('kitchen')
    expect(high(h, 'socket2', { kind: 'socket2', h: 0.3 })).toBeCloseTo(0.3)
    expect(high(h, 'socket2', { kind: 'switch1', h: 0.3 })).toBeCloseTo(1.1)
  })

  it('is what the usual points for the room go in at too', () => {
    const h = house('bedroom')
    const other = addRoom(h.p, h.b.id, h.l.id, rectPoly(v(0, 4), v(5, 8)), 'bedroom')!
    for (const x of [1, 3]) addPoint(h.p, 'socket2', { ...at(h), x, y: 8, angle: -N, h: 0.6 })
    put(h)
    expect(other.id).not.toBe(h.r.id)
    expect(h.p.points.filter((x) => x.kind === 'socket2').every((x) => Math.abs(x.h - 0.6) < 0.001)).toBe(true)
  })
})
