import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice } from './fakeDevice'

let d: ReturnType<typeof fakeDevice>
let pics: typeof import('./pictures')
beforeEach(async () => {
  vi.resetModules()
  d = fakeDevice()
  pics = await import('./pictures')
})
afterEach(() => vi.unstubAllGlobals())
const picture = (letters: number) => `data:image/jpeg;base64,${'A'.repeat(letters)}`
/** Whether it is still held on to: one that has gone from the device can only be had from there. */
const held = async (id: string) => {
  d.kept.delete(`photo:${id}`)
  return !!(await pics.getPicture(id))
}

describe('the pictures held on to', () => {
  it('are the ones looked at last, and go by how big they are and not only by how many', async () => {
    // seven of three million letters is more than there is room for
    for (let i = 0; i < 7; i++) await pics.putPicture(`big${i}`, picture(3_000_000))
    expect(await held('big0')).toBe(false)
    for (const i of [1, 2, 3, 4, 5, 6]) expect(await held(`big${i}`)).toBe(true)
  })

  it('keep one that is gone back to, and let go of one that is not', async () => {
    for (let i = 0; i < 160; i++) await pics.putPicture(`p${i}`, picture(10))
    expect(await pics.getPicture('p0')).toBeDefined()
    await pics.putPicture('new', picture(10))
    expect(await held('p0')).toBe(true)
    expect(await held('p1')).toBe(false)
  })

  it('always have the one just looked at, however big it is', async () => {
    await pics.putPicture('small', picture(10))
    await pics.putPicture('plan', picture(21_000_000))
    expect(await held('plan')).toBe(true)
    expect(await held('small')).toBe(false)
  })
})
