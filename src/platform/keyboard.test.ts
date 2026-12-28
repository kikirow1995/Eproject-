import { describe, expect, it } from 'vitest'
import { isShared, leftAcross, leftToSee, whose } from './keyboard'
import { across, outOfStep, sized } from './screen'

describe('how much of the page can be seen', () => {
  const seen = (height: number, offsetTop = 0, scale = 1) => ({ height, offsetTop, scale })
  it('is all of it, most of the time', () => {
    expect(leftToSee(400, seen(400), true)).toBeUndefined()
    expect(leftToSee(700, seen(699.6), false)).toBeUndefined() // a laptop zoomed to 110 %
    expect(leftToSee(760, seen(380, 0, 2), true)).toBeUndefined() // zoomed in with two fingers
    expect(leftToSee(760, seen(731, 0, 1.04), true)).toBeUndefined() // and only just
    expect(leftToSee(760, null, true)).toBeUndefined()
  })
  it('is what is above a keyboard, wherever the page has been slid to, and says when that is hardly anything', () => {
    expect(leftToSee(760, seen(430, 12.4), true)).toEqual({ top: 12, height: 430, kb: true, low: false })
    expect(leftToSee(400, seen(171, 0), true)).toEqual({ top: 0, height: 171, kb: true, low: true })
  })
  it('leaves out the strip a browser covers, or that a phone has lost count of', () => {
    expect(leftToSee(760, seen(700), false)).toEqual({ top: 0, height: 700, kb: false, low: false })
    expect(leftToSee(760, seen(700), true)).toEqual({ top: 0, height: 700, kb: false, low: false })
    // it says that it has been pushed up further than there is to be pushed: only what there is counts
    expect(leftToSee(844, seen(820, 60), false)).toEqual({ top: 24, height: 820, kb: false, low: false })
    expect(leftToSee(844, seen(844, 24), false)).toBeUndefined()
  })
  it('does not believe in a keyboard when nothing is being typed in', () => {
    expect(leftToSee(760, seen(420), false)).toBeUndefined()
  })
})

describe('a keyboard over the page', () => {
  const x = { up: false, away: false, typed: false, asked: false, shared: false, rose: false }
  it('is ours with a box here that has just been gone to, and for as long as that is typed in', () => {
    expect(whose({ ...x, typed: true, asked: true, shared: true })).toBe('ours')
    expect(whose({ ...x, typed: true, up: true })).toBe('ours')
  })
  it('leaves everything as it was when the typing goes to the app beside this one', () => {
    expect(whose({ ...x, typed: true, up: true, away: true, shared: true })).toBe('leave')
  })
  it('is that of the app beside this one when nothing here asked for it, even with a box here that would be typed in', () => {
    expect(whose({ ...x, typed: true, shared: true })).toBe('theirs')
    // one floating over this has none of the screen for its own, but its keyboard came up all the same
    expect(whose({ ...x, rose: true })).toBe('theirs')
  })
  it('is not believed in on a phone with nothing beside this, with nobody typing', () => {
    expect(whose(x)).toBe('nobody')
  })
  it('knows a page that has the screen to itself, whichever way it is held, from one that shares it', () => {
    const [duo, phone] = [{ width: 669, height: 951 }, { width: 390, height: 844 }]
    expect(isShared({ width: 951, height: 669 }, duo)).toBe(false)
    expect(isShared({ width: 844, height: 390 }, phone)).toBe(false)
    expect(isShared({ width: 390, height: 760 }, phone)).toBe(false)
    expect(isShared({ width: 475, height: 645 }, duo)).toBe(true)
  })
})

describe('a phone folded with the app open', () => {
  const seen = (width: number, scale = 1, offsetLeft = 0) => ({ width, scale, offsetLeft })
  it('is told its size again when the page is still as wide as the big screen, or was left zoomed in', () => {
    expect(outOfStep(951, seen(382), false)).toBe(true) // as wide as it was opened out
    expect(outOfStep(951, seen(951, 0.4), false)).toBe(true) // and all of that made to fit, too small to read
    expect(outOfStep(382, seen(191, 2), true)).toBe(true) // the right size, and left zoomed in
    expect(across(seen(191, 2))).toBe(382)
  })
  it('is left alone when the two agree, and when somebody has zoomed in on purpose', () => {
    expect(outOfStep(382, seen(382), true)).toBe(false)
    expect(outOfStep(382, seen(381.4), true)).toBe(false)
    expect(outOfStep(382, seen(191, 2), false)).toBe(false)
  })
  it('says the width in the heading of the page, and leaves the rest of it as it was', () => {
    expect(sized('width=device-width, initial-scale=1.0, viewport-fit=cover', 382)).toBe('width=382, initial-scale=1.0, viewport-fit=cover, minimum-scale=1.0')
  })
  it('fits everything into what can be seen across, for as long as the page is too wide', () => {
    expect(leftAcross(951, seen(382))).toEqual({ left: 0, width: 382 })
    expect(leftAcross(951, seen(382, 1, 200))).toEqual({ left: 200, width: 382 })
    expect(leftAcross(951, seen(382, 1, 700))).toEqual({ left: 569, width: 382 })
    expect(leftAcross(382, seen(382))).toBeUndefined()
    expect(leftAcross(382, seen(191, 2))).toBeUndefined()
    expect(leftAcross(382, null)).toBeUndefined()
  })
})

describe('sizes that go by the height of the screen', () => {
  const files = import.meta.glob('../**/*.{css,ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('go by what can be seen of it, never by vh: on a phone that is taller than the screen', () => {
    const bad = Object.entries(files)
      .filter(([f]) => !/\.test\./.test(f))
      .flatMap(([f, text]) => text.split('\n').flatMap((l, i) => (/\d(\.\d+)?l?vh\b/.test(l) ? [`${f}:${i + 1} ${l.trim()}`] : [])))
    expect(Object.keys(files).length).toBeGreaterThan(100)
    expect(bad).toEqual([])
  })
})
