import { describe, expect, it } from 'vitest'
import type { Vec3 } from '../model/types'
import { beforeStairs, intoBlock, meantOf, pastRun, type Grip, type Met, type Ray } from './grip'

const at = (x: number, y: number, z: number): Vec3 => ({ x, y, z })
/** From the eye, a way along z that lands so far to one side and so far up at a distance of `far`. */
const looking = (x = 0, y = 0, far = 4): Ray => {
  const L = Math.hypot(x, y, far)
  return { from: at(0, 0, 0), way: at(x / L, y / L, far / L) }
}
const socket = (id: string, x: number, z = 4, more: Partial<Grip> = {}): Grip => ({ t: 'point', id, at: at(x, 0, z), r: 0.17, small: true, mid: true, ...more })
const never = () => false
const meant = (r: Ray, grips: Grip[], o: { reach?: number; wall?: number; rest?: Met<string>[]; hidden?: (g: Grip) => boolean; slack?: number } = {}) => {
  const m = meantOf(r, grips, o.reach ?? 50, o.wall ?? 50, o.rest ?? [], o.hidden ?? never, o.slack)
  return typeof m?.it === 'string' ? m.it : m?.it.id
}

describe('what a tap is meant for', () => {
  it('is the one it lands on, and of two side by side the one it is nearest the middle of', () => {
    const two = [socket('a', 0), socket('b', 0.2)]
    expect(meant(looking(0.02), two)).toBe('a')
    expect(meant(looking(0.13), two)).toBe('b')
    expect(meant(looking(1), two)).toBeUndefined()
  })
  it('is the nearer of two in a line', () => {
    expect(meant(looking(), [socket('far', 0, 9), socket('near', 0, 3)])).toBe('near')
  })
  it('goes no further than the wall in the way', () => {
    expect(meant(looking(), [socket('a', 0, 9)], { reach: 6 })).toBeUndefined()
  })
  it('is not something small with its middle out of sight', () => {
    expect(meant(looking(), [socket('a', 0, 3), socket('b', 0, 5)], { hidden: (g) => g.id === 'a' })).toBe('b')
  })
  it('may miss something small by a finger’s breadth, across a room as much as close to', () => {
    const far = [socket('a', 0, 10)]
    expect(meant(looking(0.4, 0, 10), far)).toBeUndefined()
    expect(meant(looking(0.4, 0, 10), far, { slack: 0.05 })).toBe('a')
    expect(meant(looking(0.4, 0, 10), [{ ...far[0], small: false }], { slack: 0.05 })).toBeUndefined()
  })
  it('is something big by its own shape, whichever way it is turned', () => {
    const bench: Grip = { t: 'asset', id: 'bench', at: at(0, 0, 5), r: 1.2, half: at(1, 0.4, 0.3), turn: 0 }
    expect(meant(looking(0.9, 0, 5), [bench])).toBe('bench')
    expect(meant(looking(0.9, 0, 5), [{ ...bench, turn: Math.PI / 2 }])).toBeUndefined()
    expect(intoBlock(looking(0, 0, 5), bench.at, bench.half!, 0)).toBeCloseTo(4.7)
    expect(intoBlock(looking(0, 0, 5), bench.at, bench.half!, Math.PI / 2)).toBeCloseTo(4)
  })
  it('is not equipment that stands behind a wall, however thin the wall', () => {
    const boiler: Grip = { t: 'asset', id: 'boiler', at: at(0, 0, 5), r: 0.5, half: at(0.3, 0.4, 0.2) }
    expect(meant(looking(), [boiler], { wall: 4.7, reach: 5 })).toBeUndefined()
    expect(meant(looking(), [boiler], { wall: 4.8, reach: 5 })).toBe('boiler')
  })
  it('is a cable only where nothing it lands on is nearer', () => {
    const cable = (far: number): Met<string> => ({ it: 'cable', at: at(0, 0, far), far, on: true, off: 0 })
    expect(meant(looking(), [socket('a', 0)], { rest: [cable(3)] })).toBe('cable')
    expect(meant(looking(), [socket('a', 0)], { rest: [cable(5)] })).toBe('a')
  })
})

describe('a cable that runs in front of the stairs', () => {
  const met = (t: string, far: number) => ({ it: { t }, far })
  it('is what is meant by a tap right on it, and not the stairs behind', () => {
    expect(beforeStairs(met('stair', 5), { far: 3 })).toBe(true)
    expect(beforeStairs(met('stair', 3), { far: 5 })).toBe(false)
    expect(beforeStairs(met('stair', 5), undefined)).toBe(false)
  })
  it('does not come before something small that it runs to', () => {
    expect(beforeStairs(met('point', 5), { far: 3 })).toBe(false)
    expect(beforeStairs(undefined, { far: 3 })).toBe(false)
  })
})

describe('how near a tap comes to a cable', () => {
  it('is measured to the nearest place along it, and not past its ends', () => {
    expect(pastRun(looking(), at(-1, 0.05, 4), at(1, 0.05, 4))).toEqual({ off: expect.closeTo(0.05), far: expect.closeTo(4) })
    expect(pastRun(looking(), at(0.5, 0, 4), at(2, 0, 4)).off).toBeCloseTo(0.5)
    // one that runs straight away from the eye
    expect(pastRun(looking(), at(0.1, 0, 2), at(0.1, 0, 9)).off).toBeCloseTo(0.1)
  })
})
