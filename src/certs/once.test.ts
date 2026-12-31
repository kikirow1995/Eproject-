import { describe, expect, it } from 'vitest'
import { AGAIN, oneOff } from './once'

describe('two presses on the same thing', () => {
  it('are one where the second comes right after the first', () => {
    const once = oneOff()
    expect(once(1000, 'C2')).toBe(true)
    expect(once(1000 + AGAIN - 1, 'C2')).toBe(false)
  })

  it('are two once there has been time to look, so that an answer can be taken off again', () => {
    const once = oneOff()
    once(1000, 'C2')
    expect(once(1000 + AGAIN, 'C2')).toBe(true)
  })

  it('are two where they are on different things, however quick', () => {
    const once = oneOff()
    expect([once(1000, '✓'), once(1050, 'N/A'), once(1100, '✓')]).toEqual([true, true, true])
  })

  it('stay one for as long as a thumb goes on drumming', () => {
    const once = oneOff()
    expect([0, 200, 400, 600, 800].map((t) => once(1000 + t, 'add'))).toEqual([true, false, false, false, false])
  })

  it('go by themselves for each thing that asks', () => {
    const [a, b] = [oneOff(), oneOff()]
    expect([a(1000), b(1010), a(1020)]).toEqual([true, true, false])
  })
})
