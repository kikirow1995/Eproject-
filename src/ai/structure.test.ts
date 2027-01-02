import { beforeAll, describe, expect, it } from 'vitest'
import { pointInPoly } from '../geom/geom'
import { fabricOf } from '../model/fabric'
import { loadShelf } from '../model/library'
import { newProject } from '../model/ops'
import type { Asset, Project } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { describeFloor } from './describe'
import { readPlan } from './plan'
import { refsOf } from './refs'
import { partCalled } from './structure'

beforeAll(() => loadShelf())

const build = (p: Project, x: unknown) => {
  const { plan, wrong } = readPlan(x)
  const out = buildPlan(p, plan)
  return { ...out, look: [...wrong, ...out.look] }
}
const change = (p: Project, a: Asset, set: unknown, move?: unknown) => applyChanges(p, [{ id: refsOf(p)('asset', a.id), ...(set ? { set } : {}), ...(move ? { move } : {}) }])
/** A house with a bedroom upstairs that goes three metres out over the garden at the bottom of the page. */
const house = (ground: object = {}) => ({
  buildings: [{ name: 'House', floors: [
    { name: 'Ground floor', height: 2.4, rooms: [{ name: 'Lounge', box: [0, 0, 6, 5] }], doors: [{ between: ['Lounge', 'outside'], wall: 'top' }], stairs: [{ room: 'Lounge' }], ...ground },
    { name: 'First floor', rooms: [{ name: 'Bedroom', box: [0, 0, 6, 8] }] },
  ] }],
  wiring: 'items',
})
const parts = (p: Project) => p.assets.filter((a) => fabricOf(a))

describe('something to hold up what hangs over', () => {
  it('is asked for where there is nothing, and how is said', () => {
    const p = newProject('Float')
    expect(build(p, house()).look.join()).toMatch(/hangs in the air.*structure: \[\{ kind: "pillar", holds: "First floor" \}\]/)
  })
  it('goes under each corner of it that is held up by no wall, from the ground to the underside', () => {
    const p = newProject('Held')
    const { look, made } = build(p, house({ structure: [{ kind: 'pillar', holds: 'First floor', size: [0.4, 0.4], finish: 'brick-blue' }] }))
    expect(look).toEqual([])
    const all = parts(p)
    expect(all).toHaveLength(2)
    for (const a of all) {
      expect(a).toMatchObject({ lib: 'pillar-square', w: 0.4, d: 0.4, faced: 'brick-blue', h: 0 })
      expect(a.ht).toBeGreaterThan(2.3)
      expect(pointInPoly(a, [{ x: -0.3, y: 5 }, { x: 6.3, y: 5 }, { x: 6.3, y: 8.3 }, { x: -0.3, y: 8.3 }])).toBe(true)
    }
    expect(all.map((a) => Math.round(a.x)).sort()).toEqual([0, 6])
    expect(made.join()).toContain('2 × Square pillar 0.4 × 0.4')
  })
  it('has sockets on it, and equipment, in the same go', () => {
    const p = newProject('Fixed')
    const { look } = build(p, house({
      structure: [{ kind: 'steel column', at: [3, 6.5], name: 'Porch post' }],
      items: [{ kind: 'outdoor socket', on: 'Porch post', wall: 'bottom', h: 1 }, { kind: 'socket2', on: 'pillar', count: 2, h: 0.45 }],
      assets: [{ type: 'boiler', on: 'Porch post', wall: 'top', h: 1.4 }],
    }))
    expect(look.filter((x) => !/hangs in the air|circuit|wired/.test(x))).toEqual([])
    const [post] = parts(p)
    expect(post.lib).toBe('pillar-steel')
    expect(p.points).toHaveLength(3)
    for (const x of [...p.points, p.assets.find((a) => a.kind === 'boiler')!]) expect(x.fixed).toBe(post.id)
    expect(Math.sin(p.points[0].angle)).toBeCloseTo(1)
    expect(p.points[0].h).toBe(1)
  })
})

describe('parts of a wall, beams and ceilings', () => {
  it('are of the size that was asked for, in what was asked for', () => {
    const p = newProject('Parts')
    const { look } = build(p, house({
      structure: [
        { kind: 'section of wall', room: 'Lounge', wall: 'left', along: 2, size: [1.5, 0.02, 1], h: 0.5, finish: 'render-white' },
        { kind: 'frame', room: 'Lounge', wall: 'right', fit: 'wall', size: [2, 0.44, 2.2], frame: 0.3 },
        { kind: 'exposed joists', room: 'Lounge', size: [1.2, 1.2] },
        { kind: 'timber beam', room: 'Lounge', count: 3 },
        { kind: 'pillar', holds: true },
      ],
      doors: [{ between: ['Lounge', 'outside'], wall: 'top', arch: 'round' }],
      windows: [{ room: 'Lounge', wall: 'bottom', arch: 'pointed', rise: 0.5 }],
    }))
    expect(look).toEqual([])
    const of = (lib: string) => parts(p).filter((a) => a.lib === lib)
    expect(of('wall-section')[0]).toMatchObject({ w: 1.5, ht: 1, h: 0.5, faced: 'render-white' })
    // on the outside of the wall, as it is an outside one
    expect(of('wall-section')[0].x).toBeLessThan(0)
    expect(of('wall-frame')[0]).toMatchObject({ d: 0.44, frame: 0.3, ht: 2.2 })
    expect(of('wall-frame')[0].w).toBeGreaterThan(5)
    expect(of('open-ceiling')[0]).toMatchObject({ w: 1.2, d: 1.2 })
    expect(of('beam-timber')).toHaveLength(3)
    for (const b of of('beam-timber')) expect(b.w).toBeCloseTo(4.85, 0)
    expect(new Set(of('beam-timber').map((b) => Math.round(b.x * 10))).size).toBe(3)
    const l = p.buildings.find((b) => !b.grounds)!.levels[0]
    expect(l.openings.map((o) => o.arch?.as)).toEqual(['round', 'pointed'])
    expect(l.openings[1].arch!.rise).toBe(0.5)
    const said = describeFloor(p, p.buildings.find((b) => !b.grounds)!, l)
    expect(said).toMatch(/arch round \(rise/)
    expect(said).toContain('render')
  })
  it('are moved, sized, faced and made to fit', () => {
    const p = newProject('Change')
    build(p, house({ structure: [{ kind: 'pillar', at: [3, 6.5], size: [0.3, 0.3, 1] }, { kind: 'wall section', room: 'Lounge', wall: 'left', size: [1, 0.1, 1], finish: 'brick-red' }, { kind: 'rsj', room: 'Lounge' }] }))
    const [pillar, section, beam] = parts(p)
    expect(pillar.ht).toBe(1)
    expect(change(p, pillar, { fit: 'up', size: [0.5, 0.5], finish: 'stone-cotswold' }).wrong).toEqual([])
    expect(pillar).toMatchObject({ w: 0.5, d: 0.5, faced: 'stone-cotswold' })
    expect(pillar.ht).toBeGreaterThan(2.3)
    expect(change(p, pillar, undefined, { at: [1, 7] }).wrong).toEqual([])
    expect([Math.round(pillar.x), Math.round(pillar.y)]).toEqual([1, 7])
    expect(change(p, section, { fit: 'wall', frame: 0.2 }, { wall: 'right' }).wrong).toEqual([])
    expect(section.x).toBeGreaterThan(5.9)
    expect(section.frame).toBe(0.2)
    expect(section.w).toBeGreaterThan(4.5)
    expect(change(p, section, { frame: 0 }).done[0]).toContain('filled in')
    expect(change(p, beam, { frame: 0.2 }).wrong.join()).toContain('only a section of a wall has a border')
    expect(change(p, beam, { fit: 'sideways' }).wrong.join()).toContain('across (wall to wall)')
    expect(applyChanges(p, [{ id: refsOf(p)('asset', beam.id), delete: true }]).done[0]).toContain('Took out Steel beam')
  })
  it('puts an arch over what is there, and squares it off', () => {
    const p = newProject('Arch')
    build(p, house())
    const o = p.buildings[0].levels[0].openings[0]
    const to = (set: unknown) => applyChanges(p, [{ id: refsOf(p)('opening', o.id), set }])
    expect(to({ arch: 'pointed', rise: 0.2 }).wrong).toEqual([])
    expect(o.arch).toEqual({ as: 'pointed', rise: 0.2 })
    expect(to({ arch: 'none' }).wrong).toEqual([])
    expect(o.arch).toBeUndefined()
    expect(to({ arch: 'wobbly' }).wrong.join()).toContain('arch is round, low, pointed or none')
  })
})

it('knows what anybody calls them', () => {
  const as: Record<string, string> = {
    pillar: 'pillar-square', 'brick pier': 'pillar-square', column: 'pillar-square', 'round column': 'pillar-round', 'acrow prop': 'pillar-steel', 'steel post': 'pillar-steel', 'oak post': 'post-timber', post: 'post-timber',
    beam: 'beam-timber', RSJ: 'beam-steel', 'steel beam': 'beam-steel', 'boxed-in beam': 'beam-plastered', 'wall section': 'wall-section', 'chimney breast': 'wall-section', frame: 'wall-frame', 'exposed joists': 'open-ceiling', 'open ceiling': 'open-ceiling', square_pillar: 'pillar-square',
  }
  for (const [said, id] of Object.entries(as)) expect([said, partCalled(said)]).toEqual([said, id])
  expect(partCalled('a hedgehog')).toBeUndefined()
})
