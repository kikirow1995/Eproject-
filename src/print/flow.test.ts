import { describe, expect, it } from 'vitest'
import { arrange, paginate, type Part } from './flow'

const paper = { first: 60, top: 20, bottom: 280, head: 8 }
const part = (h: number, more: Partial<Part> = {}): Part => ({ h, draw: () => {}, ...more })
const rows = (n: number, h = 10) => Array.from({ length: n }, () => part(h, { row: true }))
const foot = (h = 60) => [part(h, { foot: true, gap: 4 })]

describe('a paper shared out over its pages', () => {
  it('fills the last page: the foot stands at the bottom, and the table reaches down to it', () => {
    for (const n of [1, 4, 12, 40]) {
      const pages = arrange([part(5), ...rows(n), ...foot()], paper)
      const last = pages.at(-1)!
      const f = last.parts.at(-1)!
      expect(f.y + f.h).toBeCloseTo(280)
      expect(last.table!.to).toBeCloseTo(f.y - 4)
      // nothing runs into what is under it, or off the page
      for (const x of pages) x.parts.forEach((a, i) => expect(a.y + a.h).toBeLessThanOrEqual((x.parts[i + 1]?.y ?? 280) + 0.01))
    }
  })
  it('never leaves the sums on a page by themselves', () => {
    // just too many for one page with the foot
    const pages = paginate([...rows(16), ...foot()], paper)
    expect(pages.map((x) => x.length)).toEqual([14, 3])
    expect(pages[1][0].row).toBe(true)
  })
  it('keeps a heading with what it is over', () => {
    const head = part(8, { hold: true, gap: 4 })
    const pages = paginate([...rows(20), head, part(10)], { ...paper, head: 0 })
    expect(pages[1][0]).toBe(head)
  })
  it('gives each row a little more, and never so much that it looks lost', () => {
    const [page] = arrange([...rows(2), ...foot()], paper)
    expect(page.parts[0].h).toBeCloseTo(12.4)
  })
  it('lets something longer than a page run on', () => {
    const lines = Array.from({ length: 200 }, () => part(4, { foot: true }))
    const pages = arrange([...rows(3), ...foot(), ...lines], paper)
    expect(pages.length).toBeGreaterThan(3)
    expect(pages.flatMap((x) => x.parts)).toHaveLength(204)
    for (const x of pages) for (const a of x.parts) expect(a.y + a.h).toBeLessThanOrEqual(280.01)
  })
  it('puts something taller than what is left of a page on the next, and does not go round for ever', () => {
    expect(paginate([part(300), part(300)], paper)).toHaveLength(2)
  })
})
