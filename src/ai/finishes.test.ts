import { beforeAll, describe, expect, it } from 'vitest'
import { levelWalls } from '../geom/geom'
import { isFor, type FinishOn } from '../model/finishing'
import { libOf, loadShelf, shelfNow, type LibThing } from '../model/library'
import { newProject } from '../model/ops'
import { useStore } from '../model/store'
import type { ID, Project } from '../model/types'
import { buildPlan } from './build'
import { applyChanges } from './change'
import { describeFloor, describeJob, describeOutside } from './describe'
import { finishTo, finishesFound, outOfLibrary, wallsTo } from './finishes'
import { readPlan } from './plan'
import { refsOf } from './refs'

const OWN: LibThing = { id: 'own-lilac-lino', v: 1, kind: 'texture', name: 'Lilac speckled lino', words: '', group: 'Vinyl and rubber', spec: { t: 'texture', use: ['floor'], base: '#b9a7cf', look: { kind: 'plain' } } }

function house(building: object = {}, floor: object = {}, outside: object[] = [], mine: unknown = [], turn = 0) {
  const p = newProject('Finishes')
  const rooms = [{ name: 'Lounge', box: [0, 0, 4, 4] }, { name: 'Kitchen', box: [4.1, 0, 3, 4] }]
  const up = { name: 'First floor', rooms: [{ name: 'Bedroom', box: [0, 0, 7.1, 4] }] }
  const { plan, wrong } = readPlan({ wiring: 'none', buildings: [{ name: 'House', turn, roof: { kind: 'gable' }, floors: [{ name: 'Ground floor', rooms, ...floor }, up], ...building }], outside })
  const got = buildPlan(p, plan, undefined, mine as never)
  const b = p.buildings[0]
  const [l, first] = b.levels
  // a house with no doors is told of as well, which has nothing to do with this
  const look = got.look.filter((x) => !/^There (is|are) no (door|stairs)/.test(x))
  return { p, b, l, first, wrong, made: got.made, look, room: (n: string) => [...l.rooms, ...first.rooms].find((r) => r.name === n)! }
}
/** The first lines of what the AI reads of a job. */
const outline = (p: Project) => describeJob(p, useStore.getState().settings)
const tell = (p: Project, id: string, set: object, mine?: unknown) => applyChanges(p, [{ id, set }], mine)
/** What each outside wall of a storey is in, by the side of the plan that it is on. */
const around = (l: ReturnType<typeof house>['l']) => {
  const walls = levelWalls(l).filter((w) => w.out || w.faced)
  const [low, high] = [Math.min(...walls.map((w) => Math.min(w.a.y, w.b.y))), Math.max(...walls.map((w) => Math.max(w.a.y, w.b.y)))]
  const at = (y: number) => [...new Set(walls.filter((w) => Math.abs(w.a.y - y) < 0.01 && Math.abs(w.b.y - y) < 0.01).map((w) => w.clad))]
  return { top: at(low), bottom: at(high) }
}

beforeAll(() => loadShelf())

describe('finishes said in what is built', () => {
  it('go on every part of a house, its garden and its drive, in the one go', () => {
    const { p, b, l, room, wrong, look, made } = house(
      { walls: 'white render', roof: { kind: 'gable', cover: 'slates' } },
      {
        rooms: [
          { name: 'Lounge', box: [0, 0, 4, 4], floor: 'grey carpet', walls: 'sage green', ceiling: 'oak beams' },
          { name: 'Kitchen', box: [4.1, 0, 3, 4], floor: 'floor-check' },
        ],
      },
      [{ kind: 'patio', box: [0, 5, 4, 3], finish: 'Sandstone paving' }, { kind: 'lawn', box: [5, 5, 6, 6] }, { kind: 'path', line: [[-2, -3], [8, -3]], finish: 'golden gravel' }],
    )
    expect([wrong, look]).toEqual([[], []])
    expect(b.clad).toBe('render-white')
    expect(b.roof?.cover).toBe('roof-slate')
    expect(room('Lounge')).toMatchObject({ floor: 'carpet-grey', walls: 'paint-sage', ceiling: 'ceiling-beams' })
    expect(room('Kitchen')).toMatchObject({ floor: 'floor-check' })
    expect(room('Kitchen').walls).toBeUndefined()
    expect(p.ground!.map((g) => g.look)).toEqual(['paving-sandstone', undefined])
    expect(p.roads![0].look).toBe('gravel-gold')
    const said = made.join('\n')
    expect(said).toContain('Finishes: House outside walls in White render; Lounge floor in Grey carpet, walls in Sage green, ceiling in Oak beams, white plaster; Kitchen floor in Black and white tiles; House roof in Slates')
    expect(said).toContain('Patio in Sandstone paving')
    // what is used is in the job, so that it is there for whoever opens it
    for (const id of ['render-white', 'roof-slate', 'carpet-grey', 'gravel-gold']) expect(libOf({ lib: p.lib }, id), id).toBeTruthy()

    // and it is all told of again when it is read
    expect(outline(p)).toMatch(/BUILDING .*, walls White render, gable roof .* in Slates/)
    const floor = describeFloor(p, b, l)
    expect(floor).toMatch(/Lounge.*, floor Grey carpet, walls Sage green, ceiling Oak beams, white plaster/)
    expect(describeOutside(p)).toMatch(/Patio.* in Sandstone paving .*\n[^]*in Gravel, golden/)
  })
  it('are one for each side of the plan, or for one floor alone', () => {
    for (const turn of [0, 30]) {
      const { b, l, first, look, p } = house({ walls: { all: 'red brick', top: 'Cotswold stone' } }, { outside_walls: { bottom: 'larch' } }, [], [], turn)
      expect(look).toEqual([])
      expect(b.clad).toBe('brick-red')
      expect(around(l)).toEqual({ top: ['stone-cotswold'], bottom: ['timber-larch'] })
      expect(around(first)).toEqual({ top: ['stone-cotswold'], bottom: [undefined] })
      expect(outline(p)).toContain('walls Red brick, Cotswold stone on the top of the Ground floor and the top of the First floor, Larch boards on the bottom of the Ground floor')
    }
  })
  it('that say one of the five old words are what they always were', () => {
    for (const word of ['brick', 'render', 'stone', 'timber', 'metal', 'Render']) {
      const { b, p, look } = house({ walls: word })
      expect(look).toEqual([])
      expect([b.finish, b.clad, p.lib]).toEqual([word.toLowerCase(), undefined, undefined])
    }
    const { b, p, l } = house()
    expect([b.finish, b.clad, b.roof?.cover, p.lib]).toEqual([undefined, undefined, undefined, undefined])
    // nothing is said of what nobody chose
    expect(`${outline(p)}${describeFloor(p, b, l)}`).not.toMatch(/ in (undefined|the usual)|walls |, floor /)
  })
  it('that there are none of are said to be, with the nearest', () => {
    const { b, room, look } = house({ walls: 'purple unicorn' }, { rooms: [{ name: 'Lounge', box: [0, 0, 4, 4], floor: 'fish scale tiles', walls: 'glass' }] })
    expect([b.clad, room('Lounge').floor, room('Lounge').walls]).toEqual([undefined, undefined, undefined])
    expect(look.join('\n')).toMatch(/House: there is no finish for that called "purple unicorn"/)
    expect(look.join('\n')).toMatch(/Lounge: there is no finish for that called "fish scale tiles" \(the nearest are .*tiles.*\): find \{ words \} says what there is/)
    expect(look.join('\n')).toMatch(/not covered with glass but made of it: conservatory does that/)
  })
  it('said again of a building that is there do not do away with what one side of it was given', () => {
    const { p, b, l } = house({ walls: { all: 'red brick', top: 'flint' } })
    const { plan } = readPlan({ wiring: 'none', buildings: [{ name: 'House', walls: 'red brick', floors: [{ name: 'Ground floor', rooms: [{ name: 'Utility', box: [7.2, 0, 2, 4] }] }] }] })
    buildPlan(p, plan)
    expect(b.clad).toBe('brick-red')
    expect(around(l).top).toContain('stone-flint')
  })
})

describe('finishes changed one at a time', () => {
  it('go on by any of the words for it, and come off with "usual"', () => {
    const { p, b, l, room } = house({}, {}, [{ kind: 'lawn', box: [0, 6, 5, 5] }, { kind: 'road', line: [[-3, -4], [9, -4]] }])
    const ref = refsOf(p)
    const [house_, floor, lounge, lawn, road] = [ref('building', b.id), ref('floor', l.id), ref('room', room('Lounge').id), ref('ground', p.ground![0].id), ref('road', p.roads![0].id)]
    const did = (id: string, set: object) => {
      const got = tell(p, id, set)
      expect(got.wrong, JSON.stringify(set)).toEqual([])
      return got.done.join()
    }
    // what they are called may be put better any day: what is said is the name as it is now
    const name = (id: ID) => shelfNow().get(id)!.name
    expect(did(house_, { walls: 'larch', roof: { cover: 'clay tiles' } })).toContain(`outside walls in ${name('timber-larch')}, roof in ${name('roof-clay')}`)
    expect([b.clad, b.roof?.cover]).toEqual(['timber-larch', 'roof-clay'])
    expect(did(house_, { walls: { left: 'white render' } })).toContain(`left side in ${name('render-white')}`)
    expect(did(floor, { outside_walls: 'Flint' })).toContain(`outside walls in ${name('stone-flint')}`)
    expect(around(l)).toEqual({ top: ['stone-flint'], bottom: ['stone-flint'] })
    expect(did(lounge, { floor: 'oak herringbone', walls: 'exposed brick', ceiling: 'suspended ceiling' })).toContain(`floor in ${name('floor-herringbone')}, walls in ${name('brick-red')}, ceiling in ${name('ceiling-grid')}`)
    expect(did(lawn, { finish: 'fake grass' })).toContain(`in ${name('ground-turf')}`)
    expect(did(road, { finish: 'block paving' })).toContain(`in ${name('paving-block')}`)
    // one of the old five does away with all of it, as it does in the menu
    expect(did(house_, { walls: 'render' })).toContain('outside walls in Render')
    expect([b.finish, b.clad, l.facings?.length ?? 0]).toEqual(['render', undefined, 0])
    expect(did(lounge, { floor: 'usual', walls: 'white', ceiling: 'none' })).toContain('floor in the usual, walls in plain white, ceiling in plain white')
    did(lawn, { finish: 'usual' })
    did(road, { finish: 'usual' })
    did(house_, { roof: { cover: 'usual' } })
    expect([room('Lounge').floor, room('Lounge').walls, room('Lounge').ceiling, p.ground![0].look, p.roads![0].look, b.roof?.cover]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
  })
  it('that cannot be done are said, and change nothing', () => {
    const { p, b, room } = house()
    const ref = refsOf(p)
    for (const [id, set, why] of [
      [ref('building', b.id), { walls: 'xylophone' }, /no finish for that called "xylophone"/],
      [ref('building', b.id), { walls: 7 }, /walls is a finish by its name, or one for each side/],
      [ref('room', room('Lounge').id), { floor: true }, /a finish is said by its name/],
      [ref('room', room('Lounge').id), { floor: 'xylophone' }, /no finish/],
    ] as const) {
      const was = JSON.stringify(p)
      expect(tell(p, id, set).wrong.join(), JSON.stringify(set)).toMatch(why)
      expect(JSON.stringify(p)).toBe(was)
    }
  })
  it('that somebody made for themselves go by their names as well, and stay in the job', () => {
    const { p, room } = house()
    const ref = refsOf(p)('room', room('Lounge').id)
    expect(tell(p, ref, { floor: 'lilac speckled lino' }, [OWN]).wrong).toEqual([])
    expect(room('Lounge').floor).toBe(OWN.id)
    expect(libOf({ lib: p.lib }, OWN.id)?.name).toBe(OWN.name)
    // somebody else who has the job can use it too
    const k = refsOf(p)('room', room('Kitchen').id)
    expect(tell(p, k, { floor: 'lilac speckled lino' }).wrong).toEqual([])
    expect(finishesFound(p, 'lilac speckled', [])).toEqual(['Lilac speckled lino (floor)'])
  })
})

describe('which finish is meant', () => {
  it('is that very one for each by its name, and by what the app calls it', () => {
    const { p, b, l, room } = house({}, {}, [{ kind: 'patio', box: [0, 6, 5, 5] }])
    const on = (t: LibThing): [FinishOn, () => ID | undefined] | undefined => {
      if (t.spec.t !== 'texture') return
      const is = (use: string) => (t.spec.t === 'texture' ? (t.spec.use as string[]) : []).includes(use)
      const r = room('Lounge')
      if (is('floor')) return [{ t: 'room', id: r.id, part: 'floor' }, () => r.floor]
      if (is('ceiling')) return [{ t: 'room', id: r.id, part: 'ceiling' }, () => r.ceiling]
      if (is('ground')) return [{ t: 'ground', id: p.ground![0].id }, () => p.ground![0].look]
      if (is('roof')) return [{ t: 'roof', id: b.id, part: 0 }, () => b.roof?.cover]
      return [{ t: 'room', id: r.id, part: 'walls' }, () => r.walls]
    }
    expect(l.rooms.length).toBe(2)
    const wrong: string[] = []
    let n = 0
    for (const t of shelfNow().values()) {
      const at = on(t)
      if (!at) continue
      n++
      for (const words of [t.name, t.id]) {
        const got = finishTo(p, at[0], words, [])
        if (at[1]() !== t.id) wrong.push(`${words}: ${got.said ?? got.no}`)
      }
    }
    expect(n).toBeGreaterThan(400)
    expect(wrong).toEqual([])
  })
  it('is the plain one where the words are plain, and what the place is done in where they are a colour', () => {
    const { p, b, room } = house({}, {}, [{ kind: 'patio', box: [0, 6, 5, 5] }])
    const lounge = (part: 'floor' | 'walls' | 'ceiling') => ({ t: 'room', id: room('Lounge').id, part }) as const
    // (by what they are and not by what they are called, which may be put better any day)
    for (const [part, words, id] of [
      ['floor', 'wood', 'floor-oak'],
      ['floor', 'oak flooring', 'floor-oak'],
      ['floor', 'tiled', 'floor-tile-grey'],
      ['floor', 'carpet', 'carpet-beige'],
      ['floor', 'concrete', 'floor-concrete'],
      ['floor', 'checkerboard tiles', 'floor-check'],
      ['walls', 'grey', 'paint-pale-grey'],
      ['walls', 'dark green', 'paint-forest'],
      ['walls', 'dark red', 'paint-deep-red'],
      ['walls', 'light pink', 'paint-shell-pink'],
      ['walls', 'dark yellow', 'paint-mustard'],
      ['walls', 'tiled', 'tile-bathroom-white'],
      ['walls', 'subway tiles', 'tile-metro'],
      ['ceiling', 'exposed beams', 'ceiling-beams'],
    ] as const) {
      finishTo(p, lounge(part), words, [])
      expect(room('Lounge')[part], `${part} ${words}`).toBe(id)
    }
    for (const [words, id] of [['white', 'render-white'], ['wood cladding', 'timber-larch'], ['yellow stock brick', 'brick-stock'], ['glass blocks', 'glass-blocks']]) {
      wallsTo(p, b, undefined, { all: words }, [])
      expect(b.clad, words).toBe(id)
    }
    // there is a red in "rendered", and that is not what was asked for
    wallsTo(p, b, undefined, { all: 'red' }, [])
    expect(b.clad).toMatch(/^paint-.*red$/)
  })
  it('is looked for in the library only when something out of it was asked for', () => {
    for (const x of [{ buildings: [{ walls: 'larch' }] }, { buildings: [{ walls: { top: 'white render' } }] }, { buildings: [{ floors: [{ rooms: [{ floor: 'oak' }] }] }] }, { outside: [{ kind: 'lawn', finish: 'stripes' }] }, { parts: [{ part: 'porch' }] }, { changes: [{ id: 'w:a1', set: { outside: 'flint' } }] }, { changes: [{ set: { roof: { cover: 'slate' } } }] }]) expect(outOfLibrary(x), JSON.stringify(x)).toBe(true)
    for (const x of [{ buildings: [{ walls: 'brick', roof: { kind: 'gable' }, floors: [{ name: 'Ground floor', rooms: [{ name: 'Kitchen', box: [0, 0, 1, 1] }], inside_walls: [[0, 0, 1, 1]] }] }], outside: [{ kind: 'lawn', name: 'Lawn' }] }, { changes: [{ id: 'i:a1', set: { label: 'Kitchen' } }] }, null, 'walls']) expect(outOfLibrary(x), JSON.stringify(x)).toBe(false)
  })
  it('is told by its name with what it is meant for', () => {
    expect(finishesFound(null, 'oak herringbone', [])[0]).toBe('Oak herringbone (floor)')
    expect(finishesFound(null, 'xylophone', [])).toEqual([])
    expect([...shelfNow().values()].some((t) => t.spec.t === 'texture' && isFor(t as never, 'roof'))).toBe(true)
  })
})
