import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { pretendSmall } from '../platform/small'
import { keepLeft, lookedAt, MANY, wasLeft } from './whereLeft'

beforeAll(() => pretendSmall(true))
afterAll(() => pretendSmall(false))

describe('where somebody had got to in a certificate', () => {
  it('is the last part that has come to the top, and how far into it', () => {
    expect(lookedAt([{ part: 'sec-client', by: 900 }, { part: 'sec-insp', by: 340 }, { part: 'sec-sign', by: -2400 }])).toEqual({ part: 'sec-insp', by: 340 })
    // one that starts just under the bar at the top is the one that is being looked at
    expect(lookedAt([{ part: 'sec-client', by: 900 }, { part: 'sec-insp', by: -60 }])).toEqual({ part: 'sec-insp', by: -60 })
  })

  it('is nowhere yet at the very top, above the first part', () => {
    expect(lookedAt([{ part: 'sec-company', by: -320 }, { part: 'sec-client', by: -800 }])).toBeUndefined()
    expect(lookedAt([])).toBeUndefined()
  })

  it('is kept for each certificate by itself, and goes once it is at the top again', () => {
    keepLeft('a', { part: 'sec-insp', by: 340 })
    keepLeft('b', { part: 'sec-sign', by: 0 })
    expect([wasLeft('a'), wasLeft('b'), wasLeft('c')]).toEqual([{ part: 'sec-insp', by: 340 }, { part: 'sec-sign', by: 0 }, undefined])
    keepLeft('a', undefined)
    expect([wasLeft('a'), wasLeft('b')]).toEqual([undefined, { part: 'sec-sign', by: 0 }])
  })

  it('is kept for the last ones that were worked on, and not for ever', () => {
    for (let i = 0; i < MANY; i++) keepLeft(`c${i}`, { part: 'sec-obs', by: i })
    // gone back to, it is one of the last again
    keepLeft('c0', { part: 'sec-obs', by: 7 })
    keepLeft('new', { part: 'sec-obs', by: 1 })
    expect(wasLeft('c0')).toEqual({ part: 'sec-obs', by: 7 })
    expect(wasLeft('c1')).toBeUndefined()
    expect(wasLeft('new')).toEqual({ part: 'sec-obs', by: 1 })
  })
})
