import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { type AtWork, atWork, day, refIn } from './practice'

// The same for somebody who works there. What is the creator's is neither done for them nor told to them.

let a: AtWork
beforeEach(async () => void (a = await atWork('Sam')))
afterEach(() => a.stop())

const jobs = () => Object.values(a.all().jobs)
const onJob = <T extends { job_id: string | null }>(list: Record<string, T>, job: string) => Object.values(list).filter((x) => x.job_id === job)
/** One of theirs that is in the calendar, and is not the one that they are clocked in to. */
const theirs = () => jobs().find((j) => j.status === 'booked' && j.staff.includes(a.me.id))!
/** One that they have nothing to do with. */
const others = () => Object.values(a.world.all.jobs).find((j) => j.status === 'booked' && !j.staff.includes(a.me.id) && !a.all().jobs[j.id])!

describe('somebody who works there', () => {
  it('has no more than is theirs read out', async () => {
    const all: string[] = []
    for (const what of ['today', 'jobs', 'calendar', 'hours', 'certificates', 'tasks', 'materials', 'leave', 'notices', 'documents', 'equipment', 'people']) {
      const told = await a.run('cp_read', { what })
      expect(told.wrong, `${what}: ${told.text}`).toBeFalsy()
      expect(told.text, what).not.toMatch(/undefined|NaN|\[object|Invalid/)
      all.push(told.text)
    }
    for (const j of jobs()) all.push((await a.run('cp_read', { what: 'job', of: j.number })).text)
    for (const words of ['patel', 'consumer unit', 'priya', 'invoice']) all.push((await a.run('cp_find', { words })).text)
    const text = all.join('\n')
    // nothing of what a job is charged at, what has been paid for it, or what anybody costs
    expect(text).not.toMatch(/not invoiced|to invoice|owed|mark-?up|before VAT|by the hour|price £|a mile/i)
    // what something cost is only there where they put it in themselves
    const own = new Set([...Object.values(a.all().materials).filter((m) => m.by_id === a.me.id).map((m) => `m:${m.id.slice(-6)}`), ...Object.values(a.all().bills).filter((b) => b.by_id === a.me.id).map((b) => `b:${b.id.slice(-6)}`), ...Object.values(a.all().costs).map((c) => `e:${c.id.slice(-6)}`)])
    const sums = text.split('\n').filter((l) => l.includes('£'))
    expect(sums.length).toBeGreaterThan(0)
    for (const l of sums) expect([...own].some((r) => l.includes(r)), l).toBe(true)
    expect(Object.values(a.all().materials).some((m) => m.by_id !== a.me.id && text.includes(`m:${m.id.slice(-6)}`))).toBe(true)
    // and nobody else's hours or time off
    for (const t of Object.values(a.world.all.times)) if (t.staff_id !== a.me.id) expect(text).not.toContain(`h:${t.id.slice(-6)}`)
    for (const l of Object.values(a.world.all.leave)) if (l.staff_id !== a.me.id) expect(text).not.toContain(`l:${l.id.slice(-6)}`)
    // what the creator has written to themselves
    for (const n of Object.values(a.world.all.notes)) if (n.hidden && n.text.length > 12) expect(text).not.toContain(n.text.slice(0, 40))
    expect(text).not.toContain(others().number)
  })
  it('is told what is for their manager', async () => {
    for (const what of ['clients', 'client', 'bills', 'money', 'quotes']) expect(await a.run('cp_read', { what, of: 'Patel' })).toMatchObject({ wrong: true, text: expect.stringMatching(/Only their manager/) })
    expect((await a.run('cp_read', { what: 'hours', who: 'Priya' })).text).toMatch(/only see their own/)
    for (const [tool, x] of [['cp_client', { do: 'new', name: 'X' }], ['cp_money', { do: 'payment', job: theirs().number, pounds: 1 }], ['cp_post', { do: 'new', title: 'X', text: 'X' }], ['cp_quote', { do: 'new', title: 'X' }]] as const) expect(await a.run(tool, x)).toMatchObject({ wrong: true, text: expect.stringMatching(/only the creator/) })
    for (const [tool, x] of [['cp_hours', { do: 'approve', who: 'Sam' }], ['cp_leave', { do: 'approve', id: 'l:1' }], ['cp_kit', { do: 'new', name: 'X' }], ['cp_cost', { do: 'approve', id: 'e:1' }]] as const) expect(await a.run(tool, x)).toMatchObject({ wrong: true, text: expect.stringMatching(/do is one of/) })
    expect(a.state().queue).toEqual([])
  })
  it('only has jobs that they are on', async () => {
    const o = others()
    for (const [tool, x] of [['cp_job', { job: o.number, status: 'completed', done: 'x' }], ['cp_hours', { do: 'add', job: o.number, hours: 2 }], ['cp_note', { do: 'add', job: o.number, text: 'x' }], ['cp_cost', { do: 'add', what: 'materials', job: o.number, items: [{ name: 'x' }] }]] as const) {
      const told = await a.run(tool, x)
      expect(told.wrong, tool).toBe(true)
      expect(told.text).toMatch(/only see the ones they are on/)
    }
  })
  it('writes up a job, and it is clocked out of', async () => {
    const { nextVisit } = await import('../../certiphase/model/jobs')
    const j = theirs()
    await a.run('cp_hours', { do: 'start', job: j.number })
    expect(a.all().jobs[j.id].status).toBe('going')
    const t = Object.values(a.all().times).find((x) => x.job_id === j.id && !x.ends)!
    expect((await a.run('cp_job', { job: j.number, status: 'return visit required' })).text).toMatch(/Say in done what is left to do/)
    const told = await a.run('cp_job', { job: j.number, status: 'return visit required', done: 'First fix in. Second fix to do.' })
    expect(told.wrong, told.text).toBeFalsy()
    expect(a.all().times[t.id]).toMatchObject({ outcome: 'unfinished', note: 'First fix in. Second fix to do.' })
    expect(a.all().times[t.id].ends).toBeTruthy()
    expect(onJob(a.all().notes, j.id).some((n) => n.text === 'First fix in. Second fix to do.')).toBe(true)
    // somebody is going back to it already, so it just goes on, and that is what is said
    expect(nextVisit(Object.values(a.all().visits), j.id)).toBeTruthy()
    expect(a.all().jobs[j.id].status).toBe('going')
    expect(told.text).toMatch(/It is In progress still, as its next visit is in the calendar already: v:/)
    expect(told.did).toBe(`Wrote up ${j.number}`)
    for (const status of ['archived', 'cancelled', 'unscheduled']) expect((await a.run('cp_job', { job: j.number, status })).text).toMatch(/status is one of: in progress, return visit required, completed/)
  })
  it('says that a job needs another visit, where there is none in the calendar', async () => {
    const j = jobs().find((x) => x.status === 'new')!
    const told = await a.run('cp_job', { job: j.number, status: 'return visit required', done: 'The fan is on order.' })
    expect(told.text).toMatch(/is now Return visit required, and their manager has been told\. They were not clocked in to it today/)
    expect(a.world.all.jobs[j.id].status).toBe('unfinished')
    expect(Object.values(a.world.all.alerts).some((x) => x.ref === j.id && x.to_id !== a.me.id && /fan is on order/.test(x.text))).toBe(true)
    await a.undo()
    expect(a.all().jobs[j.id].status).toBe('new')
    expect(onJob(a.all().notes, j.id)).toEqual([])
  })
  it('puts its hours down, puts them right and sends them in', async () => {
    const j = theirs()
    const put = await a.run('cp_hours', { do: 'add', job: j.number, day: day(-1), start: '18:00', end: '19:30', anyway: true })
    expect(put.wrong, put.text).toBeFalsy()
    const id = onJob(a.all().times, j.id).find((t) => t.staff_id === a.me.id)!.id
    expect(a.all().times[id].state).toBe('open')
    await a.run('cp_hours', { do: 'change', id: refIn(put, 'h'), hours: 1 })
    expect(Date.parse(a.all().times[id].ends!) - Date.parse(a.all().times[id].starts)).toBe(3600000)
    const sent = await a.run('cp_hours', { do: 'submit', week: day(-1) })
    expect(sent.wrong, sent.text).toBeFalsy()
    expect(a.all().times[id].state).toBe('sent')
    await a.undo()
    expect(a.all().times[id]).toBeUndefined()
    // what has been approved is for their manager
    const agreed = Object.values(a.all().times).find((t) => t.staff_id === a.me.id && t.state === 'agreed')!
    expect((await a.run('cp_hours', { do: 'change', id: `h:${agreed.id.slice(-6)}`, hours: 1 })).text).toMatch(/approved/i)
  })
  it('puts something of their own in the calendar, and nothing on a job', async () => {
    const put = await a.run('cp_visit', { do: 'add', title: 'Optician', day: day(9), start: '9:00', end: '10:00', anyway: true })
    expect(put.wrong, put.text).toBeFalsy()
    expect(Object.values(a.all().visits).find((v) => v.title === 'Optician')).toMatchObject({ kind: 'own', staff: [a.me.id], job_id: null })
    expect((await a.run('cp_visit', { do: 'add', job: theirs().number, day: day(9) })).text).toMatch(/Only their manager/)
    const work = Object.values(a.all().visits).find((v) => v.job_id && v.starts > new Date().toISOString())!
    expect((await a.run('cp_visit', { do: 'change', id: `v:${work.id.slice(-6)}`, day: day(10) })).wrong).toBe(true)
  })
  it('says that what somebody else put down has come, and changes nothing else about it', async () => {
    const theirs = Object.values(a.all().materials).find((m) => m.state === 'needed' && m.by_id !== a.me.id)!
    const id = `m:${theirs.id.slice(-6)}`
    expect((await a.run('cp_cost', { do: 'change', id, items: [{ qty: 50 }] })).text).toMatch(/not theirs to change/)
    expect((await a.run('cp_cost', { do: 'remove', ids: [id] })).text).toMatch(/not theirs to change/)
    const told = await a.run('cp_cost', { do: 'change', ids: [id], state: 'got' })
    expect(told.wrong, told.text).toBeFalsy()
    expect(a.all().materials[theirs.id]).toMatchObject({ state: 'got', qty: theirs.qty })
    // what it cost is still for the office to know
    expect(told.text).not.toMatch(/£/)
    await a.undo()
    expect(a.all().materials[theirs.id].state).toBe('needed')
  })
  it('sends in a receipt and miles to be approved, and keeps photos', async () => {
    const j = theirs()
    a.send('receipt', 'the work')
    const own = await a.run('cp_cost', { do: 'add', what: 'receipt', supplier: 'Volt & Co', total: 36, paid: 'own', job: j.number, photos: [1] })
    expect(own.wrong, own.text).toBeFalsy()
    expect(onJob(a.all().costs, j.id)).toMatchObject([{ pence: 3600, state: 'asked', staff_id: a.me.id }])
    const on = await a.run('cp_cost', { do: 'add', what: 'receipt', supplier: 'Volt & Co', total: 24, paid: 'account', job: j.number, photos: [1], record_only: true })
    expect(on.wrong, on.text).toBeFalsy()
    // whether it counts is for the creator to say
    expect(onJob(a.world.all.bills, j.id)).toMatchObject([{ net_pence: 2000, state: 'new', record_only: false }])
    await a.run('cp_note', { do: 'photos', job: j.number, photos: [2], as: 'during' })
    expect(onJob(a.all().files, j.id).filter((f) => f.kind === 'during')).toHaveLength(1)
    const told = await a.run('cp_note', { do: 'add', job: j.number, text: 'Key under the pot', private: true })
    expect(told.wrong, told.text).toBeFalsy()
    expect(onJob(a.all().notes, j.id).find((n) => n.text === 'Key under the pot')!.hidden).toBe(false)
  })
  it('has private tasks of their own, shared with whoever they say', async () => {
    const put = await a.run('cp_task', { do: 'new', title: 'Ask about a van rack', who: ['me'] })
    expect(put.wrong, put.text).toBeFalsy()
    const is = () => Object.values(a.all().todos).find((t) => t.title === 'Ask about a van rack')!
    expect(is()).toMatchObject({ private: true, staff: [], by_id: a.me.id })
    await a.run('cp_task', { do: 'change', id: refIn(put, 'k'), share: ['Tom'] })
    expect(is().staff).toEqual([a.person('Tom')])
    expect((await a.run('cp_read', { what: 'tasks' })).text).toMatch(/Ask about a van rack .*private, shared with Tom/)
    expect((await a.run('cp_task', { do: 'done', id: refIn(put, 'k'), note: 'Asked, and it is ordered' })).text).toMatch(/^Done: .*Completed/)
    await a.undo()
    expect(is()).toBeUndefined()
  })
  it('gives tasks to whoever reports to them and to nobody else, and signs them off', async () => {
    expect((await a.run('cp_task', { do: 'new', title: 'Sweep the unit', who: ['Priya'] })).text).toMatch(/Priya Shah does not report to them.*can give one to Jess/)
    const put = await a.run('cp_task', { do: 'new', title: 'Sweep the unit', who: ['Jess'] })
    expect(put.wrong, put.text).toBeFalsy()
    expect(Object.values(a.world.all.todos).find((t) => t.title === 'Sweep the unit')).toMatchObject({ by_id: a.me.id, staff: [a.person('Jess')], private: false, told: true })
    const list = await a.run('cp_read', { what: 'tasks' })
    expect(list.text).toMatch(/Waiting for them to sign off:\n- k:\w+ Label the test leads · Jess/)
    const id = refIn(list, 'k')
    expect((await a.run('cp_task', { do: 'sign_off', id })).text).toMatch(/^Signed off/)
    const { toSignOff } = await import('../../certiphase/model/todos')
    expect(toSignOff(a.all(), a.me.id)).toEqual([])
    // what the creator asked of them is not theirs to sign off or to change
    const van = Object.values(a.all().todos).find((t) => t.title === 'Clean and restock the van')!
    for (const x of ['sign_off', 'change', 'remove']) expect((await a.run('cp_task', { do: x, id: `k:${van.id.slice(-6)}`, title: 'X' })).text).toMatch(/asked for Clean and restock the van/)
  })
  it('answers a task with a photo, asks for a day off and reports a fault', async () => {
    const list = await a.run('cp_read', { what: 'tasks' })
    const van = /(k:\w+) Clean and restock the van/.exec(list.text)![1]
    expect((await a.run('cp_task', { do: 'done', id: van })).text).toMatch(/asks for a photo/)
    a.send('van')
    expect((await a.run('cp_task', { do: 'done', id: van, photos: [1] })).text).toMatch(/^Sent to Alex/)
    const off = await a.run('cp_leave', { do: 'ask', kind: 'holiday', from: day(40), to: day(44), anyway: true })
    expect(off.wrong, off.text).toBeFalsy()
    expect(Object.values(a.all().leave).filter((l) => l.from_on === day(40))).toMatchObject([{ state: 'asked', staff_id: a.me.id }])
    await a.run('cp_leave', { do: 'cancel', id: refIn(off, 'l') })
    expect(Object.values(a.all().leave).find((l) => l.from_on === day(40))!.state).toBe('cancelled')
    await a.run('cp_kit', { do: 'fault', id: 'Transit', fault: 'Wiper' })
    expect(Object.values(a.all().kit).find((k) => k.name.startsWith('Transit'))!.fault).toBe('Wiper')
    await a.undo()
    expect(Object.values(a.all().kit).find((k) => k.name.startsWith('Transit'))!.fault).toBe('')
    expect(a.state().queue).toEqual([])
  })
})
