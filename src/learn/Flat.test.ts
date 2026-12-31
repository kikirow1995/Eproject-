// The front of a board, as a slide shows it. On a phone the whole of a large one is too small to be read, so what the slide is about is seen of it.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Slide, Which, Written } from '../model/lessons'
import type { Board, Project } from '../model/types'
import { isBlank } from '../model/ways'
import { buildOf } from './build'
import Flat, { type FlatLook } from './Flat'

let home: Project
let work: Project
let site: Project
beforeAll(async () => void ([home, work, site] = await Promise.all([buildOf('home'), buildOf('work'), buildOf('site')])), 240_000)

const LESSONS = import.meta.glob<{ default: Written }>('../model/lessons/*/*.ts', { eager: true })
/** Every slide of the lessons with one sort of picture on it, drawn for each of the phones. */
function drawn(view: FlatLook['view']): { of: string; got: string }[] {
  return Object.entries(LESSONS).flatMap(([path, { default: x }]) => {
    const p = { home, work, site }[x.build as 'home']
    return p ? x.slides.flatMap((s: Slide, i) => (s.look?.view === view ? PHONES.map(([px, high]) => ({ of: `${path.split('/').at(-1)} ${i + 1} in ${px} by ${high}`, got: renderToStaticMarkup(createElement(Flat, { p, look: s.look as FlatLook, on: s.on ?? [], wide: px / high, px })) })) : [])) : []
  })
}

/** What is seen of one: from where to where on it, how large the names come out, in pixels, and where each ring is. */
function front(p: Project, board: string, px: number, high: number, on: Which[] = [], off?: string[]) {
  const got = renderToStaticMarkup(createElement(Flat, { p, look: { view: 'board', board, ...(off ? { off } : {}) } as FlatLook, on, wide: px / high, px }))
  const [x, , w, h] = /viewBox="([^"]+)"/.exec(got)![1].split(' ').map(Number)
  const rings = [...got.matchAll(/<rect x="([\d.]+)" y="1" width="([\d.]+)"[^>]*stroke="var\(--lit\)"/g)].map((m) => [Number(m[1]), Number(m[1]) + Number(m[2])])
  return { x, to: x + w, name: 10.5 * Math.min(px / w, high / h), rings, part: /, in part"/.test(got) }
}
/** What is on one of them, by name, but for the ways with nothing on. */
const of = (p: Project, b: Board) => p.circuits.filter((c) => c.boardId === b.id && !isBlank(p, c))
/** The room that there is for one on a phone, stood up and on its side, and on a laptop. */
const PHONES = [[374, 252], [366, 236], [296, 262], [340, 260]]

describe('the front of a board', () => {
  it('is all there where all of it can be read', () => {
    for (const [px, high] of PHONES) expect(front(home, 'Consumer unit', px, high)).toMatchObject({ x: 0, part: false })
    for (const b of work.boards) {
      const at = front(work, b.name, 780, 700)
      expect(at).toMatchObject({ x: 0, part: false })
      expect(at.name).toBeGreaterThan(9)
    }
  })

  it('is seen in part where it is too large for that, with what the slide is about in it, whichever that is', () => {
    let [parts, rings] = [0, 0]
    for (const [px, high] of PHONES)
      for (const b of work.boards)
        for (const c of of(work, b)) {
          const at = front(work, b.name, px, high, [{ t: 'circuit', name: c.name }])
          if (at.part) parts++
          rings += at.rings.length
          expect(at.name, `${c.name} on ${b.name} in ${px} by ${high}`).toBeGreaterThan(6.5)
          for (const [a, z] of at.rings) expect([at.x <= a, z <= at.to], `${c.name} on ${b.name}`).toEqual([true, true])
        }
    expect(parts).toBeGreaterThan(20)
    expect(rings).toBeGreaterThan(40)
  })

  it('has both ends of it in where the slide is about both', () => {
    const b = work.boards.find((b) => of(work, b).length > 9)!
    const last = of(work, b).at(-1)!
    const at = front(work, b.name, 374, 252, [{ t: 'board', name: b.name }, { t: 'circuit', name: last.name }])
    expect(at.rings).toHaveLength(2)
    for (const [a, z] of at.rings) expect([at.x <= a, z <= at.to]).toEqual([true, true])
  })
})

describe('a wall, and a circuit drawn out, in all of the lessons', () => {
  it('has how high a thing is written on the wall or beside it, and never over the end of it', () => {
    const all = drawn('wall')
    expect(all.length).toBeGreaterThan(8)
    const over = all.flatMap(({ of, got }) => {
      const [, x, w] = /<rect x="(-?[\d.]+)" y="[\d.]+" width="([\d.]+)" height="[\d.]+" fill="var\(--body\)"/.exec(got)!.map(Number)
      return [...got.matchAll(/<text x="(-?[\d.]+)"[^>]*text-anchor="(start|end)" class="sh-num over-line"[^>]*>([^<]+)</g)].flatMap(([, at, way, words]) => {
        const long = words.length * 9
        const [a, b] = way === 'start' ? [Number(at), Number(at) + long] : [Number(at) - long, Number(at)]
        return [x, x + w].some((e) => a < e && b > e) ? [`${of}: ${words}`] : []
      })
    })
    expect(over).toEqual([])
  })

  it('goes down to the next row of a circuit beside the name under a thing, and not through it', () => {
    const all = drawn('diagram')
    expect(all.length).toBeGreaterThan(8)
    let down = 0
    const through = all.flatMap(({ of, got }) => {
      const spots = [...got.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="14"/g)].map((m) => [Number(m[1]), Number(m[2])])
      down += [...got.matchAll(/<path d="M [\d.]+ ([\d.]+) H [\d.]+ V ([\d.]+)/g)].length
      // straight down from one thing, through what is written under it
      return [...got.matchAll(/<path d="M ([\d.]+) ([\d.]+) (?:L|C ([\d.]+) [\d.-]+, ([\d.]+) [\d.-]+,) ([\d.]+) ([\d.]+)"/g)].flatMap((m) => {
        const [ax, ay, , , bx, by] = m.slice(1).map(Number)
        return ax === bx && by - ay > 60 && (m[3] === undefined || Number(m[3]) === ax) && spots.some(([x, y]) => x === ax && y === ay) ? [`${of}: from ${ax},${ay} to ${bx},${by}`] : []
      })
    })
    expect(through).toEqual([])
    expect(down).toBeGreaterThan(8)
  })
})
