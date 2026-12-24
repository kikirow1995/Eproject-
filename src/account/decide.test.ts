import { describe, expect, it } from 'vitest'
import { type Base, clean, decide, type Here, noSignal, onlyAnswered, stampOf, type There } from './decide'

const here = (updated = 'a'): Here => ({ updated })
const base = (rev = 1, updated = 'a'): Base => ({ rev, updated })
const there = (rev = 1, updated = 'a', deleted = false): There => ({ rev, updated, deleted })

describe('keeping a device and the account in step', () => {
  it('leaves alone what has not changed', () => expect(decide(here(), base(), there())).toBe('nothing'))
  it('puts a new job in the account', () => expect(decide(here(), undefined, undefined)).toBe('add'))
  it('puts one back that the account has lost', () => expect(decide(here(), base(), undefined)).toBe('add'))
  it('fetches a job made on another device', () => expect(decide(undefined, undefined, there())).toBe('pull'))
  it('saves what was changed here', () => expect(decide(here('b'), base(), there())).toBe('push'))
  it('fetches what was changed elsewhere', () => expect(decide(here(), base(), there(2, 'c'))).toBe('pull'))
  it('keeps both when it was changed in both places', () => expect(decide(here('b'), base(), there(2, 'c'))).toBe('both'))
  it('knows its own save when the answer never came back', () => expect(decide(here('b'), base(), there(2, 'b'))).toBe('note'))
  it('treats a job put back from a backup as the same one', () => expect(decide(here(), undefined, there())).toBe('note'))
  it('and keeps both if it is not the same', () => expect(decide(here('b'), undefined, there())).toBe('both'))
  it('deletes in the account what was deleted here', () => expect(decide(undefined, base(), there())).toBe('delete'))
  it('but not if somebody has worked on it since', () => expect(decide(undefined, base(), there(2, 'c'))).toBe('pull'))
  it('drops here what was deleted elsewhere', () => expect(decide(here(), base(), there(2, 'a', true))).toBe('drop'))
  it('but not if it has been worked on here', () => expect(decide(here('b'), base(), there(2, 'a', true))).toBe('push'))
  it('forgets what is gone from both', () => {
    expect(decide(undefined, base(), there(2, 'a', true))).toBe('forget')
    expect(decide(undefined, base(), undefined)).toBe('forget')
    expect(decide(undefined, undefined, there(2, 'a', true))).toBe('nothing')
  })
  it('never loses work changed here, whatever the account says', () => {
    for (const b of [undefined, base()])
      for (const t of [undefined, there(1), there(2, 'c'), there(2, 'c', true)]) expect(['add', 'push', 'both']).toContain(decide(here('mine'), b, t))
  })
})

describe('an answer that every device puts on for itself', () => {
  it('is stamped the same by all of them, and known for what it is', () => {
    const base = { rev: 3, updated: '2026-12-24T10:00:00.000Z' }
    const when = '2026-12-24T11:00:00.123456+00:00'
    const at = stampOf(base.updated, when)
    expect(at).toBe('2026-12-24T11:00:00.124Z')
    // the job has been worked on since they answered
    expect(stampOf('2026-12-24T12:00:00.000Z', when)).toBe('2026-12-24T12:00:00.001Z')
    const there = (updated: string) => ({ rev: 4, updated, deleted: false })
    expect(onlyAnswered(base, there(at), [when])).toBe(true)
    expect(onlyAnswered(base, there(stampOf(at, '')), [when, ''])).toBe(true)
    expect(onlyAnswered(base, there('2026-12-24T11:30:00.000Z'), [when])).toBe(false)
    expect(onlyAnswered(base, { ...there(at), deleted: true }, [when])).toBe(false)
    expect(onlyAnswered(base, there(at), [])).toBe(false)
  })
})

describe('what goes to the account', () => {
  it('has none of the characters that it cannot keep, and is otherwise as it was', () => {
    const fine = { a: 'Fine 😀', b: [1, null, { c: true }], d: 'a \\u0000 that was typed' }
    expect(clean(fine)).toEqual(fine)
    expect(clean({ a: 'x\0y', b: ['\ud83d', { 'k\0': '😀\udc00' }] })).toEqual({ a: 'xy', b: ['\ufffd', { k: '😀\ufffd' }] })
    expect(clean({ a: 1 })).toEqual({ a: 1 })
  })

  it('tells no signal from being turned down', () => {
    for (const m of ['TypeError: Failed to fetch', 'TypeError: Load failed', 'NetworkError when attempting to fetch resource.', 'fetch failed']) expect(noSignal({ message: m })).toBe(true)
    for (const m of ['new row violates row-level security policy', 'The object exceeded the maximum allowed size', 'canceling statement due to statement timeout']) expect(noSignal(new Error(m))).toBe(false)
  })
})
