// What goes with everything that is said to the AI: the page that they are on, and what they have picked out, by names and references that
// it can use. Whoever says "make this one blue" is not to be asked which.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildDemo } from '../model/demo'
import { loadShelf, shelfNow } from '../model/library'
import { addWish } from '../model/wishes'
import { useStore } from '../model/store'
import type { Project, Selection } from '../model/types'
import { refTo } from './refs'
import { appSays, pickedOut } from './say'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
const S = () => useStore.getState()

describe('what is picked out on the drawing', () => {
  const p = buildDemo()
  const [b] = p.buildings
  const [l] = b.levels
  const at = { buildingId: b.id, levelId: l.id, x: 1, y: 1, h: 1, angle: 0 }
  p.ground = [{ id: 'patio01', kind: 'patio', name: 'Back patio', pts: [{ x: 0, y: 12 }, { x: 4, y: 12 }, { x: 4, y: 15 }], level: 0 } as never]
  p.roads = [{ id: 'drive01', kind: 'road', name: 'Drive', code: 'R1', width: 5, pts: [{ x: 0, y: 30 }, { x: 9, y: 30 }] } as never]
  p.notebook = [{ id: 'note001', kind: 'note', text: 'It sticks', on: { t: 'job' }, created: '', updated: '' } as never]
  p.tails = [{ id: 'tail001', from: { t: 'p', id: p.points[0].id }, pts: [], end: null }]
  l.walls = [{ id: 'wall001', a: { x: 1, y: 1 }, b: { x: 3, y: 1 } } as never]
  addWish(p, { id: 'wish001', kind: 'socket2', ...at })
  const all: [NonNullable<Selection>, RegExp][] = [
    [{ t: 'ground', id: 'patio01' }, /^g:\w+ Back patio, out of doors$/],
    [{ t: 'road', id: 'drive01' }, /^d:\w+ Drive \(road\), out of doors$/],
    [{ t: 'building', id: b.id }, new RegExp(`^h:\\w+ the building ${b.name}$`)],
    [{ t: 'roof', id: b.id, part: 0 }, new RegExp(`^h:\\w+ the roof of ${b.name}$`)],
    [{ t: 'cable', id: p.cables[0].id }, /^a cable of c:\w+ .+, from .+ to .+\. It has no reference of its own$/],
    [{ t: 'tail', id: 'tail001' }, /^a cable from i:\w+ that has not been taken/],
    [{ t: 'note', id: 'note001' }, /^n:\w+ the note “It sticks”$/],
    [{ t: 'obs', id: p.observations[0].id }, /^x:\w+ the observation C\d, “.+”, .+$/],
    [{ t: 'wish', id: 'wish001' }, /^what is proposed there, and is not on the drawing: .*socket/i],
    [{ t: 'room', id: l.rooms[0].id }, /^r:\w+ the /],
    [{ t: 'opening', id: l.openings[0].id }, /^o:\w+ a /],
    [{ t: 'stair', id: l.stairs[0].id }, /^s:\w+ /],
    [{ t: 'wall', id: l.walls[0].id }, /^w:\w+ a wall/],
    [{ t: 'point', id: p.points[0].id }, /^i:\w+ /],
    [{ t: 'board', id: p.boards[0].id }, /^b:\w+ the board /],
  ]
  it('is told by its name, and by its reference where it has one', () => {
    for (const [sel, like] of all) {
      const said = pickedOut(p, sel)!
      expect(said, sel.t).toMatch(like)
      expect(said, sel.t).not.toMatch(/undefined|\[object/)
      const ref = /^([a-z]:\w+)/.exec(said)?.[1]
      if (ref) expect(refTo(p, ref)?.id, sel.t).toBe(sel.id)
    }
  })
  it('is not told of where it has gone', () => {
    for (const [sel] of all) if (sel.t !== 'wall') expect(pickedOut(p, { ...sel, id: 'gone' } as Selection), sel.t).toBeUndefined()
  })
})

describe('the page that they are on', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), innerWidth: 1200, innerHeight: 800 })
    useStore.setState({ project: null as Project | null, index: [] })
  })
  const line = () => /On their screen, .*/.exec(appSays())![0]
  it('is told by its name, the newer ones as well', () => {
    const names = { things: 'Library', shared: 'Shared jobs and notes', films: 'Films and builds', try: 'Try it out', home: 'Home' } as const
    for (const [screen, name] of Object.entries(names)) {
      S().setUi({ screen: screen as 'home', thingId: undefined, lesson: undefined })
      expect(line()).toBe(`On their screen, beside this chat: ${name}.`)
    }
  })
  it('has the thing or the lesson with it that is up there', async () => {
    await loadShelf()
    const t = [...shelfNow().values()][0]
    S().setUi({ screen: 'things', thingId: t.id })
    expect(line()).toContain(`Library, with ${t.name} up, which is what they most likely mean by "this"`)
    S().setUi({ thingId: '+' })
    expect(line()).toContain('Library, where they are making something of their own')
    S().setUi({ screen: 'learning', thingId: undefined, lesson: '11111111-0000-4000-8000-000000000001', slide: 2 })
    expect(line()).toContain('Learning, with the lesson whose id is 11111111-0000-4000-8000-000000000001 up, at slide 3')
  })
})
