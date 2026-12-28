import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import type { Backend, Pulled } from './backend'
import { getReady, start, stop, useCp } from './store'

/** Somebody signed in, and how often the account was asked for what there is. `slow`: an answer that is waited for. */
function somebody(id: string, boss = true) {
  const at = { asked: 0, answer: undefined as (() => void) | undefined, slow: false }
  const pulled: Pulled = { at: '2026-12-28T00:00:00Z', rows: { clients: [{ id: 'c1', name: 'Mrs Patel', updated_at: '' }] }, counts: { clients: 1 } } as unknown as Pulled
  const backend = {
    pull: () => {
      at.asked++
      return at.slow ? new Promise<Pulled>((done) => (at.answer = () => done(pulled))) : Promise.resolve(pulled)
    },
    tidy: async () => {},
  } as unknown as Backend
  return { at, host: { me: { id, name: id, email: `${id}@example.com`, boss }, backend } as unknown as Host }
}
/** Everything that the page would have shown on the way. */
function watching() {
  const seen: string[] = []
  const off = useCp.subscribe((s, was) => s.phase !== was.phase && seen.push(s.phase))
  return { seen, off }
}

describe('going over to Certiphase', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(async () => {
    await stop()
    vi.useRealTimers()
  })
  it('has everything there at once when it is come back to, and fetches what has changed behind it', async () => {
    const jo = somebody('jo')
    await start(jo.host)
    expect([useCp.getState().phase, jo.at.asked]).toEqual(['ready', 1])
    const w = watching()
    await start(jo.host)
    expect([useCp.getState().phase, Object.keys(useCp.getState().all.clients), jo.at.asked]).toEqual(['ready', ['c1'], 1])
    await vi.advanceTimersByTimeAsync(300)
    expect([jo.at.asked, w.seen]).toEqual([2, []])
    w.off()
  })
  it('never shows one person what was another’s', async () => {
    await start(somebody('jo').host)
    const sam = somebody('sam')
    sam.at.slow = true
    const going = start(sam.host)
    expect([useCp.getState().phase, useCp.getState().all.clients]).toEqual(['loading', {}])
    await vi.advanceTimersByTimeAsync(0)
    sam.at.answer!()
    await going
    expect([useCp.getState().phase, useCp.getState().me.id]).toEqual(['ready', 'sam'])
  })
  it('is got ready for the creator before it is opened, and opened meanwhile is not begun again', async () => {
    const boss = somebody('boss')
    boss.at.slow = true
    const early = getReady(boss.host)
    await vi.advanceTimersByTimeAsync(0)
    await start(boss.host)
    expect(boss.at.asked).toBe(1)
    boss.at.answer!()
    await early
    expect(useCp.getState().phase).toBe('ready')
  })
  it('asks the account for nothing for somebody who has never opened it', async () => {
    const ali = somebody('ali', false)
    await getReady(ali.host)
    expect([ali.at.asked, useCp.getState().phase]).toEqual([0, 'loading'])
    await start(ali.host)
    expect([ali.at.asked, useCp.getState().phase]).toEqual([1, 'ready'])
  })
  it('does not wait for ever for an answer that is not coming', async () => {
    const jo = somebody('jo')
    await start(jo.host)
    jo.at.slow = true
    await vi.advanceTimersByTimeAsync(20_000)
    expect(jo.at.asked).toBe(2)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(jo.at.asked).toBeGreaterThan(2)
    expect(useCp.getState().phase).toBe('ready')
  })
})
