// What has to arrive before the first page can be shown, and clocking in to something else when somebody forgot to clock out the day before.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import { at } from '../model/when'
import type { Backend, Pulled } from '../data/backend'
import { start, stop } from '../data/store'
import { useNav } from '../ui/nav'
import { leftOver } from './later'

/** Sam has been clocked in since then, or is not. */
const onSince = async (starts?: string) => {
  const times = starts ? [{ id: 't', created_at: starts, updated_at: starts, staff_id: 'sam', job_id: 'j', kind: 'job', starts, ends: null, break_mins: 0, outcome: null, note: '', state: 'open', query: '' }] : []
  const pulled = { at: '2026-12-01T00:00:00Z', rows: { times }, counts: {} } as unknown as Pulled
  await start({ me: { id: 'sam', name: 'Sam Carter', email: 'sam@example.com', boss: false }, backend: { pull: async () => pulled, tidy: async () => {}, send: async () => {} } as unknown as Backend } as unknown as Host)
  await vi.advanceTimersByTimeAsync(50)
}
const asked = () => [leftOver(), useNav.getState().sheets.length]

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(at('2026-12-29', '07:45'))
  // in a page of somebody else's, where the arrow is not ours to answer
  vi.stubGlobal('window', { top: 1, self: 2 })
})
afterEach(async () => {
  useNav.setState({ sheets: [], toasts: [] })
  await stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('what has to arrive before the first page', () => {
  // every file of the section, and what it brings in without a wait
  const files = import.meta.glob('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const here = 'file:///pages/'
  const names = new Map(Object.keys(files).map((f) => [new URL(f, here).href, f]))
  const brings = (f: string) =>
    [...files[f].matchAll(/^(?:import|export)\s(?!type\b)[^'"]*?from\s+'(\.[^']+)'|^import\s+'(\.[^']+)'/gm)].flatMap(([, a, b]) => {
      const to = new URL(a ?? b, new URL(f, here)).href
      return ['', '.ts', '.tsx', '/index.ts'].flatMap((end) => names.get(to + end) ?? [])
    })
  it('is only what is on it: whatever else there is comes by way of later.ts', () => {
    const first = new Set(['../index.tsx'])
    for (const f of first) for (const to of brings(f)) first.add(to)
    expect(first.size).toBeGreaterThan(40)
    expect([...first].filter((f) => f.startsWith('./')).sort()).toEqual(['./Alerts.tsx', './BossHome.tsx', './Feedback.tsx', './HowPaid.tsx', './Measures.tsx', './More.tsx', './QuickAdd.tsx', './Tasks.tsx', './Today.tsx', './index.ts', './later.ts'])
  })
})

describe('clocking in to something else', () => {
  it('asks when they finished the day before first, so that the night is not on their timesheet', async () => {
    await onSince(at('2026-12-28', '08:00'))
    expect(asked()).toEqual([true, 1])
  })
  it('asks as well where it has been longer than anybody works', async () => {
    vi.setSystemTime(at('2026-12-29', '19:30'))
    await onSince(at('2026-12-29', '06:15'))
    expect(asked()).toEqual([true, 1])
  })
  it('asks nothing of somebody who is going from one job to the next, or who is not clocked in', async () => {
    vi.setSystemTime(at('2026-12-29', '13:00'))
    await onSince(at('2026-12-29', '08:00'))
    expect(asked()).toEqual([false, 0])
    await onSince()
    expect(asked()).toEqual([false, 0])
  })
  it('asks nothing of somebody on a call-out that has gone on past midnight', async () => {
    vi.setSystemTime(at('2026-12-30', '00:15'))
    await onSince(at('2026-12-29', '22:30'))
    expect(asked()).toEqual([false, 0])
    // but the next morning it was forgotten
    vi.setSystemTime(at('2026-12-30', '07:30'))
    expect(asked()).toEqual([true, 1])
  })
})
