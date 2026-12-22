import { describe, expect, it } from 'vitest'
import { inkBox, whiten, type Pixels } from './logo'

/** A picture of one colour, with a block of another in it. */
function picture(back: number[], ink: number[], at: [number, number, number, number]): Pixels {
  const width = 20
  const height = 10
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(x >= at[0] && x < at[2] && y >= at[1] && y < at[3] ? ink : back, (y * width + x) * 4)
  return { data, width, height }
}

describe('trimming a logo', () => {
  it('finds what is drawn on a background that is not quite white', () => {
    const p = picture([252, 253, 248, 255], [10, 10, 10, 255], [5, 2, 15, 8])
    expect(inkBox(p)).toEqual({ x: 5, y: 2, w: 10, h: 6, white: true })
    whiten(p)
    expect([...p.data.slice(0, 4)]).toEqual([255, 255, 255, 255])
    expect([...p.data.slice((2 * 20 + 5) * 4, (2 * 20 + 5) * 4 + 4)]).toEqual([10, 10, 10, 255])
  })
  it('keeps white lettering on a clear background', () => {
    expect(inkBox(picture([0, 0, 0, 0], [255, 255, 255, 255], [1, 1, 4, 4]))).toEqual({ x: 1, y: 1, w: 3, h: 3, white: false })
  })
  it('leaves one that fills its picture as it is, and says when there is nothing there', () => {
    expect(inkBox(picture([0, 80, 160, 255], [255, 255, 255, 255], [5, 2, 15, 8]))).toMatchObject({ x: 0, y: 0, w: 20, h: 10, white: false })
    expect(inkBox(picture([255, 255, 255, 255], [255, 255, 255, 255], [0, 0, 1, 1]))).toBeUndefined()
  })
})
