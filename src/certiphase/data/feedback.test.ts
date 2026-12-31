import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import { Away, type Backend } from './backend'
import { sendFeedback, useWaiting } from './feedback'
import { start, stop, theKept, wake } from './store'

const IDEA = { kind: 'idea' as const, words: 'The calendar could show the weather.', place: 'Certiphase: Calendar', device: '', trouble: '' }
const at = { away: false, slow: 0, got: [] as string[] }
const backend = {
  pull: async () => {
    if (at.away) throw new Away()
    return { at: '2027-02-08T09:00:00Z', rows: {}, counts: {} }
  },
  tidy: async () => {},
  feedback: {
    send: async (x: { words: string }, pictures: Blob[]) => {
      if (at.away) throw new Away()
      if (at.slow) await new Promise((r) => setTimeout(r, at.slow))
      at.got.push(`${x.words} ${pictures.length}`)
    },
  },
} as unknown as Backend

describe('what is said about the app', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    Object.assign(at, { away: false, slow: 0, got: [] })
    await start({ me: { id: 'sam', name: 'Sam', email: 'sam@carter.example', boss: false }, backend } as unknown as Host)
  })
  afterEach(async () => {
    await stop()
    vi.useRealTimers()
  })
  it('is kept with no signal, and goes by itself when there is one', async () => {
    at.away = true
    expect([await sendFeedback(IDEA, []), useWaiting.getState().list.map((x) => x.words)]).toEqual([false, [IDEA.words]])
    await vi.advanceTimersByTimeAsync(5000)
    at.away = false
    wake()
    await vi.advanceTimersByTimeAsync(1000)
    expect([at.got, useWaiting.getState().list]).toEqual([[`${IDEA.words} 0`], []])
  })
  it('has time for its photos to go, on a slow connection', async () => {
    // four of them at 20 KB a second
    at.slow = 200_000
    const photos = Array.from({ length: 4 }, () => new Blob([new Uint8Array(1_000_000)], { type: 'image/jpeg' }))
    const gone = sendFeedback(IDEA, photos)
    await vi.advanceTimersByTimeAsync(210_000)
    expect([await gone, at.got]).toEqual([true, [`${IDEA.words} 4`]])
  })
  it('goes at once from a device with no room for it, and says so where there is no signal either', async () => {
    const kept = theKept()
    kept.set = () => Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'))
    expect([await sendFeedback(IDEA, []), at.got]).toEqual([true, [`${IDEA.words} 0`]])
    at.away = true
    await expect(sendFeedback(IDEA, [])).rejects.toThrow('There is no connection just now')
  })
})
