// Where somebody is just now, and what they have been given that is due.

import { describe, expect, it } from 'vitest'
import { type All, type Kit, type Leave, nothing, type Staff, type Time, type Visit } from './types'
import { at } from './when'
import { dayFor, dueAgain, dueOf, nobodyAt, whereIs } from './whereabouts'

const rows = (x: { id: string }[]) => Object.fromEntries(x.map((r) => [r.id, r])) as never
const visit = (id: string, starts: string, ends: string, job_id: string | null = 'j') => ({ id, job_id, staff: ['sam'], starts, ends, all_day: false, kind: 'job' }) as unknown as Visit
const world = (x: { visits?: Visit[]; times?: Partial<Time>[]; leave?: Partial<Leave>[] }): All => ({
  ...nothing(),
  jobs: rows([{ id: 'j', number: 'CP-27-0004', title: 'Shutdown', status: 'going' } as never, { id: 'done', number: 'CP-27-0001', title: 'Sockets', status: 'finished' } as never]),
  visits: rows(x.visits ?? []),
  times: rows((x.times ?? []).map((t, i) => ({ id: String(i), staff_id: 'sam', kind: 'job', job_id: 'j', ...t }) as never)),
  leave: rows((x.leave ?? []).map((l, i) => ({ id: String(i), staff_id: 'sam', kind: 'holiday', state: 'agreed', from_half: false, to_half: false, ...l }) as never)),
})
const words = (all: All, day: string, time: string) => { const w = whereIs(all, 'sam', at(day, time)); return `${w.words}${w.under ? `, ${w.under}` : ''}${w.off ? ' (off)' : ''}` }

describe('visits that nobody will be at', () => {
  const [a, z] = [at('2027-01-06', '08:00'), at('2027-01-06', '12:00')]
  const staff = rows([{ id: 'sam', active: false }, { id: 'priya', active: true }] as Staff[])
  const who = (some: Visit[]) => nobodyAt({ ...world({ visits: some }), staff }, at('2027-01-05', '09:00')).map((v) => v.id)
  it('are the ones that everybody who was to go to has left', () => {
    const later = visit('later', at('2027-01-08', '08:00'), at('2027-01-08', '12:00'))
    expect(who([later, visit('sam', a, z), { ...visit('both', a, z), staff: ['sam', 'priya'] }, { ...visit('priya', a, z), staff: ['priya'] }])).toEqual(['sam', 'later'])
    // somebody whose row has gone altogether is not there either
    expect(who([{ ...visit('gone', a, z), staff: ['x'] }])).toEqual(['gone'])
  })
  it('are not ones that are over, for a job that is done, or their own', () => {
    expect(who([visit('over', at('2027-01-04', '08:00'), at('2027-01-04', '12:00')), visit('done', a, z, 'done'), { ...visit('own', a, z, null), kind: 'own' }, { ...visit('course', a, z, null), kind: 'training' }])).toEqual([])
    expect(who([{ ...visit('quote', a, z, null), kind: 'quote' }])).toEqual(['quote'])
  })
})

describe('where somebody is', () => {
  it('does not expect them on a job that has been cancelled', () => {
    const all = world({ visits: [visit('off', at('2027-01-05', '08:00'), at('2027-01-05', '12:00'), 'off'), visit('later', at('2027-01-05', '13:00'), at('2027-01-05', '16:30'))] })
    all.jobs.off = { id: 'off', number: 'CP-27-0002', title: 'Cooker circuit', status: 'cancelled' } as never
    expect(words(all, '2027-01-05', '09:00')).toBe('Starts 13:00, Shutdown')
  })
  it('still knows at one in the morning that they are due on the job that began last night', () => {
    const all = world({ visits: [visit('night', at('2027-01-04', '22:00'), at('2027-01-05', '02:00'))] })
    expect(words(all, '2027-01-04', '09:00')).toBe('Starts 22:00, Shutdown')
    expect(words(all, '2027-01-05', '01:00')).toBe('Not clocked in, Shutdown')
    expect(words(all, '2027-01-05', '03:00')).toBe('Not scheduled today')
    expect([dayFor(all, 'sam', '2027-01-04').length, dayFor(all, 'sam', '2027-01-05').length, dayFor(all, 'sam', '2027-01-06').length]).toEqual([1, 1, 0])
  })
  it('says when they finished, on the day that they did', () => {
    const all = world({ times: [{ starts: at('2027-01-04', '22:00'), ends: at('2027-01-05', '02:00') }] })
    expect(words(all, '2027-01-05', '09:00')).toBe('Finished 02:00')
  })
  it('does not send them to a job that is finished with', () => {
    expect(words(world({ visits: [visit('v', at('2027-01-04', '08:00'), at('2027-01-04', '16:00'), 'done')] }), '2027-01-04', '09:00')).toBe('Not scheduled today')
  })
  it('knows that somebody off for half of the day is at work for the rest', () => {
    const half = [{ from_on: '2027-01-04', to_on: '2027-01-04', from_half: true }]
    expect(words(world({ leave: half }), '2027-01-04', '09:00')).toBe('Holiday, Half day (off)')
    expect(words(world({ leave: half, visits: [visit('v', at('2027-01-04', '08:00'), at('2027-01-04', '12:00'))] }), '2027-01-04', '09:00')).toBe('Not clocked in, Shutdown')
    expect(words(world({ leave: [{ from_on: '2027-01-04', to_on: '2027-01-08' }], visits: [visit('v', at('2027-01-04', '08:00'), at('2027-01-04', '12:00'))] }), '2027-01-04', '09:00')).toBe('Holiday, Until 8 Jan (off)')
  })
})

describe('what somebody has been given that is due', () => {
  const kit = (id: string, x: Partial<Kit> = {}): Kit => ({ id, created_at: '', updated_at: '', kind: 'tester', name: id, ident: '', staff_id: 'sam', dates: [{ name: 'Calibration', on: '2027-01-20' }], note: '', fault: '', fault_by: null, fault_at: null, retired: false, ...x })
  it('is a month ahead, and still there when the day has gone', () => {
    const all = [kit('soon'), kit('late', { dates: [{ name: 'Calibration', on: '2026-12-20' }] }), kit('van', { kind: 'van', dates: [{ name: 'MOT', on: '2027-02-03' }, { name: 'Service', on: '2027-02-04' }, { name: 'Road tax', on: '' }] })]
    expect(dueOf(all, 'sam', '2027-01-04').map((d) => `${d.kit.id} ${d.name}`)).toEqual(['late Calibration', 'soon Calibration', 'van MOT'])
  })
  it('is nobody else’s business, and not what has been put away', () => {
    expect(dueOf([kit('jo’s', { staff_id: 'jo' }), kit('nobody’s', { staff_id: null }), kit('old', { retired: true })], 'sam', '2027-01-04')).toEqual([])
  })
  it('is due again in a year: from the day it was done, and from the day it was due where that is how it runs', () => {
    expect(dueAgain('tester', 'Calibration', '2027-01-20', '2027-01-04')).toBe('2028-01-04')
    expect(dueAgain('tool', 'PAT test', '2024-02-29', '2028-02-29')).toBe('2029-02-28')
    expect(dueAgain('van', 'Service', '2027-01-20', '2027-01-04')).toBe('2028-01-04')
    expect(dueAgain('van', 'Insurance', '2027-02-20', '2027-01-04')).toBe('2028-02-20')
    expect(dueAgain('van', 'Road tax', '2026-12-31', '2027-01-04')).toBe('2028-01-04')
  })
  it('keeps the day of an MOT that is done in the last month of the old one, and no other', () => {
    const mot = (on: string, done: string) => dueAgain('van', 'MOT', on, done)
    // one that runs out on 15 May can be done from 16 April on
    expect([mot('2027-05-15', '2027-04-16'), mot('2027-05-15', '2027-05-15')]).toEqual(['2028-05-15', '2028-05-15'])
    // done the day before that it would leave the van without one for a month, if the old day were kept
    expect(mot('2027-05-15', '2027-04-15')).toBe('2028-04-14')
    // and it had run out
    expect(mot('2026-12-20', '2027-01-04')).toBe('2028-01-03')
    expect(mot('2028-02-29', '2028-02-10')).toBe('2029-02-28')
  })
})
