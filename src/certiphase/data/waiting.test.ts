import { describe, expect, it } from 'vitest'
import type { Doing } from './store'
import { naming, toGo } from './waiting'

const at = (ms: number) => new Date(Date.parse('2026-12-29T09:00:00Z') + ms).toISOString()
const up = (path: string, ms: number): Doing => ({ id: path, do: 'up', path, at: at(ms) })
const file = (key: string, type: string, ms: number): Doing => ({ id: key, do: 'add', t: 'files', key, row: { type }, at: at(ms) })
const set = (t: 'jobs' | 'times' | 'alerts', key: string, ms: number): Doing => ({ id: `${t}${key}${ms}`, do: 'set', t, key, row: {}, at: at(ms) })

describe('what has not been uploaded yet', () => {
  it('counts a photo once, though it goes in three parts', () => {
    const w = toGo([up('a.jpg', 0), up('a-small.jpg', 5), file('a', 'image/jpeg', 9), up('b.jpg', 400), up('b-small.jpg', 420), file('b', 'image/jpeg', 425), up('c.pdf', 900), file('c', 'application/pdf', 910)])
    expect(w).toEqual({ photos: 2, papers: 1, changes: 0, n: 3, since: at(9) })
  })
  it('counts what one press did once, and two presses twice', () => {
    // completed: the time is ended, a note is added and the job is marked. A minute later the next one is started
    const w = toGo([set('times', 't', 0), { id: 'n', do: 'add', t: 'notes', key: 'n', row: {}, at: at(1) }, set('jobs', 'j', 3), set('times', 'u', 60_000)])
    expect([w.changes, w.n, w.since]).toEqual([2, 2, at(0)])
  })
  it('leaves out what the app marks as read by itself', () => {
    expect(toGo([set('alerts', 'a', 0), set('alerts', 'b', 5000)])).toEqual({ photos: 0, papers: 0, changes: 0, n: 0 })
  })
  it('goes down as they go, one at a time', () => {
    const all = [up('a.jpg', 0), up('a-small.jpg', 5), file('a', 'image/jpeg', 9), up('b.jpg', 400), up('b-small.jpg', 420), file('b', 'image/jpeg', 425), set('jobs', 'j', 9000)]
    const after = (n: number) => toGo(all.map((o, i) => (i < n ? { ...o, sent: true as const } : o)))
    // the photo is not there for anybody else until the line about it is
    expect([0, 2, 3, 6, 7].map((n) => after(n).n)).toEqual([3, 3, 2, 1, 0])
    expect(after(3).since).toBe(at(425))
  })
  it('takes a list from before the times were kept', () => {
    expect(toGo([{ id: 'x', do: 'del', t: 'notes', key: 'x' }, { id: 'y', do: 'del', t: 'notes', key: 'y' }]).n).toBe(2)
  })
  it('says it in words', () => {
    expect(naming({ photos: 2, papers: 1, changes: 3 })).toBe('2 photos, 1 document and 3 changes')
    expect(naming({ photos: 0, papers: 0, changes: 1 })).toBe('1 change')
    expect(naming({ photos: 1, papers: 0, changes: 1 })).toBe('1 photo and 1 change')
  })
})
