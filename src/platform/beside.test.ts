import { describe, expect, it } from 'vitest'
import { besides } from './beside'

/** A page with two boxes on it, and an app beside it. */
function page() {
  const at = { here: true, gone: false, active: 'reading' as string }
  const told: unknown[] = []
  const b = besides({ here: () => at.here, gone: () => at.gone, active: () => at.active, tell: (x) => told.push(x) })
  return { at, told, b }
}

describe('an app beside this one', () => {
  it('says nothing of a box being left when only the typing has gone over there, nor of it being come back to', () => {
    const { at, told, b } = page()
    at.here = false
    expect(b.left('reading')).toBe(true) // blur
    expect(b.left('reading')).toBe(true) // and focusout, for the same thing
    b.look()
    at.here = true
    expect(b.came('reading')).toBe(true)
    expect(b.came('reading')).toBe(true)
    b.look()
    expect(told).toEqual([])
  })
  it('says so when the box is really left, before or after', () => {
    const { at, told, b } = page()
    expect(b.left('reading')).toBe(false)
    at.here = false
    b.left('reading')
    at.here = true
    b.came('reading')
    expect(b.left('reading')).toBe(false)
    // gone to again: that is news
    expect(b.came('reading')).toBe(false)
    expect(told).toEqual([])
  })
  it('says so late when another box is come back to, or none', () => {
    const { at, told, b } = page()
    at.here = false
    b.left('reading')
    at.here = true
    at.active = 'name'
    expect(b.came('name')).toBe(false)
    expect(told).toEqual(['reading'])
    at.here = false
    b.left('name')
    at.active = 'page'
    b.look()
    expect(told).toEqual(['reading', 'name'])
  })
  it('hears of a keyboard put away, whichever way round the phone says it', () => {
    const one = page()
    one.at.active = 'page'
    expect(one.b.left('reading')).toBe(false)
    const two = page()
    two.at.here = false
    expect(two.b.left('reading')).toBe(true)
    two.at.active = 'page'
    two.b.look()
    two.b.look()
    expect(two.told).toEqual(['reading'])
  })
  it('has what is typed kept as the page is put away', () => {
    const { at, told, b } = page()
    at.here = false
    b.left('reading')
    b.letGo()
    b.letGo()
    expect(told).toEqual(['reading'])
    // and if the page is out of sight first
    at.gone = true
    expect(b.left('reading')).toBe(false)
  })
})
