import { describe, expect, it } from 'vitest'
import { RANK, beside, brief, chosen, namedFrom, namesFor, type Name, type Placed } from './names'

const name = (x: number, y: number, far: number, more: Partial<Placed> = {}): Placed => ({ x, y, w: 80, h: 20, far, rank: 1, ...more })
const mark = (x: number, y: number, far: number): Placed => ({ x, y, w: 22, h: 22, far, rank: RANK.mark, mark: true })

describe('which names are shown', () => {
  it('leaves out that of what is picked for whoever stands right beside it, and does not have it come and go at the line', () => {
    expect([3, 2.6, 2.4, 2.2].map((far) => beside(far, true))).toEqual([false, false, false, true])
    expect([2.2, 2.4, 2.6, 2.8].map((far) => beside(far))).toEqual([true, true, true, false])
  })
  it('lets the nearer win where two would lie over one another', () => {
    expect(chosen([name(0, 0, 9), name(30, 5, 4), name(300, 0, 20)], 10)).toEqual([false, true, true])
  })
  it('lets one that matters more be further off', () => {
    expect(chosen([name(0, 0, 5, { rank: RANK.board }), name(30, 5, 4, { rank: RANK.asset })], 10)).toEqual([true, false])
  })
  it('shows no more than there is the room for, and those the nearest', () => {
    const shown = chosen([5, 1, 4, 2, 3].map((far, i) => name(i * 200, 0, far)), 3)
    expect(shown).toEqual([false, true, false, true, true])
  })
  it('never lets two crowd up against one another, however many there are', () => {
    let seed = 7
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const list = Array.from({ length: 300 }, () => name(next() * 1200, next() * 700, 2 + next() * 40, { w: 40 + next() * 160 }))
    const on = list.filter((_, i) => chosen(list, 40)[i])
    expect(on.length).toBeGreaterThan(10)
    for (const a of on) for (const b of on) if (a !== b) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2).toBe(true)
  })
  it('keeps the one that is on show until another is clearly the better', () => {
    const [a, b] = [name(0, 0, 5), name(30, 0, 4.8)]
    expect(chosen([a, b], 9)).toEqual([false, true])
    expect(chosen([{ ...a, on: true }, b], 9)).toEqual([true, false])
    expect(chosen([{ ...a, on: true }, { ...b, far: 3 }], 9)).toEqual([false, true])
  })
  it('puts what has been noted before any name, and shows two that are side by side', () => {
    expect(chosen([name(0, 0, 2), mark(20, 0, 30), mark(38, 0, 31)], 0)).toEqual([false, true, true])
    expect(chosen([mark(20, 0, 30), mark(22, 1, 31)], 9)).toEqual([true, false])
  })
})

describe('a site seen from a long way off', () => {
  const tag = (key: string, x: number, more: Partial<Name> = {}): Name => ({ key, text: key, at: { x, y: 0, z: 0 }, rank: 1, size: 0.2, look: 'tag', ...more })
  const list = [tag('House 1', 0, { whole: true }), tag('Board 1', 1, { of: 'House 1' }), tag('House 2', 200, { whole: true }), tag('Board 2', 201, { of: 'House 2' }), tag('Lamp post', 90, { of: 'Grounds' })]
  const from = (x: number) => namedFrom(list, { x, y: 10, z: 0 }, 700).map((n) => n.key)
  it('has the buildings named and not what is in them, each by how far off it is', () => {
    expect(from(0)).toEqual(['Board 1', 'House 2', 'Lamp post'])
    expect(from(200)).toEqual(['House 1', 'Board 2', 'Lamp post'])
    expect(from(-400)).toEqual(['House 1', 'House 2', 'Lamp post'])
  })
})

describe('names on a small screen', () => {
  it('has fewer of them', () => {
    expect(namesFor(320, 420)).toBeLessThan(namesFor(1300, 650))
    expect(namesFor(320, 420)).toBeGreaterThanOrEqual(5)
    expect(namesFor(4000, 2000)).toBeLessThanOrEqual(22)
  })
  it('cuts a long one off at a word', () => {
    expect(brief('Garage CU')).toBe('Garage CU')
    expect(brief('Smoke & heat alarm system (Grade D1, LD2)')).toBe('Smoke & heat alarm system…')
    expect(brief('Donaudampfschifffahrtsgesellschaft')).toHaveLength(29)
  })
})
