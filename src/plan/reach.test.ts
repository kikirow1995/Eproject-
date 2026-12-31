import { describe, expect, it } from 'vitest'
import { areaOf, drawnArea, holds, reaches, zoomWaits } from './reach'

const [w, h] = [400, 800]
const at = (cx: number, cy: number, k: number) => ({ cx, cy, k })

describe('the part of a plan that is drawn', () => {
  it('is what can be seen and as much again beyond every edge of it', () => {
    // four metres by eight can be seen
    expect(areaOf(at(10, 20, 100), w, h)).toEqual({ x0: 8, x1: 12, y0: 16, y1: 24 })
    expect(drawnArea(undefined, at(10, 20, 100), w, h)).toEqual({ x0: 4, x1: 16, y0: 8, y1: 32 })
  })

  it('stays the one it was while there is half a screen left all round, so that a small move changes nothing', () => {
    const was = drawnArea(undefined, at(10, 20, 100), w, h)
    expect(drawnArea(was, at(11.9, 20, 100), w, h)).toBe(was)
    expect(drawnArea(was, at(10, 20, 80), w, h)).toBe(was)
    expect(drawnArea(was, at(12.1, 20, 100), w, h)).toEqual(drawnArea(undefined, at(12.1, 20, 100), w, h))
    // close to, it is taken in again, or most of a site would go on being drawn
    expect(drawnArea(was, at(10, 20, 160), w, h)).toBe(was)
    expect(drawnArea(was, at(10, 20, 180), w, h)).toEqual(drawnArea(undefined, at(10, 20, 180), w, h))
  })

  it('always has in it what can be seen, wherever the plan is taken', () => {
    let was = drawnArea(undefined, at(0, 0, 60), w, h)
    let [cx, cy, k] = [0, 0, 60]
    for (let i = 0; i < 400; i++) {
      cx += Math.sin(i * 1.7) * (w / k)
      cy += Math.cos(i * 0.9) * (h / k)
      k = Math.max(0.25, Math.min(400, k * Math.exp(Math.sin(i * 0.31))))
      was = drawnArea(was, at(cx, cy, k), w, h)
      expect(holds(was, areaOf(at(cx, cy, k), w, h, 0.5))).toBe(true)
      expect(was.x1 - was.x0).toBeLessThanOrEqual((5.001 * w) / k)
    }
  })

  it('has everything in it that comes into it at all: a cable right across, and one with a name that does', () => {
    const area = { x0: 0, y0: 0, x1: 10, y1: 10 }
    expect(reaches(area, [{ x: 5, y: 5 }])).toBe(true)
    expect(reaches(area, [{ x: -20, y: 4 }, { x: 30, y: 4 }])).toBe(true)
    expect(reaches(area, [{ x: 11, y: 5 }])).toBe(false)
    expect(reaches(area, [{ x: 11, y: 5 }], 1.5)).toBe(true)
    expect(reaches(area, [{ x: 5, y: -3 }], 1.5)).toBe(false)
    expect(reaches(area, [])).toBe(false)
  })
})

describe('putting a plan back to its proper size while it is zoomed', () => {
  it('is as quick as ever for one that is soon drawn, and waits for a big one', () => {
    expect(zoomWaits(0)).toEqual({ rest: 90, most: 90 })
    expect(zoomWaits(30)).toEqual({ rest: 90, most: 90 })
    expect(zoomWaits(60)).toEqual({ rest: 90, most: 180 })
    expect(zoomWaits(200)).toEqual({ rest: 200, most: 400 })
    // but never so long that it looks to have stopped
    expect(zoomWaits(3000)).toEqual({ rest: 400, most: 400 })
  })
})
