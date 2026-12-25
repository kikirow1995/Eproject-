import { describe, expect, it } from 'vitest'
import { putAway } from '../model/away'
import { defaultSupply, newProject } from '../model/ops'
import { say } from '../model/supply'
import type { Project, Supply } from '../model/types'
import { intakeIssues, table548 } from './intake'
import { siteFaults } from './readings'

/** A supply with these put in by somebody. */
const supply = (s: Partial<Supply>, ...said: Parameters<typeof say>[1][]): Supply => {
  const x = { ...defaultSupply(), ...s }
  say(x, ...said)
  return x
}
const codes = (s: Supply) => intakeIssues(s).map((i) => i.code)
const all = ['earthing', 'fuse', 'tailsCsa', 'earthCsa', 'bondCsa'] as const

describe('what the supply comes in on', () => {
  it('has nothing said of it until somebody has put it in', () => {
    expect(codes(defaultSupply())).toEqual([])
    // the tails are known, and the fuse is only what a new job starts with
    expect(codes(supply({ tailsCsa: 16 }, 'tailsCsa'))).toEqual([])
    expect(codes(supply({ tailsCsa: 25, fuseRating: 100, earthCsa: 16, bondCsa: 10 }, ...all))).toEqual([])
  })

  it('has tails that carry what the main fuse lets by, clipped to the wall', () => {
    const at = (tailsCsa: number, fuseRating: number, phases: 1 | 3 = 1) => codes(supply({ tailsCsa, fuseRating, phases }, 'fuse', 'tailsCsa'))
    expect([at(16, 100), at(16, 80), at(25, 100), at(10, 60), at(10, 80)]).toEqual([['tails'], [], [], [], ['tails']])
    // on three phases they carry less
    expect([at(16, 80, 3), at(25, 100, 3)]).toEqual([['tails'], []])
    expect(intakeIssues(supply({ tailsCsa: 16, fuseRating: 100 }, 'fuse', 'tailsCsa'))[0].text).toBe('16 mm² tails carry about 87 A clipped to the wall, and the main fuse is 100 A. 25 mm² would do.')
  })

  it('has an earthing conductor by Table 54.7, where the earth is the supplier’s', () => {
    const at = (earthCsa: number, more: Partial<Supply> = {}) => codes(supply({ earthing: 'TN-S', tailsCsa: 25, earthCsa, bondCsa: 10, ...more }, ...all))
    expect([at(16), at(10), at(6)]).toEqual([[], ['earth'], ['earth']])
    expect(at(25, { tailsCsa: 70, fuseRating: 200 })).toEqual(['earth', 'bond'])
    // on an electrode of your own it goes by what the RCD lets by, not by the tails
    expect(at(6, { earthing: 'TT' })).toEqual([])
  })

  it('has main bonding by Table 54.8 on PME, and by half the earthing conductor on any other', () => {
    const at = (bondCsa: number, more: Partial<Supply> = {}) => codes(supply({ earthing: 'TN-C-S (PME)', tailsCsa: 25, earthCsa: 16, bondCsa, ...more }, ...all))
    expect([at(10), at(6)]).toEqual([[], ['bond']])
    expect([at(10, { earthing: 'TN-S' }), at(6, { earthing: 'TN-S' })]).toEqual([[], ['bond']])
    // 10 mm² tails call for a 10 mm² earth, and half of that is less than there may ever be
    expect([at(6, { earthing: 'TN-S', tailsCsa: 10, earthCsa: 10, fuseRating: 60 }), at(4, { earthing: 'TT' }), at(6, { earthing: 'TT' })]).toEqual([[], ['bond'], []])
    expect([25, 35, 50, 95, 150, 185].map(table548)).toEqual([10, 10, 16, 25, 35, 50])
  })

  it('is on the list of faults only with hints on, and can be put away', () => {
    const p: Project = newProject('t')
    Object.assign(p.supply, { tailsCsa: 16, fuseRating: 100 })
    say(p.supply, 'tailsCsa', 'fuse')
    expect(siteFaults({ ...p })).toEqual([])
    const [f] = siteFaults({ ...p }, true)
    expect(f).toMatchObject({ key: 's:tails', level: 'warn', title: 'Supply', reg: '433.1.1' })
    putAway(p, f.key, f.title, f.text)
    expect(siteFaults({ ...p }, true)).toEqual([])
  })
})
