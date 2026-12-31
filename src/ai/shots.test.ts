import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { CONSERVATORIES } from '../model/conservatory'
import { loadShelf, shelfNow, type LibThing, type ModelSpec, type PartSpec } from '../model/library'
import { STYLES } from '../model/openstyles'
import { readThing } from '../model/readthing'
import { surfaceFrom } from '../model/surfaces'
import type { Vec3 } from '../model/types'
import { frontDoor } from '../three/look'
import { nearestTo } from '../three/photos'
import { PART_EXAMPLES } from './makingRules'
import { indoors, pair, setUp, shotOf, swatches } from './shots'

const model = (parts: object[]) => readThing({ id: 'x', v: 1, kind: 'item', group: 'X', name: 'X', spec: { code: 'XXX', parts } }).thing!.spec as ModelSpec
const part = (spec: object) => readThing({ id: 'x', v: 1, kind: 'part', group: 'X', name: 'X', spec }).thing!.spec as PartSpec
/** The colour of a dot, and how many there are of a sort. */
const at = ({ px, w }: { px: Uint8ClampedArray; w: number }, x: number, y: number) => [...px.slice((y * w + x) * 4, (y * w + x) * 4 + 3)]
const PAPER = [206, 213, 219]

describe('one that could not be drawn', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('is drawn the next time that it is asked for', async () => {
    const { thing } = readThing({ id: 'x', v: 1, kind: 'item', group: 'X', name: 'X', spec: { code: 'XXX', parts: [{ s: 'box', size: [1, 1, 1], at: [0, 0.5, 0], tone: '#c02020' }] } })
    const said = vi.spyOn(console, 'warn').mockImplementation(() => {})
    // there is nothing to draw on
    expect(await shotOf(thing!)).toBeUndefined()
    expect(said).toHaveBeenCalledOnce()
    const g = { putImageData: vi.fn() }
    vi.stubGlobal('ImageData', class {})
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => g, toDataURL: () => 'data:image/jpeg;base64,AAAA' }) })
    expect(await shotOf(thing!)).toMatchObject({ pic: { data: 'data:image/jpeg;base64,AAAA' } })
    // and once it has been, it is not drawn over again
    await shotOf(thing!)
    expect(g.putImageData).toHaveBeenCalledOnce()
    said.mockRestore()
  })
})

describe('a picture of something for the AI to go by', () => {
  beforeAll(loadShelf)

  it('has a model from its front and from behind, all of it, with how high it is beside it', () => {
    // red at the front of it and blue at the back
    const got = pair(model([{ s: 'box', size: [0.6, 1.2, 0.1], at: [0, 0.6, 0.1], tone: '#c02020' }, { s: 'box', size: [0.6, 1.2, 0.1], at: [0, 0.6, -0.1], tone: '#2020c0' }]), 160)
    expect([got.w, got.h, got.rod]).toEqual([320, 160, true])
    const [r, , b] = at(got, 80, 80)
    expect(r).toBeGreaterThan(b + 60)
    const [r2, , b2] = at(got, 240, 80)
    expect(b2).toBeGreaterThan(r2 + 60)
    // nothing of it goes off the edge, and there is a line between the two
    for (let i = 0; i < 160; i++) for (const [x, y] of [[i, 0], [i, 159], [0, i], [i + 164, 0], [i + 164, 159], [319, i]].filter(([x]) => x < 320)) expect(at(got, x, y), `${x} ${y}`).toEqual(PAPER)
    expect(at(got, 161, 80)).toEqual([255, 255, 255])
    // white is seen on it, and there is no rod beside what is as low as a tray
    const low = pair(model([{ s: 'box', size: [0.4, 0.05, 0.3], at: [0, 0.025, 0], tone: '#ffffff' }]), 160)
    expect(low.rod).toBe(false)
    expect(at(low, 80, 80)).not.toEqual(PAPER)
  })
  it('has a finish from close to and from further off, laid as it is laid', () => {
    const tiles = readThing({ id: 'x', v: 1, kind: 'texture', group: 'X', name: 'X', spec: { use: ['floor'], base: '#ffffff', look: { kind: 'units', w: 0.5, h: 0.5, joint: 0.01, joints: '#000000', tones: ['#d02020', '#2020d0'], bond: 'stack', turns: true } } }).thing!
    const got = swatches(surfaceFrom(tiles)!, 120)
    expect([got.w, got.h]).toEqual([240, 120])
    expect(got.far).toBeGreaterThan(got.near)
    const seen = new Set<string>()
    for (let y = 2; y < 118; y += 4) for (let x = 124; x < 238; x += 4) seen.add(at(got, x, y).map((c) => (c > 128 ? 1 : 0)).join(''))
    // both of its colours are there
    expect([...seen]).toEqual(expect.arrayContaining(['100', '001']))
    for (const id of ['oak-floor', 'brick-red']) {
      const t = shelfNow().get(id)
      if (t) expect(swatches(surfaceFrom(t as LibThing)!, 60).px.length, id).toBe(120 * 60 * 4)
    }
  })
  it('has any piece of building stood where it would be', () => {
    const all = [
      ...PART_EXAMPLES.map((t) => t.spec as PartSpec),
      ...STYLES.map((s) => part({ of: s.of, style: s.id })),
      ...CONSERVATORIES.flatMap((c) => [2, 6].map((width) => part({ of: 'conservatory', style: c.id, width, depth: 2.5 }))),
      part({ of: 'wall', dwarf: 0.3, pane: 0.8 }),
      part({ of: 'piece', against: 'open', high: 2.6, rooms: [{ name: 'Carport', type: 'garage', unwalled: true, poly: [{ x: -1.5, y: 0 }, { x: 1.5, y: 0 }, { x: 1.5, y: 5 }, { x: -1.5, y: 5 }] }], roof: { kind: 'flat', pitch: 0, overhang: 0.2 } }),
    ]
    for (const spec of all) {
      const got = setUp(spec)
      const say = JSON.stringify(spec)
      expect(got, say).toBeTruthy()
      expect(got!.photos, say).toHaveLength(2)
      expect(got!.words, say).toMatch(/seen/)
      for (const f of got!.photos) {
        expect(f.round.every((q) => [q.x, q.y, q.z].every(Number.isFinite)), say).toBe(true)
        expect(got!.p.buildings.some((b) => b.id === f.buildingId && b.levels.some((l) => l.id === f.levelId)), say).toBe(true)
      }
      // the job that it is stood on is one of its own, and has it
      const levels = got!.p.buildings.flatMap((b) => b.levels)
      if (spec.of === 'door' || spec.of === 'window') expect(levels.flatMap((l) => l.openings).map((o) => o.style), say).toEqual([spec.style])
      else if (spec.of === 'wall') expect(levels.flatMap((l) => l.walls ?? []).filter((w) => w.make?.dwarf === 0.3).length, say).toBeGreaterThan(0)
      else expect(levels.reduce((n, l) => n + l.rooms.length, 0), say).toBeGreaterThan(spec.of === 'piece' && spec.against === 'open' ? 0 : 2)
    }
  })
})

describe('a door that goes between two rooms', () => {
  beforeAll(loadShelf)

  it('is seen there, and is not painted as a front door is', () => {
    const doors = [...shelfNow().values()].filter((t) => t.spec.t === 'part' && t.spec.of === 'door')
    const ins = doors.filter(indoors)
    expect(ins.length).toBeGreaterThan(4)
    expect(new Set(ins.map((t) => t.group))).toEqual(new Set(['Inside doors']))
    expect(doors.filter((t) => t.group === 'Inside doors').every(indoors)).toBe(true)
    for (const t of doors) {
      const got = setUp(t.spec as PartSpec, indoors(t))!
      const [b] = got.p.buildings
      expect(b.levels[0].rooms, t.name).toHaveLength(indoors(t) ? 2 : 1)
      expect(b.levels[0].openings, t.name).toHaveLength(1)
      // the app paints the front door of a house where no colour is said for it, and this is not one
      if (indoors(t)) expect(frontDoor(b), t.name).toBeUndefined()
      else if (t.group === 'Front doors') expect(frontDoor(b), t.name).toBeTruthy()
      expect(got.photos.some((f) => f.whole), t.name).toBe(!indoors(t))
      expect(got.words, t.name).toMatch(indoors(t) ? /between two rooms/ : /from outside/)
    }
    // one of somebody's own, under a heading of their own
    const door = (group: string, more = {}) => indoors({ group, spec: part({ of: 'door', style: 'panel', ...more }) })
    expect([door('Doors'), door('Doors', { colour: '#7a1f2b' }), door('Inside doors', { colour: '#7a1f2b' }), door('Front doors'), door('Garage doors')]).toEqual([true, false, true, false, false])
    expect(indoors({ group: 'Doors', spec: part({ of: 'window', style: 'casement' }) })).toBe(false)
  })
})

describe('where a photo is taken from', () => {
  it('has all of it in the picture, as large as it can be, whichever way it is looked at', () => {
    const round: Vec3[] = [0, 4].flatMap((x) => [0, 2.4].flatMap((y) => [-1, 2].map((z) => ({ x, y, z }))))
    for (const from of [{ x: 0, y: 0, z: 1 }, { x: -0.7, y: 0.5, z: 1 }, { x: 0.3, y: 1.2, z: -1 }, { x: 1, y: 0.1, z: 0 }])
      for (const wide of [1, 2]) {
        const { from: eye, to } = nearestTo(round, from, wide)
        const f = to.map((q, i) => q - eye[i])
        const long = Math.hypot(...f)
        const look = f.map((q) => q / long)
        // it looks the way that it was asked to
        const n = Math.hypot(from.x, from.y, from.z)
        expect(look.map((q, i) => q * -n - [from.x, from.y, from.z][i]).every((q) => Math.abs(q) < 1e-6)).toBe(true)
        const level = Math.hypot(look[0], look[2])
        const right = [-look[2] / level, 0, look[0] / level]
        const up = [right[1] * look[2] - right[2] * look[1], right[2] * look[0] - right[0] * look[2], right[0] * look[1] - right[1] * look[0]]
        const half = Math.tan((62 * Math.PI) / 360)
        const seen = round.map((q) => {
          const d = [q.x - eye[0], q.y - eye[1], q.z - eye[2]]
          const on = (a: number[]) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2]
          return Math.max(Math.abs(on(right)) / wide, Math.abs(on(up))) / on(look) / half
        })
        expect(Math.max(...seen)).toBeLessThan(1)
        expect(Math.max(...seen)).toBeGreaterThan(0.85)
      }
  })
})
