import { describe, expect, it } from 'vitest'
import { boundsOf, nameLines, nameSize, namesOf, wholeOf } from './look'
import { PART_SPEC } from './parts'
import { buildDemo } from '../model/demo'
import { TEMPLATES, fromLighting, lightSets, stackFor } from './templates'

describe('how a working diagram is first shown', () => {
  const none = { l: 0, t: 0, r: 0, b: 0 }

  it('is whole, and clear of what floats over it', () => {
    const screens: [number, number, typeof none][] = [
      [1298, 648, { l: 56, t: 100, r: 56, b: 0 }],
      [390, 650, { l: 0, t: 140, r: 0, b: 0 }],
      [599, 289, { l: 182, t: 52, r: 0, b: 0 }],
      [320, 410, { l: 0, t: 60, r: 0, b: 102 }],
    ]
    for (const t of TEMPLATES)
      for (const [w, h, taken] of screens) {
        const s = t.build()
        const v = wholeOf(s, w, h, taken)
        const b = boundsOf(s, nameSize(v.k))
        // where its corners come on the screen
        const x = (q: number) => (q - v.cx) * v.k + w / 2
        const y = (q: number) => (q - v.cy) * v.k + h / 2
        // one that is still too big at the smallest it is ever drawn runs over, the same on each side
        if (v.k > 9) expect([x(b.minX) >= taken.l, x(b.maxX) <= w - taken.r, y(b.minY) >= taken.t, y(b.maxY) <= h - taken.b], `${t.id} on ${w}x${h}`).toEqual([true, true, true, true])
        expect(Math.abs(x((b.minX + b.maxX) / 2) - (taken.l + w - taken.r) / 2), `${t.id} on ${w}x${h}`).toBeLessThan(6)
      }
  })

  it('stands the lights of a circuit in as many columns as draw them largest', () => {
    const p = buildDemo()
    const lit = p.circuits.filter((c) => lightSets(p, c.id).length > 2)
    expect(lit.length).toBeGreaterThan(1)
    for (const c of lit) {
      const sets = lightSets(p, c.id).length
      for (const [w, h] of [[390, 598], [1298, 548], [599, 237], [320, 350], [1012, 650]]) {
        const size = (per: number) => wholeOf(fromLighting(p, c.id, per)!, w, h, none).k
        const best = Math.max(...Array.from({ length: sets }, (_, i) => size(i + 1)))
        expect(size(stackFor(p, c.id, w / h)), `${c.name} on ${w}x${h}`).toBeGreaterThan(best * 0.97)
      }
      expect(stackFor(p, c.id, 390 / 598)).toBe(sets)
    }
  })

  it('has names that can be read however small it is drawn, on two lines where one would run into the next part', () => {
    // about nine pixels, until there is no more room for it under the parts
    expect([nameSize(18) * 18, nameSize(20) * 20].map((n) => Math.round(n * 10) / 10)).toEqual([9, 9])
    expect([nameSize(60), nameSize(9)]).toEqual([0.42, 0.62])
    expect(nameLines('Hall light', 0.62)).toEqual(['Hall light'])
    expect(nameLines('Living room dimmer', 0.42)).toEqual(['Living room dimmer'])
    expect(nameLines('Living room dimmer', 0.62)).toEqual(['Living room', 'dimmer'])
    expect(nameLines('Living room light', 0.62)).toEqual(['Living room', 'light'])
    expect(nameLines('Kitchen / diner · 3 lights', 0.5)).toEqual(['Kitchen / diner', '3 lights'])
    // less room than usual: the next part along is close by
    expect(nameLines('Hot water on', 0.62, 4)).toEqual(['Hot water', 'on'])
    expect(nameLines('Weatherproofisolator', 0.62)).toEqual(['Weatherproofisolator'])
  })

  it('writes no name over the next part or the name of it, in any of the ready-made ones', () => {
    for (const t of TEMPLATES)
      for (const size of [0.42, 0.62]) {
        const s = t.build()
        const names = [...namesOf(s, size)].map(([id, n]) => {
          const long = Math.max(...n.lines.map((l) => l.length * size * 0.55))
          const l = n.anchor === 'middle' ? n.x - long / 2 : n.x
          return { id, text: n.lines.join(' '), l, r: l + long, t: n.y - size / 2, b: n.y + (n.lines.length - 0.5) * size }
        })
        const over: string[] = []
        for (const n of names) {
          for (const q of s.parts) {
            if (q.id === n.id || q.kind === 'node') continue
            const at = PART_SPEC[q.kind]
            const [w, h] = (q.rot ?? 0) % 2 ? [at.h, at.w] : [at.w, at.h]
            if (n.l < q.x + w / 2 && n.r > q.x - w / 2 && n.t < q.y + h / 2 && n.b > q.y - h / 2) over.push(`${t.id} ${size}: ${n.text} over ${q.label ?? q.kind}`)
          }
          for (const o of names) if (o.id > n.id && n.l < o.r - 0.15 && n.r > o.l + 0.15 && n.t < o.b && n.b > o.t) over.push(`${t.id} ${size}: ${n.text} over the name ${o.text}`)
        }
        expect(over).toEqual([])
      }
  })
})
