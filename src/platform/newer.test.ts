import { describe, expect, it } from 'vitest'
import { canGo } from './newer'

describe('going over to a newer version', () => {
  const s = { fresh: true, plain: true, open: false, last: 0, now: 10_000_000 }
  it('is done by itself when the app has only just been opened', () => expect(canGo(s)).toBe(true))
  it('is left to whoever is using it', () => expect(canGo({ ...s, fresh: false })).toBe(false))
  it('is not done over a job or a dialog', () => expect(canGo({ ...s, open: true })).toBe(false))
  it('is not done on a link that is only good once', () => expect(canGo({ ...s, plain: false })).toBe(false))
  it('never goes round and round', () => {
    expect(canGo({ ...s, last: s.now - 5_000 })).toBe(false)
    expect(canGo({ ...s, last: Infinity })).toBe(false)
  })
})
