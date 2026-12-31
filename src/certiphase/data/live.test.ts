import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Away, Refused } from './backend'
import { live, whatWrong } from './live'

describe('a change on its way to the account', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('is stopped if it is never answered, so that it cannot arrive after what was done later', async () => {
    const asked: { method?: string; signal?: AbortSignal | null }[] = []
    const never = ((_: unknown, x?: RequestInit) =>
      new Promise((_, reject) => {
        asked.push({ method: x?.method, signal: x?.signal })
        x?.signal?.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
      })) as typeof fetch
    const db = createClient('https://made-up.example', 'key', { global: { fetch: never }, auth: { persistSession: false, autoRefreshToken: false } })
    const to = live(db, () => Promise.reject(new Error('Not asked for')))
    for (const [op, method] of [
      [{ do: 'add', t: 'notes', row: { text: 'Isolated' } }, 'POST'],
      [{ do: 'set', t: 'notes', row: { text: 'Isolated at the board' } }, 'PATCH'],
      [{ do: 'del', t: 'notes' }, 'DELETE'],
      // what is wrong with a van goes by another way
      [{ do: 'set', t: 'kit', row: { fault: 'The side door sticks' } }, 'POST'],
    ] as const) {
      const wrong = to.send({ id: 'o', key: 'n', ...op } as Parameters<typeof to.send>[0]).catch((e: unknown) => e)
      await vi.advanceTimersByTimeAsync(44_000)
      expect([asked.at(-1)?.method, asked.at(-1)?.signal?.aborted]).toEqual([method, false])
      await vi.advanceTimersByTimeAsync(2000)
      // it is tried again, and not taken back off the screen
      expect(await wrong).toBeInstanceOf(Away)
      expect(asked.at(-1)?.signal?.aborted).toBe(true)
    }
    expect(asked).toHaveLength(4)
  })

  it('is only taken back when the account would not have it', () => {
    expect(whatWrong({ message: 'AbortError: This operation was aborted', code: '' }, 0)).toBeInstanceOf(Away)
    // the page that a café puts in front of everything until somebody has agreed to it
    expect(whatWrong({ message: '<!doctype html><title>Welcome</title>' }, 200)).toBeInstanceOf(Away)
    expect(whatWrong({ message: 'upstream connect error' }, 503)).toBeInstanceOf(Away)
    expect(whatWrong({ message: 'JWT expired', code: 'PGRST303' }, 401)).toBeInstanceOf(Away)
    expect(whatWrong({ message: 'This job has been archived.', code: 'P0001' }, 400)).toEqual(new Refused('This job has been archived.'))
    expect(whatWrong({ message: 'invalid input syntax for type date', code: '22007' }, 400)).toBeInstanceOf(Refused)
  })
})

describe('what is said when nothing gets through', () => {
  afterEach(() => void vi.unstubAllGlobals())
  const NONE = new Away('There is no connection just now. Try again when you have signal.')
  // as a phone, a computer and an iPhone put it
  for (const words of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed']) {
    it(`is the same everywhere, and not “${words}”`, async () => {
      vi.stubGlobal('navigator', { onLine: false })
      const cut = () => Promise.reject(new TypeError(words))
      const to = live(createClient('https://made-up.example', 'key', { global: { fetch: cut as typeof fetch }, auth: { persistSession: false, autoRefreshToken: false } }), cut)
      const x = { id: 'f' } as Parameters<typeof to.feedback.remove>[0]
      for (const ask of [() => to.pull(), () => to.accounts(), () => to.measures('2026-01-01', '2026-01-31'), () => to.getFile('jobs/j/a.jpg'), () => to.putFile('jobs/j/a.jpg', new Blob(['a'])), () => to.invite({ email: 'sam@carter.example', name: 'Sam', link: true, eproject: false }), () => to.link('sam'), () => to.give('sam', { certiphase: false }), () => to.feedback.list(), () => to.feedback.say('f', 'Thank you'), () => to.feedback.picture('f', 1), () => to.feedback.remove(x)])
        expect(await ask().catch((e: unknown) => e)).toEqual(NONE)
    })
  }
  it('is not that there is no signal, when the account answered but could not do it', () => {
    expect(whatWrong({ message: 'upstream connect error' }, 503).message).toBe('That could not be done just now. Try again in a minute.')
    expect(whatWrong({ message: 'JWT expired', code: 'PGRST303' }, 401).message).toBe('That could not be done just now. Try again in a minute.')
    expect(whatWrong({ message: 'TypeError: Failed to fetch', code: '' }, 0).message).toBe(NONE.message)
  })
})
