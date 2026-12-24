import { describe, expect, it } from 'vitest'
import { leftToSee } from './keyboard'

describe('what the keyboard of a phone leaves to see', () => {
  const seen = (height: number, offsetTop = 0, scale = 1) => ({ height, offsetTop, scale })
  it('is all of it with no keyboard up, however the page is zoomed or slid', () => {
    expect(leftToSee(400, seen(400), true)).toBeUndefined()
    expect(leftToSee(760, seen(700), true)).toBeUndefined() // the bar of the browser coming and going
    expect(leftToSee(760, seen(380, 0, 2), true)).toBeUndefined() // zoomed with two fingers
    expect(leftToSee(760, seen(420), false)).toBeUndefined() // nothing is being typed in
    expect(leftToSee(760, null, true)).toBeUndefined()
  })
  it('is what is above it, wherever the page has been slid to, and says when that is hardly anything', () => {
    expect(leftToSee(760, seen(430, 12.4), true)).toEqual({ top: 12, height: 430, low: false })
    expect(leftToSee(400, seen(171, 0), true)).toEqual({ top: 0, height: 171, low: true })
  })
})
