import { describe, expect, it } from 'vitest'
import { clearPlace, messagePlace, roomLeft } from './clear'

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height })

describe('keeping the corner that was just put down in sight', () => {
  // a phone held upright: the bar at the top, the tools and what goes with them at the bottom, the zoom buttons
  const phone = [box(8, 8, 374, 96), box(6, 533, 378, 108), box(64, 483, 262, 50), box(340, 370, 40, 104)]
  it('leaves one alone that can be seen', () => {
    expect(clearPlace({ x: 200, y: 200 }, 390, 650, phone)).toBeUndefined()
    // beside the zoom buttons, though not far from them
    expect(clearPlace({ x: 320, y: 400 }, 390, 650, phone)).toBeUndefined()
  })
  it('brings one out from under the bar at the top, and does no more than that', () => {
    expect(clearPlace({ x: 200, y: 40 }, 390, 650, phone)).toEqual({ x: 200, y: 138 })
  })
  it('brings one back that was typed off the top, the side or the bottom', () => {
    expect(clearPlace({ x: 200, y: -300 }, 390, 650, phone)).toEqual({ x: 200, y: 138 })
    const right = clearPlace({ x: 900, y: 250 }, 390, 650, phone)!
    expect(right).toEqual({ x: 356, y: 250 })
    const low = clearPlace({ x: 200, y: 900 }, 390, 650, phone)!
    expect(low.y).toBeLessThan(483 - 20)
    expect(low.y).toBeGreaterThan(400)
  })
  it('goes whichever way is nearest', () => {
    // a laptop: the bar is only as wide as it needs to be
    const laptop = [box(362, 58, 574, 56), box(10, 10, 114, 470), box(456, 10, 386, 40)]
    expect(clearPlace({ x: 380, y: 90 }, 1298, 648, laptop)).toEqual({ x: 328, y: 90 })
    expect(clearPlace({ x: 650, y: 100 }, 1298, 648, laptop)).toEqual({ x: 650, y: 148 })
    expect(clearPlace({ x: 1100, y: 40 }, 1298, 648, laptop)).toBeUndefined()
  })
  it('always gives a place on the screen', () => {
    for (let x = -500; x < 900; x += 37)
      for (let y = -500; y < 1200; y += 41) {
        const to = clearPlace({ x, y }, 390, 650, phone) ?? { x, y }
        expect(to.x).toBeGreaterThanOrEqual(0)
        expect(to.x).toBeLessThanOrEqual(390)
        expect(to.y).toBeGreaterThanOrEqual(0)
        expect(to.y).toBeLessThanOrEqual(650)
      }
  })
})

describe('how much of the drawing nothing lies over', () => {
  it('on a phone held upright: rows at the top and the bottom, and the buttons at one side', () => {
    const over = [box(30, 8, 330, 90), box(97, 106, 195, 34), box(6, 533, 378, 108), box(340, 420, 40, 104), box(340, 370, 40, 40)]
    expect(roomLeft(390, 650, over)).toEqual({ left: 0, top: 140, right: 50, bottom: 117 })
  })
  it('on a phone on its side: the tools stand at the left', () => {
    const over = [box(10, 10, 122, 230), box(150, 10, 440, 42), box(142, 217, 396, 88), box(560, 189, 40, 104)]
    expect(roomLeft(610, 317, over)).toEqual({ left: 132, top: 52, right: 50, bottom: 100 })
  })
  it('on a laptop with the details of something open', () => {
    const over = [box(10, 10, 114, 470), box(456, 10, 386, 84), box(988, 10, 300, 626), box(1248, 532, 40, 104)]
    expect(roomLeft(1298, 648, over)).toEqual({ left: 124, top: 94, right: 310, bottom: 0 })
  })
})

describe('where a message comes up', () => {
  const tools = box(6, 533, 378, 108)
  const faces = box(30, 8, 330, 40)
  const zoom = box(342, 370, 40, 104)
  it('stays where it was if there is nothing there to be covered', () => {
    expect(messagePlace({ x: 195, y: 100, w: 260, h: 41 }, 390, 650, [faces, tools, zoom])).toBeUndefined()
  })
  it('goes above the tools instead of over the switch along the top, or the bar of the wall being drawn', () => {
    expect(messagePlace({ x: 195, y: 10, w: 260, h: 41 }, 390, 650, [faces, tools, zoom])).toEqual({ x: 195, y: 484 })
    expect(messagePlace({ x: 195, y: 10, w: 260, h: 41 }, 390, 650, [faces, box(8, 58, 374, 76), tools, zoom])).toEqual({ x: 195, y: 484 })
  })
  it('beside the details of something, on a phone on its side', () => {
    const over = [box(10, 10, 60, 230), box(80, 10, 180, 42), box(320, 10, 280, 330)]
    const to = messagePlace({ x: 262, y: 270, w: 230, h: 41 }, 610, 350, over)!
    expect(to).toEqual({ x: 197, y: 301 })
  })
  it('never comes up over what is being looked at, though nothing stands there', () => {
    const at = { x: 195, y: 200, w: 260, h: 41 }
    expect(messagePlace(at, 390, 650, [tools, zoom])).toBeUndefined()
    const see = box(161, 191, 68, 68)
    const to = messagePlace(at, 390, 650, [tools, zoom], [see])!
    expect(to.y + 41 <= see.top || to.y >= see.bottom).toBe(true)
    // nor does it go over a button to be out of its way
    expect([tools, zoom].every((b) => to.x + 130 <= b.left || to.x - 130 >= b.right || to.y + 41 <= b.top || to.y >= b.bottom)).toBe(true)
  })
  it('and does the least harm where there is no clear place at all', () => {
    const over = [box(0, 0, 320, 120), box(0, 200, 320, 200)]
    const to = messagePlace({ x: 160, y: 20, w: 280, h: 90 }, 320, 400, over)!
    expect(to.y).toBeGreaterThanOrEqual(100)
    expect(to.y).toBeLessThan(135)
  })
})
