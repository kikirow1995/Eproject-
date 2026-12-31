// What two of the pages say to whoever has them open: the creator with hours of their own, and an employee whose job was completed early.

import { createElement, type FunctionComponent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'

// where there is no screen the stores give what they had to begin with. Here they give what is in them
vi.mock('zustand', async (real) => {
  const z = await real<typeof import('zustand')>()
  const made = (init: StateCreator<unknown>) => {
    const store = z.createStore(init)
    return Object.assign((pick: (s: unknown) => unknown = (s) => s) => pick(store.getState()), store)
  }
  return { ...z, create: (init?: StateCreator<unknown>) => (init ? made(init) : made) }
})

import { clockOff, clockOn } from '../data/acts'
import type { Backend, Pulled } from '../data/backend'
import { add, set, start, stop } from '../data/store'
import type { Host } from '../host'
import { at } from '../model/when'
import { useNav } from '../ui/nav'
import { TimesPage } from './Times'
import { Today } from './Today'

const staff = (id: string, name: string, boss = false) => ({ id, created_at: '', updated_at: '', name, boss, active: true, title: '', phone: '', colour: 0, photo: null })
const job = (id: string, title: string, x: object = {}) => ({ id, number: `CP-27-000${id}`, title, status: 'booked', staff: ['sam'], returns: 0, finished_at: null, finished_by: null, created_at: '', updated_at: '', ...x })
const visit = (id: string, job_id: string, day: string, from = '08:00', to = '16:30') => ({ id, created_at: '', updated_at: '', kind: 'job', job_id, title: '', starts: at(day, from), ends: at(day, to), all_day: false, staff: ['sam'], notes: '', by_id: null })
const rows = {
  staff: [staff('boss', 'Alex Morgan', true), staff('sam', 'Sam Carter')],
  jobs: [job('1', 'Charge point'), job('2', 'New consumer unit'), job('3', 'Two more sockets')],
  visits: [visit('early', '1', '2027-01-06', '08:00', '12:00'), visit('same', '3', '2027-01-06', '13:00', '16:30'), visit('later', '2', '2027-01-08')],
}
const signedIn = (id: string, boss: boolean) => start({ me: { id, name: '', email: '', boss }, backend: { pull: async () => ({ at: '2026-12-28T00:00:00Z', rows, counts: {} }) as unknown as Pulled, tidy: async () => {}, send: async () => {} } as unknown as Backend } as unknown as Host)
/** The words on a page, in the order that they are read. */
const words = (page: FunctionComponent) => renderToStaticMarkup(createElement(page)).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(at('2027-01-04', '09:00')) }))
afterEach(() => {
  stop()
  useNav.setState({ at: { page: 'home' } })
  vi.useRealTimers()
})

describe('a week with hours that nobody has sent in', () => {
  it('can be approved by the creator where they are their own, as there is nobody to send them in to', async () => {
    await signedIn('boss', true)
    clockOn('1')
    vi.setSystemTime(Date.parse(at('2027-01-04', '11:00')))
    clockOff()
    useNav.setState({ at: { page: 'times', id: 'boss' } })
    expect(words(TimesPage)).toContain('|Approve 2 h|')
  })
  it('waits for an employee to do so where they are theirs', async () => {
    await signedIn('boss', true)
    add('times', { staff_id: 'sam', kind: 'yard', starts: at('2027-01-04', '07:00'), ends: at('2027-01-04', '09:00') })
    useNav.setState({ at: { page: 'times', id: 'sam' } })
    expect(words(TimesPage)).toContain('|Sam Carter|2 h|Not submitted|')
    expect(words(TimesPage)).not.toContain('Approve')
  })
})

describe('where an employee is to be next', () => {
  /** What their Dashboard has under the schedule for today, once these jobs have been completed early. */
  const next = async (...done: string[]) => {
    await signedIn('sam', false)
    for (const id of done) set('jobs', id, { status: 'finished', finished_at: at('2027-01-04', '08:30') })
    return /Your next visit[\s\S]*?(?=\|Hours this week)/.exec(words(Today))?.[0]
  }
  it('is the first day with a visit for them, with all that there is on it', async () => {
    expect(await next()).toBe('Your next visit is Wednesday.|Next: Wednesday|Wednesday 6 January|08:00|12:00|Charge point|CP-27-0001|13:00|16:30|Two more sockets|CP-27-0003')
  })
  it('is no visit to a job that was completed before it, though that is still in the calendar', async () => {
    expect(await next('1')).toBe('Your next visit is Wednesday.|Next: Wednesday|Wednesday 6 January|13:00|16:30|Two more sockets|CP-27-0003')
    expect(await next('1', '3')).toBe('Your next visit is Friday.|Next: Friday|Friday 8 January|08:00|16:30|New consumer unit|CP-27-0002')
    expect(await next('1', '2', '3')).toBeUndefined()
  })
})
