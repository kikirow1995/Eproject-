import { describe, expect, it } from 'vitest'
import { asked, byItem, byJob, comesTo, nextWork, orderWords, shortFor } from './buying'
import { type All, type Choices, type Job, type Material, nothing, type Visit } from './types'

let n = 0
const at = () => `2027-01-01T09:00:${String(++n % 60).padStart(2, '0')}.000Z`
const material = (x: Partial<Material>): Material => ({ id: `m${++n}`, created_at: at(), updated_at: at(), job_id: 'a', bill_id: null, name: 'RCBO 32 A', code: '', qty: 1, unit: '', pence: null, state: 'needed', by_id: 'me', ...x })
const job = (id: string, x: Partial<Job> = {}): Job => ({ id, number: `27-${id}`, title: '', status: 'booked', due_on: null, staff: [], ...x }) as Job
const visit = (job_id: string, starts: string): Visit => ({ id: `v${++n}`, job_id, kind: 'job', starts, ends: starts.replace('T08', 'T12'), staff: [], all_day: false }) as unknown as Visit
const by = <T extends { id: string }>(...list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]))
const all = (x: Partial<All>): All => ({ ...nothing(), ...x })
const NOW = '2027-01-02T09:00:00.000Z'

describe('what is still to be bought', () => {
  it('is by job, the one that is wanted the soonest first', () => {
    const a = all({
      jobs: by(job('a', { due_on: '2027-01-20' }), job('b'), job('c', { status: 'new' }), job('d')),
      visits: by(visit('b', '2027-01-09T08:00:00.000Z'), visit('d', '2027-01-04T08:00:00.000Z'), visit('b', '2026-12-20T08:00:00.000Z')),
      materials: by(material({ job_id: 'a' }), material({ job_id: 'b' }), material({ job_id: 'c' }), material({ job_id: 'd', name: 'first' }), material({ job_id: 'd', name: 'second' })),
    })
    const got = byJob(a, 'needed', NOW)
    expect(got.map((x) => [x.job.id, x.by])).toEqual([['d', '2027-01-04'], ['b', '2027-01-09'], ['a', '2027-01-20'], ['c', null]])
    expect(got[0].list.map((m) => m.name)).toEqual(['first', 'second'])
    expect(got[1].visit?.starts).toBe('2027-01-09T08:00:00.000Z')
  })
  it('leaves out jobs that are over with, but not what is still to come for one or go back from it', () => {
    const states = ['new', 'booked', 'going', 'unfinished', 'finished', 'closed', 'cancelled'] as const
    const on = (state: Material['state']) => byJob(all({ jobs: by(...states.map((s) => job(s, { status: s }))), materials: by(...states.map((s) => material({ job_id: s, state }))) }), state as 'needed', NOW).map((x) => x.job.id).sort()
    expect(on('needed')).toEqual(['booked', 'going', 'new', 'unfinished'])
    expect(on('ordered')).toEqual(['booked', 'finished', 'going', 'new', 'unfinished'])
    expect(on('spare')).toEqual([...states].sort())
  })
  it('is only what is in that state, and nothing for a job that is not there', () => {
    const a = all({ jobs: by(job('a')), materials: by(material({}), material({ state: 'used' }), material({ state: 'got' }), material({ job_id: 'gone' })) })
    expect(byJob(a, 'needed', NOW).flatMap((x) => x.list).length).toBe(1)
    expect(byJob(a, 'ordered', NOW)).toEqual([])
  })
})

describe('what is short for the visits that are close', () => {
  const choices = { leave: { banks: true, where: 'england', from: 1, days: 20 }, shut: [{ on: '2027-02-08', name: 'Stocktake', counts: true }] } as unknown as Choices
  const a = (starts: string, x: Partial<Visit> = {}) => all({ jobs: by(job('a')), visits: by({ ...visit('a', starts), ...x }), materials: by(material({})) })
  const short = (now: string, starts: string, x?: Partial<Visit>, who?: string) => shortFor(a(starts, x), `${now}T09:00:00.000Z`, choices, who).length > 0
  it('is for today and tomorrow, and on a Friday for Monday', () => {
    // a Tuesday, a Wednesday and a Thursday
    expect([short('2027-01-12', '2027-01-12T13:00:00.000Z'), short('2027-01-12', '2027-01-13T08:00:00.000Z'), short('2027-01-12', '2027-01-14T08:00:00.000Z')]).toEqual([true, true, false])
    // a Friday, with a visit on the Saturday, the Monday and the Tuesday
    expect([short('2027-01-15', '2027-01-16T08:00:00.000Z'), short('2027-01-15', '2027-01-18T08:00:00.000Z'), short('2027-01-15', '2027-01-19T08:00:00.000Z')]).toEqual([true, true, false])
  })
  it('looks past bank holidays, and the days that the company is shut', () => {
    // the Thursday before Easter, and the Friday before they are shut for a Monday
    expect([nextWork('2027-03-25', choices), nextWork('2027-02-05', choices)]).toEqual(['2027-03-30', '2027-02-09'])
  })
  it('is for whoever is going', () => {
    expect([short('2027-01-12', '2027-01-13T08:00:00.000Z', { staff: ['sam'] }, 'sam'), short('2027-01-12', '2027-01-13T08:00:00.000Z', { staff: ['jo'] }, 'sam')]).toEqual([true, false])
  })
})

describe('the same thing for several jobs', () => {
  const lines = (...list: Partial<Material>[]) => byItem(list.map(material)).map((x) => [x.name, x.code, x.qty, x.unit, x.list.length])
  it('is one line, by its code or its name', () => {
    expect(lines({ code: 'RB-32', qty: 2 }, { name: 'rcbo  32 a', qty: 1 }, { name: 'Breaker', code: 'rb32', qty: 3, unit: 'each' })).toEqual([['RCBO 32 A', 'RB-32', 6, '', 3]])
    // whichever of them was put down first
    expect(lines({ name: 'Rcbo 32 A' }, { code: 'RB-32' })).toEqual([['RCBO 32 A', 'RB-32', 2, '', 2]])
  })
  it('is not added up where it is not the same', () => {
    expect(lines({ code: 'RB32A' }, { code: 'RB32C' }).length).toBe(2)
    expect(lines({ name: 'Cable', qty: 50, unit: 'm' }, { name: 'Cable', qty: 1, unit: 'drum' }).length).toBe(2)
    expect(lines({ name: 'Cable', qty: 1, unit: 'drum' }, { name: 'Cable', qty: 2, unit: 'drums' })).toEqual([['Cable', '', 3, 'drum', 2]])
  })
  it('adds up parts of one without bits left over', () => {
    expect(lines({ qty: 0.1, unit: 'm' }, { qty: 0.2, unit: 'm' })[0][2]).toBe(0.3)
  })
  it('comes to what has a price, and says how many have none', () => {
    const list = [material({ pence: 1250, qty: 2 }), material({ pence: null }), material({ pence: 400, by_id: 'you' })]
    expect(comesTo(list)).toEqual({ pence: 2900, bare: 1 })
    expect(comesTo(list, (m) => m.by_id === 'me')).toEqual({ pence: 2500, bare: 2 })
  })
})

describe('what is sent to whoever it is bought from', () => {
  const from = { me: 'Alex', company: 'Carter Electrical', phone: '01632 960 100' }
  it('says how many of each as somebody would say it', () => {
    expect(asked({ name: 'RCBO 32 A', code: 'RB32', qty: 4, unit: 'each' })).toBe('4 x RCBO 32 A (RB32)')
    expect(asked({ name: '2.5 mm² twin and earth', code: '', qty: 50, unit: 'm' })).toBe('50 m of 2.5 mm² twin and earth')
    expect(asked({ name: '6 mm² SWA', code: '', qty: 2, unit: 'drum' })).toBe('2 drums of 6 mm² SWA')
  })
  it('is one list, or one under the number of each job', () => {
    const [a, b] = [byItem([material({ qty: 2 })]), byItem([material({ name: 'Clips', qty: 1, unit: 'box' })])]
    expect(orderWords([{ items: [...a, ...b] }], from)).toBe('Hello, please could you supply the following:\n\n2 x RCBO 32 A\n1 box of Clips\n\nAlex, Carter Electrical, 01632 960 100')
    expect(orderWords([{ number: '27-0042', items: a }, { number: '27-0043', items: [] }, { number: '27-0044', items: b }], { ...from, company: ' ', phone: '' })).toBe(
      'Hello, please could you supply the following:\n\nFor job 27-0042:\n2 x RCBO 32 A\n\nFor job 27-0044:\n1 box of Clips\n\nOur job numbers are 27-0042 and 27-0044. Please put them on the delivery note and the invoice.\n\nAlex',
    )
    // put together by what it is, each line says which of the jobs it is for
    const rows = byItem([material({ qty: 2 }), material({ qty: 3, job_id: 'b' }), material({ name: 'Clips', unit: 'box', job_id: 'b' })])
    const no = (id: string) => `27-${id}`
    expect(orderWords([{ items: rows }], from, no)).toBe('Hello, please could you supply the following:\n\n1 box of Clips, for 27-b\n5 x RCBO 32 A, 2 for 27-a and 3 for 27-b\n\nOur job numbers are 27-a and 27-b. Please put them on the delivery note and the invoice.\n\nAlex, Carter Electrical, 01632 960 100')
    expect(orderWords([{ items: a }], from, no)).toContain('2 x RCBO 32 A\n\nOur job number is 27-a. Please put it on')
  })
})
