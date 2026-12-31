import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import type { Backend, Pulled } from '../data/backend'
import { start, stop, useCp } from '../data/store'
import { dropLater } from './dropped'
import { useNav } from './nav'

const alert = (id: string) => ({ id, to_id: 'sam', kind: 'leave', title: 'Leave request approved', text: '', page: 'leave', ref: null, at: '2027-01-04T09:00:00Z', read_at: null, created_at: '', updated_at: '' })
/** An account that has two for each of them, less what it has been told to delete. */
const gone = new Set<string>()
const pull = async () => {
  const alerts = [alert('one'), alert('two')].filter((a) => !gone.has(a.id))
  return { at: '2027-01-04T09:00:00Z', rows: { alerts }, counts: { alerts: alerts.length } } as unknown as Pulled
}
const as = (id: string) => start({ me: { id, name: id, email: `${id}@example.com`, boss: false }, backend: { pull, tidy: async () => {}, send: async (op: { key: string }) => void gone.add(op.key) } as unknown as Backend } as unknown as Host)
const kept = () => Object.keys(useCp.getState().all.alerts)
const undo = () => useNav.getState().toasts.at(-1)!.press!.act()

describe('clearing what somebody has been told, which nobody can put back once it is gone', () => {
  const heard = new Set<() => void>()
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    vi.stubGlobal('addEventListener', (what: string, f: () => void) => what === 'pagehide' && heard.add(f))
    vi.stubGlobal('removeEventListener', (_: string, f: () => void) => heard.delete(f))
    await as('sam')
  })
  afterEach(async () => {
    await stop()
    heard.clear()
    gone.clear()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  it('is done when there is no longer a way back from it, and not before', async () => {
    dropLater('alerts', ['one', 'two'], 'Notifications cleared')
    await vi.advanceTimersByTimeAsync(7000)
    expect(kept()).toEqual(['one', 'two'])
    await vi.advanceTimersByTimeAsync(1500)
    expect([kept(), heard.size]).toEqual([[], 0])
  })
  it('is not done at all once it has been undone', async () => {
    dropLater('alerts', ['one', 'two'], 'Notifications cleared')
    undo()
    await vi.advanceTimersByTimeAsync(20000)
    expect([kept(), heard.size]).toEqual([['one', 'two'], 0])
  })
  it('is done at once when the app is closed', () => {
    dropLater('alerts', ['one'], 'Notifications cleared')
    heard.forEach((f) => f())
    expect(kept()).toEqual(['two'])
  })
  it('is left alone when somebody else has signed in on the same phone', async () => {
    dropLater('alerts', ['one', 'two'], 'Notifications cleared')
    await as('jo')
    await vi.advanceTimersByTimeAsync(20000)
    expect(kept()).toEqual(['one', 'two'])
  })
})
