import { beforeEach, describe, expect, it } from 'vitest'
import { takeOffWish } from './actions'
import { POINT_KIND } from './catalog'
import { placeWish, wishesOn } from './placing'
import { clientCopy } from './share'
import { useStore } from './store'
import type { Project } from './types'
import { OTHER, WISH_GARDEN, WISH_KINDS, addWish, bringWants, isMine, markSent, readWants, sayLine, settleWishes, stillWished, wantLines, wantOf, wantTitle, wishesOf } from './wishes'
import { addBoard, addRoom, newProject } from './ops'

const S = () => useStore.getState()
const box = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]
function house(): Project {
  const p = newProject('House')
  const b = p.buildings[0]
  addRoom(p, b.id, b.levels[0].id, box(0, 0, 5, 4), 'kitchen')
  return p
}
const at = (p: Project, x: number, y: number) => ({ buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, x, y, h: 0.45, angle: 0 })
const shared = (p: Project): Project => ({ ...structuredClone(p), shared: { at: '2026-01-01', by: { name: 'Them', phone: '', email: '', website: '' } } as Project['shared'] })
const open = (p: Project) => useStore.setState({ project: p, own: null, past: [], future: [], coalesceKey: undefined, dirty: false, ui: { ...S().ui, buildingId: p.buildings[0].id, levelId: p.buildings[0].levels[0].id, selection: null, tool: 'select', wishFor: undefined, autoWire: true } })

describe('what a customer would like, on their own copy', () => {
  beforeEach(() => open(shared(house())))

  it('goes where it was tapped, and changes nothing else', () => {
    const was = JSON.stringify(S().project!.points)
    placeWish('socket2', at(S().project!, 1, 0.1))
    placeWish('light', at(S().project!, 2, 2))
    expect(wishesOf(S().project!).map((w) => w.kind)).toEqual(['socket2', 'light'])
    expect(JSON.stringify(S().project!.points)).toBe(was)
    S().undo()
    expect(wishesOf(S().project!)).toHaveLength(1)
    S().redo()
    expect(wishesOf(S().project!)).toHaveLength(2)
  })

  it('and nothing but that can be changed in it', () => {
    S().mutate((d) => void (d.name = 'Other'))
    expect(S().project!.name).toBe('House')
    S().setUi({ tool: 'point' })
    expect(S().ui.tool).toBe('select')
    S().setUi({ tool: 'wish' })
    expect(S().ui.tool).toBe('wish')
  })

  it('stays theirs until it is sent, and is theirs again when it is taken back', () => {
    placeWish('socket2', at(S().project!, 1, 0.1))
    const id = wishesOf(S().project!)[0].id
    S().settle((d) => markSent(d, 'r1', [id]))
    const p = S().project!
    expect(isMine(p, p.wishes![0])).toBe(false)
    expect(isMine(p, p.wishes![0], 'r1')).toBe(true)
    // sending is not a thing to undo
    expect(S().past).toHaveLength(0)
    takeOffWish(id)
    expect(wishesOf(S().project!)).toHaveLength(1)
    S().settle((d) => settleWishes(d, []))
    expect(S().project!.wishes![0].ask).toBeUndefined()
    takeOffWish(id)
    expect(S().project!.wishes).toBeUndefined()
  })

  it('goes once what was asked for is over with', () => {
    const p = S().project!
    const want = wantOf(p, { id: 'w1', kind: 'light', ...at(p, 2, 2) })
    S().settle((d) => settleWishes(d, [{ id: 'r1', wants: [want], gone: false }]))
    expect(wishesOf(S().project!)).toMatchObject([{ id: 'w1', ask: 'r1' }])
    S().settle((d) => settleWishes(d, [{ id: 'r1', wants: [want], gone: true }]))
    expect(wishesOf(S().project!)).toEqual([])
  })

  it('has a limit', () => {
    for (let i = 0; i < 61; i++) placeWish('light', at(S().project!, i / 20, 2))
    expect(wishesOf(S().project!)).toHaveLength(60)
  })
})

describe('what is sent', () => {
  it('says what, how many and where', () => {
    const p = house()
    for (const x of [1, 2]) addWish(p, { kind: 'socket2', ...at(p, x, 0.1) })
    addWish(p, { kind: 'light', words: 'A warm one', ...at(p, 2, 2) })
    addWish(p, { kind: OTHER, words: 'move the cooker\nto the other wall', ...at(p, 3, 3) })
    const wants = p.wishes!.map((w) => wantOf(p, w))
    expect(wantLines(wants).map(sayLine)).toEqual(['2 × Double socket, Kitchen', expect.stringMatching(/, Kitchen: A warm one$/), 'Move the cooker, Kitchen: to the other wall'])
    expect(wantTitle(wants)).toBe('2 × Double socket and 2 more')
    expect(wantTitle(wants.slice(3))).toBe('Move the cooker')
    expect(wantTitle([])).toBe('')
  })

  it('is not taken on trust', () => {
    const good = { id: 'a', kind: 'socket2', buildingId: 'b', levelId: 'l', x: 1, y: 2, h: 0.4, angle: 0, where: 'Kitchen' }
    expect(readWants(undefined)).toEqual([])
    expect(readWants('x')).toEqual([])
    expect(readWants([null, 4, { ...good, x: 'far' }, { ...good, x: Infinity }, { ...good, id: 7 }])).toEqual([])
    expect(readWants([good])).toEqual([good])
    // a kind that is not known here is something in their own words, and what else is in it is left behind
    expect(readWants([{ ...good, kind: '__proto__', got: 'p1', ask: 'r', words: 'x'.repeat(5000), on: { t: 'project', id: 'q' } }])).toEqual([{ ...good, kind: OTHER, words: 'x'.repeat(1000) }])
    expect(readWants(Array.from({ length: 500 }, () => good))).toHaveLength(60)
  })
})

describe('on the electrician’s own drawing', () => {
  const wants = (p: Project) => readWants([
    { id: 'w1', kind: 'socket2', words: 'Black', ...at(p, 1, 0.1), where: '' },
    { id: 'w2', kind: OTHER, words: 'Move the cooker', ...at(p, 2, 2), where: '' },
    { id: 'w3', kind: 'light', ...at(p, 3, 2), levelId: 'gone', where: '' },
  ])
  beforeEach(() => {
    const p = house()
    addBoard(p, at(p, 0.1, 2))
    open(p)
  })

  it('is no part of it until it is put there, once', () => {
    const n = S().project!.points.length
    S().mutate((d) => void expect(bringWants(d, 'r1', wants(d))).toBe(2))
    S().mutate((d) => void bringWants(d, 'r1', wants(d)))
    expect(wishesOf(S().project!).map((w) => w.id)).toEqual(['w1', 'w2'])
    expect(S().project!.points).toHaveLength(n)
    wishesOn(['w1', 'w2'])
    const p = S().project!
    expect(p.points).toHaveLength(n + 1)
    expect(p.points.at(-1)).toMatchObject({ kind: 'socket2', notes: 'Black' })
    // wired as any other is
    expect(p.points.at(-1)!.circuitId).toBeTruthy()
    expect(p.notebook!.at(-1)).toMatchObject({ kind: 'todo', text: 'Move the cooker' })
    expect(wishesOf(p)).toEqual([])
    // and it is not asked for again when they look at the request again
    S().mutate((d) => void bringWants(d, 'r1', wants(d)))
    expect(wishesOf(S().project!)).toEqual([])
    S().undo()
    expect(wishesOf(S().project!)).toHaveLength(2)
    expect(S().project!.points).toHaveLength(n)
  })

  it('can be left out, and back again', () => {
    S().mutate((d) => void bringWants(d, 'r1', wants(d)))
    takeOffWish('w1')
    expect(wishesOf(S().project!).map((w) => w.id)).toEqual(['w2'])
    S().undo()
    expect(wishesOf(S().project!)).toHaveLength(2)
    wishesOn(['w1'])
    const got = S().project!.wishes![0].got
    S().mutate((d) => void (d.points = d.points.filter((x) => x.id !== got)))
    // taken off the drawing again, it is still something they asked for
    expect(wishesOf(S().project!)).toHaveLength(2)
  })

  it('goes by what they say now, if they have put it right since', () => {
    S().mutate((d) => void bringWants(d, 'r1', wants(d)))
    S().mutate((d) => void bringWants(d, 'r1', [{ ...wants(d)[0], x: 4 }]))
    expect(wishesOf(S().project!)).toMatchObject([{ id: 'w1', x: 4, ask: 'r1' }])
  })

  it('never goes out to a customer with their copy', () => {
    S().mutate((d) => void bringWants(d, 'r1', wants(d)))
    expect(JSON.stringify(clientCopy(S().project!, { name: 'Them', phone: '', email: '', website: '', logo: '' }))).not.toContain('wishes')
  })
})

describe('a newer copy of the build', () => {
  it('keeps what they would like, until it is there for real', () => {
    const p = house()
    const had = [
      { id: 'a', kind: 'socket2', ...at(p, 1, 0.1) },
      { id: 'b', kind: 'light', ask: 'r1', ...at(p, 2, 2) },
      { id: 'c', kind: 'light', ask: 'r1', ...at(p, 4, 2) },
      { id: 'd', kind: 'light', ...at(p, 4, 2), levelId: 'gone' },
    ]
    p.points.push({ id: 'p1', kind: 'light', label: '', notes: '', test: {}, ...at(p, 2.2, 2) })
    expect(stillWished(had, p)!.map((w) => w.id)).toEqual(['a', 'c'])
    expect(stillWished(undefined, p)).toBeUndefined()
  })
})

it('what is offered first is all in the catalogue', () => {
  for (const k of [...WISH_KINDS, ...WISH_GARDEN]) expect(POINT_KIND[k], k).toBeTruthy()
  // and the garden has things that are for outside
  expect(WISH_GARDEN.length).toBeGreaterThan(3)
})
