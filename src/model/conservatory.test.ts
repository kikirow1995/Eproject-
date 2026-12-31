import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { atticOf, headAt } from '../geom/attic'
import { centroid, dist, levelWalls, polyArea, sub, v } from '../geom/geom'
import { glassWalls, underGlass } from '../geom/glass'
import { inRegions, regionArea } from '../geom/regions'
import { roofForm, slopeShown } from '../geom/roof'
import { voidAbove } from '../geom/voids'
import { roomSides } from './faces'
import { addConservatory, conservatoryOf, CONSERVATORIES, coverRoof, doorsIn, endsOf, footOf, glassRoom, makeGlass, makeSolid, pulled, reshape, restyle, setDoors, setWallMake, spotFor, startOn, faceNear, turnToGlass, USUAL, type Conservatory } from './conservatory'
import { settleAttics } from './attic'
import { copyBuilding, copyFloor, copyRoom } from './copying'
import { carryAll, goesWith, reshapeRoom, takeHold } from './carry'
import { addLevel, addOpening, addPoint, addRoom, addWall, findRoom, newProject, syncSpaces } from './ops'
import { setStoreyHeight } from './storeys'
import type { Building, Level, Project, RoofKind, Vec2 } from './types'

const STYLES = CONSERVATORIES.map((x) => x.id)

/** A house 9 m by 7 m with four rooms to a storey, turned round by so many degrees. The back of it is along y = 7, with a door at 6.5 m and a window each side of that. */
function house({ storeys = 2, turn = 0, roof = 'gable' as RoofKind | null } = {}) {
  const p = newProject('Test')
  const b = p.buildings[0]
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
  const round = (n: number) => Math.round(n * 1e5) / 1e5
  const q = (x: number, y: number) => v(round(x * c - y * s), round(x * s + y * c))
  const rect = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [q(x0, y0), q(x1, y0), q(x1, y1), q(x0, y1)]
  for (let i = 1; i < storeys; i++) addLevel(p, b.id, 'First')
  for (const l of b.levels) {
    addRoom(p, b.id, l.id, rect(0, 0, 5, 3.5), 'living')
    addRoom(p, b.id, l.id, rect(5, 0, 9, 3.5), 'kitchen')
    addRoom(p, b.id, l.id, rect(0, 3.5, 4, 7), 'hall')
    addRoom(p, b.id, l.id, rect(4, 3.5, 9, 7), 'dining')
  }
  const l = b.levels[0]
  const angle = (turn * Math.PI) / 180
  const door = addOpening(p, b.id, l.id, { kind: 'door', ...q(6.5, 7), angle, width: 0.9, height: 2.05, sill: 0 })!
  for (const x of [1.8, 8]) addOpening(p, b.id, l.id, { kind: 'window', ...q(x, 7), angle, width: 1.2, height: 1.2, sill: 0.9 })
  if (roof) b.roof = { kind: roof, pitch: 40, overhang: 0.35 }
  const put = (o: Partial<Conservatory> = {}, x = 6.5) => {
    const r = addConservatory(p, { buildingId: b.id, levelId: l.id, at: q(x, 7.3) }, { ...USUAL, ...o })
    if (typeof r === 'string') throw new Error(r)
    return r
  }
  return { p, b, l, q, door, put }
}
const area = (r: { poly: Vec2[] }) => Math.abs(polyArea(r.poly))

describe('putting a conservatory up', () => {
  it('stands each style against the wall that was tapped, whichever way the house lies, with a roof of glass over all of it', () => {
    for (const turn of [0, 30, 90, 137])
      for (const storeys of [1, 2])
        for (const roof of ['gable', null] as const)
          for (const style of STYLES) {
            const { b, l, q, put } = house({ turn, storeys, roof })
            const r = put({ style })
            const what = `${style} on ${storeys} at ${turn}`
            expect(r.poly.length, what).toBe(style === 'victorian' ? 6 : 4)
            // it is all outside of the house, and against it
            const out = r.poly.map((c) => (c.x * -Math.sin((turn * Math.PI) / 180) + c.y * Math.cos((turn * Math.PI) / 180)))
            expect(Math.min(...out), what).toBeCloseTo(7, 3)
            expect(Math.max(...out), what).toBeCloseTo(10, 3)
            // every side of it is glass but the one that is the wall of the house, which is brick as it was
            expect(glassWalls(l), what).toHaveLength(r.poly.length - 1)
            expect(levelWalls(l).filter((w) => w.faced), what).toHaveLength(1)
            const form = roofForm(b)!
            const n = form.parts.findIndex((x) => x.room === r.id)
            const over = form.faces.reduce((s, f, i) => (f.part === n && f.kind === 'slope' ? s + regionArea(slopeShown(form, i)) : s), 0)
            expect(over, what).toBeGreaterThan(area(r))
            expect(over, what).toBeLessThan(area(r) * 1.2)
            expect(underGlass(b, l, r), what).toBe(true)
            // the doors are in the middle of the front, and open out into the garden
            const [d, ...more] = doorsIn(l, r)
            expect(more, what).toHaveLength(0)
            expect(d, what).toMatchObject({ kind: 'door', style: 'french' })
            const front = conservatoryOf(l, r)
            const mid = q(6.5, 10)
            expect(Math.abs(dist(d, r.poly[0]) - Math.hypot(2, 3)), what).toBeLessThan(0.01)
            expect(dist(d, mid), what).toBeLessThan(0.6)
            expect(front, what).toMatchObject({ style, width: 4, depth: 3, dwarf: 0.6, doors: 'french', roof: 'glass' })
          }
  })

  it('leaves the house as it was: its door and its windows, and its roof', () => {
    const { b, l, door, put } = house()
    const [openings, roof] = [l.openings.map((o) => ({ ...o })), JSON.stringify(roofForm(b)!.faces)]
    put()
    expect(l.openings.slice(0, 3)).toEqual(openings)
    expect(l.openings).toContain(door)
    expect(JSON.stringify(roofForm(b)!.faces.filter((f) => f.part === 0))).toBe(roof)
  })

  it('does not come down on a door or a window with one of its sides', () => {
    const { l, q } = house()
    for (const x of [0.2, 2, 3.4, 5, 6, 7.4, 8.8]) {
      const f = faceNear(l, q(x, 7.2))!
      const s = startOn(l, f, 4)
      const ends = [f.from.x + f.along.x * s, f.from.x + f.along.x * (s + 4)]
      for (const o of l.openings) for (const e of ends) expect(Math.abs(e - o.x), `${x}`).toBeGreaterThan(o.width / 2)
    }
  })

  it('is cut down to the wall and to what is in the way, and says so where there is no room at all', () => {
    const { p, b, l, q } = house()
    const wide = spotFor(l, q(4, 7.2), { style: 'edwardian', width: 12, depth: 3 })
    expect(wide).toMatchObject({ start: 0, width: 9 })
    addRoom(p, b.id, l.id, [q(0, 9), q(9, 9), q(9, 12), q(0, 12)], 'garage')
    expect(spotFor(l, q(4, 7.2), { style: 'edwardian', width: 4, depth: 3 })).toMatchObject({ depth: 2 })
    expect(spotFor(l, q(4, 20), { style: 'edwardian', width: 4, depth: 3 })).toBe('Tap an outside wall of the building')
  })

  it('stands by itself on a ground floor with nothing on it, and the house is drawn on to the back of it afterwards', () => {
    for (const style of STYLES) {
      const p = newProject('Test')
      const b = p.buildings[0]
      const l = b.levels[0]
      const where = { buildingId: b.id, levelId: l.id, at: v(5.03, 4.02) }
      const r = addConservatory(p, where, { ...USUAL, style })
      if (typeof r === 'string') throw new Error(r)
      expect([Math.min(...r.poly.map((q) => q.x)), Math.max(...r.poly.map((q) => q.x)), Math.min(...r.poly.map((q) => q.y)), Math.max(...r.poly.map((q) => q.y))], style).toEqual([3, 7, 2.5, 5.5])
      // glass all the way round, and overhead, with the doors at the front
      expect(levelWalls(l).every((w) => w.make), style).toBe(true)
      expect(underGlass(b, l, r), style).toBe(true)
      expect(doorsIn(l, r).map((o) => o.y), style).toEqual([5.5])
      expect(conservatoryOf(l, r), style).toMatchObject({ style, width: 4, depth: 3, base: 0 })
      expect(endsOf(l, r)?.sides, style).toHaveLength(3)

      addRoom(p, b.id, l.id, [v(0, -2), v(9, -2), v(9, 2.5), v(0, 2.5)], 'living')
      b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
      expect(levelWalls(l).filter((w) => w.shared === 2), style).toMatchObject([{ thickness: 0.22 }])
      expect(levelWalls(l).find((w) => w.shared === 2)!.make, style).toBeUndefined()
      expect(conservatoryOf(l, r), style).toMatchObject({ style, width: 4, depth: 3, base: 0 })
      expect(roofForm(b)!.parts.map((x) => x.room).filter(Boolean), style).toEqual([r.id])
      // the next one has a wall to go against, and is asked to
      expect(addConservatory(p, { ...where, at: v(30, 30) }, USUAL), style).toBe('Tap an outside wall of the building')
    }
    // upstairs there is nothing for one to stand on
    const p = newProject('Test')
    const up = addLevel(p, p.buildings[0].id, 'First')!
    expect(addConservatory(p, { buildingId: p.buildings[0].id, levelId: up.id, at: v(4, 4) }, USUAL)).toBe('Tap an outside wall of the building')
  })

  it('stands on the ground when it is an upstairs wall that is tapped', () => {
    const { b, q } = house({ storeys: 3 })
    expect(footOf(b, b.levels[2], q(5, 7)).id).toBe(b.levels[0].id)
  })

  it('gets in under the eaves of a bungalow as a lean-to, however the bungalow lies', () => {
    for (const turn of [0, 30, 90, 180, 270]) {
      const { b, l, put } = house({ storeys: 1, turn })
      const r = put({ style: 'leanto' })
      const part = roofForm(b)!.parts.find((x) => x.room === r.id)!
      expect(part.top, `${turn}`).toBeLessThan(l.height + 0.1)
      expect(part.base, `${turn}`).toBeGreaterThan(2)
      expect(part.top - part.base, `${turn}`).toBeGreaterThan(0.2)
    }
  })

  it('has no attic, no ceiling and nothing over that to run a cable in', () => {
    const { p, b, l, q, put } = house({ storeys: 1 })
    const attic = () => JSON.stringify(atticOf(settleAttics(structuredClone(p)).buildings[0])?.rooms.map((r) => r.poly))
    const was = attic()
    const r = put()
    expect(attic()).toBe(was)
    const { region } = voidAbove(b, l)
    expect(inRegions(q(6.5, 6), region)).toBe(true)
    expect(inRegions(centroid(r.poly), region)).toBe(false)
  })
})

describe('changing one that is there', () => {
  it('goes from any style to any other, keeping its size, its doors and what it is covered with', () => {
    for (const from of STYLES)
      for (const to of STYLES) {
        const { p, b, l, put } = house({ turn: 30 })
        const r = put({ style: from, roof: 'poly' })
        const door = doorsIn(l, r)[0].id
        restyle(p, b, l, r, to)
        expect(conservatoryOf(l, r), `${from} to ${to}`).toMatchObject({ style: to, width: 4, depth: 3, doors: 'french', roof: 'poly' })
        expect(doorsIn(l, r).map((o) => o.id)).toEqual([door])
      }
  })

  it('is made wider and deeper with the doors still in the middle of the front, and goes no further than the wall does', () => {
    for (const style of STYLES) {
      const { p, b, l, put } = house()
      const r = put({ style })
      reshape(p, b, l, r, { depth: 4 })
      expect(conservatoryOf(l, r), style).toMatchObject({ width: 4, depth: 4 })
      reshape(p, b, l, r, { width: 6 })
      const now = conservatoryOf(l, r)
      expect(now, style).toMatchObject({ width: 6, depth: 4 })
      const xs = r.poly.map((c) => c.x)
      expect(Math.max(...xs), style).toBeLessThanOrEqual(9.001)
      const d = doorsIn(l, r)
      expect(d, style).toHaveLength(1)
      expect(d[0].x, style).toBeCloseTo((Math.min(...xs) + Math.max(...xs)) / 2, 1)
      expect(d[0].y, style).toBeCloseTo(11, 2)
      // the old way out of the house is where it was
      expect(l.openings[0]).toMatchObject({ x: 6.5, y: 7 })
    }
  })

  it('is pulled deeper by its front and wider by either end, the rest of it staying where it was', () => {
    for (const turn of [0, 30])
      for (const style of STYLES) {
        const { p, b, l, q, put } = house({ turn })
        const r = put({ style })
        const { base, sides } = endsOf(l, r)!
        expect(sides).toHaveLength(3)
        expect(sides).not.toContain(base)
        const way = (x: number, y: number) => sub(q(x, y), q(0, 0))
        const pull = (side: number, x: number, y: number) => {
          const poly = pulled(l, r, side, way(x, y))
          syncSpaces(l, reshapeRoom(p, l, takeHold(p, b, l, r, r.poly.flatMap((_, i) => (i === base ? [] : [i]))), poly))
          expect(endsOf(l, r)?.sides, style).toEqual(sides)
          return conservatoryOf(l, r)
        }
        expect(pull(sides[0], 0, 1)).toMatchObject({ width: 4, depth: 4 })
        // the middle of the front goes out with it, and the doors that are there
        expect(doorsIn(l, r)).toHaveLength(1)
        const back = r.poly[base]
        expect(pull(sides[1], -0.5, 0)).toMatchObject({ width: 3.5, depth: 4 })
        expect(dist(r.poly[base], back)).toBeLessThan(0.001)
        const far = r.poly[(base + 1) % r.poly.length]
        expect(pull(sides[2], -1, 0)).toMatchObject({ width: 4.5, depth: 4 })
        expect(dist(r.poly[(base + 1) % r.poly.length], far)).toBeLessThan(0.001)
        // it stops at the least that is worth having, and is never turned inside out
        expect(pull(sides[0], 0, -9)).toMatchObject({ width: 4.5, depth: 0.8 })
        expect(dist(l.openings[0], q(6.5, 7))).toBeLessThan(0.001)
      }
  })

  it('is altered by its sides and corners, as any room is, where it is not one of the four', () => {
    const { b, l, q, p } = house()
    const r = addRoom(p, b.id, l.id, [q(3, 7), q(8, 7), q(8, 9), q(6, 9), q(6, 10), q(3, 10)], 'conservatory')!
    makeGlass(b, l, r)
    expect(r.make && r.roof).toBeTruthy()
    expect(endsOf(l, r)).toBeUndefined()
    expect(endsOf(l, l.rooms[0])).toBeUndefined()
  })

  it('has other doors put in the place of those that were there, or none', () => {
    const { p, b, l, put } = house()
    const r = put()
    const { id, x, y } = doorsIn(l, r)[0]
    setDoors(p, b, l, r, 'sliding')
    expect(doorsIn(l, r)).toMatchObject([{ id, x, y, style: 'sliding' }])
    setDoors(p, b, l, r, 'none')
    expect(doorsIn(l, r)).toEqual([])
    setDoors(p, b, l, r, 'single')
    expect(doorsIn(l, r)).toMatchObject([{ style: 'glazed', y: 10 }])
    expect(conservatoryOf(l, r).doors).toBe('single')
  })

  it('can have a roof of polycarbonate or of tiles', () => {
    const { b, l, put } = house()
    const r = put()
    coverRoof(r, 'solid')
    expect(conservatoryOf(l, r).roof).toBe('solid')
    expect(underGlass(b, l, r)).toBe(false)
    coverRoof(r, 'poly')
    expect(conservatoryOf(l, r).roof).toBe('poly')
    expect(underGlass(b, l, r)).toBe(true)
  })
})

describe('what hangs in one', () => {
  it('goes up and down with the roof, and comes back to the ceiling where the room is given one', () => {
    const { p: made, b: { id: bid }, l: { id: lid }, put } = house()
    const { id } = put()
    let p = settleAttics(structuredClone(made))
    const change = (fn: (d: typeof p, b: (typeof p)['buildings'][number], l: (typeof p)['buildings'][number]['levels'][number], r: (typeof p)['buildings'][number]['levels'][number]['rooms'][number]) => void) => {
      p = settleAttics(
        produce(p, (d) => {
          const x = findRoom(d, id)!
          fn(d, x.b, x.l, x.r)
        }),
        p,
      )
      return p.points.map((pt) => pt.h)
    }
    const head = (x: number, y: number) => headAt(p.buildings[0], p.buildings[0].levels[0], v(x, y))
    const [high, low] = [
      [6.5, 8.5],
      [6.5, 9.8],
    ] as const
    change((d) => {
      for (const [x, y] of [high, low]) addPoint(d, 'light', { buildingId: bid, levelId: lid, x, y, h: Math.round(head(x, y) * 1000) / 1000, angle: 0 })
      // one that hangs on a chain has a height of its own, and so has a socket in the wall of the house
      addPoint(d, 'light', { buildingId: bid, levelId: lid, x: 7, y: 8.5, h: 1.9, angle: 0 })
      addPoint(d, 'socket2', { buildingId: bid, levelId: lid, x: 5, y: 7.05, h: 0.45, angle: Math.PI / 2 })
    })
    expect(head(...high)).toBeGreaterThan(head(...low) + 0.3)
    const steeper = change((_d, _b, _l, r) => void (r.roof!.pitch = 40))
    expect(steeper[0]).toBeCloseTo(head(...high), 2)
    expect(steeper[1]).toBeCloseTo(head(...low), 2)
    expect(steeper.slice(2)).toEqual([1.9, 0.45])
    // slid along on the plan, from the middle to the gutter
    const slid = change((d) => void (d.points[0].y = 9.7))
    expect(slid[0]).toBeCloseTo(head(6.5, 9.7), 2)
    const flat = change((_d, _b, l, r) => makeSolid(l, r))
    expect(flat).toEqual([2.4, 2.4, 1.9, 0.45])
    const again = change((_d, b, l, r) => makeGlass(b, l, r))
    expect(again[1]).toBeCloseTo(head(...low), 2)
    expect(again.slice(2)).toEqual([1.9, 0.45])
  })

  it('stays under its own roof when the storey is given another height, and only the lights of the house go with the ceiling', () => {
    const { p: made, b, l, put } = house()
    put()
    const at = (x: number, y: number, h?: number) => ({ buildingId: b.id, levelId: l.id, x, y, h: h ?? Math.round(headAt(b, l, v(x, y)) * 1000) / 1000, angle: 0 })
    for (const q of [at(6.5, 8.5), at(7, 8.5, 1.9), at(2, 2)]) addPoint(made, 'light', q)
    let p = settleAttics(structuredClone(made))
    const [roof] = p.points.map((x) => x.h)
    expect(roof).toBeGreaterThan(2.6)
    for (const height of [2.7, 2.2, 2.4]) {
      p = settleAttics(produce(p, (d) => setStoreyHeight(d, d.buildings[0], d.buildings[0].levels[0], height)), p)
      expect(headAt(p.buildings[0], p.buildings[0].levels[0], v(6.5, 8.5)), `${height}`).toBeCloseTo(roof, 2)
      expect(p.points.map((x) => x.h), `${height}`).toEqual([roof, 1.9, height])
    }
  })
})

describe('making another of it', () => {
  it('has the same walls, doors and roof as the first has, the other way round where that is wanted, and leaves the way out of the house alone', () => {
    for (const mirror of [false, true])
      for (const style of STYLES) {
        const { p, l, put } = house()
        const r = put({ style, width: 3, depth: 2.5, colour: '#383e42' }, 3)
        const [doors, was] = [l.openings.length, JSON.stringify(r)]
        const id = copyRoom(p, r.id, { mirror, wiring: 'same' })!
        const c = l.rooms.find((x) => x.id === id)!
        expect(JSON.stringify(r), style).toBe(was)
        expect(conservatoryOf(l, c), style).toMatchObject({ style, width: 3, depth: 2.5, doors: 'french', roof: 'glass', colour: '#383e42' })
        expect(l.openings, style).toHaveLength(doors + 1)
        // and it is its own, to be altered without the first going with it
        expect(c.make).not.toBe(r.make)
        expect(c.roof).not.toBe(r.roof)
      }
  })

  it('stays at the foot of the house when the storey that it is on is copied', () => {
    const { p, b, l, q, put } = house({ storeys: 1 })
    const r = put()
    addPoint(p, 'light', { buildingId: b.id, levelId: l.id, ...q(6.5, 8.5), h: 2.6, angle: 0 })
    addPoint(p, 'light', { buildingId: b.id, levelId: l.id, ...q(2, 2), h: 2.4, angle: 0 })
    const made = copyFloor(p, b.id, l.id, { wiring: 'same' })
    const n = b.levels.find((x) => x.id === made)!
    expect(n.rooms.map((x) => x.type)).toEqual(['living', 'kitchen', 'hall', 'dining'])
    expect(glassWalls(n)).toHaveLength(0)
    // the door and the windows that are behind it are the house's, and those are copied
    expect(n.openings.map((o) => [o.kind, o.x, o.y])).toEqual(l.openings.slice(0, 3).map((o) => [o.kind, o.x, o.y]))
    expect(p.points.filter((x) => x.levelId === n.id)).toHaveLength(1)
    expect(underGlass(b, l, r)).toBe(true)
  })

  /** Two sockets and a switch on the wall of the house inside it, one on another wall of it, a light over the door that was there before it and the socket on the other side of the wall. */
  function wired(p: Project, b: Building, l: Level) {
    const at = (kind: string, x: number, y: number, angle: number, h = 0.45) => addPoint(p, kind, { buildingId: b.id, levelId: l.id, x, y, h, angle }).id
    const [out, back] = [Math.PI / 2, -Math.PI / 2]
    return { its: [at('socket2', 5.2, 7, out), at('socket2', 7.8, 7, out), at('switch1', 5.5, 7, out, 1.2), at('light', 6.5, 8.5, 0, 2.6)], theirs: [at('outside-light', 6.2, 7, out, 2.2), at('socket2', 5, 7, back)] }
  }

  it('has all that is fixed to the wall of the house in it, and nothing that is on the other side of that', () => {
    for (const mirror of [false, true]) {
      const { p, b, l, put } = house()
      const r = put({ width: 4, depth: 3 })
      wired(p, b, l)
      const n = p.points.length
      copyRoom(p, r.id, { mirror, wiring: 'same' })
      expect(p.points.slice(n).map((x) => x.kind)).toEqual(['socket2', 'socket2', 'switch1', 'light', 'outside-light'])
    }
  })

  it('takes them with it when it is dragged off, or the wall that they are on is moved, and the light over the door goes with the house', () => {
    const { p, b, l, put } = house()
    const r = put({ width: 4, depth: 3 })
    const { its, theirs } = wired(p, b, l)
    const y = (ids: string[]) => ids.map((id) => p.points.find((x) => x.id === id)!.y)
    // the room behind it made half a metre deeper
    const dining = l.rooms.find((x) => x.type === 'dining')!
    const i = dining.poly.findIndex((q, k) => q.y === 7 && dining.poly[(k + 1) % 4].y === 7)
    const hold = takeHold(p, b, l, dining, [i])
    reshapeRoom(p, l, hold, dining.poly.map((q) => (q.y === 7 ? v(q.x, 7.5) : q)))
    expect(y(its)).toEqual([7.5, 7.5, 7.5, 8.5])
    expect(y(theirs)).toEqual([7.5, 7.5])
    const c = goesWith(p, b, l, r)
    r.poly = r.poly.map((q) => v(q.x, q.y + 4))
    carryAll(p, l, c, v(0, 4))
    expect(y(its)).toEqual([11.5, 11.5, 11.5, 12.5])
    expect(y(theirs)).toEqual([7.5, 7.5])
  })

  it('leaves nothing of it on the outside of the storey that is copied from the one that it is on', () => {
    const { p, b, l, put } = house({ storeys: 1 })
    put({ width: 4, depth: 3 })
    wired(p, b, l)
    const made = copyFloor(p, b.id, l.id, { wiring: 'same' })
    expect(p.points.filter((x) => x.levelId === made).map((x) => x.kind)).toEqual(['socket2'])
  })

  it('goes with the building', () => {
    const { p, put } = house()
    put({ style: 'victorian' })
    const id = copyBuilding(p, p.buildings[0].id, { mirror: true, wiring: 'none' })
    const c = p.buildings.find((x) => x.id === id)!
    const r = c.levels[0].rooms.find((x) => x.make)!
    expect(conservatoryOf(c.levels[0], r)).toMatchObject({ style: 'victorian', width: 4, depth: 3, doors: 'french', roof: 'glass' })
    expect(roofForm(c)!.parts.filter((x) => x.room === r.id)).toHaveLength(1)
  })
})

describe('drawing a room as one', () => {
  /** The rooms that there are, and then one drawn as a conservatory. */
  const drawn = (rooms: Vec2[][], poly: Vec2[]) => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const l = b.levels[0]
    for (const x of rooms) addRoom(p, b.id, l.id, x, 'living')
    const r = addRoom(p, b.id, l.id, poly, 'conservatory')!
    syncSpaces(l)
    glassRoom(p, b, l, r)
    return { l, r }
  }
  const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
  it('has glass walls, a roof of glass and doors in the front of it, whatever shape it is and whichever way round it was drawn', () => {
    const house = box(0, 0, 9, 5)
    const shapes: [string, Vec2[], number, number][] = [
      ['at the back', box(2, 5, 6, 8), 4, 8],
      ['the other way round', box(2, 5, 6, 8).reverse(), 4, 8],
      ['with corners cut off', [v(2, 5), v(2, 7), v(3, 8), v(5, 8), v(6, 7), v(6, 5)], 4, 8],
      ['by itself', box(20, 20, 24, 23), 22, 23],
    ]
    for (const [what, poly, x, y] of shapes) {
      const { l, r } = drawn([house], poly)
      expect(r.make, what).toMatchObject({ glass: true, dwarf: USUAL.dwarf })
      expect(conservatoryOf(l, r).roof, what).toBe('glass')
      expect(l.openings, what).toHaveLength(1)
      expect(l.openings[0], what).toMatchObject({ kind: 'door', style: 'french' })
      expect(dist(l.openings[0], v(x, y)), what).toBeLessThan(0.01)
      expect(doorsIn(l, r), what).toHaveLength(1)
    }
  })
  it('has them in a side of it that is glass, and none where every side is a wall of the house', () => {
    // the garage is hard in front of it: out of the end that is open
    const { l, r } = drawn([box(0, 0, 9, 5), box(2, 8, 6, 12), box(-3, 5, 2, 8)], box(2, 5, 6, 8))
    expect(doorsIn(l, r)).toHaveLength(1)
    expect(dist(l.openings[0], v(6, 6.5))).toBeLessThan(0.01)
    const shut = drawn([box(0, 0, 9, 5), box(12, 0, 16, 5), box(9, -3, 12, 0), box(9, 5, 12, 8)], box(9, 0, 12, 5))
    expect(shut.l.openings).toHaveLength(0)
  })
})

describe('making a room that is there one of glass', () => {
  it('gives it glass walls and a roof of its own, and takes both away again', () => {
    const { p, b, l, q } = house()
    const r = addRoom(p, b.id, l.id, [q(1, 7), q(4, 7), q(4, 10), q(1, 10)], 'conservatory')!
    addOpening(p, b.id, l.id, { kind: 'window', ...q(2.5, 10), angle: 0, width: 1.2, height: 1.2, sill: 0.9 })
    const was = JSON.stringify([l.rooms, l.openings.slice(0, 3)])
    makeGlass(b, l, r)
    expect(glassWalls(l)).toHaveLength(3)
    expect(underGlass(b, l, r)).toBe(true)
    // the window that was in its wall is all window now, and those of the house are where they were
    expect(l.openings).toHaveLength(3)
    makeSolid(l, r)
    expect(glassWalls(l)).toHaveLength(0)
    expect(JSON.stringify([l.rooms, l.openings.slice(0, 3)])).toBe(was)
  })

  it('gives it doors out to the garden if it has none, and it is just as it was once its walls are solid again', () => {
    for (const turn of [0, 30]) {
      const { p: made, b, l, q } = house({ turn })
      const { id } = addRoom(made, b.id, l.id, [q(1, 7), q(4, 7), q(4, 10), q(1, 10)], 'conservatory')!
      const add = (kind: 'door' | 'window', x: number, y: number, side = 0) => addOpening(made, b.id, l.id, { kind, ...q(x, y), angle: ((turn + side) * Math.PI) / 180, width: 0.9, height: 1.2, sill: kind === 'door' ? 0 : 0.9 })!.id
      const [front, side] = [add('window', 2.5, 10), add('window', 4, 8.5, 90)]
      let p = produce(made, () => {})
      const on = (fn: (p: Project, b: Building, l: Level, r: Level['rooms'][number]) => void) => {
        p = produce(p, (d) => {
          const x = findRoom(d, id)!
          fn(d, x.b, x.l, x.r)
        })
        const x = findRoom(p, id)!
        return { ...x, has: x.l.openings.map((o) => o.id) }
      }
      const was = JSON.stringify(p.buildings)
      const glass = on(turnToGlass)
      expect(doorsIn(glass.l, glass.r), `${turn}`).toMatchObject([{ style: 'french' }])
      expect([glass.has.includes(front), glass.has.includes(side)]).toEqual([false, false])
      on((_p, _b, l, r) => makeSolid(l, r))
      expect(JSON.stringify(p.buildings), `${turn}`).toBe(was)
      // doors that somebody has chosen since stay, and only the window that they are in the place of is gone
      on(turnToGlass)
      on((p, b, l, r) => setDoors(p, b, l, r, 'bifold'))
      const back = on((_p, _b, l, r) => makeSolid(l, r))
      expect([back.has.includes(front), back.has.includes(side)]).toEqual([false, true])
      expect(back.l.openings.filter((o) => o.style === 'bifold')).toHaveLength(1)
      expect(back.r.had).toBeUndefined()
    }
    // one with a door of its own has that
    const { p, b, l, q } = house()
    const r = addRoom(p, b.id, l.id, [q(1, 7), q(4, 7), q(4, 10), q(1, 10)], 'conservatory')!
    const own = addOpening(p, b.id, l.id, { kind: 'door', ...q(4, 9), angle: Math.PI / 2, width: 0.9, height: 2, sill: 0 })!
    turnToGlass(p, b, l, r)
    expect(doorsIn(l, r).map((o) => o.id)).toEqual([own.id])
    makeSolid(l, r)
    expect(l.openings).toContain(own)
    // and one that never was anything else keeps the doors that it was drawn with
    const drawn = addRoom(p, b.id, l.id, [q(5, 7), q(8, 7), q(8, 10), q(5, 10)], 'conservatory')!
    glassRoom(p, b, l, drawn)
    const [door] = doorsIn(l, drawn)
    makeSolid(l, drawn)
    expect(l.openings).toContain(door)
  })

  it('has its windows again where its outside wall goes on past it as that of the next room', () => {
    for (const turn of [0, 30]) {
      const { p, b, l, q } = house({ turn })
      const has = () => new Map(l.openings.map((o) => [o.id, { ...o }]))
      const was = has()
      for (const r of [l.rooms[2], l.rooms[3]]) {
        turnToGlass(p, b, l, r)
        expect(has(), `${r.name} at ${turn}`).not.toEqual(was)
        makeSolid(l, r)
        expect(has(), `${r.name} at ${turn}`).toEqual(was)
      }
      // but not over what has been put in that wall since, or once there is another room on the other side of it
      turnToGlass(p, b, l, l.rooms[2])
      addOpening(p, b.id, l.id, { kind: 'window', ...q(2.6, 7), angle: (turn * Math.PI) / 180, width: 1.2, height: 1.2, sill: 0.9 })
      makeSolid(l, l.rooms[2])
      expect(l.openings.filter((o) => o.kind === 'window').map((o) => o.width)).toEqual([1.2, 1.2])
      turnToGlass(p, b, l, l.rooms[3])
      addRoom(p, b.id, l.id, [q(7, 7), q(9, 7), q(9, 10), q(7, 10)], 'store')
      makeSolid(l, l.rooms[3])
      expect(l.openings.some((o) => o.kind === 'window' && dist(o, q(8, 7)) < 0.01)).toBe(false)
    }
  })

  it('has them where they would have gone with it, if it was dragged or one side of it was pulled in the meantime', () => {
    for (const turn of [0, 30]) {
      const { p, b, l, q } = house({ turn })
      const r = addRoom(p, b.id, l.id, [q(1, 7), q(4, 7), q(4, 10), q(1, 10)], 'conservatory')!
      const add = (x: number, y: number, side = 0) => addOpening(p, b.id, l.id, { kind: 'window', ...q(x, y), angle: ((turn + side) * Math.PI) / 180, width: 0.9, height: 1.2, sill: 0.9 })!
      const [front, side] = [add(2.5, 10), add(4, 8.5, 90)]
      turnToGlass(p, b, l, r)
      const c = goesWith(p, b, l, r)
      r.poly = r.poly.map((x) => v(x.x + q(3, 0).x, x.y + q(3, 0).y))
      carryAll(p, l, c, q(3, 0))
      syncSpaces(l)
      syncSpaces(l, reshapeRoom(p, l, takeHold(p, b, l, r, [2]), [q(4, 7), q(7, 7), q(7, 11), q(4, 11)]))
      expect(doorsIn(l, r), `${turn}`).toHaveLength(1)
      makeSolid(l, r)
      // the doors that were put in for it go again, though they are not where they were put
      expect(l.openings.slice(3).map((o) => o.id), `${turn}`).toEqual([front.id, side.id])
      for (const [o, at] of [[front, q(5.5, 11)], [side, q(7, 8.5)]] as const) expect(dist(l.openings.find((x) => x.id === o.id)!, at), `${turn}`).toBeLessThan(0.001)
    }
  })

  it('leaves the roof alone where there is another storey on top of it', () => {
    const { b, l } = house()
    const r = l.rooms[3]
    makeGlass(b, l, r)
    expect(r.roof).toBeUndefined()
    expect(underGlass(b, l, r)).toBe(false)
    // what is inside the house is as it was: it is the outside walls of it that are glass
    expect(glassWalls(l).every((w) => w.out)).toBe(true)
  })

  it('makes one wall glass that was drawn by itself', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const l = b.levels[0]
    const at = [v(0, 0), v(5, 0), v(5, 4), v(0, 4)]
    const walls = at.map((a, i) => addWall(p, b.id, l.id, a, at[(i + 1) % 4])!)
    addOpening(p, b.id, l.id, { kind: 'window', x: 2.5, y: 0, angle: 0, width: 1.2, height: 1.2, sill: 0.9 })
    setWallMake(l, l.walls.find((w) => w.id === walls[0].id)!, { glass: true })
    expect(glassWalls(l)).toHaveLength(1)
    expect(l.openings).toHaveLength(0)
    expect(roomSides(l.rooms[0])).toHaveLength(4)
    expect(findRoom(p, l.rooms[0].id)?.r.source).toBe('walls')
  })
})
