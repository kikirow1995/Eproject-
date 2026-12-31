import { beforeAll, describe, expect, it } from 'vitest'
import { loadShelf, shelfNow } from '../model/library'
import { tonesFor, woody } from './thingtones'

beforeAll(() => loadShelf())
const tint = (id: string, name: string) => {
  const t = shelfNow().get(id)!
  return t.spec.t === 'model' ? t.spec.tints!.find((x) => x.name === name)! : { name, tone: '#ffffff' }
}

describe('the colours that a thing is offered in', () => {
  it('knows a wood from a grey, a metal and a cloth', () => {
    expect(['#dcc7a0', '#b98d5b', '#6f4d35', '#3f2c20', '#d9cbb0'].map(woody)).toEqual([true, true, true, true, false])
    expect(['#ebe9e4', '#8d9297', '#7d8f86', '#d9702b', '#b63a32', '#3b4a63'].some(woody)).toBe(false)
  })

  it('offers cloth for a sofa, woods for a desk and metals for a handle, with what it came as first', () => {
    const sofa = tonesFor(tint('sofa-3', 'Cover'))
    expect(sofa.map((x) => x[0])).toContain('Mustard')
    expect(sofa[0][1]).toBe(tint('sofa-3', 'Cover').tone)
    expect(tonesFor({ name: 'Wood', tone: '#b98d5b' }).map((x) => x[0]).slice(0, 3)).toEqual(['Oak', 'Birch', 'Pine'])
    expect(tonesFor({ name: 'Handles', tone: '#b08d4f' }).map((x) => x[0])).toContain('Stainless steel')
    expect(tonesFor({ name: 'Leaves', tone: '#5b7a4a' })[0][0]).toBe('Leaf green')
  })

  it('has every colour that there is on the shelf first in its own list, once, and written so that it is read', () => {
    for (const t of shelfNow().values())
      for (const x of (t.spec.t === 'model' && t.spec.tints) || []) {
        const all = tonesFor(x).map((q) => q[1])
        expect(all[0]).toBe(x.tone.toLowerCase())
        expect(new Set(all).size, `${t.id} ${x.name}`).toBe(all.length)
        expect(all.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
      }
  })
})
