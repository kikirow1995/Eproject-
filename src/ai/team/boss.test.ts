import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dayOf } from '../../certiphase/model/when'
import { type AtWork, atWork, day, refIn } from './practice'

// What the AI can do for the creator of a company, each of it done to the practice company on their own sign-in.

let a: AtWork
beforeEach(async () => void (a = await atWork('boss')))
afterEach(() => a.stop())

const jobs = () => Object.values(a.all().jobs)
const onJob = <T extends { job_id: string | null }>(list: Record<string, T>, job: string) => Object.values(list).filter((x) => x.job_id === job)
const HOURLY = 'CP-26-0365'
const hourly = () => jobs().find((j) => j.number === HOURLY)!

describe('a new job', () => {
  const ford = { do: 'new', title: 'Kitchen sockets', about: 'Two doubles by the hob', new_client: { name: 'Mrs Jean Ford', phone: '07700 900123', address: '4 Mill Lane, Leeds LS1 2AB' }, price: { pounds: 240 }, staff: ['Jess'], visit: { day: day(12), start: '9', end: '11:30' } }
  it('is put in whole from one thing that was said, and taken back whole', async () => {
    const before = { jobs: jobs().length, clients: Object.keys(a.all().clients).length, visits: Object.keys(a.all().visits).length, tasks: Object.keys(a.all().tasks).length, money: Object.keys(a.all().money).length }
    const told = await a.run('cp_job', { ...ford, anyway: true })
    expect(told.wrong, told.text).toBeFalsy()
    const j = jobs().find((x) => x.title === 'Kitchen sockets')!
    const c = a.all().clients[j.client_id!]
    expect([c.name, c.phone, c.address, c.postcode]).toEqual(['Mrs Jean Ford', '07700 900123', '4 Mill Lane, Leeds', 'LS1 2AB'])
    expect(a.all().money[j.id]).toMatchObject({ basis: 'price', quote_pence: 24000 })
    const [v] = onJob(a.all().visits, j.id)
    expect([v.staff, new Date(v.starts).getHours(), new Date(v.ends).getHours()]).toEqual([[a.person('Jess')], 9, 11])
    expect(j.status).toBe('booked')
    // its number is the one that the account gave it, and the account has all of it
    expect(j.number).toMatch(/^CP-\d\d-\d{4}$/)
    expect(told.text).toContain(j.number)
    expect(told.did).toBe(`New job ${j.number}, Kitchen sockets`)
    expect(told.made).toBe(`cp-job-${j.id}`)
    expect(a.world.all.jobs[j.id]).toMatchObject({ title: 'Kitchen sockets', number: j.number })
    expect(a.state().queue).toEqual([])

    const back = await a.undo()
    expect(back.wrong, back.text).toBeFalsy()
    expect({ jobs: jobs().length, clients: Object.keys(a.all().clients).length, visits: Object.keys(a.all().visits).length, tasks: Object.keys(a.all().tasks).length, money: Object.keys(a.all().money).length }).toEqual(before)
    expect(a.world.all.jobs[j.id]).toBeUndefined()
    expect((await a.undo()).wrong).toBe(true)
  })
  it('has the number that was free when it got to the account, not the one that looked to be', async () => {
    const { carry } = await import('../../certiphase/data/rules')
    // somebody puts one in on another device, and this one has not heard of it
    a.world.all = carry(a.world.all, { id: '1', do: 'add', t: 'jobs', key: '11111111-1111-4111-8111-111111111111', row: { title: 'From the other phone', staff: [] } }, { id: a.me.id, boss: true })
    const other = a.world.all.jobs['11111111-1111-4111-8111-111111111111'].number
    const told = await a.run('cp_job', { do: 'new', title: 'The second one' })
    const j = jobs().find((x) => x.title === 'The second one')!
    expect(j.number).not.toBe(other)
    expect(told.text).toContain(j.number)
    expect(told.text).not.toContain(other)
  })
  it('says what is in the way, and does nothing until they have said yes', async () => {
    const busy = Object.values(a.all().visits).find((v) => v.job_id && v.staff.includes(a.person('Sam')) && v.starts > new Date().toISOString() && new Date(v.starts).getHours() === 8)!
    const on = `${new Date(busy.starts).getFullYear()}-${String(new Date(busy.starts).getMonth() + 1).padStart(2, '0')}-${String(new Date(busy.starts).getDate()).padStart(2, '0')}`
    const before = [jobs().length, Object.keys(a.all().clients).length]
    const x = { ...ford, staff: ['Sam'], visit: { day: on, start: '9:00' } }
    const no = await a.run('cp_job', x)
    expect(no.wrong).toBe(true)
    expect(no.text).toMatch(/^NOT done\. Something is in the way of it: Sam Carter is already scheduled on CP-/)
    expect([jobs().length, Object.keys(a.all().clients).length]).toEqual(before)
    const done = await a.run('cp_job', { ...x, anyway: true })
    expect(done.wrong, done.text).toBeFalsy()
    expect(jobs().length).toBe(before[0] + 1)
  })
  it('is for the client who is there already, where it is the same one', async () => {
    const n = Object.keys(a.all().clients).length
    const patel = Object.values(a.all().clients).find((c) => c.name === 'Mrs A. Patel')!
    await a.run('cp_job', { do: 'new', title: 'One more light', new_client: { name: 'mrs a patel', postcode: patel.postcode } })
    expect(Object.keys(a.all().clients).length).toBe(n)
    expect(jobs().find((j) => j.title === 'One more light')!.client_id).toBe(patel.id)
    // and is asked about where the name is another, but the phone number or the address is theirs
    for (const x of [{ name: 'Anita Patel', postcode: patel.postcode }, { name: 'A friend', phone: `+44 ${patel.phone.slice(1)}` }]) {
      const told = await a.run('cp_job', { do: 'new', title: 'Another', new_client: x })
      expect(told.text).toMatch(/Mrs A\. Patel \(u:[0-9a-f]+: .*\) is a client already, with the same (surname and postcode|phone number)\. If that is who is meant, give them as client/)
    }
    expect(Object.keys(a.all().clients).length).toBe(n)
  })
  it('is refused without a title, with a number that is taken, or for a visit with nobody on it', async () => {
    for (const [x, why] of [[{}, /needs a title/], [{ title: 'X', number: HOURLY }, /is the number of another job/], [{ title: 'X', visit: { day: day(3) } }, /Say who the visit is for/]] as const) {
      const n = jobs().length
      const told = await a.run('cp_job', { do: 'new', ...x })
      expect(told).toMatchObject({ wrong: true, text: expect.stringMatching(why) })
      expect(jobs().length).toBe(n)
    }
  })
})

describe('what a job is charged at', () => {
  const board = { do: 'new', title: 'A new fuse board', new_client: { name: 'Mrs Jean Ford' } }
  const refused = /^NOT done\. £(240|288|45) is what the job is charged at, which is for the creator alone, and everybody who is on the job reads /
  it('is kept out of what everybody on it reads, for a new one', async () => {
    const n = [jobs().length, Object.keys(a.all().clients).length]
    for (const more of [
      { about: 'Ten ways. Price agreed by phone: £240 plus VAT.' },
      { about: 'They will pay 288 pounds with the VAT.' },
      { title: 'Fuse board, £240.00' },
      { checklist: ['Fit the board', 'Ask for the £240'] },
      { price: { hourly: 45 }, access: 'Key under the pot. £45 an hour.' },
    ]) expect((await a.run('cp_job', { ...board, price: { pounds: 240 }, ...more })).text).toMatch(refused)
    expect([jobs().length, Object.keys(a.all().clients).length]).toEqual(n)
    // other amounts are no secret, and it is theirs to say that they want it there
    for (const more of [{ about: 'Ten ways. The board is £90 at the counter.' }, { about: 'Collect the £240 in cash.', anyway: true }]) {
      const told = await a.run('cp_job', { ...board, price: { pounds: 240 }, ...more })
      expect(told.wrong, told.text).toBeFalsy()
    }
  })
  it('is kept out of it for one that is there', async () => {
    await a.run('cp_job', { ...board, price: { pounds: 240 } })
    const j = jobs().find((x) => x.title === 'A new fuse board')!
    const on = { job: j.number }
    for (const [tool, x] of [
      ['cp_job', { do: 'change', ...on, about: 'Agreed at £240' }],
      ['cp_job', { do: 'change', ...on, about: 'Agreed at £300', price: { pounds: 300 } }],
      ['cp_job', { do: 'status', ...on, status: 'completed', done: 'All done, £240 to come.' }],
      ['cp_note', { do: 'add', ...on, text: 'Agreed at £240' }],
      ['cp_note', { do: 'checklist', ...on, items: ['Take the £240'] }],
      ['cp_visit', { do: 'add', ...on, who: ['Sam'], day: day(20), notes: 'They pay £240 on the day' }],
    ] as const) expect((await a.run(tool, x)).text, JSON.stringify(x)).toMatch(/^NOT done\. £(240|300) is what the job is charged at/)
    expect([a.all().jobs[j.id].about, a.all().money[j.id].quote_pence, onJob(a.all().notes, j.id), onJob(a.all().visits, j.id)]).toEqual(['', 24000, [], []])
    // a note of their own can say so, for as long as it is theirs alone
    const kept = await a.run('cp_note', { do: 'add', ...on, text: 'Agreed at £240', private: true })
    expect(kept.wrong, kept.text).toBeFalsy()
    expect((await a.run('cp_note', { do: 'change', id: refIn(kept, 'n'), private: false })).text).toMatch(refused)
    expect(onJob(a.all().notes, j.id)).toMatchObject([{ text: 'Agreed at £240', hidden: true }])
  })
})

describe('a certificate that is due again', () => {
  it('has its job made from it, once', async () => {
    const list = await a.run('cp_read', { what: 'certificates' })
    const line = list.text.split('\n').find((x) => x.includes('PAT-0217'))!
    expect(line).toMatch(/due again .*, which has gone .*no job for it yet$/)
    expect((await a.run('cp_read', { what: 'today' })).text).toMatch(/Certificates due again within two months or overdue[^\n]*\n- f:[^\n]*PAT-0217/)
    const cert = refIn({ text: line } as never, 'f')
    const told = await a.run('cp_job', { do: 'new', cert, about: 'Two floors this time.' })
    expect(told.wrong, told.text).toBeFalsy()
    const c = Object.values(a.all().certs).find((x) => x.number === 'PAT-0217')!
    const made = jobs().find((j) => j.about.includes('PAT-0217'))!
    expect(made).toMatchObject({ title: 'PAT test report renewal', kind: 'Inspection and test', client_id: c.client_id, due_on: c.next_on, status: 'new' })
    expect(made.about).toMatch(/^Renewal of certificate PAT-0217, issued .*\.\nTwo floors this time\.$/)
    // it is not asked about any more, and there is no second one unless they say so
    expect((await a.run('cp_read', { what: 'certificates', words: 'PAT-0217' })).text).toContain(`${made.number} is the job for it, with no visit yet`)
    expect((await a.run('cp_read', { what: 'today' })).text).not.toContain('PAT-0217')
    const again = await a.run('cp_job', { do: 'new', cert })
    expect(again.text).toMatch(/NOT done\..*is there for that certificate already/)
    expect(jobs().filter((j) => j.about.includes('PAT-0217')).length).toBe(1)
    await a.undo()
    expect(jobs().some((j) => j.about.includes('PAT-0217'))).toBe(false)
  })
  it('goes by what was said, where that is something else', async () => {
    const cert = refIn(await a.run('cp_read', { what: 'certificates', words: 'EICR-0102' }), 'f')
    await a.run('cp_job', { do: 'new', cert, title: 'Full EICR, unit 6', due: day(10), price: { pounds: 480 }, visit: { day: day(5), start: '08:00', end: '12:00' }, staff: ['Priya'], anyway: true })
    const made = jobs().find((j) => j.about.includes('EICR-0102'))!
    expect(made).toMatchObject({ title: 'Full EICR, unit 6', due_on: day(10), status: 'booked' })
    expect(a.all().money[made.id].quote_pence).toBe(48000)
    expect((await a.run('cp_read', { what: 'certificates', words: 'EICR-0102' })).text).toMatch(new RegExp(`${made.number} is the job for it, `))
    await a.undo()
  })
})

describe('a job that is there', () => {
  it('has only what was said changed on it', async () => {
    const was = jobs().find((j) => j.number === 'CP-26-0392')!
    const told = await a.run('cp_job', { do: 'change', job: 'CP-26-0392', about: 'Two sockets, a light and a fan', urgent: true, price: { pounds: 420 } })
    expect(told.wrong, told.text).toBeFalsy()
    const is = a.all().jobs[was.id]
    expect(is).toMatchObject({ about: 'Two sockets, a light and a fan', urgent: true, title: was.title, client_id: was.client_id, due_on: was.due_on, staff: was.staff })
    expect(a.all().money[was.id].quote_pence).toBe(42000)
    expect((await a.run('cp_job', { do: 'change', job: 'CP-26-0392', urgent: true })).text).toMatch(/Nothing about it was different/)
    await a.undo()
    expect(a.all().jobs[was.id]).toMatchObject({ about: was.about, urgent: was.urgent })
  })
  it('is asked about where more than one fits', async () => {
    const told = await a.run('cp_job', { do: 'change', job: 'Lounge downlights', urgent: true })
    expect(told.wrong).toBe(true)
    expect(told.text).toMatch(/More than one job fits/)
    expect(told.text).toContain(HOURLY)
  })
  it('is only cancelled with visits to come, or archived with something missing, once they have said so', async () => {
    const j = jobs().find((x) => x.status === 'booked' && onJob(a.all().visits, x.id).some((v) => v.starts > new Date().toISOString()))!
    const no = await a.run('cp_job', { do: 'status', job: j.number, status: 'cancelled' })
    expect(no.text).toMatch(/would come out of the calendar/)
    expect(a.all().jobs[j.id].status).toBe('booked')
    const visits = onJob(a.all().visits, j.id).length
    expect((await a.run('cp_job', { do: 'status', job: j.number, status: 'cancelled', anyway: true })).wrong).toBeFalsy()
    expect(a.all().jobs[j.id].status).toBe('cancelled')
    expect((await a.run('cp_job', { do: 'status', job: j.number, status: 'archived' })).text).toMatch(/only a completed job goes to the archive/)
    await a.undo()
    expect([a.all().jobs[j.id].status, onJob(a.all().visits, j.id).length]).toEqual(['booked', visits])
  })
  it('keeps a job that has been invoiced as it was invoiced when its price is changed, and says so', async () => {
    const j = jobs().find((x) => a.all().money[x.id]?.invoiced_on && a.all().money[x.id].basis === 'price' && !a.all().money[x.id].paid_on && !onJob(a.all().payments, x.id).length && Number(a.all().money[x.id].invoice_pence) === Number(a.all().money[x.id].quote_pence))!
    const was = a.all().money[j.id]
    const told = await a.run('cp_job', { do: 'change', job: j.number, price: { pounds: 1 } })
    expect(told.text).toMatch(/stays as it was, at £.*ask whether it is to be changed as well/)
    expect(a.all().money[j.id]).toMatchObject({ quote_pence: 100, invoice_pence: was.invoice_pence, vat_pence: was.vat_pence })
  })
})

describe('the calendar and hours', () => {
  it('puts a visit in, moves it, and takes it out', async () => {
    const j = jobs().find((x) => x.number === 'CP-26-0392')!
    const put = await a.run('cp_visit', { do: 'add', job: j.number, day: day(13), start: '8:30', end: '10', who: ['Jess'], anyway: true })
    expect(put.wrong, put.text).toBeFalsy()
    expect(put.made).toBe(`cp-calendar-${day(13).replaceAll('-', '')}`)
    const id = onJob(a.all().visits, j.id)[0].id
    expect(a.all().jobs[j.id].status).toBe('booked')
    const moved = await a.run('cp_visit', { do: 'change', id: refIn(put, 'v'), day: day(14), anyway: true })
    expect(moved.wrong, moved.text).toBeFalsy()
    // the same hours on another day
    expect([new Date(a.all().visits[id].starts).getHours(), new Date(a.all().visits[id].ends).getHours()]).toEqual([8, 10])
    await a.run('cp_visit', { do: 'remove', id: refIn(put, 'v') })
    expect(a.all().visits[id]).toBeUndefined()
    await a.undo()
    expect(onJob(a.all().visits, j.id)).toEqual([])
    expect(a.all().jobs[j.id].status).toBe(j.status)
  })
  it('puts right hours that are there and does not add to them', async () => {
    const j = hourly()
    const had = new Set(Object.keys(a.all().times))
    const mine = () => onJob(a.all().times, j.id).filter((t) => t.staff_id === a.me.id && !had.has(t.id))
    const put = await a.run('cp_hours', { do: 'add', job: HOURLY, hours: 10, day: day(-2) })
    expect(put.wrong, put.text).toBeFalsy()
    expect(put.text).toMatch(/now comes to £/)
    const again = await a.run('cp_hours', { do: 'add', job: HOURLY, hours: 6, day: day(-2) })
    expect(again.text).toMatch(/they have 10 h on CP-26-0365 Lounge downlights that day already.*change that one in place of this/)
    expect(mine().length).toBe(1)
    const right = await a.run('cp_hours', { do: 'change', id: refIn(put, 'h'), hours: 6 })
    expect(right.wrong, right.text).toBeFalsy()
    expect(mine().map((t) => (Date.parse(t.ends!) - Date.parse(t.starts)) / 3600000 - t.break_mins / 60)).toEqual([6])
    // what the creator puts down needs nobody to approve it
    expect(mine()[0].state).toBe('agreed')
    await a.undo()
    expect(mine()).toEqual([])
  })
  it('approves the week that somebody sent in, and asks about one of them', async () => {
    const waits = () => Object.values(a.all().times).filter((t) => t.staff_id === a.person('Priya') && t.state === 'sent')
    const n = waits().length
    expect(n).toBeGreaterThan(1)
    const one = (await a.run('cp_read', { what: 'hours', who: 'Priya', state: 'Awaiting approval', from: day(-40), to: day(0) }))
    const asked = await a.run('cp_hours', { do: 'query', id: refIn(one, 'h'), note: 'Was the break taken?' })
    expect(asked.wrong, asked.text).toBeFalsy()
    expect(Object.values(a.all().times).some((t) => t.query === 'Was the break taken?' && t.state === 'queried')).toBe(true)
    await a.run('cp_hours', { do: 'approve', who: 'Priya' })
    expect(waits()).toEqual([])
    await a.undo()
    expect(waits().length).toBe(n)
  })
})

describe('notes, photos and the checklist', () => {
  it('keeps them on the job', async () => {
    const j = hourly()
    const put = await a.run('cp_note', { do: 'add', job: HOURLY, text: 'Warm white, 2700K.', private: true })
    expect(onJob(a.all().notes, j.id).find((n) => n.text === 'Warm white, 2700K.')).toMatchObject({ hidden: true })
    await a.run('cp_note', { do: 'change', id: refIn(put, 'n'), text: 'Warm white.' })
    expect(onJob(a.all().notes, j.id).some((n) => n.text === 'Warm white.')).toBe(true)
    const list = await a.run('cp_note', { do: 'checklist', job: HOURLY, items: ['Fit the drivers', 'Label the switch', 'Fit the drivers'] })
    expect(onJob(a.all().tasks, j.id).map((t) => t.text)).toEqual(expect.arrayContaining(['Fit the drivers', 'Label the switch']))
    expect(onJob(a.all().tasks, j.id).filter((t) => t.text === 'Fit the drivers').length).toBe(1)
    await a.run('cp_note', { do: 'tick', ids: [refIn(list, 'c')] })
    expect(onJob(a.all().tasks, j.id).find((t) => t.text === 'Fit the drivers')!.done_at).toBeTruthy()
  })
  it('keeps the photos that were sent, by their numbers, and says where there is no such one', async () => {
    const j = hourly()
    const n = onJob(a.all().files, j.id).length
    expect((await a.run('cp_note', { do: 'photos', job: HOURLY, photos: [1] })).text).toMatch(/have not sent any pictures/)
    a.send('before', 'after')
    expect((await a.run('cp_note', { do: 'photos', job: HOURLY, photos: [3] })).text).toMatch(/no picture 3/)
    const put = await a.run('cp_note', { do: 'photos', job: HOURLY, photos: ['picture 2'], as: 'after', text: 'Finished' })
    expect(put.wrong, put.text).toBeFalsy()
    expect(onJob(a.all().files, j.id).filter((f) => f.caption === 'Finished')).toMatchObject([{ kind: 'after' }])
    await a.run('cp_note', { do: 'photos', job: HOURLY, photos: ['all'], as: 'during' })
    expect(onJob(a.all().files, j.id).length).toBe(n + 3)
    expect(a.state().queue).toEqual([])
    await a.undo()
    expect(onJob(a.all().files, j.id).length).toBe(n)
  })
})

describe('what was bought and spent', () => {
  it('says when a receipt and the prices of what was on it would both be counted', async () => {
    const told = await a.run('cp_cost', { do: 'add', what: 'materials', job: HOURLY, items: [{ name: 'LED downlight', qty: 6, price: 11.5 }] })
    expect(told.text).toMatch(/they are counted twice now/)
  })
  it('keeps a receipt as a record only where the materials have their prices', async () => {
    const j = jobs().find((x) => x.number === 'CP-26-0392')!
    await a.run('cp_cost', { do: 'add', what: 'materials', job: j.number, items: [{ name: 'Double socket', qty: 2, price: 4.5 }] })
    a.send('receipt')
    const ask = await a.run('cp_cost', { do: 'add', what: 'receipt', job: j.number, supplier: 'Volt & Co Wholesale', number: 'VC-1', total: 12 })
    expect(ask.text).toMatch(/Say how it was paid for/)
    const told = await a.run('cp_cost', { do: 'add', what: 'receipt', job: j.number, supplier: 'Volt & Co Wholesale', number: 'VC-1', total: 12, paid: 'account', photos: [1] })
    expect(told.text).toMatch(/record only/)
    const [b] = onJob(a.all().bills, j.id)
    expect(b).toMatchObject({ net_pence: 1000, vat_pence: 200, record_only: true })
    expect(a.all().files[b.file_id!]).toBeTruthy()
    // the same one again is most likely the same piece of paper
    const twice = await a.run('cp_cost', { do: 'add', what: 'receipt', job: j.number, supplier: 'volt & co wholesale', number: 'vc 1', total: 12, paid: 'card' })
    expect(twice.text).toMatch(/is there already/)
    expect(onJob(a.all().bills, j.id).length).toBe(1)
    const counts = await a.run('cp_cost', { do: 'change', id: refIn(told, 'b'), record_only: false })
    expect(counts.wrong, counts.text).toBeFalsy()
    expect(onJob(a.all().bills, j.id)[0].record_only).toBe(false)
  })
  it('reads what is still to be bought for every job, and marks several of them in one go', async () => {
    const told = await a.run('cp_read', { what: 'materials' })
    expect(told.text).toMatch(/^Required, \d+ materials, £[\d.,]+ before VAT:\nCP-/)
    for (const part of [/\nOn order, \d+ materials/, /\nTo return, 1 material/, /next visit (today|tomorrow|[A-Z])/]) expect(told.text).toMatch(part)
    const needed = Object.values(a.all().materials).filter((m) => m.state === 'needed')
    const one = await a.run('cp_read', { what: 'materials', state: 'Required', words: 'battery pack' })
    const ids = [...one.text.matchAll(/m:[0-9a-f-]{6,}/g)].map((m) => m[0])
    expect(ids.length).toBe(needed.filter((m) => /battery pack/.test(m.name)).length)
    expect(ids.length).toBeGreaterThan(1)
    const put = await a.run('cp_cost', { do: 'change', ids, state: 'ordered' })
    expect(put.wrong, put.text).toBeFalsy()
    expect(put.text).toMatch(/^On order now:/)
    expect(put.did).toBe(`${ids.length} materials: on order`)
    expect(Object.values(a.all().materials).filter((m) => m.state === 'needed').length).toBe(needed.length - ids.length)
    expect((await a.run('cp_cost', { do: 'change', ids, state: 'ordered' })).text).toMatch(/Nothing about it was different/)
    await a.undo()
    expect(Object.values(a.all().materials).filter((m) => m.state === 'needed').map((m) => m.id)).toEqual(needed.map((m) => m.id))
    // what has gone back to the supplier is not on the job any more
    const spare = refIn(await a.run('cp_read', { what: 'materials', state: 'To return' }), 'm')
    expect((await a.run('cp_cost', { do: 'remove', ids: [spare] })).text).toMatch(/^Taken out:/)
    expect((await a.run('cp_read', { what: 'materials', state: 'To return' })).text).toBe('There are none like that.')
    await a.undo()
    expect((await a.run('cp_read', { what: 'materials', state: 'To return' })).text).toContain(spare)
    expect((await a.run('cp_cost', { do: 'change', ids })).text).toMatch(/NOT done\. Say how they stand now/)
  })
  it('prices miles at the company’s rate, and approves what somebody claimed', async () => {
    const told = await a.run('cp_cost', { do: 'add', what: 'expense', kind: 'mileage', miles: 40, job: 'none', note: 'To the wholesaler' })
    expect(Object.values(a.all().costs).find((c) => c.note === 'To the wholesaler')).toMatchObject({ pence: 1800, miles: 40, job_id: null, state: 'agreed', staff_id: a.me.id })
    expect(told.text).toMatch(/at £0\.45 a mile/)
    const list = await a.run('cp_read', { what: 'expenses', state: 'Awaiting approval' })
    const ref = refIn(list, 'e')
    const id = Object.keys(a.all().costs).find((k) => k.endsWith(ref.slice(2)))!
    expect((await a.run('cp_cost', { do: 'decline', id: ref })).text).toMatch(/Say why/)
    await a.run('cp_cost', { do: 'approve', id: ref })
    expect(a.all().costs[id].state).toBe('agreed')
    await a.run('cp_cost', { do: 'paid', id: ref })
    expect(a.all().costs[id].state).toBe('paid')
  })
})

describe('money', () => {
  it('invoices everything by the hour that has not been, and takes all that is owed', async () => {
    const { standingOf } = await import('../../certiphase/model/charge')
    const j = hourly()
    const due = standingOf(a.all(), j.id)!.due
    expect(due.net).toBeGreaterThan(0)
    const put = await a.run('cp_money', { do: 'invoice', job: HOURLY })
    expect(put.wrong, put.text).toBeFalsy()
    expect(put.text).toMatch(/nothing has been sent to anybody/)
    expect(standingOf(a.all(), j.id)!.due.net).toBe(0)
    expect((await a.run('cp_money', { do: 'invoice', job: HOURLY })).text).toMatch(/nothing on .* to invoice/)
    const paid = await a.run('cp_money', { do: 'payment', job: HOURLY })
    expect(paid.text).toMatch(/That is all of it/)
    expect(a.all().money[j.id].paid_on).toBeTruthy()
    await a.undo()
    expect(standingOf(a.all(), j.id)!.due).toEqual(due)
    expect(a.all().money[j.id].paid_on).toBeNull()
  })
  it('says by when an invoice is to be paid, and what it is for', async () => {
    const j = jobs().find((x) => x.status === 'finished' && a.all().money[x.id]?.basis === 'price' && !a.all().money[x.id].invoiced_on)!
    const told = await a.run('cp_money', { do: 'invoice', job: j.number, due: day(30), words: 'Two double sockets in the garage' })
    expect(a.all().money[j.id]).toMatchObject({ invoiced_on: day(0), due_on: day(30), invoice_words: 'Two double sockets in the garage' })
    expect(told.text).toMatch(/to be paid by/)
    await a.run('cp_money', { do: 'change', id: 'invoice', job: j.number, due: day(7) })
    expect(a.all().money[j.id].due_on).toBe(day(7))
    await a.undo()
    expect(a.all().money[j.id].invoiced_on).toBeNull()
  })
  it('invoices an agreed price once', async () => {
    const j = jobs().find((x) => x.status === 'finished' && a.all().money[x.id]?.basis === 'price' && !a.all().money[x.id].invoiced_on)!
    await a.run('cp_money', { do: 'invoice', job: j.number })
    expect(a.all().money[j.id]).toMatchObject({ invoice_pence: a.all().money[j.id].quote_pence, invoiced_on: day(0) })
    expect((await a.run('cp_money', { do: 'invoice', job: j.number })).text).toMatch(/was invoiced on/)
    await a.undo()
    expect(a.all().money[j.id].invoiced_on).toBeNull()
  })
})

describe('a job that was done already, and a quote', () => {
  // the day is worked out once the clock has been set
  const done = () => ({ do: 'already_done', title: 'Shower circuit', about: 'New 10 mm² supply and a 50 A pull switch.', new_client: { name: 'Mr Ian Boyd', address: '9 Canal Row, Leeds LS2 8JB' }, day: day(-2), worked: [{ hours: 4 }, { who: 'Sam', hours: 3.5 }], used: [{ name: '10 mm² cable', qty: 12, unit: 'm', price: 3.2 }], price: { pounds: 380 } })
  it('goes in as completed with its hours and materials, is invoiced, and comes out whole', async () => {
    const count = () => ['jobs', 'clients', 'times', 'materials', 'money', 'visits'].map((t) => Object.keys(a.all()[t as 'jobs']).length)
    const before = count()
    const told = await a.run('cp_job', { ...done(), invoice: true })
    expect(told.wrong, told.text).toBeFalsy()
    const j = jobs().find((x) => x.title === 'Shower circuit')!
    expect(j).toMatchObject({ status: 'finished', about: done().about, staff: [a.me.id, a.person('Sam')] })
    expect(dayOf(j.finished_at!)).toBe(day(-2))
    expect(onJob(a.all().times, j.id).map((t) => [t.staff_id, t.state, (Date.parse(t.ends!) - Date.parse(t.starts)) / 3600000])).toEqual([[a.me.id, 'agreed', 4], [a.person('Sam'), 'agreed', 3.5]])
    expect(onJob(a.all().materials, j.id)).toMatchObject([{ qty: 12, unit: 'm', pence: 320, state: 'used' }])
    expect(onJob(a.all().visits, j.id)).toEqual([])
    expect(a.all().money[j.id]).toMatchObject({ quote_pence: 38000, invoice_pence: 38000, invoiced_on: day(0) })
    expect(told.text).toContain(j.number)
    expect(told.text).toMatch(/has not been sent/)
    expect(told.made).toBe(`cp-job_money-${j.id}`)
    const back = await a.undo()
    expect(back.wrong, back.text).toBeFalsy()
    expect(count()).toEqual(before)
  })
  it('says what was left out, and does not invoice for nothing', async () => {
    const told = await a.run('cp_job', { do: 'already_done', about: 'Swapped a broken light switch', invoice: true })
    expect(told.wrong, told.text).toBeFalsy()
    expect(told.text).toMatch(/Not put in: who it was for, a price, anybody’s hours, any materials/)
    expect(told.text).toMatch(/NOT invoiced/)
    expect((await a.run('cp_job', { ...done(), day: day(3) })).text).toMatch(/has not come yet/)
  })
  const lamps = { do: 'new', title: 'Garden lighting', client: 'Patel', lines: [{ words: 'Spike lights, fitted', qty: 6, pounds: 45 }, { words: 'Discount', pounds: -20 }], vat_rate: 20 }
  it('is written for a client, put right, and becomes a job once it is accepted', async () => {
    const told = await a.run('cp_quote', lamps)
    expect(told.wrong, told.text).toBeFalsy()
    const q = () => Object.values(a.all().quotes).find((x) => x.title === 'Garden lighting')!
    expect(q()).toMatchObject({ state: 'draft', vat_rate: 20, lines: [{ qty: 6, pence: 4500 }, { qty: 1, pence: -2000 }] })
    expect(told.text).toMatch(/£250 before VAT, £300 with it/)
    expect(told.text).toMatch(/Nothing has been sent/)
    expect(told.made).toBe(`cp-documents-${q().id}`)
    const { number } = q()
    expect((await a.run('cp_read', { what: 'quotes', of: number })).text).toMatch(/6 × Spike lights, fitted · £45/)
    await a.run('cp_quote', { do: 'change', id: number, lines: [{ words: 'Spike lights, fitted', qty: 8, pounds: 45 }] })
    expect(q().lines).toMatchObject([{ qty: 8, pence: 4500 }])
    await a.run('cp_quote', { do: 'sent', id: number })
    expect(q()).toMatchObject({ state: 'sent', sent_on: day(0) })
    a.asks()
    const yes = await a.run('cp_quote', { do: 'accepted', id: number })
    expect(yes.wrong, yes.text).toBeFalsy()
    const j = a.all().jobs[q().job_id!]
    expect(j).toMatchObject({ title: 'Garden lighting', client_id: q().client_id, status: 'new' })
    expect(a.all().money[j.id].quote_pence).toBe(36000)
    expect(yes.text).toContain(j.number)
    await a.undo()
    expect([q().state, q().job_id, a.all().jobs[j.id]]).toEqual(['sent', null, undefined])
    await a.run('cp_quote', { do: 'remove', id: number })
    expect(q()).toBeUndefined()
  })
  it('is for somebody new as well, and says so where the account cannot keep one', async () => {
    const told = await a.run('cp_quote', { ...lamps, client: undefined, new_client: { name: 'Ms Dee Hall' } })
    expect(told.wrong, told.text).toBeFalsy()
    expect(Object.values(a.all().clients).some((c) => c.name === 'Ms Dee Hall')).toBe(true)
    await a.undo()
    expect(Object.values(a.all().clients).some((c) => c.name === 'Ms Dee Hall')).toBe(false)
    const { useCp } = await import('../../certiphase/data/store')
    useCp.setState({ has: [] })
    expect((await a.run('cp_quote', lamps)).text).toMatch(/Set up accounts/)
  })
})

describe('people', () => {
  it('gives a task to whoever is named, and to nobody where that was not said', async () => {
    const n = Object.keys(a.all().todos).length
    expect((await a.run('cp_task', { do: 'new', title: 'Check the ladders' })).text).toMatch(/Say who it is for/)
    expect(Object.keys(a.all().todos).length).toBe(n)
    const put = await a.run('cp_task', { do: 'new', title: 'Check the ladders', who: ['Sam', 'Jess'], every: 'week' })
    const t = Object.values(a.all().todos).find((x) => x.title === 'Check the ladders')!
    expect(t).toMatchObject({ staff: [a.person('Sam'), a.person('Jess')], every: 'week', photo: false, told: true, private: false })
    await a.run('cp_task', { do: 'change', id: refIn(put, 'k'), who: ['everybody'] })
    expect(a.all().todos[t.id].staff).toEqual([])
    // one for themselves needs nothing to show for it, and they can answer it
    const mine = await a.run('cp_task', { do: 'new', title: 'Ring the insurers', who: ['me'] })
    expect((await a.run('cp_task', { do: 'done', id: refIn(mine, 'k') })).wrong).toBeFalsy()
  })
  it('keeps a task private, shares it with whoever is named, and stops', async () => {
    const title = 'Look at a second van'
    const put = await a.run('cp_task', { do: 'new', title, who: ['me'] })
    const id = refIn(put, 'k')
    const is = () => Object.values(a.all().todos).find((x) => x.title === title)!
    expect(put.text).toMatch(/nobody else can see it/)
    expect(is()).toMatchObject({ private: true, staff: [], photo: false })
    expect((await a.run('cp_task', { do: 'change', id, share: ['Priya'] })).text).toMatch(/shared with Priya/)
    expect(is()).toMatchObject({ private: true, staff: [a.person('Priya')] })
    // with somebody else in on it, whoever does it says what was done
    expect((await a.run('cp_task', { do: 'done', id })).text).toMatch(/Ask what was done/)
    await a.run('cp_task', { do: 'change', id, share: [] })
    expect(is()).toMatchObject({ private: true, staff: [] })
    await a.undo()
    expect(is()).toBeUndefined()
    // and straight off, with somebody
    await a.run('cp_task', { do: 'new', title, private: true, who: ['Sam'] })
    expect(is()).toMatchObject({ private: true, staff: [a.person('Sam')], told: true })
    expect((await a.run('cp_task', { do: 'remove', id: `k:${is().id.slice(-6)}` })).wrong).toBeFalsy()
    expect(is()).toBeUndefined()
  })
  it('is never told of a private task that the creator is not in on', async () => {
    const secret = Object.values(a.world.all.todos).find((t) => t.private && t.by_id === a.person('Sam'))!
    for (const x of [{ what: 'tasks' }, { what: 'tasks', who: 'Sam', state: 'all' }, { what: 'today' }]) expect((await a.run('cp_read', x)).text).not.toContain(secret.title)
  })
  it('signs off what somebody has done, or sends it back with the reason', async () => {
    const { toSignOff } = await import('../../certiphase/model/todos')
    const n = toSignOff(a.all(), a.me.id).length
    expect(n).toBeGreaterThan(0)
    const id = `k:${toSignOff(a.all(), a.me.id)[0].todo.id.slice(-6)}`
    expect((await a.run('cp_task', { do: 'return', id })).text).toMatch(/Say what is not right/)
    const back = await a.run('cp_task', { do: 'return', id, note: 'The photo is of another van.' })
    expect(back.wrong, back.text).toBeFalsy()
    expect(toSignOff(a.all(), a.me.id).length).toBe(n - 1)
    await a.undo()
    expect(toSignOff(a.all(), a.me.id).length).toBe(n)
  })
  it('answers a request for leave, and says what is in the calendar then', async () => {
    const l = Object.values(a.all().leave).find((x) => x.state === 'asked')!
    const told = await a.run('cp_leave', { do: 'approve', id: `l:${l.id.slice(-6)}`, anyway: true })
    expect(told.wrong, told.text).toBeFalsy()
    expect(a.all().leave[l.id].state).toBe('agreed')
    await a.undo()
    expect(a.all().leave[l.id].state).toBe('asked')
  })
  it('puts up an announcement, and equipment, and what is wrong with it', async () => {
    const put = await a.run('cp_post', { do: 'new', title: 'Yard shut', text: 'The yard is shut on Friday.', must_read: true })
    expect(Object.values(a.all().posts).find((p) => p.title === 'Yard shut')).toMatchObject({ must_read: true, staff: [] })
    await a.run('cp_post', { do: 'remove', id: refIn(put, 'a') })
    expect(Object.values(a.all().posts).some((p) => p.title === 'Yard shut')).toBe(false)
    expect((await a.run('cp_kit', { do: 'fault', id: 'MFT', fault: 'Will not charge' })).text).toMatch(/More than one fits/)
    await a.run('cp_kit', { do: 'fault', id: 'MFT-0533', fault: 'Will not charge' })
    const k = Object.values(a.all().kit).find((x) => x.ident === 'MFT-0533')!
    expect(k.fault).toBe('Will not charge')
    await a.run('cp_kit', { do: 'repaired', id: 'MFT-0533' })
    expect(a.all().kit[k.id].fault).toBe('')
  })
})

describe('what it is told of', () => {
  it('can be read, every page of it', async () => {
    for (const what of ['today', 'jobs', 'calendar', 'hours', 'clients', 'certificates', 'tasks', 'materials', 'bills', 'expenses', 'money', 'leave', 'notices', 'documents', 'equipment', 'people']) {
      const told = await a.run('cp_read', { what })
      expect(told.wrong, `${what}: ${told.text}`).toBeFalsy()
      expect(told.text.length, what).toBeGreaterThan(20)
      expect(told.text.length, what).toBeLessThan(33_000)
      expect(told.text, what).not.toMatch(/undefined|NaN|\[object|Invalid/)
    }
    for (const j of jobs()) {
      const told = await a.run('cp_read', { what: 'job', of: j.number })
      expect(told.wrong, told.text).toBeFalsy()
      expect(told.text).toContain(j.number)
      expect(told.text, j.number).not.toMatch(/undefined|NaN|\[object|Invalid/)
    }
  })
  it('does not say why somebody is off', async () => {
    const jess = a.person('Jess')
    await a.run('cp_leave', { do: 'add', who: 'Jess', kind: 'sick', from: day(0), anyway: true })
    expect(Object.values(a.all().leave).some((l) => l.staff_id === jess && l.kind === 'sick')).toBe(true)
    for (const what of ['today', 'calendar', 'leave']) {
      const { text } = await a.run('cp_read', { what })
      expect(text, what).toContain('Jess')
      expect(text, what).not.toMatch(/sick|\bill\b|unwell/i)
    }
  })
})
