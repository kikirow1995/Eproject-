import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Away, NotOnTeam, Refused } from './backend'
import { live, whatWrong } from './live'

describe('a picture that is asked for', () => {
  it('comes from among the company’s own here, or from EProject’s where it is one of those', async () => {
    const asked: string[] = []
    const get = (async (x: RequestInfo | URL) => (asked.push(String(x instanceof Request ? x.url : x).replace('https://made-up.example/storage/v1/object/', '')), new Response('picture', { status: 200 }))) as typeof fetch
    const to = live(createClient('https://made-up.example', 'key', { global: { fetch: get }, auth: { persistSession: false, autoRefreshToken: false } }), () => Promise.reject(new Error('Not asked for')))
    expect([await (await to.getFile('jobs/j/a.jpg')).text(), await (await to.getFile('eproject:jobs/firm/p1')).text()]).toEqual(['picture', 'picture'])
    expect(asked).toEqual(['certiphase/jobs/j/a.jpg', 'files/jobs/firm/p1'])
  })
})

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

  it('is taken to have gone when it is there already, since only the answer was lost', async () => {
    // word for word what the account says, which gives no details of a table with rules on who may read it
    const says = (key: string) => {
      const answer = (async () => new Response(JSON.stringify({ code: '23505', details: null, hint: null, message: `duplicate key value violates unique constraint "${key}"` }), { status: 409, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
      return live(createClient('https://made-up.example', 'key', { global: { fetch: answer }, auth: { persistSession: false, autoRefreshToken: false } }), () => Promise.reject(new Error('Not asked for')))
    }
    const add = { id: 'o', do: 'add', t: 'times', key: 't', row: { staff_id: 'sam' } } as unknown as Parameters<ReturnType<typeof says>['send']>[0]
    await expect(says('cp_times_pkey').send(add)).resolves.toBeUndefined()
    // clocked in on another phone as well is another matter
    await expect(says('cp_times_one_running').send(add)).rejects.toBeInstanceOf(Refused)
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

describe('somebody who is not on the team any more', () => {
  /** An account that says this to everything. */
  const says = (message: string) => {
    const answer = (async () => new Response(JSON.stringify({ code: '42501', message, details: null, hint: null }), { status: 403, headers: { 'Content-Type': 'application/json' } })) as typeof fetch
    return live(createClient('https://made-up.example', 'key', { global: { fetch: answer }, auth: { persistSession: false, autoRefreshToken: false } }), () => Promise.reject(new Error('Not asked for')))
  }
  it('is told so by the account in its own words, and only then is everything taken off their device', async () => {
    expect(await says('You do not have access to Certiphase.').pull().catch((e: unknown) => e)).toBeInstanceOf(NotOnTeam)
    // something in the account that is shut to everybody, while it is being brought up to date for one
    for (const words of ['permission denied for table cp_rates', 'permission denied for function cp_pull']) {
      const wrong = await says(words).pull().catch((e: unknown) => e)
      expect(wrong).toBeInstanceOf(Error)
      expect(wrong).not.toBeInstanceOf(NotOnTeam)
    }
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
