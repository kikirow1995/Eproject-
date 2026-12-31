// What has been chosen to go on the walls, the floors, the ceilings and the roof of a building, as it is put up in 3D: where it goes, which way
// it runs, and that a building nothing has been chosen for is what it always was.
import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { levelWalls, v } from '../geom/geom'
import { openRoof, underRoof } from '../geom/glass'
import { addAttic, settleAttics } from '../model/attic'
import { addConservatory, USUAL } from '../model/conservatory'
import { loadShelf, type LibThing } from '../model/library'
import { addLevel, addOpening, addRoom, newProject } from '../model/ops'
import { surfaceOf } from '../model/surfaces'
import type { Building, Project, Vec2 } from '../model/types'
import { build } from './building'
import { finder, layOf, longWay, runAlong, wornBy, wornOn } from './coverings'
import { Paint } from './paint'

beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
  vi.stubGlobal('ImageData', class {})
  await loadShelf()
})
afterAll(() => void vi.unstubAllGlobals())

const box = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]

/** Two rooms beside each other with a door between them and one to the outside, a window, and a bedroom over both. */
function house() {
  const p = newProject('Test')
  const b = p.buildings[0]
  const g = b.levels[0]
  addRoom(p, b.id, g.id, box(0, 0, 5, 4), 'living', 'Living room')
  addRoom(p, b.id, g.id, box(5, 0, 8, 4), 'kitchen', 'Kitchen')
  addOpening(p, b.id, g.id, { kind: 'door', x: 5, y: 2, angle: Math.PI / 2, width: 0.8, height: 2, sill: 0 })
  addOpening(p, b.id, g.id, { kind: 'door', x: 2, y: 0, angle: 0, width: 0.9, height: 2, sill: 0 })
  addOpening(p, b.id, g.id, { kind: 'window', x: 6.5, y: 0, angle: 0, width: 1.2, height: 1.1, sill: 0.9 })
  const up = b.levels[1] ?? addLevel(p, b.id)!
  addRoom(p, b.id, up.id, box(0, 0, 8, 4), 'bedroom', 'Bedroom')
  return { p, b, g, up }
}
const meshes = (o: THREE.Object3D) => {
  const out: THREE.Mesh[] = []
  o.traverse((x) => (x as THREE.Mesh).isMesh && out.push(x as THREE.Mesh))
  return out
}
/** Put up, with every piece where it stands. */
const put = (b: Building, p?: Project) => {
  const paint = new Paint()
  const built = build(b, paint, p)
  built.group.updateMatrixWorld(true)
  return { built, paint, all: meshes(built.group), of: (t: string) => meshes(built.group).filter((m) => m.userData.t === t) }
}
const drawnIn = (m: THREE.Mesh) => ((m.material as THREE.Material).userData.of as { id: string } | undefined)?.id
/** What is met first from a place, looking one way. */
const met = (list: THREE.Object3D[], at: [number, number, number], way: [number, number, number], far = 3) => {
  const ray = new THREE.Raycaster(new THREE.Vector3(...at), new THREE.Vector3(...way).normalize(), 0, far)
  return ray.intersectObjects(list, false)[0]
}
/** Every corner of a mesh, with where the pattern on it has got to. */
const corners = (m: THREE.Mesh) => {
  const [at, uv] = [m.geometry.getAttribute('position'), m.geometry.getAttribute('uv')]
  return Array.from({ length: at.count }, (_, i) => ({ at: new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld), u: uv.getX(i), v: uv.getY(i) }))
}

describe('a building with nothing chosen for it', () => {
  it('is what it was, and so is one with something on it that nobody here knows', () => {
    const { b, p } = house()
    b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
    const as = (x: Building) => put(x, p).all.map((m) => [m.userData.t, m.geometry.getAttribute('position').count, Array.from(m.geometry.getAttribute('position').array).reduce((n, q) => n + Math.abs(q), 0).toFixed(3)])
    const plain = as(b)
    const other = structuredClone(b)
    other.clad = 'no-such-thing'
    other.roof!.cover = 'nor-this'
    Object.assign(other.levels[0].rooms[0], { floor: 'nor-this', walls: 'nor-this', ceiling: 'nor-this' })
    expect(as(other)).toEqual(plain)
    expect(put(b).all.map(drawnIn).filter(Boolean)).toEqual([])
  })
})

describe('the floor of a room', () => {
  it('goes on from one room to the next without a break where both have the same, and is one piece', () => {
    const { b, p, g } = house()
    for (const r of g.rooms) r.floor = 'floor-herringbone'
    const floors = put(b, p).of('floor').filter((m) => drawnIn(m) === 'floor-herringbone')
    expect(floors.length).toBe(1)
    // however far apart two places on it are, that is how far apart they are on the pattern, and one metre along the house is one metre along it
    const list = corners(floors[0])
    for (const a of list) {
      expect(a.u).toBeCloseTo(a.at.x, 4)
      expect(a.v).toBeCloseTo(a.at.z, 4)
    }
  })
  it('is laid along the house, whichever way the house was drawn', () => {
    const turned = (deg: number) => {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
      const p = newProject('Test')
      const b = p.buildings[0]
      addRoom(p, b.id, b.levels[0].id, box(0, 0, 9, 4).map((q) => v(q.x * c - q.y * s, q.x * s + q.y * c)), 'living')
      return layOf(levelWalls(b.levels[0]))
    }
    for (const deg of [0, 20, 30, 75]) {
      const d = turned(deg)
      expect(Math.abs(d.x * Math.cos((deg * Math.PI) / 180) + d.y * Math.sin((deg * Math.PI) / 180)), `at ${deg}`).toBeCloseTo(1, 4)
      expect(d.x).toBeGreaterThan(0)
    }
    expect(layOf([])).toEqual(v(1, 0))
  })
  it('keeps the pattern the size it is, however it is turned', () => {
    const g = new THREE.PlaneGeometry(3, 2)
    const at = g.getAttribute('position')
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i)]).flat(), 2))
    runAlong(g, v(Math.cos(0.5), Math.sin(0.5)))
    const uv = g.getAttribute('uv')
    for (let i = 0; i < at.count; i++) for (let k = 0; k < at.count; k++) expect(Math.hypot(uv.getX(i) - uv.getX(k), uv.getY(i) - uv.getY(k))).toBeCloseTo(Math.hypot(at.getX(i) - at.getX(k), at.getY(i) - at.getY(k)), 4)
    // the longest side of a drive is the way it is paved, and the way back to the start of a road is no side of it
    expect(Math.abs(longWay(box(0, 0, 3, 9)).y)).toBeCloseTo(1)
    expect(Math.abs(longWay([v(0, 0), v(3, 0), v(3, 2)], false).x)).toBeCloseTo(1)
  })
})

describe('the walls of a room', () => {
  const lined = (more: (b: Building) => void = () => {}) => {
    const { b, p, g, up } = house()
    g.rooms[1].walls = 'tile-square-white'
    more(b)
    const done = settleAttics(p).buildings[0]
    return { b: done, g: done.levels[0], up, ...put(done, p) }
  }
  it('are covered from the floor to the ceiling on the inside of that room and of no other', () => {
    const { of, g, all } = lined()
    const list = of('lining')
    expect(list.map(drawnIn)).toEqual(['tile-square-white'])
    const h = g.height
    const hard = all.filter((m) => ['lining', 'wall', 'joinery'].includes(m.userData.t))
    const seen = (at: [number, number, number], way: [number, number, number]) => drawnIn(met(hard, at, way)!.object as THREE.Mesh)
    // above the skirting, that is
    for (const y of [0.3, 1.2, h - 0.05]) {
      expect(seen([6.5, y, 1.5], [0, 0, 1]), `back wall at ${y}`).toBe('tile-square-white')
      expect(seen([7, y, 2], [1, 0, 0]), `side at ${y}`).toBe('tile-square-white')
    }
    // the other side of the same wall, in the living room, is plaster
    expect(met(list, [4, 1, 3], [1, 0, 0], 1) === undefined).toBe(true)
    const box = new THREE.Box3().setFromObject(list[0])
    expect([box.min.y, box.max.y]).toEqual([0, expect.closeTo(h, 4)])
    // nothing of it goes out past the walls of the room
    expect(box.min.x).toBeGreaterThan(4.99)
    expect(box.max.x).toBeLessThan(8.01)
  })
  it('are left open for the doors and the windows in them', () => {
    const { of } = lined()
    const list = of('lining')
    expect(!!met(list, [5.6, 1, 2], [-1, 0, 0])).toBe(false)
    expect(!!met(list, [5.6, 2.2, 2], [-1, 0, 0])).toBe(true)
    expect(!!met(list, [6.5, 1.4, 1], [0, 0, -1])).toBe(false)
    for (const y of [0.5, 2.2]) expect(!!met(list, [6.5, y, 1], [0, 0, -1]), `over and under the window at ${y}`).toBe(true)
  })
  it('face into it, level and true to size, whichever way round the room was drawn', () => {
    const { of } = lined((b) => b.levels[0].rooms[1].poly.reverse())
    const [m] = of('lining')
    for (const [at, way] of [[[6.5, 0.4, 2], [0, 0, 1]], [[6.5, 0.4, 2], [0, 0, -1]], [[6.5, 0.4, 3], [1, 0, 0]], [[6.5, 0.4, 3.2], [-1, 0, 0]]] as [[number, number, number], [number, number, number]][]) {
      const h = met([m], at, way)
      expect(!!h, `looking ${way}`).toBe(true)
      expect(h!.face!.normal.dot(new THREE.Vector3(...way))).toBeCloseTo(-1, 3)
    }
    const list = corners(m)
    for (const a of list) for (const b of list) if (Math.abs(a.at.x - b.at.x) < 1e-6) expect(Math.abs(a.v - b.v)).toBeCloseTo(Math.abs(a.at.y - b.at.y), 4)
  })
  it('stop at the slope of the roof in an attic', () => {
    const p = newProject('Test')
    const b = p.buildings[0]
    addRoom(p, b.id, b.levels[0].id, box(0, 0, 8, 6), 'living')
    b.roof = { kind: 'gable', pitch: 45, overhang: 0.3 }
    const attic = addAttic(b)!
    if (!attic.rooms.length) addRoom(p, b.id, attic.id, box(1, 1.5, 7, 4.5), 'bedroom')
    for (const r of attic.rooms) r.walls = 'panel-shaker-sage'
    const done = settleAttics(p).buildings[0]
    const { of, built } = put(done, p)
    const list = of('lining')
    expect(list.length).toBe(1)
    const roof = meshes(built.roof!).filter((m) => m.userData.t === 'roof')
    for (const q of corners(list[0])) expect(!!met(roof, [q.at.x, q.at.y + 0.001, q.at.z], [0, 1, 0], 9), `${q.at.toArray().map((n) => n.toFixed(2))}`).toBe(true)
  })
  it('hide nothing that a tap is meant for', () => {
    const { built, of } = lined()
    expect(built.solid.includes(of('lining')[0])).toBe(false)
  })
})

describe('the walls of a room of glass, where it is against the house', () => {
  /** A house 9 by 6 with its ridge along it, a room of glass against one side of that, and the walls of both rooms painted. */
  const painted = (storeys: number, at: Vec2) => {
    const p = newProject('Test')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, box(0, 0, 9, 6), 'living', 'Living room')
    if (storeys > 1) addRoom(p, b.id, (b.levels[1] ?? addLevel(p, b.id)!).id, box(0, 0, 9, 6), 'bedroom', 'Bedroom')
    b.roof = { kind: 'gable', pitch: 40, overhang: 0.3 }
    const r = addConservatory(p, { buildingId: b.id, levelId: g.id, at }, { ...USUAL, style: 'gable', width: 4 })
    if (typeof r === 'string') throw new Error(r)
    for (const x of g.rooms) x.walls = 'paint-emerald'
    const linings = put(b, p).of('lining')
    /** What of the paint is on the bricks of the house, by how far along the wall it is, and how high the glass is over that. */
    const on = linings.flatMap(corners).filter(({ at: q }) => (at.y > 6 ? Math.abs(q.z - 6.1255) < 0.002 : Math.abs(q.x - 9.1255) < 0.002))
    const glass = (q: THREE.Vector3) => underRoof(b, g, openRoof(b, g, r)!, at.y > 6 ? v(q.x, 6.2) : v(9.2, q.z))
    return { linings, on: on.map(({ at: q }) => ({ high: q.y, glass: glass(q) })), top: Math.max(...on.map((x) => x.at.y)) }
  }
  it('are covered up to the glass overhead and not past it, with the bricks of the storey above behind that', () => {
    const { on, top } = painted(2, v(4.5, 6.2))
    for (const x of on) expect(x.high).toBeLessThan(x.glass + 0.01)
    // it is higher in the middle than the ceilings of the house are
    expect(top).toBeGreaterThan(2.9)
    expect(top).toBeCloseTo(Math.max(...on.map((x) => x.glass)), 1)
  })
  it('go no higher than the house does there: to the top of a wall with the eaves on it, and up the end of a roof', () => {
    expect(painted(1, v(4.5, 6.2)).top).toBeCloseTo(2.4, 1)
    const end = painted(1, v(9.2, 3))
    expect(end.top).toBeGreaterThan(2.9)
    for (const x of end.on) expect(x.high).toBeLessThan(x.glass + 0.01)
  })
  it('show no brick through the paint, from wherever they are looked along', () => {
    const { linings } = painted(2, v(4.5, 6.2))
    // the bricks are not set back from where they are, as the plaster of the other walls is
    const back = (on: boolean) => linings.filter((m) => corners(m).some(({ at: q }) => Math.abs(q.z - 6.1255) < 0.002) === on).map((m) => (m.material as THREE.Material).polygonOffset)
    expect(back(true)).toEqual([false])
    expect(back(false)).toEqual([true])
  })
})

describe('the ceiling of a room', () => {
  it('is over that room, and those with none chosen have the one that every room had', () => {
    const { b, p, g } = house()
    g.rooms[0].ceiling = 'ceiling-beams'
    const { of, built, paint } = put(b, p)
    const list = of('ceiling')
    expect(list.map(drawnIn).sort()).toEqual(['ceiling-beams', undefined, undefined])
    expect(built.storeys[0].ceiling.filter((m) => list.includes(m as THREE.Mesh)).length).toBe(2)
    expect(drawnIn(met(list, [2, 1, 2], [0, 1, 0])!.object as THREE.Mesh)).toBe('ceiling-beams')
    expect((met(list, [6.5, 1, 2], [0, 1, 0])!.object as THREE.Mesh).material === paint.ceiling).toBe(true)
  })
})

describe('the outside of a building', () => {
  it('is faced with what was chosen in place of its brick, up its gables as well', () => {
    const { b, p } = house()
    b.roof = { kind: 'gable', pitch: 35, overhang: 0.3 }
    b.clad = 'stone-cotswold'
    const { all } = put(b, p)
    const seen = all.filter((m) => m.userData.t === 'wall' || m.userData.t === 'roof')
    for (const y of [1, 3.5, 5.6]) expect(drawnIn(met(seen, [-2, y, 2], [1, 0, 0])!.object as THREE.Mesh), `at ${y}`).toBe('stone-cotswold')
    expect(drawnIn(met(seen, [3.5, 1, -2], [0, 0, 1])!.object as THREE.Mesh)).toBe('stone-cotswold')
  })
  it('can be of something else on one wall, as far as that wall goes', () => {
    const { b, p, g } = house()
    b.clad = 'brick-red'
    g.walls = [{ id: 'w', a: v(0, 0), b: v(5, 0), clad: 'render-white' }]
    const { all } = put(b, p)
    const seen = all.filter((m) => m.userData.t === 'wall')
    const at = (x: number, y = 1) => drawnIn(met(seen, [x, y, -2], [0, 0, 1])!.object as THREE.Mesh)
    expect([at(0.4), at(4.6), at(5.4), at(7.6)]).toEqual(['render-white', 'render-white', 'brick-red', 'brick-red'])
    // over it is the storey above, which was not chosen for
    expect(at(1, 3.6)).toBe('brick-red')
    // how the sides of its door are finished goes with the wall that the door is in
    expect(at(3.5, 2.2)).toBe('render-white')
  })
})

describe('a roof', () => {
  it('is covered with what was chosen, each part of it by itself', () => {
    const { b, p } = house()
    addRoom(p, b.id, b.levels[0].id, box(8, 0, 12, 4), 'garage')
    b.roof = { kind: 'gable', pitch: 35, overhang: 0.3, cover: 'roof-slate' }
    b.roofParts = [{ levelId: b.levels[0].id, at: v(10, 2), roof: { kind: 'mono', pitch: 15, overhang: 0.3, cover: 'metal-seam' } }]
    const { built } = put(b, p)
    const roof = meshes(built.roof!)
    expect(drawnIn(met(roof, [3, 20, 1], [0, -1, 0], 30)!.object as THREE.Mesh)).toBe('roof-slate')
    expect(drawnIn(met(roof, [10, 20, 2], [0, -1, 0], 30)!.object as THREE.Mesh)).toBe('metal-seam')
    // with none chosen for the one it goes by the main one, and if that is glass it is tiled as it always was
    const low = (b: Building) => {
      const x = put(structuredClone(b), p)
      const m = met(meshes(x.built.roof!), [10, 20, 2], [0, -1, 0], 30)!.object as THREE.Mesh
      return m.material === x.paint.roof ? 'tiles' : drawnIn(m)
    }
    delete b.roofParts[0].roof.cover
    expect(low(b)).toBe('roof-slate')
    b.roof.cover = 'glass-clear'
    expect(low(b)).toBe('tiles')
  })
  it('of tinted glass or in sheets is as it was chosen, and one of plain glass has that of the windows', () => {
    const { b, p } = house()
    const over = (cover: string) => {
      b.roof = { kind: 'gable', pitch: 35, overhang: 0.3, cover }
      const { built, paint } = put(structuredClone(b), p)
      const panes = meshes(built.group).filter((m) => m.userData.t === 'glass')
      const m = met(panes, [3, 20, 1.03], [0, -1, 0], 30)!.object as THREE.Mesh
      return m.material === paint.glass ? 'glass' : drawnIn(m)
    }
    expect([over('glass-clear'), over('glass-blue'), over('poly-opal')]).toEqual(['glass', 'glass-blue', 'poly-opal'])
  })
})

describe('knowing when what is on a building has changed', () => {
  const mine: LibThing = { id: 'mine', v: 1, kind: 'texture', name: 'Mine', words: '', group: 'Paint', spec: { t: 'texture', use: ['inside'], base: '#aabbcc', look: { kind: 'plain' } } }
  it('is nothing at all where nothing out of the library is on it', () => {
    const { b, p } = house()
    expect(wornBy(b, p)).toBe('')
    expect(wornOn([{}, {}], p)).toBe('')
    expect(wornOn(undefined, p)).toBe('')
  })
  it('tells one that has come, one that was changed, and one that is not to be had', () => {
    const { b, p, g } = house()
    g.rooms[0].walls = 'mine'
    const none = wornBy(b, p)
    const come: Project = { ...p, lib: [mine] }
    const first = wornBy(b, come)
    expect(none).toBe('')
    expect(first).not.toBe('')
    expect(wornBy(b, come)).toBe(first)
    const changed: Project = { ...p, lib: [{ ...mine, spec: { ...mine.spec, base: '#112233' } as LibThing['spec'] }] }
    expect(wornBy(b, changed)).not.toBe(first)
    expect(finder(changed)('mine')?.base).toBe('#112233')
    expect(finder()('mine')).toBeUndefined()
    expect(finder()('roof-slate')).toBe(surfaceOf('roof-slate'))
  })
})
