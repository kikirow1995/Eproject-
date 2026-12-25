import { Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { levelWalls, rectPoly, v } from '../geom/geom'
import { POINT_KINDS, pointKind } from '../model/catalog'
import type { Way } from '../model/lighting'
import { addRoom, newProject } from '../model/ops'
import { PLATE, faceOut, letterAt, markOf, nameAt, offWall, plateOf, standOff, turnOf } from './marks'
import { PointSymbol } from './symbols'

type Props = Record<string, unknown> & { children?: ReactNode }
/** Everything a symbol is made of, laid out flat as text: two that come to the same thing look the same. */
function flat(n: ReactNode): string {
  if (Array.isArray(n)) return n.map(flat).join('')
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  if (!isValidElement(n)) return ''
  const { type, props } = n as ReactElement<Props>
  if (typeof type === 'function') return flat((type as (p: Props) => ReactNode)(props))
  if ((type as unknown) === Fragment) return flat(props.children)
  const said = Object.entries(props).filter(([k, x]) => k !== 'children' && k !== 'style' && x !== undefined)
  return `<${String(type)} ${said.map(([k, x]) => `${k}=${typeof x === 'object' ? JSON.stringify(x) : String(x)}`).join(' ')}>${flat(props.children)}</>`
}
const drawn = (kind: string, more: { way?: Way; turn?: number } = {}) => flat(PointSymbol({ kind, color: 'red', ...more }))
/** Two of what is in a list that are the same, to be named when there should be none. */
const same = (list: [string, string][]) => {
  const by = new Map<string, string[]>()
  for (const [id, x] of list) by.set(x, [...(by.get(x) ?? []), id])
  return [...by.values()].filter((x) => x.length > 1)
}

describe('the symbols', () => {
  it('are different for every kind of item, and so are the letters', () => {
    expect(same(POINT_KINDS.map((k) => [k.id, drawn(k.id)]))).toEqual([])
    expect(same(POINT_KINDS.map((k) => [k.id, k.short]))).toEqual([])
  })

  it('show what the wiring makes of a switch, however many gangs it has', () => {
    const list: [string, string][] = []
    for (const kind of ['switch1', 'switch2', 'switch3', 'switch4', 'dimmer', 'pull-cord']) for (const way of ['one-way', 'two-way', 'intermediate'] as const) list.push([`${kind} ${way}`, drawn(kind, { way })])
    expect(same(list)).toEqual([])
    // one put in as a two-way switch is drawn as an ordinary one that has become one
    expect(drawn('switch-2way')).toBe(drawn('switch1', { way: 'two-way' }))
    expect(drawn('switch-int')).toBe(drawn('switch1', { way: 'intermediate' }))
  })

  it('turn with their wall, and never turn their letters', () => {
    for (const k of POINT_KINDS) {
      const s = drawn(k.id, { turn: 90 })
      expect(s.includes('rotate(90)'), k.id).toBe(!!markOf(k.id).turns)
      // the letters come after everything that is turned
      const [turned, words] = s.split('<text')
      if (words && s.includes('rotate(90)')) expect(turned.endsWith('</></>'), k.id).toBe(true)
    }
    // nothing is turned but what is on a wall
    for (const k of POINT_KINDS) if (k.mount !== 'wall') expect(turnOf(k.id, 1), k.id).toBe(0)
    expect(turnOf('socket2', Math.PI / 2)).toBe(0)
    expect(turnOf('socket2', 0)).toBe(-90)
  })

  it('draws whatever has no drawing of its own as its letters', () => {
    expect(drawn('not-a-kind')).toContain('<text')
  })
})

describe('where a symbol stands', () => {
  it('is against the face of its wall, on the side the item faces', () => {
    const p = newProject('t')
    const b = p.buildings[0]
    const g = b.levels[0]
    addRoom(p, b.id, g.id, rectPoly(v(0, 0), v(5, 4)), 'living', 'Lounge')
    const half = levelWalls(g)[0].thickness / 2
    // held on the middle of the wall, it comes out by half of it
    expect(faceOut(g, { x: 2, y: 0 })).toBeCloseTo(half)
    // and one that is nowhere near a wall by nothing
    expect(faceOut(g, { x: 2, y: 2 })).toBe(0)
    const at = offWall('socket2', Math.PI / 2, 0.2, half)
    expect(at.x).toBeCloseTo(0)
    expect(at.y).toBeCloseTo(half + 0.2 * standOff('socket2', Math.PI / 2))
    expect(offWall('light', Math.PI / 2, 0.2, half)).toEqual({ x: 0, y: 0 })
  })

  it('is on a plate where it has one, which is on a wall, and a double one from four gangs up', () => {
    const plates = POINT_KINDS.filter((k) => plateOf(k.id))
    expect(plates.length).toBeGreaterThan(25)
    expect(plates.filter((k) => k.mount !== 'wall').map((k) => k.id)).toEqual([])
    expect(['switch3', 'fcu', 'socket1'].map(plateOf)).toEqual([PLATE, PLATE, PLATE])
    for (const id of ['switch4', 'socket2', 'cooker-switch']) expect(plateOf(id), id).toBeGreaterThan(PLATE)
    expect(['boiler', 'wall-light', 'ev', 'pull-cord'].filter((id) => plateOf(id))).toEqual([])
  })

  it('has its letter clear of it and its name clear of both, whichever way it faces', () => {
    for (const k of POINT_KINDS)
      for (const deg of [0, 45, 90, 180, 270, 300]) {
        const a = (deg * Math.PI) / 180
        const letter = letterAt(k.id, a, 1)
        const name = nameAt(k.id, a, 1, 0.8)
        const far = (o: { x: number; y: number }) => Math.hypot(o.x, o.y)
        expect(far(letter), k.id).toBeGreaterThan(pointKind(k.id).mount === 'wall' ? 0.9 : 1.2)
        expect(far(name), k.id).toBeGreaterThan(far(letter) * (pointKind(k.id).mount === 'wall' ? 1.1 : 1))
      }
  })
})
