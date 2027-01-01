import { describe, expect, it } from 'vitest'
import { NeedsSignal } from '../platform/pdf'
import { NOT_DOWNLOADED } from '../ui/lazy'
import { type Base, clean, decide, type Here, landed, noSignal, onlyAnswered, stampOf, standsAt, type There } from './decide'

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

describe('what is only heard from elsewhere, which each device puts on for itself', () => {
  /** As it is once something was heard: changed since, with nobody having done anything to it since `a`. */
  const told = (at: string, work = 'a') => ({ updated: at, work })
  it('goes to the account, and comes from it, as anything else does', () => {
    expect(decide(told('b'), base(), there())).toBe('push')
    expect(decide(here(), base(), { ...there(2), ...told('b') })).toBe('pull')
  })
  it('is the same where both have heard the same', () => expect(decide(told('b'), base(), { ...there(2), ...told('b') })).toBe('note'))
  it('never makes two of one: what somebody has done stands, on whichever side it is', () => {
    // heard here, worked on there
    expect(decide(told('b'), base(), there(2, 'c'))).toBe('pull')
    // worked on here, heard there
    expect(decide(here('c'), base(), { ...there(2), ...told('b') })).toBe('push')
    // heard on both, and not as much on one as on the other
    expect(decide(told('b'), base(), { ...there(2), ...told('bb') })).toBe('pull')
    // at the very same moment
    expect(decide(told('b'), base(), there(2, 'b'))).toBe('pull')
    expect(decide(here('b'), base(), { ...there(2), ...told('b') })).toBe('push')
  })
  it('hides no work: where there is some on both sides, both are kept', () => {
    expect(decide(told('d', 'c'), base(), there(2, 'b'))).toBe('both')
    expect(decide(here('b'), base(), { ...there(2), ...told('d', 'c') })).toBe('both')
    expect(decide(told('d', 'c'), base(), { ...there(2), ...told('f', 'e') })).toBe('both')
    // nothing is known of how they stood before
    expect(decide(told('b'), undefined, there())).toBe('both')
  })
  it('is no reason to bring one back that has been deleted, or to keep one', () => {
    expect(decide(undefined, base(), { ...there(2), ...told('b') })).toBe('delete')
    expect(decide(told('b'), base(), there(2, 'a', true))).toBe('drop')
    expect(decide(told('d', 'c'), base(), there(2, 'a', true))).toBe('push')
  })
  it('is kept with how the two stand, for the next time', () => {
    const now = standsAt(2, told('b'))
    expect(now).toEqual({ rev: 2, updated: 'b', work: 'a' })
    expect(standsAt(2, { updated: 'b', work: 'b' })).toEqual({ rev: 2, updated: 'b' })
    // once more here, and something done there; and the other way about
    expect(decide(told('c'), now, there(3, 'z'))).toBe('pull')
    expect(decide(here('z'), now, { ...there(3), ...told('c') })).toBe('push')
    expect(decide(here('z'), now, there(3, 'y'))).toBe('both')
    expect(landed({ ...base(), sent: ['b'] }, { ...there(2), ...told('b') })).toEqual(now)
  })
})

describe('what was sent, with nothing heard back', () => {
  it('is what the two stand at once it is seen to be there', () => {
    const tried = { ...base(), sent: ['b', 'c'] }
    for (const at of ['b', 'c']) expect(landed(tried, there(2, at))).toEqual({ rev: 2, updated: at })
    // worked on again since: it is saved on top of what got there
    expect(decide(here('d'), landed(tried, there(2, 'c')), there(2, 'c'))).toBe('push')
    expect(decide(undefined, landed(tried, there(2, 'c')), there(2, 'c'))).toBe('delete')
  })
  it('changes nothing where it never got there, or somebody else’s work is there', () => {
    const tried = { ...base(), sent: ['b'] }
    for (const t of [undefined, there(), there(2, 'z')]) expect(landed(tried, t)).toBe(tried)
    expect(landed(undefined, there())).toBeUndefined()
    expect(landed(base(), there(2, 'b'))).toEqual(base())
    expect(decide(here('d'), landed(tried, there(2, 'z')), there(2, 'z'))).toBe('both')
  })
  it('is known with a customer’s answer on it as well', () => {
    const when = '2026-12-24T11:00:00.123456+00:00'
    const tried = { rev: 3, updated: '2026-12-24T10:00:00.000Z', sent: ['2026-12-24T12:00:00.000Z'] }
    expect(onlyAnswered(tried, there(5, stampOf(tried.sent[0], when)), [when])).toBe(true)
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
    for (const m of ['TypeError: Failed to fetch', 'TypeError: Load failed', 'NetworkError when attempting to fetch resource.', 'fetch failed', new NeedsSignal().message, NOT_DOWNLOADED]) expect(noSignal({ message: m })).toBe(true)
    for (const m of ['new row violates row-level security policy', 'The object exceeded the maximum allowed size', 'canceling statement due to statement timeout']) expect(noSignal(new Error(m))).toBe(false)
  })
})
