import { beforeAll, describe, expect, it } from 'vitest'
import { assetFrom, libOf, loadShelf, type LibThing, type ModelSpec } from './library'
import { bringNewer, howMany, isOlder, isPutUp } from './newer'
import { newProject } from './ops'
import { readThing } from './readthing'
import type { Asset, Project, Room } from './types'

type Model = LibThing & { spec: ModelSpec }
const read = (x: object): LibThing => readThing({ v: 1, made: 'you', ...x }).thing!
const lamp = (v: number, more: object = {}, elec: object = { cls: 'II', watts: 40, fuse: 3 }, h = 1.5) =>
  read({ id: 'lamp', v, kind: 'asset', group: 'Lamps', name: 'Lamp', spec: { elec, parts: [{ s: 'rod', r: 0.15, h, at: [0, h / 2, 0], tone: 't1' }], tints: [{ name: 'Shade', tone: '#b98a5a' }] }, ...more }) as Model
const paint = (v: number, base = '#a0b0c0') => read({ id: 'paint', v, kind: 'texture', group: 'Paint', name: 'Paint', spec: { use: ['inside'], base, look: { kind: 'plain' } } })
const stood = (t: Model, more: Partial<Asset> = {}): Asset => ({ id: 'a', tag: 'X', pat: [], photos: [], ...assetFrom(t), ...more }) as unknown as Asset
const job = (more: Partial<Project>): Project => ({ ...newProject('Job'), ...more })

describe('a job that has something as it was before it was changed', () => {
  beforeAll(loadShelf)

  it('is told by the number of it, and only of what is still drawn from the library', () => {
    const p = job({ lib: [lamp(2), paint(1)] })
    expect([isOlder(p, lamp(3)), isOlder(p, lamp(2)), isOlder(p, lamp(1)), isOlder(p, paint(2))]).toEqual([true, false, false, true])
    // a door that was put up is there to be altered itself
    const door = (v: number) => read({ id: 'door', v, kind: 'part', group: 'Doors', name: 'Door', spec: { of: 'door', style: 'bifold', width: 3 } })
    expect(isOlder(job({ lib: [door(1)] }), door(2))).toBe(false)
    expect([isPutUp(job({ lib: [door(1)] }), door(2)), isPutUp(job({ lib: [door(2)] }), door(2)), isPutUp(job({ lib: [lamp(1)] }), lamp(2)), isPutUp(null, door(2))]).toEqual([true, false, false, false])
    for (const lib of [undefined, null, 'x', [null, 7]]) expect(isOlder({ lib: lib as LibThing[] | undefined }, lamp(3))).toBe(false)
    expect(isOlder(null, lamp(3))).toBe(false)
  })
  it('has it as it is now, with what is said of each of them left as it is', () => {
    const was = lamp(1)
    const now = lamp(2, { name: 'Tall lamp' }, { cls: 'II', watts: 60, fuse: 3 }, 1.8)
    const p = job({
      lib: [was],
      assets: [
        stood(was),
        // one that somebody has called something else, made smaller and read the plate of
        stood(was, { id: 'b', name: 'Lamp by the bed', ht: 1.1, elec: { cls: 'I', watts: 25, fuse: 3 } as Asset['elec'] }),
        stood(lamp(1, { id: 'other' }), { id: 'c' }),
      ],
    })
    expect(howMany(p, 'lamp')).toBe(2)
    expect(bringNewer(p, now)).toBe(2)
    expect(libOf(p, 'lamp')).toEqual(now)
    expect(p.lib).toHaveLength(1)
    const [a, b, c] = p.assets
    expect(a).toMatchObject({ name: 'Tall lamp', ht: 1.8, elec: { cls: 'II', watts: 60 } })
    expect(b).toMatchObject({ name: 'Lamp by the bed', ht: 1.1, elec: { cls: 'I', watts: 25 } })
    expect(c).toMatchObject({ name: 'Lamp', ht: 1.5 })
    // there is nothing to do the second time, nor on a job that has none of it
    expect(bringNewer(p, now)).toBe(0)
    expect(bringNewer(job({}), now)).toBe(0)
  })
  it('keeps one that has been tested among those that are, whatever has been made of it', () => {
    const was = lamp(1)
    const now = read({ id: 'lamp', v: 2, kind: 'item', group: 'Lamps', name: 'Lamp', spec: { code: 'LMP', parts: [{ s: 'rod', r: 0.15, h: 1.5, at: [0, 0.75, 0], tone: '#aaaaaa' }] } })
    const p = job({ lib: [was], assets: [stood(was), stood(was, { id: 'b', pat: [{ id: 't' }] as unknown as Asset['pat'] })] })
    bringNewer(p, now)
    expect(p.assets.map((a) => [a.elec, a.plain])).toEqual([[undefined, true], [undefined, undefined]])
  })
  it('has a finish as it is now wherever it is on', () => {
    const p = job({ lib: [paint(1)] })
    p.buildings[0].levels[0].rooms.push({ id: 'r', name: 'Hall', type: 'hall', poly: [], walls: 'paint' } as unknown as Room)
    expect(howMany(p, 'paint')).toBe(1)
    expect(bringNewer(p, paint(2, '#ffffff'))).toBe(1)
    expect(libOf(p, 'paint')).toMatchObject({ v: 2, spec: { base: '#ffffff' } })
  })
})
