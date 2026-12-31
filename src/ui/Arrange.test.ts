import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Heads, Some, Under } from './Arrange'

/** What is on the page to begin with. */
const drawn = (page: () => ReactNode) => renderToStaticMarkup(createElement(page))
const rows = (n: number) => Array.from({ length: n }, (_, i) => i)
const lined = (some: readonly number[]) => some.map((x) => createElement('i', { key: x }, x))
const list = (n: number, more: { first?: number; asFar?: number } = {}) => drawn(() => Some({ rows: rows(n), ...more, children: lined }))
const lines = (html: string) => html.match(/<i>/g)?.length ?? 0
const offer = (html: string) => />(Show [^<]*)</.exec(html)?.[1]

describe('a long list', () => {
  it('has so many of it on the page, and says how many more there are', () => {
    expect([lines(list(500)), offer(list(500))]).toEqual([60, 'Show 120 more of 500'])
    expect([lines(list(80)), offer(list(80))]).toEqual([60, 'Show 20 more of 80'])
    expect([lines(list(60)), offer(list(60))]).toEqual([60, undefined])
    // the last one is not worth a press of its own
    expect([lines(list(61)), offer(list(61))]).toEqual([61, undefined])
  })

  it('goes as far as one that somebody is being taken to', () => {
    expect(lines(list(500, { asFar: 300 }))).toBe(301)
    expect(lines(list(500, { asFar: 12 }))).toBe(60)
    expect(lines(list(500, { asFar: -1, first: 30 }))).toBe(30)
  })
})

describe('a long list under headings', () => {
  const under = (sizes: number[]) => {
    const month = (g: { name: string; rows: number[] }, folded: boolean) => createElement(() => Under({ label: g.name, n: g.rows.length, folded, children: createElement(() => Some({ rows: g.rows, children: lined })) }), { key: g.name })
    const html = drawn(() => Heads({ groups: sizes.map((n, i) => ({ name: `month ${i}`, rows: rows(n) })), children: month }))
    return { html, open: [...html.matchAll(/aria-expanded="(true|false)"/g)].map((m) => m[1] === 'true') }
  }

  it('is all there while there is not much of it', () => {
    const x = under([40, 40, 39, 80])
    expect(x.open).toEqual([true, true, true, true])
    expect(lines(x.html)).toBe(40 + 40 + 39 + 60)
  })

  it('has every heading, and folds the ones a long way down', () => {
    const x = under(Array(10).fill(50))
    expect(x.open).toEqual([true, true, true, ...Array(7).fill(false)])
    expect(lines(x.html)).toBe(150)
    expect(x.html).toContain('month 9')
  })

  it('has so many headings at a time where there are hundreds, with what is under each', () => {
    const x = under(Array(500).fill(1))
    expect(x.open).toEqual(Array(60).fill(true))
    expect(lines(x.html)).toBe(60)
    expect(offer(x.html)).toBe('Show 120 more of 500')
  })
})
