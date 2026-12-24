import { describe, expect, it } from 'vitest'
import { leftToSee } from './keyboard'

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
