import { beforeEach, describe, expect, it } from 'vitest'
import { appOf, deviceWords, inWords, noticeTrouble, pageOf, placeName, PLACES, troubleLately, whatWentWrong } from './feedback'

const at = (x: Partial<Parameters<typeof placeName>[0]>) => ({ screen: 'project', tab: 'model', mode: '2d', ...x }) as Parameters<typeof placeName>[0]

describe('which page somebody means', () => {
  it('is named as it is in the app', () => {
    expect(placeName(at({}), true)).toBe('Plan')
    expect(placeName(at({ mode: 'walk' }), true)).toBe('Walk')
    expect(placeName(at({ tab: 'circuits' }), true)).toBe('Circuits')
    expect(placeName(at({ tab: 'circuits', labId: 'c1' }), true)).toBe('Working diagrams')
    expect(placeName(at({ tab: 'more', moreView: 'prices' }), true)).toBe('Materials and prices')
    expect(placeName(at({ screen: 'library' }), false)).toBe('Certificates')
    expect(placeName(at({}), false)).toBe('Home')
  })
  it('is not the menu it was reported from', () => {
    expect(placeName(at({ tab: 'more', moreView: 'menu' }), true)).toBeUndefined()
    expect(placeName(at({ screen: 'feedback' }), true)).toBeUndefined()
  })
  it('is always one that can be chosen', () => {
    const names = new Set(PLACES.map((x) => x.name))
    const all = [
      ...(['2d', '3d', 'walk'] as const).map((mode) => placeName(at({ mode }), true)),
      ...(['circuits', 'test', 'certs', 'assets', 'progress', 'notes'] as const).map((tab) => placeName(at({ tab }), true)),
      ...(['project', 'photos', 'prices', 'materials', 'drawings', 'files', 'share'] as const).map((moreView) => placeName(at({ tab: 'more', moreView }), true)),
      ...(['home', 'settings', 'tools', 'library', 'things', 'papers', 'people', 'requests', 'shared', 'learning', 'films', 'try', 'account'] as const).map((screen) => placeName(at({ screen }), false)),
    ]
    for (const x of all) expect(names.has(x!), `${x}`).toBe(true)
  })
})

describe('what it was on', () => {
  const w = { wide: 390, high: 664, installed: false, made: '24 Dec 2026, 14:05' }
  it('says the phone, the browser, the screen and which copy of the app', () => {
    expect(deviceWords({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1', maxTouchPoints: 5 }, w)).toBe('iPhone · iOS 27.3 · Safari 27 · in the browser · screen 390 × 664 · app of 24 Dec 2026, 14:05')
  })
  it('knows an iPad from a Mac, and an Android phone from a tablet', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'
    expect(deviceWords({ userAgent: mac, maxTouchPoints: 5 }, w)).toMatch(/^iPad · Safari 26/)
    expect(deviceWords({ userAgent: mac, maxTouchPoints: 0 }, w)).toMatch(/^Mac · Safari 26/)
    expect(deviceWords({ userAgent: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', maxTouchPoints: 5 }, { ...w, installed: true })).toMatch(/^Android phone · Android 16 · Chrome 140 · on the home screen/)
    expect(deviceWords({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', maxTouchPoints: 0 }, w)).toMatch(/^Windows · Edge 140/)
  })
  it('says when part of the screen is out of sight, which is behind most things that are cut off', () => {
    expect(deviceWords({ userAgent: 'x', maxTouchPoints: 0 }, { ...w, seen: { high: 610, top: 24 } })).toContain('screen 390 × 664 (610 of it in sight, from 24)')
    expect(deviceWords({ userAgent: 'x', maxTouchPoints: 0 }, { ...w, seen: { high: 664, top: 0 } })).toContain('screen 390 × 664 ·')
  })
})

describe('what the app noticed', () => {
  beforeEach(() => expect(troubleLately(Date.now() + 3600000)).toBe(''))
  it('is kept for a few minutes, once each, without the browser’s own grumbles', () => {
    noticeTrouble(new TypeError('x is not a function'))
    noticeTrouble(new TypeError('x is not a function'))
    noticeTrouble('ResizeObserver loop completed with undelivered notifications.')
    noticeTrouble({ message: 'no room' }, ' (a.js:1:2)')
    expect(troubleLately()).toBe('TypeError: x is not a function\nno room (a.js:1:2)')
    expect(troubleLately(Date.now() + 11 * 60000)).toBe('')
  })
  it('is said in plain words, with the rest kept to go with what they say about it', () => {
    expect(whatWentWrong(new Error('That file could not be read as a picture'))).toBe('That file could not be read as a picture')
    expect(whatWentWrong({ message: 'That customer has gone.' })).toBe('That customer has gone.')
    expect(whatWentWrong(new TypeError('e.circuits is not iterable'))).toMatch(/^That did not work\. If it happens again, say so from Feedback/)
    expect(whatWentWrong(new TypeError('e.circuits is not iterable'), 'That build could not be opened.')).toBe('That build could not be opened.')
    expect(whatWentWrong(new DOMException('The quota has been exceeded.', 'QuotaExceededError'))).toMatch(/^There is no room left on this device/)
    expect(whatWentWrong(undefined, 'Try again.')).toBe('Try again.')
    expect(troubleLately()).toContain('TypeError: e.circuits is not iterable')
  })
})

it('is put into words to send on', () => {
  expect(inWords({ kind: 'problem', words: ' The button is off the bottom ', place: 'Test', device: 'iPhone', trouble: 'a\nb', pics: 1, who: 'Sam', when: '24 Dec' })).toBe('Problem – Test (24 Dec)\nThe button is off the bottom\n\nFrom: Sam\nOn: iPhone\nWith 1 picture\nThe app noticed: a; b')
  expect(inWords({ kind: 'idea', words: 'Bigger words', place: '', device: '', trouble: '' })).toBe('Idea\nBigger words')
})

it('is told apart from what is said about the other app here', () => {
  expect(['Certiphase: Calendar', 'Certiphase', 'Certificates', 'Home', '', 'Something about Certiphase: Pay'].map(appOf)).toEqual(['certiphase', 'certiphase', 'eproject', 'eproject', 'eproject', 'eproject'])
  expect(['Certiphase: Calendar', 'Certiphase', 'Certificates', ''].map(pageOf)).toEqual(['Calendar', '', 'Certificates', ''])
})
