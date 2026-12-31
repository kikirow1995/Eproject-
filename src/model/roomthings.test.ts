import { beforeAll, describe, expect, it } from 'vitest'
import { ROOM_TYPES } from './catalog'
import { loadShelf, shelfNow } from './library'
import { forRoom, groupsFirst, howUsual } from './roomthings'

beforeAll(() => loadShelf())

describe('what goes in a room', () => {
  it('has something for every kind of room, and all of it is on the shelf', () => {
    for (const { id } of ROOM_TYPES)
      for (const home of [true, false]) {
        const ids = forRoom(id, home)
        expect(ids.length, id).toBeGreaterThan(7)
        expect(ids.filter((x) => shelfNow().get(x)?.spec.t !== 'model'), id).toEqual([])
      }
  })

  it('starts a kitchen with its units, and one at work with what a caterer has', () => {
    expect(forRoom('kitchen', true)[0]).toBe('kitchen-base-600')
    expect(forRoom('kitchen', false)[0]).toBe('steel-bench-1500')
    expect(forRoom('kitchen', false)).toContain('kitchen-base-600')
  })

  it('knows what is wanted most in a home, and what at work', () => {
    const [home, work] = [howUsual(true), howUsual(false)]
    expect(home.get('sofa-3')).toBe(0)
    expect(home.get('sofa-3')!).toBeLessThan(home.get('bar-stool')!)
    expect(home.has('till-counter')).toBe(false)
    expect(work.get('desk-1600')).toBe(0)
    expect(work.has('bed-double')).toBe(false)
  })

  it('names only groups that there are, with none left out of a list for a home that belongs in one', () => {
    const groups = new Set([...shelfNow().values()].filter((t) => t.spec.t === 'model').map((t) => t.group))
    for (const where of ['out', 'domestic', 'commercial', 'industrial', 'other'] as const) expect(groupsFirst(where).filter((g) => !groups.has(g)), where).toEqual([])
    expect(groupsFirst('out')[0]).toBe('Garden')
  })
})
