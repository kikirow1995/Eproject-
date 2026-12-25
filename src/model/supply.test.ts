import { describe, expect, it } from 'vitest'
import { defaultSupply, newProject } from './ops'
import { anySaid, say, saidOf, SUPPLY_BOXES, ticked, unsaid, unsay } from './supply'
import type { Supply } from './types'

const old = (over: Partial<Supply> = {}): Supply => {
  const { said: _said, ...s } = defaultSupply()
  return { ...s, ...over }
}

describe('what is known about the supply', () => {
  it('is nothing at all on a new job', () => {
    const s = newProject('Job').supply
    expect(anySaid(s)).toBe(false)
    expect(unsaid(s)).toEqual(SUPPLY_BOXES)
  })

  it('is one box when one has been put in, the same figure as it starts with included', () => {
    const s = defaultSupply()
    say(s, 'ze')
    expect(s.ze).toBe(0.35)
    expect(saidOf(s, 'ze')).toBe(true)
    expect(saidOf(s, 'fuse')).toBe(false)
    s.pfc = 2.4
    expect(saidOf(s, 'pfc')).toBe(true)
    expect(anySaid(s)).toBe(true)
  })

  it('goes back to the starting figure when a box is emptied, and leaves the others alone', () => {
    const s = defaultSupply()
    s.fuseRating = 80
    say(s, 'fuse', 'ze')
    unsay(s, 'fuse')
    expect(s.fuseRating).toBe(100)
    expect(saidOf(s, 'fuse')).toBe(false)
    expect(saidOf(s, 'ze')).toBe(true)
  })

  it('reads a job from before each box was kept count as it always did', () => {
    // nobody touched it: neither with no ticks nor with the three that jobs once started with
    expect(anySaid(old())).toBe(false)
    const three = old({ polarityConfirmed: true, bondWater: true, bondGas: true })
    expect(anySaid(three)).toBe(false)
    expect(ticked(three, 'bondWater')).toBe(false)
    // one thing changed meant that the whole sheet had been gone through, but for a Ze and an Ipf still as they start
    const s = old({ bondCsa: 16 })
    expect(saidOf(s, 'earthing')).toBe(true)
    expect(saidOf(s, 'ze')).toBe(false)
    // and saying one more thing keeps the rest
    say(s, 'ze')
    expect(unsaid(s)).toEqual(['pfc'])
  })
})
