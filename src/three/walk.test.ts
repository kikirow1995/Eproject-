import { describe, expect, it } from 'vitest'
import { stairCount, stairLayout, stairRise, toSite, v } from '../geom/geom'
import { addAsset, addLevel, addOpening, addPoint, addRoom, addStair, addWall, newProject } from '../model/ops'
import { addGround } from '../model/ground'
import { asStyle } from '../model/openstyles'
import { assetFrom, type LibThing, loadShelf, type ModelSpec, shelfNow } from '../model/library'
import { ensureGrounds } from '../model/site'
import type { Building, Opening, Project, Vec2 } from '../model/types'
import { CRAWL, STEP, fenceBays, fencesOf, inTheWay, nearest, outsideOf, solidsOf, standingAt, startOnGrounds, stepTo, underFlight, wallsOf, type Barrier, type Walker } from './walk'

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
/** One room with a door in its bottom side, and another over it. */
function house() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, box(0, 0, 8, 6), 'living')
  const up = b.levels[1] ?? addLevel(p, b.id)!
  addRoom(p, b.id, up.id, box(0, 0, 8, 6), 'bedroom')
  return { p, b, g, up }
}
const barriers = (p: Project): Barrier[] => [...p.buildings.flatMap((b) => b.levels.flatMap((l) => wallsOf(b, l))), ...fencesOf(p), ...solidsOf(p, { points: true, assets: true, furniture: true }, () => true)]
/** Walk straight towards a place in short steps, as the viewer does. */
function walk(p: Project, w: Walker, to: Vec2, steps = 200): Walker {
  const all = barriers(p)
  for (let i = 0; i < steps; i++) {
    const dx = to.x - w.x
    const dz = to.y - w.z
    const L = Math.hypot(dx, dz)
    if (L < 0.02) break
    const k = Math.min(0.1, L) / L
    const next = stepTo(p, w, w.x + dx * k, w.z + dz * k, all)
    if (!next) break
    w = next
  }
  return w
}
const outdoors = (b: Building, x: number, z: number, y = 0): Walker => ({ x, z, y, buildingId: b.id, levelId: b.levels[0].id })

describe('stairs', () => {
  for (const steps of [3, 4, 5, 13, undefined])
    it(`climbs a flight of ${steps ?? 'the usual number of'} steps and comes down again`, () => {
      const { p, b, g, up } = house()
      const st = addStair(p, b.id, g.id, { x: 1, y: 3, angle: 0, steps, going: steps && steps < 6 ? 0.5 : 0.22 })!
      const rise = stairRise(b, g, st)
      const lay = stairLayout(st, stairCount(st, rise))
      if (steps && steps < 5) expect(rise / lay.n).toBeGreaterThan(STEP)
      const beyond = v(lay.head.x + 0.5, 3)
      const top = walk(p, outdoors(b, 0.5, 3), beyond)
      expect(top.levelId).toBe(up.id)
      expect(top.y).toBeCloseTo(up.elevation)
      const down = walk(p, top, v(0.5, 3))
      expect(down.levelId).toBe(g.id)
      expect(down.y).toBeCloseTo(0)
      expect(down.x).toBeCloseTo(0.5, 1)
    })

  it('can be gone in under, stooping, as far as there is room to crawl', () => {
    const { p, b, g } = house()
    const st = addStair(p, b.id, g.id, { x: 1, y: 3, angle: 0 })!
    const lay = stairLayout(st, stairCount(st, stairRise(b, g, st)))
    // in from beyond the top of the flight, back towards its foot
    const w = walk(p, outdoors(b, lay.head.x + 0.8, 3), v(1.1, 3))
    expect(w.levelId).toBe(g.id)
    expect(w.y).toBe(0)
    const head = underFlight(b, g, v(w.x, w.z))
    expect(head).toBeGreaterThanOrEqual(CRAWL)
    expect(head).toBeLessThan(CRAWL + 0.3)
    // stood there, it is known to be low; out in the room it is not
    expect(standingAt(p, w.x, w.z, b.id).find((c) => c.y === 0)?.head).toBeCloseTo(head)
    expect(standingAt(p, 6, 1, b.id).find((c) => c.y === 0)?.head).toBeUndefined()
    // no way in at the low end, where there is no room at all: but there is a floor there to measure from
    expect(standingAt(p, 1.3, 3, b.id).some((c) => c.y === 0)).toBe(false)
    expect(standingAt(p, 1.3, 3, b.id, true).some((c) => c.y === 0)).toBe(true)
  })

  it('does not step off the edge of an upper floor', () => {
    const { p, b, g, up } = house()
    addStair(p, b.id, g.id, { x: 1, y: 3, angle: 0 })
    // beside the well, walking across it part-way along where the flight below is well down
    const w = walk(p, { x: 1.6, z: 1.5, y: up.elevation, buildingId: b.id, levelId: up.id }, v(1.6, 4.5))
    expect(w.y).toBeCloseTo(up.elevation)
    expect(w.z).toBeLessThan(3)
  })
})

describe('what is in the way', () => {
  it('stops at a wall and goes through a doorway', () => {
    const { p, b, g } = house()
    expect(walk(p, outdoors(b, 4, 3), v(4, 9)).z).toBeLessThan(6)
    addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 6, angle: 0, width: 0.9, height: 2, sill: 0 })
    expect(walk(p, outdoors(b, 4, 3), v(4, 9)).z).toBeCloseTo(9, 1)
  })

  it('stops so far off the face of a wall that it is still seen, however thick that is, and gets through a narrow door in it', () => {
    for (const thickness of [0.22, 0.3, 0.45, 0.6]) {
      const { p, b, g } = house()
      if (thickness > 0.22) Object.assign(addWall(p, b.id, g.id, v(0, 6), v(8, 6))!, { thickness })
      const off = thickness / 2 + 0.129
      expect(walk(p, outdoors(b, 4, 3), v(4, 9)).z, `${thickness}`).toBeLessThan(6 - off)
      expect(walk(p, outdoors(b, 4, 9), v(4, 3)).z, `${thickness}`).toBeGreaterThan(6 + off)
      expect(walk(p, outdoors(b, 4, 3), v(4, 9)).z, `${thickness}`).toBeGreaterThan(6 - off - 0.05)
      const door = addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 6, angle: 0, width: 0.6, height: 2, sill: 0 })!
      expect(walk(p, outdoors(b, 4, 3), v(4, 9)).z, `${thickness}`).toBeCloseTo(9, 1)
      expect(walk(p, outdoors(b, 4, 9), v(4, 3)).z, `${thickness}`).toBeCloseTo(3, 1)
      // along the wall and past the doorway, never put to one side by more than a step
      const all = barriers(p)
      let at = outdoors(b, 2, 5.5)
      for (let i = 0; i < 80; i++) {
        const next = stepTo(p, at, at.x + 0.05, at.z + 0.03, all)!
        expect(Math.hypot(next.x - at.x, next.z - at.z), `${thickness} at ${at.x}`).toBeLessThan(0.12)
        at = next
      }
      expect(at.x).toBeGreaterThan(5)
      // a door in sections is behind the wall when it is shut
      Object.assign(door, asStyle('sectional'))
      expect(walk(p, outdoors(b, 4, 3), v(4, 9)).z, `${thickness}`).toBeLessThan(6 - off - 0.1)
      door.open = 1
      expect(walk(p, outdoors(b, 4, 3), v(4, 9)).z, `${thickness}`).toBeCloseTo(9, 1)
    }
  })

  it('stops at a door that is shut, and goes through what is open of one', () => {
    const { p, b, g } = house()
    const door = addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 6, angle: 0, width: 0.9, height: 2, sill: 0 })!
    /** Whether anybody walking straight at it, so far along the wall, is out of doors at the end of it. */
    const out = (o: Partial<Opening>, x = 4) => {
      for (const k of ['style', 'open', 'panels', 'hinge'] as const) delete door[k]
      // as it is in the app, where a job that has been changed is another one
      const now = { ...g, openings: [Object.assign(door, o)] }
      b.levels = [now, ...b.levels.slice(1)]
      return walk(p, outdoors(b, x, 3), v(x, 9)).z > 6.5
    }
    expect([out({ open: 0 }), out({ open: 0.1 }), out({ open: 0.6 }), out({ open: 1 })]).toEqual([false, false, true, true])
    // a garage door is shut when it goes in, and has to be over their heads
    const garage = asStyle('upover')
    expect([out(garage), out({ ...garage, open: 0.5 }), out({ ...garage, open: 1 })]).toEqual([false, false, true])
    // of a door that slides half of it is glass still, at the side that it is hung on
    const sliding = asStyle('sliding')
    expect([out(sliding, 3.4), out(sliding, 4.6), out({ ...sliding, open: 0 }, 4.6), out({ ...sliding, hinge: 'other' }, 3.4), out({ ...sliding, hinge: 'other' }, 4.6)]).toEqual([false, true, false, true, false])
    // one that folds is out of the way but for what stands at the side
    const bifold = asStyle('bifold')
    expect([out(bifold, 3.2), out(bifold, 5.2), out({ ...bifold, open: 0 }, 5.2)]).toEqual([true, true, false])
    const stable = asStyle('stable')
    expect([out(stable), out({ ...stable, open: 0.5 }), out({ ...stable, open: 1 })]).toEqual([true, false, true])
  })

  it('does not let anyone squeezed between a wall and something stood askew by it out through the wall', () => {
    // each of these went through: a machine by the wall at y = 6, and somebody making for the gap behind it
    for (const [w, d, y, angle, turn, x, z] of [
      [1.867, 0.597, 5.544, 0.268, 0.504, 2.17, 5.643],
      [1.849, 0.747, 5.299, 0.184, 0.949, 2.617, 5.741],
      [1.309, 0.572, 5.45, 0.216, 0.368, 2.564, 5.722],
      [2.112, 1.79, 4.828, 0.157, 0.5, 2.781, 5.715],
      [2.227, 1.091, 5.181, 0.068, 0.909, 2.346, 5.685],
      [1.76, 1.737, 4.889, 0.32, 0.563, 2.739, 5.265],
    ]) {
      const { p, b, g } = house()
      addAsset(p, { buildingId: b.id, levelId: g.id, x: 4, y, h: 0, angle }, 'Machine', 'other', { w, d, ht: 1.5 })
      const all = barriers(p)
      let at = outdoors(b, x, z)
      // the longest paces a walk is ever taken in
      for (let i = 0; i < 50; i++) at = stepTo(p, at, at.x + Math.cos(turn) * 0.12, at.z + Math.sin(turn) * 0.12, all) ?? at
      expect(at.z).toBeLessThan(6)
    }
  })

  it('goes round a bookcase and past the end of a sofa, and round neither when they are not to be seen', async () => {
    await loadShelf()
    for (const [id, stops] of [['bookcase-tall', true], ['sofa-3', false]] as const) {
      const { p, b, g } = house()
      const { name, kind, ...as } = assetFrom(shelfNow().get(id) as LibThing & { spec: ModelSpec })
      addAsset(p, { buildingId: b.id, levelId: g.id, x: 4, y: 3, h: 0, angle: 0 }, name, kind, as)
      const show = { points: true, assets: true, furniture: true }
      expect(solidsOf(p, show, () => true), id).toHaveLength(stops ? 1 : 0)
      const w = walk(p, outdoors(b, 4, 1.5), v(4, 5))
      if (stops) expect(w.z, id).toBeLessThan(3)
      else expect(w.z, id).toBeCloseTo(5, 1)
      expect(solidsOf(p, { ...show, furniture: false }, () => true)).toEqual([])
      // two of them stood close leave a way between for somebody to get through
      if (stops) expect(solidsOf(p, show, () => true)[0].r).toBeLessThan(0.21)
      // before the library has come it may be anything, and nobody is to be shut in by a rug
      p.assets[0].lib = 'not-here-yet'
      expect(solidsOf(p, show, () => true)).toEqual([])
    }
  })

  it('stops at a fence, a hedge and a garden wall, and steps over an edging', () => {
    for (const [kind, tall, stops] of [['fence', 1.8, true], ['hedge', 1.5, true], ['gwall', 0.9, true], ['gwall', 0.3, false]] as const) {
      const { p, b } = house()
      ensureGrounds(p)
      addGround(p, kind, [v(-10, 10), v(20, 10)], { level: tall })
      const w = walk(p, outdoors(b, 4, 8), v(4, 13))
      if (stops) expect(w.z, kind).toBeLessThan(10)
      else expect(w.z, kind).toBeCloseTo(13, 1)
    }
  })

  it('follows a fence over the ground it stands on', () => {
    const { p } = house()
    ensureGrounds(p)
    addGround(p, 'lawn', box(0, 8, 12, 16), { level: 1 })
    const f = addGround(p, 'fence', [v(-10, 10), v(10, 10)], { level: 1.8 })
    const bays = fenceBays(p, f)
    expect(bays[0]).toMatchObject({ base: 0, top: 1.8, last: false })
    expect(bays[bays.length - 1]).toMatchObject({ base: 1, top: 2.8, last: true })
  })

  it('stops at another building’s walls from raised ground too, but not at a storey overhead', () => {
    const { p, b } = house()
    const other = structuredClone(b)
    other.id = 'other'
    other.origin = v(b.origin.x, b.origin.y + 20)
    other.levels.forEach((l) => (l.id = `other-${l.id}`))
    p.buildings.push(other)
    ensureGrounds(p)
    addGround(p, 'lawn', box(-5, 7, 15, 40), { level: 1.2 })
    const from = toSite(b, v(4, 15))
    const w = walk(p, { ...outdoors(b, from.x, from.y, 1.2) }, toSite(b, v(4, 23)))
    expect(w.z).toBeLessThan(toSite(b, v(4, 20)).y)
    const upper = { ...wallsOf(other, other.levels[1])[0] }
    expect(inTheWay(upper, { y: 0, buildingId: b.id, levelId: b.levels[0].id })).toBe(false)
  })

  it('stops at a lamp post and at a cylinder on the floor, but not at one on the wall, and lets anyone put down inside one walk out', () => {
    const { p, b, g } = house()
    addAsset(p, { buildingId: b.id, levelId: g.id, x: 4, y: 3, h: 0, angle: 0 }, 'Cylinder', 'other', { w: 0.6, d: 0.6, ht: 1.5 })
    expect(walk(p, outdoors(b, 1, 3), v(7, 3)).x).toBeLessThan(4)
    expect(walk(p, outdoors(b, 4, 3.05), v(4, 5)).z).toBeCloseTo(5, 1)
    p.assets[0].h = 1.4
    expect(walk(p, outdoors(b, 1, 3), v(7, 3)).x).toBeCloseTo(7, 1)
    const gr = ensureGrounds(p)
    addPoint(p, 'lamp-post', { buildingId: gr.id, levelId: gr.levels[0].id, x: 4, y: 12, h: 0.6, angle: 0 })
    expect(walk(p, outdoors(b, 4, 9), v(4, 15)).z).toBeLessThan(12)
  })

  it('walks through everything when asked to', () => {
    const { p, b } = house()
    const w = stepTo(p, outdoors(b, 4, 5.8), 4, 5.9, barriers(p), true)
    expect(w?.z).toBe(5.9)
  })
})

describe('where to start', () => {
  it('steps out to the side with the door, on the ground as it lies there', () => {
    const { p, b, g } = house()
    addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 0, angle: 0, width: 0.9, height: 2, sill: 0 })
    ensureGrounds(p)
    addGround(p, 'lawn', box(-20, -40, 30, -1), { level: 1.5 })
    const s = outsideOf(p, b, barriers(p))!
    expect(s.at.y).toBeLessThan(b.origin.y)
    expect(s.y).toBe(1.5)
  })

  it('steps out to the side with a door for people, and to a garage door only where there is no other', () => {
    const { p, b, g } = house()
    addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 0, angle: 0, ...asStyle('sectional') })
    expect(outsideOf(p, b, barriers(p))!.at.y).toBeLessThan(b.origin.y)
    b.levels = [{ ...g }, ...b.levels.slice(1)]
    addOpening(p, b.id, g.id, { kind: 'door', x: 4, y: 6, angle: 0, width: 0.9, height: 2, sill: 0 })
    expect(outsideOf(p, b, barriers(p))!.at.y).toBeGreaterThan(b.origin.y + 6)
  })

  it('does not step out into the house next door', () => {
    const { p, b } = house()
    const far = outsideOf(p, b, barriers(p))!.at
    const other = structuredClone(b)
    other.id = 'other'
    other.origin = v(far.x - 4, far.y - 3)
    other.levels.forEach((l) => (l.id = `other-${l.id}`))
    p.buildings.push(other)
    const s = outsideOf(p, b, barriers(p))!
    const on = standingAt(p, s.at.x, s.at.y, b.id)
    expect(on).toHaveLength(1)
    expect(on[0].out).toBe(true)
  })

  it('starts a walk round a garden with no road out in the garden, not in the house or the pond', () => {
    const { p, b } = house()
    const g = ensureGrounds(p)
    addGround(p, 'lawn', box(-5, -5, 14, 20))
    addGround(p, 'pond', box(-4, 7, 13, 11))
    const s = startOnGrounds(p, g, barriers(p))!
    const on = standingAt(p, s.at.x, s.at.y, b.id)
    expect(on.every((c) => c.out)).toBe(true)
    expect(nearest(on, 0)!.y).toBe(0)
    expect(s.buildingId).toBe(g.id)
  })
})
