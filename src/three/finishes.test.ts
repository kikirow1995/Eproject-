import { describe, expect, it } from 'vitest'
import type { RoomType } from '../model/types'
import { floorOf } from './finishes'

const floor = (type: RoomType, name = '') => floorOf({ type, name }).pattern

describe('what is underfoot', () => {
  it('goes by the kind of room indoors, whatever it is called', () => {
    expect(floor('living')).toBe('boards')
    expect(floor('kitchen', 'Patio kitchen')).toBe('tiles')
    expect(floor('bathroom')).toBe('tiles')
    expect(floor('bedroom')).toBe('carpet')
    expect(floor('garage')).toBe('concrete')
  })
  it('goes by the name out of doors, and is grass where the name says nothing', () => {
    expect(floor('outdoor', 'Garden')).toBe('lawn')
    expect(floor('outdoor', 'Back patio')).toBe('patio')
    expect(floor('outdoor', 'Driveway')).toBe('paving')
    expect(floor('outdoor', 'Car park')).toBe('paving')
    expect(floor('outdoor', 'Decking')).toBe('decking')
    expect(floor('outdoor', 'Gravel path')).toBe('gravel')
    // a word inside another is not that word
    expect(floor('outdoor', 'Orchard')).toBe('lawn')
  })
  it('is something plain for a kind of room there is no floor for', () => {
    expect(floor('no-such-room' as RoomType)).toBe('concrete')
  })
})
