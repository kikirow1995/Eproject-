import { afterEach, describe, expect, it, vi } from 'vitest'
import { canGo, keepWhatCame } from './newer'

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

describe('the first visit', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('keeps what was fetched before anything could be kept, and asks for nothing else again', async () => {
    const asked: string[] = []
    vi.stubGlobal('location', { origin: 'https://app.test' })
    vi.stubGlobal('performance', { getEntriesByType: () => ['https://app.test/assets/App-AAAAAAAA.js', 'https://app.test/assets/lesson-words-AAAAAAAA.js', 'https://app.test/favicon.svg', 'https://other.test/assets/x.js'].map((name) => ({ name })) })
    vi.stubGlobal('caches', { match: async (name: string) => (name.includes('App-') ? new Response('the app') : undefined) })
    vi.stubGlobal('fetch', async (name: string) => (asked.push(name), new Response('')))
    await keepWhatCame()
    expect(asked).toEqual(['https://app.test/assets/lesson-words-AAAAAAAA.js'])
  })
})
