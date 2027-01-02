// What a page is told where there is no signal, and how soon.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

const sent = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
beforeEach(() => {
  sent.mockClear()
  vi.stubGlobal('fetch', sent)
  // as long as it is for somebody using the app, and not as short as the other tests have it (askAgainSoon in vite.config.ts)
  vi.stubGlobal('askAgainInItsTime', true)
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Something is looked up, and how long it is until whoever asked is told that it did not come. */
async function looked(onLine: boolean): Promise<{ after: number; times: number; says?: string }> {
  vi.stubGlobal('navigator', { onLine })
  const { db } = await import('./api')
  const from = Date.now()
  let got: { after: number; times: number; says?: string } | undefined
  void db.from('people').select('*').then((r) => (got = { after: Date.now() - from, times: sent.mock.calls.length, says: r.error?.message }))
  for (let n = 0; n < 200 && !got; n++) await vi.advanceTimersByTimeAsync(100)
  return got!
}

describe('with no signal', () => {
  it('says so at once where the device knows that it has none', async () => {
    const { after, times, says } = await looked(false)
    expect(says).toMatch(/Failed to fetch/)
    expect(times).toBe(1)
    expect(after).toBeLessThan(500)
  })
  it('tries again for a while where there may only be a poor one', async () => {
    const { after, times, says } = await looked(true)
    expect(says).toMatch(/Failed to fetch/)
    expect(times).toBe(4)
    expect(after).toBeGreaterThan(5000)
  })
})
