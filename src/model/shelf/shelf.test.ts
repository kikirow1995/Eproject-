/// <reference types="node" />
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POINT_KINDS } from '../catalog'
import { LIMITS, type LibThing, type ModelSpec } from '../library'
import { bake, measure, picture } from '../look3'
import { readThing } from '../readthing'
import { ASSET_TYPES } from '../site'
import * as shelf from './families'
import { LINES } from './lines'

const all: LibThing[] = Object.values(shelf).flatMap((x) => (Array.isArray(x) ? x : []))
const models = all.filter((t): t is LibThing & { spec: ModelSpec } => t.spec.t === 'model')

describe('what comes with the app', () => {
  it('has an id and a name for each that nothing else has, and an id that can be read', () => {
    for (const k of ['id', 'name'] as const) {
      const said = all.map((t) => t[k].toLowerCase())
      expect(said.filter((x, i) => said.indexOf(x) !== i), k).toEqual([])
    }
    for (const t of all) expect(t.id, t.name).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)
  })

  it('is read as strictly as what anybody else makes, and comes through as it is', () => {
    const codes = new Set(ASSET_TYPES.map((t) => t.code))
    for (const t of all) {
      const got = readThing(JSON.parse(JSON.stringify(t)), { codes, kinds: new Set(POINT_KINDS.map((k) => k.id)) })
      expect({ wrong: got.wrong, eased: got.eased }, t.id).toEqual({ wrong: [], eased: [] })
      expect(got.thing, t.id).toEqual(t)
    }
  })

  it('is as big as it says, stands on its foot with its middle over it, and is light enough for there to be hundreds', () => {
    for (const { id, spec } of models) {
      const forms = bake(spec)
      const m = measure(forms)
      expect({ id, w: m.w, d: m.d, ht: m.ht, foot: m.foot }).toEqual({ id, w: spec.w, d: spec.d, ht: spec.ht, foot: 0 })
      expect(Math.max(Math.abs(m.x), Math.abs(m.z)), id).toBeLessThan(0.002)
      expect(forms.reduce((n, x) => n + x.form.at.length / 3, 0), id).toBeLessThanOrEqual(LIMITS.corners)
      expect(JSON.stringify(spec).length, id).toBeLessThanOrEqual(LIMITS.letters)
    }
  })

  it('has a back to each sofa that is all of one piece, and so gets no lighter anywhere on the way down', () => {
    const sofas = models.filter((t) => /^(sofa-\d|armchair)$/.test(t.id))
    expect(sofas).toHaveLength(3)
    for (const { id, spec } of sofas) {
      const n = 128
      const seen = picture(bake(spec), n, n, [0, 0.15, -1])
      for (const x of [0.35, 0.5, 0.65]) {
        const down = Array.from({ length: n }, (_, y) => (y * n + Math.round(x * n)) * 4).filter((o) => seen[o + 3] === 255).map((o) => seen[o + 1])
        expect(down.length, id).toBeGreaterThan(n / 4)
        expect(down.filter((v, i) => i && v > down[i - 1] + 2), id).toEqual([])
      }
    }
  })

  it('is numbered with letters that belong to one family of them, and to nothing that was there before', () => {
    const taken = new Set([...ASSET_TYPES.map((t) => t.code), ...POINT_KINDS.map((k) => k.short), 'HV', 'LTG', 'FA', 'EM', 'SEC', 'EQ'])
    const owner = new Map<string, string>()
    for (const { id, group, kind, spec } of models) {
      expect(spec.code, id).toMatch(/^[A-Z]{1,4}$/)
      expect(kind, id).toBe(spec.elec ? 'asset' : 'item')
      if (spec.elec) {
        expect(spec.code, id).toBe('APP')
        continue
      }
      expect(taken.has(spec.code), `${id}: ${spec.code} is taken`).toBe(false)
      expect(owner.get(spec.code) ?? group, `${id}: ${spec.code}`).toBe(group)
      owner.set(spec.code, group)
    }
  })

  it('says how what plugs in is wired, for a test to start from', () => {
    // there is a fuse in every plug but the round ones that a building site and a big kitchen have, and those are not plugs as the app counts them
    for (const { id, spec } of models) if (spec.elec) expect({ id, cls: spec.elec.cls, fuse: spec.elec.fuse, sort: spec.elec.sort }).toEqual({ id, cls: expect.stringMatching(/^I{1,3}$/), fuse: spec.elec.plug === false ? undefined : expect.any(Number), sort: expect.any(String) })
  })
})

describe('what is written down of it', () => {
  afterEach(() => void vi.restoreAllMocks())

  it('is a line to each thing, and each is the same again once it has been read, and can no more be changed', async () => {
    const { SHELF } = await import('./index')
    expect(LINES.split('\n')).toHaveLength(all.length)
    expect([...SHELF]).toEqual(all.map((t) => [t.id, t]))
    const loose = (x: unknown): boolean => typeof x === 'object' && !!x && (!Object.isFrozen(x) || Object.values(x).some(loose))
    expect([...SHELF.values()].filter(loose)).toEqual([])
  })

  it('is read no further than it is asked for, and only once', async () => {
    vi.resetModules()
    const { SHELF } = await import('./index')
    const read = vi.spyOn(JSON, 'parse')
    expect([SHELF.size, SHELF.has('office-chair'), SHELF.has('sedan-chair'), [...SHELF.keys()].length, SHELF.get('sedan-chair')]).toEqual([all.length, true, false, all.length, undefined])
    expect(read).toHaveBeenCalledTimes(0)
    const chair = SHELF.get('office-chair')
    expect([chair?.name, SHELF.get('office-chair') === chair, read.mock.calls.length]).toEqual(['Office chair', true, 1])
    const told: string[] = []
    SHELF.forEach((t, id) => void (t.id === id && told.push(id)))
    expect([told, read.mock.calls.length, [...SHELF.values()].includes(chair!), read.mock.calls.length]).toEqual([all.map((t) => t.id), all.length, true, all.length])
  })

  it('is what the app is built with, in place of all that it was made from', async () => {
    const config = (await import(/* @vite-ignore */ resolve('vite.config.ts'))).default as (env: { mode: string }) => { plugins: { name?: string; load?: (id: string) => Promise<string | null> }[] }
    const { load } = config({ mode: 'production' }).plugins.flat().find((x) => x && x.name === 'shelf-lines')!
    expect(await load!(resolve('src/model/shelf/lines.ts'))).toBe(`export const LINES = ${JSON.stringify(LINES)}`)
    expect(await load!(resolve('src/model/shelf/index.ts'))).toBe(null)
  })
})

describe('fetching it', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.doUnmock('./index')
    vi.resetModules()
  })

  it('has nothing until it is asked for, and then all of it at once, said once', async () => {
    vi.resetModules()
    const { loadShelf, onShelf, shelfNow } = await import('../library')
    const none = shelfNow()
    expect([none.size, shelfNow() === none]).toEqual([0, true])
    const [told, gone] = [vi.fn(), vi.fn()]
    onShelf(told)
    onShelf(gone)()
    await Promise.all([loadShelf(), loadShelf()])
    expect([...shelfNow().values()]).toEqual(all)
    expect(shelfNow().get('office-chair')).toMatchObject({ name: 'Office chair', group: 'Seating' })
    expect(Object.isFrozen((shelfNow().get('office-chair')!.spec as ModelSpec).parts[0].at)).toBe(true)
    const got = shelfNow()
    await loadShelf()
    expect([told.mock.calls.length, gone.mock.calls.length, shelfNow() === got]).toEqual([1, 0, true])
  })

  it('is asked for twice where there is no signal, is no error if it does not come, and is asked for again the next time', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    let signal = false
    const asked = vi.fn(async () => {
      if (!signal) throw new Error('no signal')
      return vi.importActual<typeof import('./index')>('./index')
    })
    vi.doMock('./index', asked)
    const { loadShelf, onShelf, shelfNow } = await import('../library')
    const told = vi.fn()
    onShelf(told)
    const first = loadShelf()
    await vi.advanceTimersByTimeAsync(1000)
    await first
    expect([asked.mock.calls.length, shelfNow().size, told.mock.calls.length]).toEqual([2, 0, 0])
    signal = true
    await loadShelf()
    expect([asked.mock.calls.length, shelfNow().size, told.mock.calls.length]).toEqual([3, all.length, 1])
  })
})
