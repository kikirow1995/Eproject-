import { describe, expect, it } from 'vitest'
import { PointerSet, STALE_MS, isMouseWheel } from './pointers'

describe('fingers on the plan', () => {
  it('follows two fingers down and up', () => {
    const s = new PointerSet()
    s.down(1, 'touch', true, 10, 10, 0)
    s.down(2, 'touch', false, 50, 50, 20)
    expect(s.touches().map((q) => q.id)).toEqual([1, 2])
    s.up(1)
    s.up(2)
    expect(s.size).toBe(0)
  })

  it('drops a finger that was never seen to lift when the next touch starts', () => {
    const s = new PointerSet()
    s.down(1, 'touch', true, 10, 10, 0)
    // no "up" ever arrives for pointer 1; the next touch is the only finger on the glass
    s.down(2, 'touch', true, 80, 80, 900)
    expect(s.touches().map((q) => q.id)).toEqual([2])
  })

  it('drops a finger not heard from for a long while even if the browser still lists it', () => {
    const s = new PointerSet()
    s.down(1, 'touch', true, 10, 10, 0)
    s.down(2, 'touch', false, 80, 80, STALE_MS + 100)
    expect(s.touches().map((q) => q.id)).toEqual([2])
  })

  it('keeps a finger that is still moving when a second one joins it', () => {
    const s = new PointerSet()
    s.down(1, 'touch', true, 10, 10, 0)
    s.move(1, 12, 12, STALE_MS)
    s.down(2, 'touch', false, 80, 80, STALE_MS + 100)
    expect(s.touches()).toHaveLength(2)
  })

  it('does not pair a mouse with a finger', () => {
    const s = new PointerSet()
    s.down(1, 'mouse', true, 10, 10, 0)
    s.down(7, 'touch', false, 80, 80, 50)
    expect(s.all().map((q) => q.id)).toEqual([7])
  })

  it('takes the count of fingers on the screen as the truth', () => {
    const s = new PointerSet()
    s.down(1, 'touch', true, 10, 10, 0)
    s.down(2, 'touch', false, 80, 80, 10)
    s.move(2, 82, 80, 30)
    // the screen reports one finger: the one heard from last is the one still there
    expect(s.reconcileTouches(1)).toBe(true)
    expect(s.touches().map((q) => q.id)).toEqual([2])
    expect(s.reconcileTouches(1)).toBe(false)
    expect(s.reconcileTouches(0)).toBe(true)
    expect(s.size).toBe(0)
  })

  it('ignores moves from a pointer it is not following', () => {
    const s = new PointerSet()
    expect(s.move(4, 1, 1, 0)).toBe(false)
  })
})

describe('wheel or trackpad', () => {
  it('knows a mouse wheel by its whole notches', () => {
    expect(isMouseWheel({ deltaX: 0, deltaY: 100, deltaMode: 0, wheelDeltaY: -120 })).toBe(true)
    expect(isMouseWheel({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toBe(true)
    expect(isMouseWheel({ deltaX: 0, deltaY: -240, deltaMode: 0, wheelDeltaY: 240 })).toBe(true)
  })
  it('knows two fingers on a trackpad by their small, sideways-capable steps', () => {
    expect(isMouseWheel({ deltaX: 0, deltaY: 4, deltaMode: 0, wheelDeltaY: -12 })).toBe(false)
    expect(isMouseWheel({ deltaX: -3, deltaY: 120, deltaMode: 0, wheelDeltaY: -360 })).toBe(false)
    expect(isMouseWheel({ deltaX: 0, deltaY: 1.5, deltaMode: 0 })).toBe(false)
  })
})
