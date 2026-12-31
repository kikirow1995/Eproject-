import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { watch } from './near'

/** The watches there are, as the browser would hold them. */
const up: { root: unknown; on: Set<unknown>; see: (...els: unknown[]) => void }[] = []
const page = { parentElement: null, overflowY: 'visible' }
const box = { parentElement: page, overflowY: 'auto' }
const other = { parentElement: page, overflowY: 'scroll' }
const thing = (inside: object) => ({ parentElement: { parentElement: inside, overflowY: 'visible' } }) as unknown as Element

beforeEach(() => {
  up.length = 0
  vi.stubGlobal('getComputedStyle', vi.fn((el: { overflowY: string }) => el))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      me: (typeof up)[number]
      constructor(tell: (es: { target: unknown; isIntersecting: boolean }[]) => void, { root }: { root: unknown }) {
        const on = new Set<unknown>()
        this.me = { root, on, see: (...els) => tell([...on].map((target) => ({ target, isIntersecting: els.includes(target) }))) }
        up.push(this.me)
      }
      observe = (el: unknown) => void this.me.on.add(el)
      unobserve = (el: unknown) => void this.me.on.delete(el)
      disconnect = () => void (up.includes(this.me) && up.splice(up.indexOf(this.me), 1))
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

it('watches everything in one box with one watch, and tells each only when it is near itself', () => {
  const things = Array.from({ length: 300 }, () => thing(box))
  const told: number[] = []
  const stop = things.map((el, i) => watch(el, () => told.push(i)))
  expect(up).toHaveLength(1)
  expect(up[0].root).toBe(box)
  up[0].see(things[0], things[2])
  expect(told).toEqual([0, 2])
  stop[0]()
  up[0].see(things[0], things[1])
  expect(told).toEqual([0, 2, 1])
  stop.forEach((x) => x())
  expect(up).toHaveLength(0)
})

it('gives what scrolls somewhere else a watch of its own, and begins again after the last one has gone', () => {
  const stop = [watch(thing(box), () => {}), watch(thing(other), () => {}), watch(thing(page), () => {})]
  expect(up.map((w) => w.root)).toEqual([box, other, null])
  stop[1]()
  expect(up.map((w) => w.root)).toEqual([box, null])
  // stopping one a second time takes nothing from those that came after it
  const again = watch(thing(other), () => {})
  stop[1]()
  expect(up.map((w) => w.root)).toEqual([box, null, other])
  for (const x of [stop[0], stop[2], again]) x()
  expect(up).toHaveLength(0)
})

it('asks what each box scrolls in once for all of them, and afresh the next time', async () => {
  const inside = { parentElement: box, overflowY: 'visible' }
  const lot = () => Array.from({ length: 100 }, () => watch({ parentElement: inside } as unknown as Element, () => {}))
  const stop = lot()
  expect(getComputedStyle).toHaveBeenCalledTimes(2)
  await Promise.resolve()
  stop.push(...lot())
  expect(getComputedStyle).toHaveBeenCalledTimes(4)
  stop.forEach((x) => x())
})
