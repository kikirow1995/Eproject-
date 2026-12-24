import { describe, expect, it } from 'vitest'
import { share, spot } from './floating'

describe('where a panel is put', () => {
  const size = { w: 300, h: 200 }
  it('is the same place when it is worked out again', () => {
    const room = { w: 700, h: 500 }
    const px = { left: 210, top: 120 }
    expect(spot(share(px, size, room), size, room)).toEqual(px)
  })
  it('stays on the screen when the phone is turned round or opened out', () => {
    const at = share({ left: 380, top: 280 }, size, { w: 700, h: 500 })
    for (const room of [
      { w: 390, h: 700 },
      { w: 320, h: 260 },
      { w: 1200, h: 800 },
    ]) {
      const s = spot(at, size, room)
      expect(s.left).toBeGreaterThanOrEqual(0)
      expect(s.top).toBeGreaterThanOrEqual(0)
      expect(s.left + size.w).toBeLessThanOrEqual(room.w)
      expect(s.top + size.h).toBeLessThanOrEqual(room.h)
    }
  })
  it('keeps its heading in sight when it is bigger than the room', () => {
    expect(spot({ x: 1, y: 1 }, size, { w: 200, h: 150 })).toEqual({ left: 6, top: 6 })
  })
})
