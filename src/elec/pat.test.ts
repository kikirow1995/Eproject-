import { describe, expect, it } from 'vitest'
import type { Elec } from '../model/types'
import { judgePat, patLimits } from './pat'

/** One whose lead has been measured. */
const lead = (m: number, csa: number): Elec => ({ cls: 'I', lead: { m, csa }, read: { lead: true } })

describe('what the figures of a PAT test come to', () => {
  it('holds each class to the limits that are printed on the certificate', () => {
    expect(patLimits('I')).toEqual({ earth: 0.1, lead: undefined, ir: 1, leak: 5 })
    expect(patLimits('II')).toEqual({ ir: 2, leak: 5 })
    expect(patLimits('III')).toEqual({ ir: 0.25 })
    // two metres of 0.75: 52 mΩ on top of the tenth
    expect(patLimits('I', lead(2, 0.75)).earth).toBeCloseTo(0.152)
    // a size that no lead comes in says nothing
    expect(patLimits('I', lead(2, 7)).lead).toBeUndefined()
    // and neither does the length that they usually come in
    expect(patLimits('I', { lead: { m: 25, csa: 1.5 } }).earth).toBe(0.1)
  })

  it('says that it passes only once something has been read', () => {
    expect(judgePat({ cls: 'I' })).toEqual({ says: undefined, why: [], marks: {} })
    expect(judgePat({ cls: 'I', visual: true, plug: true })).toMatchObject({ says: undefined, why: [] })
    expect(judgePat({ cls: 'I', earthOhm: 0.08, irMOhm: 999 })).toMatchObject({ says: 'pass', why: [], ask: undefined })
    expect(judgePat({ cls: 'II', irMOhm: 2 })).toMatchObject({ says: 'pass' })
    expect(judgePat({ cls: 'I', irMOhm: 200 }).ask).toMatch(/no earth reading/)
  })

  it('asks for the lead where that settles it, and goes by it once it is known', () => {
    const r = { cls: 'I', earthOhm: 0.3, irMOhm: 200 } as const
    expect(judgePat(r)).toEqual({ why: [], ask: 'How long is its lead, and what size?', marks: { earth: 'warn' } })
    // what they usually come with settles nothing, until somebody says that it is so
    expect(judgePat(r, { cls: 'I', lead: { m: 25, csa: 1.5 } })).toEqual(judgePat(r))
    // ten metres of 1.5: 0.1 + 0.133
    expect(judgePat(r, lead(10, 1.5)).says).toBe('fail')
    expect(judgePat(r, lead(25, 1.5)).says).toBe('pass')
    // no lead is as long as that
    expect(judgePat({ ...r, earthOhm: 1.4 }).why).toEqual(['Earth 1.4 Ω, and 0.1 Ω is the most'])
    expect(judgePat({ ...r, earthOhm: 2000 }).why).toEqual(['Earth open, and 0.1 Ω is the most'])
    // what is shown as the limit is let through
    expect(judgePat({ ...r, earthOhm: 0.15 }, lead(2, 0.75)).says).toBe('pass')
  })

  it('says each thing that is against it', () => {
    const { says, why } = judgePat({ cls: 'I', visual: false, plug: false, lead: false, polarity: false, works: false, fuse: '13', irMOhm: 0.2, leakMa: 6, earthOhm: 0.05 }, { cls: 'I', fuse: 3, read: { fuse: true } })
    expect(says).toBe('fail')
    expect(why).toHaveLength(8)
    expect(why).toContain('13 A fuse, and it needs 3 A')
    expect(why).toContain('Insulation 0.2 MΩ, and 1 MΩ is the least')
    expect(why).toContain('6 mA leaks, and 5 mA is the most')
    // a smaller fuse than it needs is no danger, and one with none has nothing to be wrong
    expect(judgePat({ cls: 'II', fuse: '3', irMOhm: 50 }, { cls: 'II', fuse: 5 }).says).toBe('pass')
    expect(judgePat({ cls: 'II', fuse: 'N/A', irMOhm: 50 }, { cls: 'II', fuse: 5 }).says).toBe('pass')
    // class II has no earth to read
    expect(judgePat({ cls: 'II', earthOhm: 5, irMOhm: 50 }).says).toBe('pass')
  })

  it('fails nothing for a fuse that is bigger than is usual, unless its plate says so', () => {
    const lamp = { cls: 'II', fuse: '5', irMOhm: 299 } as const
    expect(judgePat(lamp, { cls: 'II', fuse: 3 })).toEqual({ says: 'pass', why: [], look: '5 A fuse: 3 A is usual for one of these. Check its plate', marks: { fuse: 'warn' } })
    expect(judgePat({ cls: 'II', fuse: '5' }, { cls: 'II', fuse: 3 })).toMatchObject({ says: undefined, why: [] })
    expect(judgePat(lamp, { cls: 'II', fuse: 3, read: { fuse: true } })).toMatchObject({ says: 'fail', why: ['5 A fuse, and it needs 3 A'], look: undefined, marks: { fuse: 'bad' } })
    expect(judgePat(lamp, { cls: 'II', fuse: 5, read: { fuse: true } })).toMatchObject({ says: 'pass', look: undefined, marks: {} })
    // a reel with a plug of another kind has none to be wrong
    expect(judgePat({ cls: 'I', earthOhm: 0.05, irMOhm: 299 }, { cls: 'I', plug: false, sort: 'lead' })).toMatchObject({ says: 'pass', marks: {} })
  })

  it('leaves it to whoever has it whether low insulation is that of a heater', () => {
    const r = { cls: 'I', earthOhm: 0.05, irMOhm: 0.5 } as const
    expect(judgePat(r, { cls: 'I', watts: 3000 })).toEqual({ says: undefined, why: [], ask: 'Insulation 0.5 MΩ is enough only for something that heats or cooks, at 3 kW or more', marks: { ir: 'warn' } })
    expect(judgePat({ ...r, irMOhm: 0.2 }, { cls: 'I', watts: 3000 })).toMatchObject({ says: 'fail', why: ['Insulation 0.2 MΩ, and 1 MΩ is the least'], marks: { ir: 'bad' } })
    expect(judgePat(r, { cls: 'I', watts: 60 }).why).toEqual(['Insulation 0.5 MΩ, and 1 MΩ is the least but for a heater of 3 kW'])
    expect(judgePat(r, { cls: 'I', watts: 60, read: { watts: true } }).why).toEqual(['Insulation 0.5 MΩ, and 1 MΩ is the least'])
    expect(judgePat({ cls: 'II', irMOhm: 0.5 }, { cls: 'II', watts: 3000 }).says).toBe('fail')
  })
})
