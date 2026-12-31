import { produce } from 'immer'
import { beforeEach, describe, expect, it } from 'vitest'
import { dist, levelWalls, openingsOnWall, toSite, v } from '../geom/geom'
import { lanternsOver, openHead } from '../geom/glass'
import { postsOf } from '../geom/oneroof'
import { overlap, regionArea } from '../geom/regions'
import { roofForm } from '../geom/roof'
import { voidAbove } from '../geom/voids'
import { settleAttics } from './attic'
import { loadShelf, type PiecePart } from './library'
import { addBuilding, addLevel, addOpening, addRoom, newProject } from './ops'
import { addPiece, type Up } from './pieces'
import { leafOf, partHint, partInHand, partsFor, putUp, refit, takePart, type Part } from './putup'
import { BUILDING } from './shelf/parts'
import { useStore } from './store'
import type { Project, Vec2 } from './types'
import { hasUsual } from './usual'

const PIECES = BUILDING.flatMap((t) => (t.spec.t === 'part' && t.spec.of === 'piece' ? [{ ...t, spec: t.spec }] : []))
const piece = (id: string): PiecePart => PIECES.find((t) => t.id === id)!.spec

/** A house 9 m by 7 m, turned round by so many degrees, with a front door in the middle of y = 7 and a window each side of it. */
function house(storeys = 2, turn = 0) {
  const p = newProject('Test')
  const b = p.buildings[0]
  b.rotation = turn
  for (let i = 1; i < storeys; i++) addLevel(p, b.id, 'First')
  for (const l of b.levels) {
    addRoom(p, b.id, l.id, [v(0, 0), v(9, 0), v(9, 3.5), v(0, 3.5)], 'living', 'Living room')
    addRoom(p, b.id, l.id, [v(0, 3.5), v(9, 3.5), v(9, 7), v(0, 7)], 'hall', 'Hall')
  }
  const l = b.levels[0]
  const door = addOpening(p, b.id, l.id, { kind: 'door', x: 4.5, y: 7, angle: 0, width: 0.9, height: 2, sill: 0 })!
  const window = addOpening(p, b.id, l.id, { kind: 'window', x: 1.6, y: 7, angle: 0, width: 1.6, height: 1.2, sill: 0.9 })!
  b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
  const put = (o: PiecePart, x = 4.5, y = 7.2, name = 'It') => {
    const r = addPiece(p, { buildingId: b.id, levelId: l.id, at: v(x, y), site: toSite(b, v(x, y)) }, o, name, 'it')
    if (typeof r === 'string') throw new Error(r)
    return r
  }
  return { p, b, l, door, window, put }
}
/** Where what has been put up is. */
const placeOf = (p: Project, up: Up) => {
  const b = p.buildings.find((x) => (up.t === 'building' ? x.id === up.id : x.levels.some((l) => l.rooms.some((r) => r.id === up.id))))!
  return { b, l: b.levels[0], rooms: b.levels[0].rooms.filter((r) => r.built === 'it') }
}
const span = (list: Vec2[], k: 'x' | 'y') => [Math.min(...list.map((q) => q[k])), Math.max(...list.map((q) => q[k]))]

describe('a piece of a building off the shelf', () => {
  it('goes up on every sort of house, all of it where it can be seen, with each door and window of it in a wall and a roof over it', () => {
    for (const storeys of [1, 2])
      for (const turn of [0, 30])
        for (const t of PIECES) {
          const { p, b, put, l } = house(storeys, turn)
          const [was, had] = [l.rooms.length, l.openings.length]
          const up = put(t.spec)
          const what = `${t.id} on ${storeys} at ${turn}`
          const at = placeOf(p, up)
          expect(at.rooms.length, what).toBe(t.spec.rooms.length)
          expect(up.t, what).toBe(t.spec.against === 'open' ? 'building' : 'room')
          if (up.t === 'room') {
            // nothing of it is in the house, and all of it is against one wall
            expect(span(at.rooms.flatMap((r) => r.poly), 'y')[0], what).toBeCloseTo(7, 3)
            expect(l.rooms.length, what).toBe(was + t.spec.rooms.length)
            const mine = t.spec.openings ?? []
            expect(l.openings.length, what).toBeGreaterThanOrEqual(had + mine.length - (mine.some((o) => o.y === 0) ? 2 : 0))
          } else {
            expect(p.buildings, what).toHaveLength(2)
            expect(at.l.openings, what).toHaveLength(t.spec.openings?.length ?? 0)
            expect(regionArea(overlap([[at.rooms[0].poly.map((q) => toSite(at.b, q))]], [[[v(0, 0), v(9, 0), v(9, 7), v(0, 7)].map((q) => toSite(b, q))]])), what).toBe(0)
          }
          // each is in one wall, all of it, and none of them is in another
          const walls = levelWalls(at.l)
          for (const o of at.l.openings) {
            const on = walls.filter((w) => openingsOnWall(at.l, w).some((x) => x.o.id === o.id))
            expect(on.length, `${what}: ${o.kind} ${o.style}`).toBeGreaterThan(0)
            const others = at.l.openings.filter((x) => x.id !== o.id && Math.abs(x.angle - o.angle) < 0.01 && dist(x, o) < (x.width + o.width) / 2 - 0.02 && Math.abs((x.x - o.x) * -Math.sin(o.angle) + (x.y - o.y) * Math.cos(o.angle)) < 0.05)
            expect(others.map((x) => x.style), `${what}: ${o.kind} ${o.style}`).toEqual([])
          }
          const form = roofForm(at.b)!
          const parts = form.parts.filter((x) => (up.t === 'room' ? !!x.room : true))
          expect(parts.length, what).toBeGreaterThanOrEqual(1)
        }
  })

  it('puts a porch over the door that is near, and a bay where a window is, but takes no door away', () => {
    const { l, door, window, put } = house()
    put(piece('porch-open'), 3.2)
    const porch = l.rooms.at(-1)!
    expect(porch.open).toBe(true)
    expect(span(porch.poly, 'x')).toEqual([3.5, 5.5])
    expect(postsOf(l, porch)).toHaveLength(2)
    put(piece('bay-splayed'), 1.2)
    const bay = l.rooms.at(-1)!
    // as near to the middle of the window as the end of the wall lets it be
    expect(span(bay.poly, 'x')).toEqual([0.3, 2.9])
    // it is part of the room that it opens off, which has the light and the sockets
    expect(l.rooms.filter(hasUsual).map((r) => r.name)).toEqual(['Living room', 'Hall'])
    expect(l.openings.some((o) => o.id === window.id)).toBe(false)
    expect(l.openings.some((o) => o.id === door.id)).toBe(true)
    expect(l.openings.filter((o) => o.kind === 'gap')).toHaveLength(1)
  })

  it('puts a bay beside a door and not across it, smaller if it has to be, and a porch clear of the window next to its door', () => {
    // asked for right on the door it goes to one side, with a way into it from the room
    const { l, door, put } = house()
    l.openings = [door]
    put(piece('bay-square'), 4.6)
    const [x0, x1] = span(l.rooms.at(-1)!.poly, 'x')
    expect(x1 - x0).toBeCloseTo(2.4, 3)
    expect(x0).toBeGreaterThan(4.95)
    expect(l.openings.filter((o) => o.kind === 'gap')).toMatchObject([{ width: 2 }])
    expect(l.openings.some((o) => o.id === door.id)).toBe(true)

    // a window between a door and the corner of the house has two metres to spare, which a bay of 2.6 m has to make do with
    const tight = house()
    tight.door.x = 6.5
    Object.assign(tight.window, { x: 8, width: 1.2 })
    tight.put(piece('bay-splayed'), 6.8)
    const [a0, a1] = span(tight.l.rooms.at(-1)!.poly, 'x')
    expect([a0 > 6.95, a1 <= 9.0001, a1 - a0 < 2.1, a1 - a0 > 1.5]).toEqual([true, true, true, true])
    expect(tight.l.openings.map((o) => o.kind).sort()).toEqual(['door', 'gap', 'window', 'window', 'window'])
    const way = tight.l.openings.find((o) => o.kind === 'gap')!
    expect([way.x - way.width / 2 > a0, way.x + way.width / 2 < a1]).toEqual([true, true])
    // and those in its sides are in line with them
    for (const o of tight.l.openings.filter((x) => x.y > 7.05 && x.y < 7.6)) expect(levelWalls(tight.l).some((w) => openingsOnWall(tight.l, w).some((x) => x.o.id === o.id)), `${o.x}`).toBe(true)

    for (const [at, walled] of [[6.02, true], [4.5, false]] as const) {
      const one = house()
      Object.assign(one.window, { x: at, width: 1.2 })
      one.put(piece('porch-brick'), 4.5)
      const [p0, p1] = span(one.l.rooms.at(-1)!.poly, 'x')
      // its walls are clear of the window beside it, and the door is inside it still
      if (walled) expect([p1 < 5.42, p0 < 4.0, p1 > 4.99]).toEqual([true, true, true])
      else expect((p0 + p1) / 2).toBeCloseTo(4.5, 3)
    }
  })

  it('is made a little smaller to go where there is not quite the room, and says so in words where there is none', () => {
    const { p, b, l } = house()
    // a way out from the back between two wings, four metres across
    addRoom(p, b.id, l.id, [v(0, 7), v(2.5, 7), v(2.5, 10), v(0, 10)], 'store')
    addRoom(p, b.id, l.id, [v(6.5, 7), v(9, 7), v(9, 10), v(6.5, 10)], 'store')
    const at = { buildingId: b.id, levelId: l.id, at: v(4.5, 7.2), site: v(4.5, 7.2) }
    const up = addPiece(p, at, piece('orangery'), 'Orangery', 'it') as Up
    expect(span(placeOf(p, up).rooms[0].poly, 'x')).toEqual([2.5, 6.5])
    const before = JSON.stringify(p)
    expect(addPiece(p, { ...at, at: v(4.5, 11.2) }, piece('steel-unit'), 'Unit')).toMatchObject({ t: 'building' })
    const q = JSON.parse(before) as Project
    expect(addPiece(q, { ...at, at: v(1.2, 10.1) }, piece('orangery'), 'Orangery')).toBe('That wall is too short for it')
    expect(addPiece(q, { ...at, buildingId: 'none' }, piece('orangery'), 'Orangery')).toBe('Tap the outside wall that it goes against')
    const none = newProject('Test')
    expect(addPiece(none, { buildingId: none.buildings[0].id, levelId: none.buildings[0].levels[0].id, at: v(2, 2), site: v(2, 2) }, piece('orangery'), 'Orangery')).toBe('There is no wall yet for it to go against')
    expect(JSON.stringify(q)).toBe(before)
  })

  it('stands by itself square to the house, clear of it, and has a name of its own', () => {
    const { p, b, put } = house(1, 30)
    // asked for on the house itself, it is moved out from the wall there
    const one = placeOf(p, put(piece('garage-single'), 8.7, 3, 'Garage'))
    const two = placeOf(p, put(piece('garage-single'), 14, 3, 'Garage'))
    expect(p.buildings.map((x) => x.name)).toEqual(['Main building', 'Garage', 'Garage 2'])
    for (const x of [one, two]) expect(Math.abs(Math.sin(((x.b.rotation - 30) * Math.PI) / 90))).toBeLessThan(1e-3)
    const prints = [b, one.b, two.b].map((x) => x.levels[0].rooms.map((r) => [r.poly.map((q) => toSite(x, q))]))
    expect(regionArea(overlap(prints[0], prints[1]))).toBe(0)
    expect(regionArea(overlap(prints[1], prints[2]))).toBe(0)
    // the way that the front door of the house looks, for a car; and towards the house, for whoever walks to it
    expect(one.b.rotation).toBeCloseTo(30)
    const shed = placeOf(p, put(piece('garden-shed'), 4, 13, 'Shed'))
    expect(Math.abs(shed.b.rotation - 30)).toBeCloseTo(180)
    expect(shed.l.height).toBe(1.95)
    expect(shed.b.clad).toBe('timber-shed')
    // boards on a frame are not so thick as brick
    expect(new Set(levelWalls(shed.l).map((w) => w.thickness))).toEqual(new Set([0.07]))
  })

  it('has a roof on posts where that is all there is to it, whatever sort of roof it is', () => {
    for (const kind of ['flat', 'mono', 'gable', 'hip'] as const) {
      const { p, put } = house()
      const made = placeOf(p, put({ of: 'piece', against: 'open', rooms: [{ name: 'Carport', type: 'outdoor', unwalled: true, poly: [v(-1.5, 0), v(1.5, 0), v(1.5, 5), v(-1.5, 5)] }], roof: { kind, pitch: 10, overhang: 0.1 } }, 4.5, 14))
      const form = roofForm(made.b)!
      expect(form.parts.map((x) => x.room), kind).toEqual([made.rooms[0].id])
      expect(postsOf(made.l, made.rooms[0]).length, kind).toBeGreaterThanOrEqual(4)
      expect(openHead(made.b, made.l, v(1.5, 2.5)), kind).toBeGreaterThan(2)
    }
  })

  it('looks to the house from down the garden, and not to the shed beside it', () => {
    const { p, put } = house(1)
    put(piece('garden-shed'), 4.5, 13, 'Shed')
    const next = placeOf(p, put(piece('glasshouse'), 8.4, 13.2, 'Greenhouse'))
    expect(next.b.rotation).toBeCloseTo(180)
  })

  it('is the building that is waiting to be drawn, on a job with nothing in it or when that one is being drawn on', () => {
    const p = newProject('Test')
    const [b] = p.buildings
    const at = { site: v(3, 3) }
    expect(addPiece(p, at, piece('garage-single'), 'Garage', 'it')).toMatchObject({ t: 'building', id: b.id, name: 'Garage' })
    expect(p.buildings).toHaveLength(1)
    // now that there is something in it, the next is another
    addPiece(p, at, piece('garden-shed'), 'Shed', 'it')
    expect(p.buildings.map((x) => x.name)).toEqual(['Garage', 'Shed'])
    const third = addBuilding(p, 'Building 3')
    expect(addPiece(p, { ...at, buildingId: b.id }, piece('workshop'), 'Workshop', 'it')).toMatchObject({ name: 'Workshop' })
    expect(p.buildings).toHaveLength(4)
    expect(addPiece(p, { ...at, buildingId: third.id }, piece('garden-room'), 'Garden room', 'it')).toMatchObject({ id: third.id })
    expect(p.buildings).toHaveLength(4)
  })

  it('goes over a patio, but not through a carport or a garage that stands there', () => {
    const { p, b, l, put } = house(1)
    const patio = addRoom(p, b.id, l.id, [v(0, 7), v(9, 7), v(9, 11), v(0, 11)], 'other', 'Patio')!
    patio.open = true
    put(piece('orangery'), 2.5)
    expect(l.rooms.at(-1)).toMatchObject({ built: 'it' })
    const at = (y: number) => ({ buildingId: b.id, levelId: l.id, at: v(9.2, y), site: v(9.2, y) })
    addPiece(p, at(3.5), piece('carport'), 'Carport', 'it')
    expect(addPiece(p, at(3.5), piece('garage-attached'), 'Garage')).toBe('There is not the room for it there')
    const { p: q, b: c, l: m } = house(1)
    addPiece(q, { site: v(14, 3.5) }, piece('garage-double'), 'Garage')
    const wide = addPiece(q, { buildingId: c.id, levelId: m.id, at: v(9.2, 3.5), site: v(9.2, 3.5) }, piece('kitchen-extension'), 'Extension', 'it')
    const [x0, x1] = span(m.rooms.at(-1)!.poly, 'x')
    expect(wide).toMatchObject({ t: 'room' })
    expect(x1 - x0).toBeLessThan(3)
    const garage = q.buildings[1]
    expect(regionArea(overlap([[m.rooms.at(-1)!.poly]], garage.levels[0].rooms.map((r) => [r.poly.map((s) => toSite(garage, s))])))).toBe(0)
  })

  it('has a lantern of glass standing in a flat roof, open to the room under it, and no void there', () => {
    const { p, b, l, put } = house(2)
    put(piece('orangery'))
    const form = roofForm(b)!
    const lantern = form.parts.find((x) => x.lantern !== undefined)!
    expect(form.parts[lantern.lantern!].roof.kind).toBe('flat')
    expect(form.parts.indexOf(lantern)).toBe(form.parts.length - 1)
    const ring = lanternsOver(b, l)[0]
    const flat = form.flats.find((f) => f.part === lantern.lantern)!
    expect(flat.region).toHaveLength(2)
    const middle = v((ring[0].x + ring[2].x) / 2, (ring[0].y + ring[2].y) / 2)
    expect(openHead(b, l, middle)!).toBeGreaterThan(l.height + 0.4)
    expect(openHead(b, l, v(ring[0].x - 0.4, ring[0].y - 0.4))).toBeUndefined()
    expect(voidAbove(b, l)?.wells).toContainEqual(ring)
    settleAttics(p)
    expect(b.roofParts ?? []).toEqual([])
  })
})

describe('taking one off the shelf', () => {
  const S = () => useStore.getState()
  const level = () => S().project!.buildings[0].levels[0]
  beforeEach(async () => {
    await loadShelf()
    const { p, b, l } = house()
    useStore.setState({ project: produce(p, () => {}), past: [], future: [] })
    S().setUi({ tool: 'select', placePart: undefined, buildingId: b.id, levelId: l.id })
  })
  const here = () => ({ buildingId: S().ui.buildingId, levelId: S().ui.levelId })

  it('takes up the tool that each goes in with, and puts it back when another is taken up', () => {
    for (const [id, tool] of [['door-front-red', 'door'], ['garage-roller-grey', 'garage'], ['window-sash-bars', 'window'], ['cons-gable', 'part'], ['carport', 'part']] as const) {
      expect(takePart(id)).toBe(true)
      expect([S().ui.tool, S().ui.placePart, partInHand()?.id], id).toEqual([tool, id, id])
    }
    S().setUi({ tool: 'measure' })
    expect(partInHand()).toBeUndefined()
    expect(takePart('no-such-thing')).toBe(false)
    expect(S().ui.tool).toBe('part')
    expect(putUp(v(4.5, 7.2), null, here())).toBeUndefined()
    expect(S().past).toHaveLength(0)
  })

  it('puts it up in one step to undo, and remembers which it is', () => {
    const before = S().project
    for (const id of ['cons-gable-grey', 'porch-brick', 'garage-double']) {
      takePart(id)
      const up = putUp(v(4.5, 7.2), null, here())
      expect(up, id).toBeDefined()
      expect(S().ui.tool).toBe('select')
      const all = S().project!.buildings.flatMap((b) => b.levels.flatMap((l) => l.rooms))
      expect(all.filter((r) => r.built === id), id).toHaveLength(1)
      S().undo()
      expect(S().project!.buildings, id).toEqual(before!.buildings)
    }
  })

  it('puts a conservatory where it is tapped on a job with nothing drawn yet, on the plan and in 3D alike', () => {
    for (const from of ['plan', '3D']) {
      const p = newProject('Test')
      useStore.setState({ project: produce(p, () => {}), past: [], future: [] })
      S().setUi({ tool: 'conservatory', placePart: undefined, buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id })
      expect(partHint(), from).toBe('Tap where it goes')
      expect(putUp(v(3, 3), null, from === 'plan' ? here() : undefined)?.name, from).toBe('Conservatory')
      // the next one has the first to mind, and a wall to be against
      S().setUi({ tool: 'conservatory' })
      expect(partHint(), from).toBeUndefined()
      S().undo()
      expect(S().project!.buildings, from).toEqual(p.buildings)
    }
  })

  it('has every door and window there is on it as something that can be put into a wall', () => {
    const leaves = partsFor(undefined, undefined).filter((t) => t.spec.of === 'door' || t.spec.of === 'window')
    expect(leaves.length).toBeGreaterThan(50)
    for (const t of leaves as Part[]) {
      const { l, door, window } = house()
      const leaf = leafOf(t)!
      const o = leaf.kind === 'door' ? door : window
      refit(l, o, leaf)
      expect([o.kind, o.style, o.lib, o.colour], t.id).toEqual([leaf.kind, leaf.style, t.id, leaf.made.colour])
      expect(o.sill + o.height, t.id).toBeLessThanOrEqual(l.height - 0.04)
      expect(level().openings.length).toBe(2)
    }
  })
})
