import { describe, expect, it } from 'vitest'
import { buildPlan } from '../ai/build'
import { readPlan } from '../ai/plan'
import { calcAll } from '../elec/calc'
import { siteFaults } from '../elec/faults'
import { bbox, polyArea, rectPoly, roomForItem, v } from '../geom/geom'
import { assignCircuit, placeAuto, planFor } from './auto'
import { longOf } from './fullup'
import { addBoard, addCircuit, addLevel, addRoom, isRingClosed, newProject, syncSpaces } from './ops'
import type { ID, Placed, Project, RoomType } from './types'
import { addUsual, usualFor, usualPlaces } from './usual'

const S = Math.PI / 2
const ROOMS: [string, RoomType, number, number, number, number][] = [
  ['Living room', 'living', 0, 0, 6, 5],
  ['Kitchen', 'kitchen', 6, 0, 10, 5],
  ['Bedroom 1', 'bedroom', 10, 0, 14, 5],
  ['Hall', 'hall', 0, 5, 14, 6.5],
  ['Bedroom 2', 'bedroom', 0, 6.5, 4, 10.5],
  ['Bedroom 3', 'bedroom', 4, 6.5, 8, 10.5],
  ['Office', 'office', 8, 6.5, 11, 10.5],
  ['Bathroom', 'bathroom', 11, 6.5, 14, 10.5],
]
/** A bungalow of eight rooms and 147 m², with a consumer unit in the hall. */
function bungalow(rooms = ROOMS) {
  const p = newProject('Bungalow')
  const b = p.buildings[0]
  const l = b.levels[0]
  l.rooms = []
  for (const [name, type, x0, y0, x1, y1] of rooms) addRoom(p, b.id, l.id, rectPoly(v(x0, y0), v(x1, y1)), type, name)
  syncSpaces(l)
  addBoard(p, { buildingId: b.id, levelId: l.id, x: 0, y: 5.7, h: 1.6, angle: 0 })
  return { p, b, l }
}
/** Seven places for a socket round the walls of each room that has any, one room after another. */
function round({ b, l }: ReturnType<typeof bungalow>): Placed[] {
  return l.rooms
    .filter((r) => !['hall', 'bathroom'].includes(r.type))
    .flatMap((r) => {
      const { minX: x0, maxX: x1, minY: y0, maxY: y1 } = bbox(r.poly)
      return ([[x0, y0 + 1, 0], [x0, y1 - 1, 0], [x0 + 1, y0, S], [x1 - 1, y0, S], [x1, y0 + 1.2, 2 * S], [x1, y1 - 1.2, 2 * S], [x0 + 1.5, y1, -S]] as const).map(([x, y, angle]) => ({ buildingId: b.id, levelId: l.id, x, y, h: 0.45, angle }))
    })
}
const rings = (p: Project) => p.circuits.filter((c) => c.kind === 'ring')
const on = (p: Project, id: ID) => p.points.filter((x) => x.circuitId === id)
/** What is said to be wrong with the rings, the lights and their cables, on the job as it is saved. */
const wrong = (p: Project) => siteFaults(JSON.parse(JSON.stringify(p)) as Project).filter((f) => f.level !== 'info' && /ring|socket|light|cable/i.test(`${f.title} ${f.text}`)).map((f) => `${f.title}: ${f.text}`)

/** No more than there should be on any of them, all of them closed, and no socket left out. */
function right(p: Project, sockets: number) {
  expect(wrong(p)).toEqual([])
  for (const c of rings(p)) {
    expect(isRingClosed(p, c.id), c.name).toBe(true)
    expect(calcAll(p).get(c.id)!.vdPct, c.name).toBeLessThan(5)
  }
  expect(rings(p).reduce((n, c) => n + on(p, c.id).length, 0)).toBeGreaterThanOrEqual(sockets)
}

describe('sockets put in one after another', () => {
  it('go on another ring when the one there is is as long as it can be, and have nothing said of them in Notes', () => {
    const f = bungalow()
    const { p } = f
    for (const at of round(f).slice(0, 40)) {
      const was = new Map(p.points.map((x) => [x.id, x.circuitId]))
      // what is said beforehand is what is done
      const plan = planFor(p, 'socket2', at)
      const r = placeAuto(p, 'socket2', at)
      expect(plan.circuitId ?? plan.create!.name).toBe(plan.circuitId ? r.circuitId : r.circuitName)
      // and none that is wired already moves by itself
      for (const [id, c] of was) expect(p.points.find((x) => x.id === id)!.circuitId).toBe(c)
    }
    expect(p.points).toHaveLength(40)
    expect(rings(p).map((c) => c.name)).toEqual(['Sockets', 'Sockets 2', 'Sockets 3', 'Sockets 4'])
    right(p, 40)
    // nobody is stopped from putting one more on the first of them
    const last = p.points.at(-1)!
    assignCircuit(p, last.id, rings(p)[0].id)
    expect(on(p, rings(p)[0].id)).toContain(last)
  })

  it('do so too where they are what a room usually has, for all the rooms of a storey', () => {
    const { p, b, l } = bungalow()
    for (const r of l.rooms) addUsual(p, b.id, l.id, usualPlaces(p, b, l, r, usualFor(p, l, r)).places)
    expect(p.points.length).toBeGreaterThan(60)
    expect(rings(p).length).toBeGreaterThan(2)
    right(p, 30)
  })

  it('and where the assistant builds it', () => {
    const p = newProject('Bungalow')
    const { plan } = readPlan({
      wiring: 'wired',
      buildings: [
        {
          floors: [
            {
              name: 'Ground floor',
              rooms: ROOMS.map(([name, , x, y, X, Y]) => ({ name, box: [x, y, X - x, Y - y] })),
              doors: ROOMS.filter(([name]) => name !== 'Hall').map(([name]) => ({ between: [name, 'Hall'] })),
              boards: [{ room: 'Hall', wall: 'left' }],
              usual: 'all',
            },
          ],
        },
      ],
    })
    buildPlan(p, plan!)
    expect(p.points.length).toBeGreaterThan(60)
    expect(rings(p).length).toBeGreaterThan(2)
    right(p, 30)
  })

  it('stay on the one ring until then, and on one that was put in for them by hand', () => {
    const f = bungalow()
    const { p } = f
    for (const at of round(f).slice(0, 12)) placeAuto(p, 'socket2', at)
    expect(p.circuits.map((c) => c.name)).toEqual(['Sockets'])
    // one that is set up beforehand and is empty yet is taken before another is started
    const made = addCircuit(p, p.boards[0].id, 'ring', { name: 'Back bedrooms' })
    for (const at of round(f).slice(12, 18)) placeAuto(p, 'socket2', at)
    expect(p.circuits.map((c) => c.name)).toEqual(['Sockets', 'Back bedrooms'])
    expect(on(p, made.id).length).toBeGreaterThan(4)
  })

  it('stay on the one there is while the board has no way left for another', () => {
    const f = bungalow()
    const { p } = f
    p.boards[0].ways = 1
    for (const at of round(f).slice(0, 30)) placeAuto(p, 'socket2', at)
    expect(p.circuits.map((c) => [c.name, c.way])).toEqual([['Sockets', 1]])
    // it is longer than it should be, and that is said
    expect(wrong(p).join()).toMatch(/Voltage drop/)
    p.boards[0].ways = 2
    for (const at of round(f).slice(30)) placeAuto(p, 'socket2', at)
    expect(p.circuits.map((c) => [c.name, c.way])).toEqual([['Sockets', 1], ['Sockets 2', 2]])
  })

  it('are for no more than 100 m² of a home, by the share of each room that is on the ring', () => {
    const f = bungalow([['Barn', 'living', 0, 0, 16, 9]])
    const { p, l } = f
    // a floor of boards, so that there is not so much cable to each of them
    l.floor = 'timber'
    for (const at of round(f)) placeAuto(p, 'socket1', at)
    for (let x = 2; x < 16; x += 2) placeAuto(p, 'socket1', { ...round(f)[0], x, y: 9, angle: -S })
    const all = p.points.length
    for (const c of rings(p)) expect((Math.abs(polyArea(l.rooms[0].poly)) * on(p, c.id).length) / all, c.name).toBeLessThanOrEqual(100)
    expect(wrong(p)).toEqual([])
    // somewhere that people work in goes by what is plugged in
    const work = bungalow([['Barn', 'living', 0, 0, 16, 9]])
    work.p.premises = 'commercial'
    work.l.floor = 'timber'
    for (const at of round(work)) placeAuto(work.p, 'socket1', at)
    expect(rings(work.p)).toHaveLength(1)
  })

  it('are not given a ring each where there is no ring that would do', () => {
    // the length of a warehouse from the board
    const { p, b, l } = bungalow([['Warehouse', 'other', 0, 0, 90, 30]])
    p.premises = 'industrial'
    for (let i = 0; i < 12; i++) placeAuto(p, 'socket2', { buildingId: b.id, levelId: l.id, x: 90, y: 1 + 2 * i, h: 1.2, angle: 2 * S })
    expect(rings(p)).toHaveLength(1)
  })
})

describe('lights put in one after another', () => {
  it('go on another circuit when the last of them is as far off as it can be, each room with its switch', () => {
    // two rows of rooms with a passage between them, gone round from the board and back to it
    const row = (y: number, n: number, name: string) => Array.from({ length: n }, (_, i): (typeof ROOMS)[number] => [`${name} ${i + 1}`, 'bedroom', i * 4, y, i * 4 + 4, y + 4])
    const { p, b, l } = bungalow([...row(0, 6, 'Front'), ['Passage', 'hall', 0, 4, 24, 5.5], ...row(5.5, 6, 'Back')])
    const at = (x: number, y: number, h: number, angle = 0) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
    for (const [y, xs] of [[0, [0, 1, 2, 3, 4, 5]], [5.5, [5, 4, 3, 2, 1, 0]]] as const)
      for (const i of xs) {
        placeAuto(p, 'light', at(i * 4 + 1.2, y + 2, 2.4))
        placeAuto(p, 'switch1', at(i * 4 + 3, y, 1.2, S))
        placeAuto(p, 'light', at(i * 4 + 2.8, y + 2, 2.4))
      }
    const lit = p.circuits.filter((c) => c.kind === 'lighting')
    expect(lit.length).toBeGreaterThan(1)
    for (const c of lit) expect(calcAll(p).get(c.id)!.vdPct, c.name).toBeLessThan(3)
    for (const r of l.rooms.filter((x) => x.type === 'bedroom')) expect(new Set(p.points.filter((x) => roomForItem(l, x)?.id === r.id).map((x) => x.circuitId)).size, r.name).toBe(1)
    expect(wrong(p)).toEqual([])
  })
})

describe('how long a ring is taken to be', () => {
  it('is within a few metres of what its cables come to, over a solid floor and under one of boards', () => {
    for (const upstairs of [false, true]) {
      const f = bungalow()
      const { p, b } = f
      const l = upstairs ? addLevel(p, b.id, 'First')! : f.l
      if (upstairs) for (const [name, type, x0, y0, x1, y1] of ROOMS) addRoom(p, b.id, l.id, rectPoly(v(x0, y0), v(x1, y1)), type, name)
      for (const at of round({ ...f, l }).slice(0, 10)) placeAuto(p, 'socket2', at)
      const [c] = rings(p)
      const real = calcAll(p).get(c.id)!.totalLength
      expect(Math.abs(longOf(p, c, on(p, c.id)) - real) / real).toBeLessThan(0.05)
    }
  })

  it('goes along a solid floor to a socket that is let into it, from another or from a wall of the same room', () => {
    const { p, b, l } = bungalow()
    const at = (x: number, y: number, h: number, angle: number) => ({ buildingId: b.id, levelId: l.id, x, y, h, angle })
    placeAuto(p, 'socket2', at(0, 1, 0.45, 0))
    for (const x of [1.5, 2.5, 3.5, 4.5, 8]) placeAuto(p, 'socket-floor', at(x, 2.5, 0, 0))
    placeAuto(p, 'socket2', at(10, 2.5, 0.45, 2 * S))
    const [c] = rings(p)
    const real = calcAll(p).get(c.id)!.totalLength
    expect(Math.abs(longOf(p, c, on(p, c.id)) - real) / real).toBeLessThan(0.05)
    // and so what it would come to with one more on it: on the far wall of the same room, and of another
    for (const next of [at(6, 1, 0.45, 2 * S), at(14, 2, 0.45, 2 * S)]) {
      const long = longOf(p, c, on(p, c.id), { ...next, kind: 'socket2' })
      const then = structuredClone(p)
      placeAuto(then, 'socket2', next)
      expect(then.points.at(-1)!.circuitId).toBe(c.id)
      expect(long / calcAll(then).get(c.id)!.totalLength).toBeGreaterThan(0.9)
      expect(long / calcAll(then).get(c.id)!.totalLength).toBeLessThan(1.05)
    }
  })
})
