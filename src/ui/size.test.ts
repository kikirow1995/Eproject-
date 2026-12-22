import { describe, expect, it } from 'vitest'
import { typedLength } from '../plan/NextWall'
import { BIG_WALL, asMetres } from './size'

describe('a size that is typed', () => {
  it('is in metres unless it is too big to be, and then in millimetres', () => {
    expect(asMetres(2.4)).toBe(2.4)
    expect(asMetres(900)).toBe(0.9)
    expect(asMetres(2400)).toBe(2.4)
    expect(asMetres(-1200)).toBe(-1.2)
    // a wall can be longer than a door
    expect(asMetres(45, BIG_WALL)).toBe(45)
    expect(asMetres(3600, BIG_WALL)).toBe(3.6)
  })

  it('is taken for the next wall with a comma or a point, and not when it makes no wall', () => {
    expect(typedLength('3.65')).toBe(3.65)
    expect(typedLength('3,65')).toBe(3.65)
    expect(typedLength('3650')).toBe(3.65)
    expect(typedLength('')).toBeUndefined()
    expect(typedLength('0')).toBeUndefined()
    expect(typedLength('abc')).toBeUndefined()
  })
})
