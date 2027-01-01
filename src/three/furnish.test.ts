// What stands about on a storey, and what moving, adding and taking away one of them costs.
import { produce } from 'immer'
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { v } from '../geom/geom'
import { assetFrom, loadShelf, shelfNow, type LibThing, type ModelSpec } from '../model/library'
import { CLEAR, inLight } from '../model/look3'
import { addAsset, addLevel, addPoint, addRoom, addStair, newProject } from '../model/ops'
import { GLASS } from '../model/shelf/tones'
import { useStore } from '../model/store'
import { SURFACES } from '../model/surfaceList'
import type { TextureSpec } from '../model/surfaces'
import type { Asset, Project } from '../model/types'
import { Fitted } from './fitted'
import { Furnished, isClear, shapesOf } from './furnish'
import { Paint } from './paint'
import { Scenery } from './scenery'
import type { ViewOpts } from './viewer'

const paint = { things: new THREE.MeshBasicMaterial(), glassware: new THREE.MeshBasicMaterial() } as unknown as Paint
const box = (x0: number, y0: number, x1: number, y1: number) => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
type Model = LibThing & { spec: ModelSpec }
const models = () => [...shelfNow().values()].filter((t): t is Model => t.spec.t === 'model')
/** One of the shelf by its id. */
const thing = (id: string): Model => {
  const t = models().find((x) => x.id === id)
  if (!t) throw new Error(`There is no ${id}`)
  return t
}
const some = (n: number, is: (t: Model) => boolean) => models().filter(is).slice(0, n)

function house(wide = 9) {
  const p = newProject('Test')
  const b = p.buildings[0]
  const l = b.levels[0]
  addRoom(p, b.id, l.id, box(0, 0, wide, 6), 'living')
  const put = (t: Model, x: number, y: number, more: Partial<Asset> = {}) => {
    const { name, category, ...rest } = assetFrom(t)
    return addAsset(p, { buildingId: b.id, levelId: l.id, x, y, h: 0, angle: 0 }, name, category, { ...rest, ...more })
  }
  return { p, b, l, put }
}
const corners = (g: THREE.Object3D) => {
  let n = 0
  g.traverse((o) => void (n += (o as THREE.Mesh).geometry?.getAttribute('position')?.count ?? 0))
  return n
}
/** Every piece of it on show, as it is to somebody who is near enough. */
const seen = (f: Furnished) => {
  for (const x of f.pieces.values()) f.show(x, true)
  return f
}
const meshes = (g: THREE.Object3D) => {
  const out: THREE.Mesh[] = []
  g.traverse((o) => void ((o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh)))
  return out
}

beforeAll(async () => {
  await loadShelf()
  const pen = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
})
afterAll(() => void vi.unstubAllGlobals())

describe('the furniture of a storey', () => {
  it('is one drawing for all of it on a storey of a house, however many there are', () => {
    const { p, b, l, put } = house()
    some(40, (t) => t.spec.stands === 'floor').forEach((t, i) => put(t, 1 + (i % 8), 1 + Math.floor(i / 8)))
    const f = new Furnished(paint)
    expect(f.lay({ p, b, l, things: p.assets })).toBe(true)
    // nothing is put up before it is to be seen
    expect([f.built, meshes(f.group), [...f.held()]]).toEqual([0, [], []])
    seen(f)
    expect(meshes(f.group).filter((m) => m.material === paint.things)).toHaveLength(1)
    expect([...f.held()]).toHaveLength(40)
    expect(meshes(f.group).length).toBeLessThanOrEqual(2)
    expect(f.grips.size).toBe(40)
    expect(f.rings.size).toBe(40)
    // nothing about it is any different, and nothing is done
    expect(f.lay({ p, b, l, things: p.assets })).toBe(false)
    expect([f.built, f.moved]).toEqual([1, 0])
  })

  it('is only set down somewhere else when one is moved or turned, and is still found where it is', () => {
    const { p, b, l, put } = house()
    const chair = put(thing('dining-chair'), 2, 2)
    put(thing('sofa-3'), 5, 1)
    const f = new Furnished(paint)
    f.lay({ p, b, l, things: p.assets })
    const [mesh] = meshes(seen(f).group)
    const before = corners(f.group)
    const moved = p.assets.map((a) => (a.id === chair.id ? { ...a, x: 8, y: 5, angle: 1 } : a))
    expect(f.lay({ p, b, l, things: moved })).toBe(true)
    expect([f.built, f.moved, corners(f.group), meshes(f.group)[0]]).toEqual([1, 1, before, mesh])
    expect(f.grips.get(chair.id)!.at).toMatchObject({ x: 8, z: 5 })
    expect(f.rings.get(`asset:${chair.id}`)!.at).toMatchObject({ x: 8, z: 5 })
    // it is left out of the picture by where all of it is, and that goes with it
    const far = mesh.geometry.boundingSphere!
    expect(far.center.distanceTo(new THREE.Vector3(8, 0.5, 5))).toBeLessThanOrEqual(far.radius)
    // as it would have been, had it been put down there to begin with
    const other = new Furnished(paint)
    other.lay({ p, b, l, things: moved })
    seen(other)
    const at = (g: Furnished) => [...(meshes(g.group)[0].geometry.getAttribute('position').array as Float32Array)].map((q) => Math.round(q * 1e4) / 1e4 + 0)
    expect(at(f)).toEqual(at(other))
  })

  it('is put up again only in the part of a big floor that something came to or went from', () => {
    const { p, b, l, put } = house(60)
    for (let i = 0; i < 40; i++) put(thing('office-chair'), 1 + i * 1.45, 3)
    const f = new Furnished(paint)
    f.lay({ p, b, l, things: p.assets })
    const n = seen(f).built
    expect(n).toBeGreaterThan(3)
    const more = [...p.assets, { ...p.assets[0], id: 'new', x: 2 }]
    f.lay({ p, b, l, things: more })
    expect(seen(f).built).toBe(n + 1)
    f.lay({ p, b, l, things: more.slice(1) })
    expect(seen(f).built).toBe(n + 2)
    expect(f.grips.has(p.assets[0].id)).toBe(false)
    expect(f.rings.has(`asset:${p.assets[0].id}`)).toBe(false)
    // what has nothing left in it is nothing to draw, and nothing is found where it was
    f.lay({ p, b, l, things: [] })
    expect([corners(seen(f).group), f.grips.size]).toEqual([0, 0])
  })

  it('is as big from the start as it is going to be, and is not copied from one drawing to a bigger one as each thing comes', () => {
    const { p, b, l, put } = house(30)
    models().filter((t) => t.spec.stands === 'floor').slice(0, 200).forEach((t, i) => put(t, 1 + (i % 25), 1 + (Math.floor(i / 25) % 5)))
    const f = new Furnished(paint)
    f.lay({ p, b, l, things: p.assets })
    const lists = Object.getPrototypeOf(Float32Array.prototype) as Float32Array
    const [filled, cut] = [vi.spyOn(lists, 'set'), vi.spyOn(lists, 'slice')]
    const all = meshes(seen(f).group)
    expect([filled.mock.calls.length, cut.mock.calls.length]).toEqual([0, 0])
    filled.mockRestore()
    cut.mockRestore()
    // and there is no more to them than what the things are made of
    expect(all.reduce((n, m) => n + m.geometry.getAttribute('position').count, 0)).toBe(p.assets.reduce((n, a) => n + shapesOf(models().find((t) => t.id === a.lib)!).reduce((k, x) => k + x.form.at.length / 3, 0), 0))
  })

  it('has what is seen through in a drawing of its own', () => {
    expect(CLEAR).toBe(GLASS)
    const { p, b, l, put } = house()
    const glass = some(1, (t) => t.spec.stands === 'floor' && shapesOf(t).some(isClear))[0]
    put(glass, 2, 2)
    const f = new Furnished(paint)
    f.lay({ p, b, l, things: p.assets })
    expect(meshes(seen(f).group).map((m) => (m.material === paint.glassware ? 'seen through' : 'solid')).sort()).toEqual(['seen through', 'solid'])
  })

  it('is a plain box of its own size while its looks are not here, in the colour that was chosen for it', () => {
    const { p, b, l, put } = house()
    const a = put(thing('sofa-3'), 3, 2, { lib: 'not-here-yet', tints: ['#336699'], w: 2, d: 0.8, ht: 0.7 })
    const f = new Furnished(paint)
    f.lay({ p, b, l, things: p.assets })
    const [m] = meshes(seen(f).group)
    m.geometry.computeBoundingBox()
    const bb = m.geometry.boundingBox!
    expect([bb.min.x, bb.max.x, bb.min.y, bb.max.y, bb.min.z, bb.max.z].map((q) => Math.round(q * 1000) / 1000 + 0)).toEqual([2, 4, 0, 0.7, 1.6, 2.4])
    expect(shapesOf(undefined, a.tints)[0].tone).toEqual(inLight('#336699'))
    // and is itself as soon as they are
    expect(f.lay({ p, b, l, things: [{ ...a, lib: 'sofa-3' }] })).toBe(true)
    expect(corners(seen(f).group)).toBeGreaterThan(100)
  })

  it('takes the colours and the size that were chosen for it, and is worked out once for all that are alike', () => {
    const t = some(1, (x) => !!x.spec.tints?.length)[0]
    const { spec } = t
    const as = { w: spec.w, ht: spec.ht, d: spec.d }
    expect(shapesOf(t, undefined, as)).toBe(shapesOf(t, undefined, { ...as }))
    expect(shapesOf(t, ['#123456'], as)).not.toBe(shapesOf(t, undefined, as))
    expect(shapesOf(t, ['#123456'], as).some((x) => x.tone === inLight('#123456'))).toBe(true)
    const wide = shapesOf(t, undefined, { ...as, w: spec.w * 2 })
    const across = (list: ReturnType<typeof shapesOf>) => Math.max(...list.flatMap((x) => [...x.form.at].filter((_, i) => i % 3 === 0)))
    expect(across(wide)).toBeCloseTo(across(shapesOf(t, undefined, as)) * 2, 2)
  })

  it('is the colour of the finish that it is covered with, whether that is the app\'s own or came with the job', () => {
    const seat = (skin: string) => ({ ...thing('sofa-3'), id: 'made-1', spec: { ...thing('sofa-3').spec, parts: [{ s: 'box', at: [0, 0.4, 0], size: [2, 0.8, 0.9], tone: '#808080', skin }] } }) as unknown as LibThing
    const own = { id: 'cloth-made', v: 1, kind: 'texture', name: 'Cloth', group: 'Fabric', spec: { t: 'texture', use: ['inside'], base: '#a0b0c0', look: { kind: 'plain' } } } as unknown as LibThing
    const colour = (t: LibThing, p?: Pick<Project, 'lib'>) => shapesOf(t, undefined, undefined, p)[0].tone
    const sheep = SURFACES.find((x) => x.id === 'cloth-sheepskin')!
    expect(colour(seat('cloth-sheepskin'))).toEqual(inLight((sheep.spec as TextureSpec).base))
    const mine = seat('cloth-made')
    // it is not to be had, and then it is
    expect(colour(mine)).toEqual(inLight('#808080'))
    expect(colour(mine, { lib: [own] })).toEqual(inLight('#a0b0c0'))
  })

  it('gives back what it took when it is done with', () => {
    const { p, b, l, put } = house()
    put(thing('sofa-3'), 3, 2)
    const f = new Furnished(paint)
    f.lay({ p, b, l, things: p.assets })
    const gone = vi.fn()
    meshes(seen(f).group)[0].geometry.addEventListener('dispose', gone)
    f.dispose()
    expect(gone).toHaveBeenCalledOnce()
    expect(f.group.children).toHaveLength(0)
  })
})

describe('a wired thing with looks of its own', () => {
  const lamp = (stands: 'wall' | 'ceiling'): LibThing => ({
    id: 'my-lamp', v: 1, kind: 'asset', name: 'My lamp', group: 'Lighting', made: 'you',
    spec: { t: 'model', code: 'LMP', w: 0.4, d: 0.2, ht: 0.6, stands, like: stands === 'wall' ? 'wall-light' : 'light', parts: [{ s: 'box', at: [0, 0.5, 0], size: [0.4, 0.2, 0.2], tone: '#ffffff', is: 'lamp', glow: 0.5 }, { s: 'box', at: [0, 0.2, 0], size: [0.1, 0.4, 0.1], tone: '#333333' }, { s: 'box', at: [0, 0.02, 0], size: [0.12, 0.04, 0.12], tone: '#333333', is: 'mark' }] },
  })
  const fit = (kind: string, stands: 'wall' | 'ceiling', at: { x: number; y: number; h: number; angle: number }) => {
    const { p, b, l } = house()
    p.lib = [lamp(stands)]
    const pt = addPoint(p, kind, { buildingId: b.id, levelId: l.id, ...at })
    pt.lib = 'my-lamp'
    const f = new Fitted({ p, b, l, points: [pt], boards: [], assets: [], wishes: [], colourOf: () => '#ff0000', ways: new Map(), plain: false }, paint)
    const [m] = meshes(f.group)
    m.geometry.computeBoundingBox()
    const bb = m.geometry.boundingBox!
    return { f, pt, size: [bb.min.x, bb.max.x, bb.min.y, bb.max.y, bb.min.z, bb.max.z].map((q) => Math.round(q * 1000) / 1000 + 0) }
  }
  it('is on the face of its wall, with its middle as high as it is wired', () => {
    // on the wall along the top of the plan, which is 0.22 thick
    const { f, pt, size } = fit('wall-light', 'wall', { x: 3, y: 0, h: 1.8, angle: Math.PI / 2 })
    expect(size).toEqual([2.8, 3.2, 1.5, 2.1, 0.11, 0.31])
    // it can be lit, and is picked by its own shape
    expect(f.lamps.has(pt.id)).toBe(true)
    expect(f.grips[0].half).toEqual({ x: 0.2, y: 0.3, z: 0.1 })
  })
  it('hangs from its ceiling', () => {
    const { size } = fit('light', 'ceiling', { x: 3, y: 2, h: 2.4, angle: 0 })
    expect(size[3]).toBeCloseTo(2.394, 3)
    expect(size[2]).toBeCloseTo(1.794, 3)
  })
})

describe('furniture and wiring on one storey', () => {
  const opts = (p: Project, more: Partial<ViewOpts['layers']> = {}): ViewOpts => ({
    mode: '3d', layers: { ...useStore.getState().ui.layers, cables: true, labels: true, allLevels: true, plain: false, ...more }, whole: false, hidden: {}, selection: null, highlightCables: [],
    buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, ghost: false, theme: 'dark',
  })
  const furniture = (s: Scenery) => [...s.grips()].filter((g) => g.t === 'asset').map((g) => g.id)
  const start = () => {
    const { p, b, l, put } = house()
    const chair = put(thing('office-chair'), 2, 2)
    // that is walked round, and a chair is not
    put(thing('bar-counter'), 5, 1)
    const socket = addPoint(p, 'socket2', { buildingId: b.id, levelId: l.id, x: 3, y: 0, h: 0.45, angle: Math.PI / 2 })
    const s = new Scenery(new Paint())
    const look = (q: Project, more?: Partial<ViewOpts['layers']>) => {
      s.update(q, opts(q, more), 0)
      s.nearBy({ x: 4, y: 8, z: 12 })
    }
    look(p)
    return { p, s, chair, socket, look }
  }
  /** Whether something in the picture is furniture: it is in a piece of a storey, and that in the storey. */
  const furnitureOf = (s: Scenery, x: THREE.Object3D) => [...(s as unknown as { stood: Map<string, { of: Furnished }> }).stood.values()].some(({ of }) => x.parent?.parent === of.group)
  const drawings = (s: Scenery) => {
    const out: THREE.BufferGeometry[] = []
    s.group.traverse((o) => void ((o as THREE.Mesh).isMesh && out.push((o as THREE.Mesh).geometry)))
    return out
  }

  it('has none of it put up again for a socket that is moved, and all of it still there', () => {
    const { p, s, socket, look } = start()
    expect(furniture(s)).toHaveLength(2)
    const was = new Set(drawings(s))
    const next = produce(p, (d) => void (d.points.find((x) => x.id === socket.id)!.x = 4))
    look(next)
    expect(furniture(s)).toHaveLength(2)
    // one drawing is new, which is that of what is wired
    expect(drawings(s).filter((g) => !was.has(g))).toHaveLength(1)
    s.dispose()
  })

  it('has nothing put up again at all for a chair that is moved', () => {
    const { p, s, chair, look } = start()
    const was = new Set(drawings(s))
    const next = produce(p, (d) => void (d.assets.find((x) => x.id === chair.id)!.x = 4))
    look(next)
    expect(drawings(s).filter((g) => !was.has(g))).toEqual([])
    expect([...s.grips()].find((g) => g.id === chair.id)!.at.x).toBe(4)
    s.dispose()
  })

  it('is not there to be seen, tapped or walked into while it is off, and is there again when it is on', () => {
    const { p, s, look } = start()
    const [walls, all] = [s.walls.length, s.barriers.length]
    expect(all).toBeGreaterThan(walls)
    look(p, { furniture: false })
    expect(furniture(s)).toEqual([])
    expect(s.barriers.length).toBe(walls)
    look(p)
    expect(furniture(s)).toHaveLength(2)
    expect(s.barriers.length).toBe(all)
    s.dispose()
  })
  it('is drawn on the other storeys only where it can be seen, and only so much of it', () => {
    const { p, b, l } = house(24)
    const high = [l, ...Array.from({ length: 4 }, () => addLevel(p, b.id)!)]
    const list = models().filter((t) => t.spec.stands === 'floor').slice(0, 200)
    for (const at of high) {
      if (at !== l) addRoom(p, b.id, at.id, box(0, 0, 24, 6), 'living')
      for (const [i, t] of list.entries()) {
        const { name, category, ...rest } = assetFrom(t)
        addAsset(p, { buildingId: b.id, levelId: at.id, x: 0.5 + (i % 46) / 2, y: 1 + Math.floor(i / 46), h: 0, angle: 0 }, name, category, rest)
      }
    }
    const st = addStair(p, b.id, l.id, { x: 21, y: 3, angle: 0 })!
    const s = new Scenery(new Paint())
    const o = { ...opts(p), mode: 'walk' as const }
    s.update(p, o, 0)
    const drawn = (levelId: string) => {
      const of = new Set(p.assets.filter((a) => a.levelId === levelId).map((a) => a.id))
      return furniture(s).filter((id) => of.has(id)).length
    }
    const stand = (x: number, z: number) => {
      const on = { buildingId: b.id, levelId: l.id }
      do s.nearBy({ x, y: 1.6, z }, on)
      while (s.waiting)
      return high.map((at) => (drawn(at.id) ? 1 : 0))
    }
    // far from the stairs there is only the storey that is walked about on
    expect(stand(2, 3)).toEqual([1, 0, 0, 0, 0])
    expect(drawn(l.id)).toBe(200)
    // and by the foot of them what is up there as well
    expect(stand(st.x - 1, 3)).toEqual([1, 1, 0, 0, 0])
    // from outside, over all the storeys, it comes a piece at a time and only so much
    s.update(p, { ...o, mode: '3d', layers: { ...o.layers, allLevels: true } }, 0)
    let pictures = 0
    do {
      s.nearBy({ x: 12, y: 8, z: 14 })
      pictures++
    } while (s.waiting)
    expect(pictures).toBeGreaterThan(1)
    let n = 0
    s.group.traverseVisible((x) => void ((x as THREE.Mesh).isMesh && !Array.isArray((x as THREE.Mesh).material) && furnitureOf(s, x) && (n += (x as THREE.Mesh).geometry.getAttribute('position').count)))
    expect(n).toBeGreaterThan(150_000)
    expect(n).toBeLessThan(300_000)
    s.dispose()
  })
})
