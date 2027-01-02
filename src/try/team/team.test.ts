import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Tables as Account } from '../../tour/server'
import { MADE_UP } from '../../account/state'
import type { Host } from '../../certiphase/host'
import type { Backend } from '../../certiphase/data/backend'
import { CREW } from '../../certiphase/data/rights'
import type { Op } from '../../certiphase/data/rules'
import { addFile, handOver } from '../../certiphase/data/files'
import { book, move } from '../../certiphase/data/acts'
import { add, set, start, sync, theHost, useCp } from '../../certiphase/data/store'
import { isOurs, pageOf } from '../../certiphase/model/feedback'
import { picturesIn, worksOf } from '../../certiphase/model/scenes'
import { type All, nothing, type Table, type Tables as Rows, TABLES } from '../../certiphase/model/types'
import { addDays, addMonths } from '../../certiphase/model/when'
import { startNav, useNav } from '../../certiphase/ui/nav'
import { sendFile } from '../../platform/send'
import { backendFor, everybody } from './backend'
import { company } from './company'
import { CAN, does } from './does'
import { ALEX, forget, JESS, no, PRIYA, putBy, SAM, team, TOM } from './now'
import { madeUp } from './pictures'
import { TEAM_TASKS } from './tasks'
import { enterTeam, goTo, hostOf, leaveTeam, settled, watch } from './visit'

vi.mock('../../platform/send', () => ({ sendFile: vi.fn(() => Promise.resolve('saved')) }))

const NONE = {} as Account
/** Something that is not there yet. */
const no_ = (n: number) => no(0xffff00 + n)
const lacks = (id: string) => TEAM_TASKS.find((t) => t.id === id)!.worked!(NONE, NONE)
/** Awkward ones: bank holidays, a Sunday late at night, a leap day before anybody is up, the ends of months, the days that the clocks change. */
const DAYS = ['2027-01-01T10:00', '2027-02-28T23:30', '2028-02-29T06:15', '2027-10-31T17:45', '2026-12-25T00:10', '2026-12-29T16:40', '2027-03-28T12:00', '2027-05-31T08:05']

afterEach(async () => {
  await leaveTeam()
  forget()
  vi.useRealTimers()
})

describe('the made-up company', () => {
  it('has nobody and nothing in it that could be real', () => {
    for (const day of DAYS) {
      const world = company(new Date(day))
      // which side of the app something was said about is told by its name, and that is all that goes by it
      const everything = JSON.stringify([world.all, [...world.there], world.feedback.map((x) => ({ ...x, place: pageOf(x.place) }))])
      const ids = Object.values(world.all).flatMap((t) => Object.keys(t))
      expect(ids.length).toBeGreaterThan(600)
      // the marks that go by what they are about are numbered by the section. What they are about is numbered like the rest
      expect(Object.values(world.all).flatMap((t) => Object.values(t)).filter((r) => !JSON.stringify(r).includes(MADE_UP))).toEqual([])
      expect(ids.filter((id) => !id.startsWith(MADE_UP)).length).toBeLessThan(15)
      expect([...everything.matchAll(/[\w.+-]+@([\w.-]+)/g)].map((m) => m[1]).filter((at) => !at.endsWith('.example'))).toEqual([])
      // the end of somebody's mark can be all figures as well
      expect([...everything.replace(/[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/g, '').matchAll(/\b0\d[\d ]{8,12}\d\b/g)].map((m) => m[0]).filter((n) => !n.startsWith('01632 960'))).toEqual([])
      expect([...everything.matchAll(/\b[A-Z]{1,2}\d{1,2}[A-Z]? \d([A-Z]{2})\b/g)].map((m) => m[1]).filter((end) => !/^[XY]{2}$/.test(end))).toEqual([])
      expect(everything).not.toMatch(/certiphase/i)
    }
  })
  it('has something that is due again soon and something that is late, whatever day it is, and nothing that never is', () => {
    for (const day of DAYS) {
      const today = day.slice(0, 10)
      const certs = Object.values(company(new Date(day)).all.certs)
      const due = certs.flatMap((c) => c.next_on ?? [])
      expect([day, due.filter((d) => d < today).length, due.filter((d) => d > today && d <= addDays(today, 90)).length > 0]).toEqual([day, 1, true])
      expect(certs.filter((c) => /Minor/.test(c.kind)).map((c) => c.next_on)).toEqual(certs.filter((c) => /Minor/.test(c.kind)).map(() => null))
      const lights = certs.filter((c) => /Emergency/.test(c.kind))
      expect(lights.length).toBeGreaterThan(0)
      expect(lights.map((c) => c.next_on)).toEqual(lights.map((c) => addMonths(c.issued_on!, 12)))
    }
  })
  it('has a job in it that was made on a build, with the first scene of it done', async () => {
    const world = company()
    const [work, ...others] = Object.values(world.all.jobs).filter((j) => j.explain).flatMap((j) => worksOf(Object.values(world.all.scenes), j.id))
    expect([others, work.scenes.length, work.done, work.closed]).toEqual([[], 3, 1, false])
    const sams = backendFor(world, { id: SAM, boss: false }, () => false)
    for (const s of work.scenes)
      for (const path of picturesIn(s)) {
        const drawn = await (await sams.getFile(path)).text()
        // a picture that says the same of something twice is not shown at all
        const twice = [...drawn.matchAll(/<\w+( [^>]*)?>/g)].filter(([tag]) => { const said = [...tag.matchAll(/ ([\w-]+)="/g)].map((m) => m[1]); return new Set(said).size !== said.length })
        expect([path, drawn.length > 500, twice.map(([tag]) => tag)]).toEqual([path, true, []])
      }
    // somebody who is not on it has none of it
    expect((await backendFor(world, { id: TOM, boss: false }, () => false).pull()).rows.scenes).toBeUndefined()
  })
  it('opens on a picture or a paper wherever there is one', async () => {
    const { all } = company()
    const paths = [...new Set(Object.values(all.files).map((f) => f.path))]
    const lost: string[] = []
    // the certificates are all made in the same way
    for (const p of [...paths.filter((x) => !x.startsWith('made-up/cert/')), ...paths.filter((x) => x.startsWith('made-up/cert/')).slice(0, 3)]) if (!(await madeUp(p, all))?.size) lost.push(p)
    expect(lost).toEqual([])
    expect(await madeUp('company/job/photo.jpg', all)).toBeUndefined()
  })
  it('refuses what the real one would, in the same words', async () => {
    const world = company()
    const sams = backendFor(world, { id: SAM, boss: false }, () => false)
    const alexs = backendFor(world, { id: ALEX, boss: true }, () => false)
    const was = world.all
    const { times, jobs, handovers } = world.all
    const agreed = Object.values(times).find((t) => t.staff_id === SAM && t.state === 'agreed')!
    const others = Object.values(jobs).find((j) => !j.staff.includes(SAM))!
    const no: [Op, RegExp][] = [
      [{ id: '1', do: 'set', t: 'pay', key: SAM, row: { hour_pence: 9900 } }, /You do not have permission/],
      [{ id: '2', do: 'set', t: 'times', key: agreed.id, row: { note: 'Longer' } }, /You do not have permission/],
      [{ id: '3', do: 'add', t: 'notes', key: no_(1), row: { job_id: others.id, text: 'Not on it' } }, /You do not have permission/],
      [{ id: '4', do: 'add', t: 'jobs', key: no_(2), row: { title: 'One for somebody else', staff: [TOM] } }, /You do not have permission/],
      [{ id: '5', do: 'set', t: 'jobs', key: Object.values(jobs).find((j) => j.staff.includes(SAM))!.id, row: { title: 'Another name' } }, /You do not have permission/],
      [{ id: '6', do: 'del', t: 'handovers', key: Object.values(handovers).find((h) => h.signed_at)!.id }, /kept as a record/],
    ]
    // somebody who has only this half of the app makes no jobs, quotes or invoices
    for (const op of [{ id: '7', do: 'add', t: 'jobs', key: no_(3), row: { title: 'One of my own', staff: [TOM] } }, { id: '8', do: 'add', t: 'quotes', key: no_(4), row: { title: 'A price of my own' } }] as Op[]) await expect(backendFor(world, { id: TOM, boss: false }, () => false).send(op)).rejects.toThrow(/You do not have permission/)
    for (const [op, words] of no) await expect(sams.send(op), `${op.do} ${op.t}`).rejects.toThrow(words)
    await expect(sams.accounts()).rejects.toThrow('Only the creator can do that.')
    expect(world.all).toBe(was)
    expect(Object.keys((await sams.pull()).rows)).not.toEqual(expect.arrayContaining(['client_notes']))
    expect(Object.keys((await alexs.pull()).rows)).toEqual(expect.arrayContaining(['money', 'payments', 'pay']))
    await alexs.give(JESS, { eproject: true, certiphase: false })
    expect(everybody(world).find((a) => a.id === JESS)).toMatchObject({ certiphase: false, eproject: true })
    expect((await alexs.invite({ email: 'jamie@carter.example', name: 'Jamie Reid', link: true })).link).toMatch(/^https:\/\/made-up\.example\//)
  })

  it('gives somebody who works there no more than the real one does, and the creator all of it', async () => {
    const world = company()
    const { all } = world
    const has = async (id: string) => {
      const { rows } = await backendFor(world, { id, boss: id === ALEX }, () => false).pull()
      return Object.fromEntries(TABLES.map((t) => [t, Object.fromEntries((rows[t] ?? []).map((r) => [r.id, r]))])) as unknown as All
    }
    const boss = await has(ALEX)
    // what somebody else has been told is theirs, and so is a task that they have kept to themselves: not even the creator is sent that
    const own = Object.values(all.todos).filter((t) => t.private && t.by_id !== ALEX && !t.staff.includes(ALEX))
    expect(own.length).toBeGreaterThan(0)
    for (const t of own) expect(boss.todos[t.id]).toBeUndefined()
    for (const t of TABLES) if (t !== 'alerts') expect(Object.keys(boss[t]).length, t).toBe(Object.keys(all[t]).length - (t === 'todos' ? own.length : 0))
    // there is some of each for the creator to see
    for (const t of ['money', 'rates', 'client_notes', 'withheld'] as Table[]) expect(Object.keys(all[t]).length, t).toBeGreaterThan(0)
    let kept = 0
    for (const who of [SAM, PRIYA, TOM, JESS]) {
      const got = await has(who)
      for (const t of ['client_notes', 'withheld'] as Table[]) expect([t, Object.keys(got[t])]).toEqual([t, []])
      // what is charged for a job is for those of them who have both halves of the app, and only on the jobs that they are on
      for (const t of ['money', 'payments', 'charges'] as Table[]) {
        const on = Object.values(all[t] as Record<string, { id: string; job_id?: string }>).filter((r) => who === SAM && all.jobs[r.job_id ?? r.id].staff.includes(SAM))
        expect([t, Object.keys(got[t]).sort()]).toEqual([t, on.map((r) => r.id).sort()])
      }
      expect(Object.values(got.money).filter((m) => m.notes)).toEqual([])
      expect(Object.values(got.quotes).filter((q) => who !== SAM || !(q.by_id === SAM || got.jobs[q.job_id ?? '']))).toEqual([])
      // their own rates, if they are shown what they are paid at all, and never what they cost
      expect(new Set(Object.values(got.rates).map((r) => r.staff_id))).toEqual(new Set(all.pay[who].shown ? [who] : []))
      expect([...Object.values(got.rates), ...Object.values(got.pay)].filter((r) => r.cost_pence)).toEqual([])
      // not that there is no price, but that there is one they are not told of: it is not sent at all
      for (const m of Object.values(got.materials)) expect([m.name, m.pence]).toEqual([m.name, m.by_id === who ? all.materials[m.id].pence : undefined])
      for (const b of Object.values(got.bills)) {
        expect([b.number, b.net_pence, b.vat_pence]).toEqual([b.number, ...(b.by_id === who ? [all.bills[b.id].net_pence, all.bills[b.id].vat_pence] : [undefined, undefined])])
        if (b.by_id !== who) expect([b.file_id && got.files[b.file_id], b.pages.filter((p) => got.files[p])]).toEqual([b.file_id && undefined, []])
      }
      kept += [...Object.values(got.materials), ...Object.values(got.bills)].filter((r) => r.by_id !== who).length
      expect(Object.values(got.costs).filter((c) => c.staff_id !== who)).toEqual([])
    }
    // and there is some for them to see that they are not told of
    expect(kept).toBeGreaterThan(3)
  })
  it('tells an employee what materials cost once the creator has said so', async () => {
    const world = company()
    const [sams, alexs] = [backendFor(world, { id: SAM, boss: false }, () => false), backendFor(world, { id: ALEX, boss: true }, () => false)]
    const s = Object.values(world.all.settings)[0]
    const theirs = async () => (await sams.pull()).rows.materials!.filter((m) => m.by_id !== SAM).map((m) => m.pence)
    // how many there are goes by which jobs they are on that day
    const before = await theirs()
    expect([before.length > 0, before.every((p) => p === undefined)]).toEqual([true, true])
    await alexs.send({ id: '1', do: 'set', t: 'settings', key: s.id, row: { data: { ...s.data, costs_seen: true } } })
    const after = await theirs()
    expect(after).toContain(6450)
    expect([after.length, after.every((p) => typeof p === 'number')]).toEqual([before.length, true])
    // which is not to say what the creator has noted about the money
    expect((await sams.pull()).rows.money!.filter((m) => m.notes)).toEqual([])
  })

  it('has something said about the app where the creator looks for it', () => {
    expect(company().feedback.length).toBeGreaterThan(0)
    for (const x of company().feedback) expect(isOurs(x)).toBe(true)
  })
})

describe('what somebody who works there may do', () => {
  it('is what the rules of the database say, list by list', () => {
    const sql = Object.entries(import.meta.glob('../../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, text]) => text)
      .join('\n')
    const DOES = { insert: 'add', update: 'set', delete: 'del' } as const
    const theirs = [...sql.matchAll(/create policy "[^"]+" on public\.cp_(\w+) for (insert|update|delete) to authenticated/g)].map((m) => `${m[1]} ${DOES[m[2] as 'insert']}`)
    // whoever asked for a task signs it off, or thinks better of it, under the one rule
    if (/create policy "sign off what you asked for" on public\.cp_passes for all/.test(sql)) theirs.push('passes add', 'passes set', 'passes del')
    // a fault is reported through a function of its own
    expect([...new Set([...theirs, 'kit set'])].sort()).toEqual(Object.entries(CREW).flatMap(([t, how]) => Object.keys(how).map((d) => `${t} ${d}`)).sort())
    expect(theirs.length).toBeGreaterThan(35)
  })
})

describe('what there is to try in it', () => {
  it('is all named, told in whole sentences and in an order that works', () => {
    const ids = TEAM_TASKS.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const [i, t] of TEAM_TASKS.entries()) {
      expect(t.id.startsWith(`${t.who}/`), t.id).toBe(true)
      expect(t.name, t.id).toMatch(/^[A-Z].*[^.!]$/)
      expect(t.say, t.id).toMatch(/^[A-Z][^!]*\.$/)
      expect(`${t.name} ${t.say}`, t.id).not.toMatch(/sandbox|mock|dummy|fixture|please|AI\b/i)
      expect(t.go, t.id).toBeTypeOf('function')
      // what waits for somebody else is after it, and is somebody else's
      if (t.after) expect([ids.indexOf(t.after) > -1, ids.indexOf(t.after) < i, t.after.startsWith(t.who)], t.id).toEqual([true, true, false])
    }
    expect(TEAM_TASKS.filter((t) => t.run).map((t) => t.id).sort()).toEqual([...CAN].sort())
    // whatever is not told by looking has to be pressed, or says for itself when it goes wrong
    expect(TEAM_TASKS.filter((t) => !t.worked).map((t) => t.id)).toEqual(['employee/coming', 'employee/find', 'certiphase/tell', 'certiphase/file', 'certiphase/send', 'certiphase/income', 'certiphase/reports', 'certiphase/wages', 'certiphase/training', 'certiphase/find'])
  })
  it('has not gone through before anybody has been there', () => {
    for (const t of TEAM_TASKS) if (t.worked) expect(t.worked(NONE, NONE), t.id).toMatch(/^[A-Z].*\.$/)
  })
  it.each(DAYS.slice(0, 5))('goes through, every one, on %s', async (day) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(day) })
    const wrong: string[] = []
    let who: string | undefined
    for (const t of TEAM_TASKS) {
      if (t.who !== who) {
        await enterTeam(t.who as 'employee')
        who = t.who
      }
      if (!t.run) continue
      if (t.worked && !t.worked(NONE, NONE)) wrong.push(`${t.id}: it had gone through before anything was done`)
      vi.setSystemTime(Date.now() + 20_000)
      const how = await t.run().then(() => t.worked?.(NONE, NONE), (e: Error) => e.message)
      if (how) wrong.push(`${t.id}: ${how}`)
    }
    expect(wrong).toEqual([])
    await leaveTeam()
    // what was put in is numbered as the rest is, so that the real account would have none of it. What the section itself numbers stays with it
    expect(Object.keys(team.world!.all.staff).filter((id) => !id.startsWith(MADE_UP))).toEqual([])
  })
  it('counts what is done with something that has only just been put in, and not the putting in', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T09:40') })
    const does = (id: string) => TEAM_TASKS.find((t) => t.id === id)!.run!()
    const fresh = <T extends Table>(t: T) => Object.values(useCp.getState().all[t]).filter((r) => !team.was!.all[t][r.id]) as unknown as Rows[T][]
    const later = () => vi.setSystemTime(Date.now() + 20_000)
    // what Sam has just sent in is the first that anybody would check
    await enterTeam('employee')
    await does('employee/bill')
    await enterTeam('certiphase')
    const [sent] = fresh('bills')
    expect([sent.by_id, lacks('certiphase/bill')]).toEqual([SAM, 'No invoice has been checked.'])
    set('bills', sent.id, { state: 'checked' })
    await settled()
    expect(lacks('certiphase/bill')).toBeUndefined()
    // the job for somebody new is given its day as it is put in, and is then the one to move
    await does('certiphase/job')
    expect([lacks('certiphase/job'), lacks('certiphase/give'), lacks('certiphase/move')]).toEqual([undefined, 'No waiting job has been given a day.', 'No visit has been moved.'])
    later()
    const [visit] = fresh('visits')
    move(visit, addDays(visit.starts.slice(0, 10), 1))
    await settled()
    expect(lacks('certiphase/move')).toBeUndefined()
    // one that is put in without a day waits for it
    const [{ client_id }] = fresh('jobs')
    const id = add('jobs', { title: 'A socket in the hall', kind: 'Kitchen or bathroom', client_id, about: '', access: '', due_on: null, urgent: false, staff: [] })
    later()
    expect(lacks('certiphase/give')).toBe('No waiting job has been given a day.')
    book({ job_id: id, starts: '2027-01-05T13:00:00.000Z', ends: '2027-01-05T15:00:00.000Z', staff: [SAM] })
    await settled()
    expect(lacks('certiphase/give')).toBeUndefined()
    // and so is somebody who has just been taken on the one to pay, and to give the other side of the app
    await does('certiphase/person')
    expect([lacks('certiphase/pay'), lacks('certiphase/access')]).toEqual(['Nobody’s pay has been changed.', 'Nobody’s access has been changed.'])
    const [{ id: jamie }] = fresh('staff')
    add('rates', { staff_id: jamie, from_on: '2026-12-29', hour_pence: 1250, cost_pence: 0 })
    await settled()
    expect(lacks('certiphase/pay')).toBeUndefined()
    await theHost().backend.give(jamie, { eproject: true })
    await sync()
    expect(lacks('certiphase/access')).toBeUndefined()
  })
  it('is never done by itself as the other of the two', async () => {
    await enterTeam('employee')
    await expect(does('certiphase/job')).rejects.toThrow('The one who does that is not there.')
    expect(lacks('certiphase/job')).toBe('There is no new job.')
  })
  it('has it said in the name of any file that is saved', async () => {
    await enterTeam('certiphase')
    const hours = new Blob(['Name,Hours'], { type: 'text/csv' })
    await handOver(hours, 'Payroll 2026-12-21 to 2026-12-27.csv')
    expect(vi.mocked(sendFile).mock.calls.map(([blob, name]) => [blob === hours, name])).toEqual([[true, 'Made up - Payroll 2026-12-21 to 2026-12-27.csv']])
  })
  it('is told from one of them to the other', async () => {
    await enterTeam('employee')
    add('leave', { staff_id: SAM, kind: 'holiday', from_on: '2027-06-07', to_on: '2027-06-08', from_half: false, to_half: false, note: '', file_id: null, state: 'asked' })
    await enterTeam('certiphase')
    expect([useCp.getState().me.id, lacks('employee/leave')]).toEqual([ALEX, undefined])
    const { leave, alerts } = useCp.getState().all
    const asked = Object.values(leave).find((l) => l.from_on === '2027-06-07')!
    expect(Object.values(alerts).some((a) => a.ref === asked.id)).toBe(true)
    expect(lacks('certiphase/leave')).toBe('Sam’s day off has not been answered.')
    set('leave', asked.id, { state: 'declined', reply: 'We are short that week' })
    await settled()
    expect(lacks('certiphase/leave')).toBeUndefined()
    await enterTeam('employee')
    expect(useCp.getState().all.leave[asked.id]).toMatchObject({ state: 'declined', reply: 'We are short that week' })
  })
  it('says why something did not go through', async () => {
    await enterTeam('employee')
    set('pay', SAM, { hour_pence: 9900 })
    await expect(settled()).rejects.toThrow('You do not have permission to make that change, so it has been undone.')
    await expect(settled()).resolves.toBeUndefined()
    expect(team.world!.all.pay[SAM].hour_pence).not.toBe(9900)
  })
  it('opens where they were to be taken, and anybody else on their own first page', async () => {
    // as it is inside somebody else's page, where the browser's own steps are left alone
    vi.stubGlobal('window', { top: {}, self: {} })
    vi.stubGlobal('addEventListener', () => {})
    vi.stubGlobal('removeEventListener', () => {})
    const opened = (id: string) => {
      startNav(id)()
      return useNav.getState().at.page
    }
    await enterTeam('certiphase')
    await goTo({ page: 'leave' })
    expect(opened(ALEX)).toBe('leave')
    await enterTeam('employee')
    expect(opened(SAM)).toBe('home')
    // once it is on the screen it is gone to as from any button on it
    team.shown = Date.now() - 1000
    await goTo({ page: 'kit' })
    team.shown = undefined
    expect(useNav.getState().at.page).toBe('kit')
    expect(opened(SAM)).toBe('home')
    vi.unstubAllGlobals()
  })
})

/** Somebody who is not made up, with a company of their own, and how often it was asked for. */
function real() {
  const asked = { n: 0 }
  const backend = { pull: () => (asked.n++, Promise.resolve({ at: '2026-12-28T00:00:00Z', rows: {}, counts: {} })), send: () => (asked.n++, Promise.resolve()), tidy: async () => {} } as unknown as Backend
  return { asked, host: { me: { id: 'b1f1a1c2-0000-4000-9000-0000000000aa', name: 'Kim', email: 'kim@example.com', boss: true }, backend, signOut: () => {} } as unknown as Host }
}

describe('light and dark', () => {
  it('is as the app around it has it, whoever it was that changed it, and the creator’s own is not touched', async () => {
    const { stepAside, useStore } = await import('../../model/store')
    const own = () => useStore.getState().settings.theme
    const was = own()
    const other = was === 'dark' ? 'light' : 'dark'
    const alex = hostOf('certiphase').theme!
    // nobody has gone in, so what is there is the creator's
    alex.set(other)
    expect([own(), alex.now()]).toEqual([was, was])
    const { back } = await stepAside()
    try {
      alex.set(other)
      expect([own(), alex.now(), hostOf('employee').theme!.now()]).toEqual([other, other, other])
      // on the app's own pages, by somebody else
      useStore.getState().setSettings((s) => void (s.theme = was))
      expect(hostOf('certiphase').theme!.now()).toBe(was)
      alex.set(other)
    } finally {
      await back()
    }
    expect([own(), hostOf('certiphase').theme!.now()]).toEqual([was, was])
  })
})

describe('coming out of it', () => {
  it('leaves nobody there, and takes nothing more from them', async () => {
    await enterTeam('employee')
    const { send } = hostOf('employee').backend
    await leaveTeam()
    expect([useCp.getState().me.id, Object.values(useCp.getState().all).flatMap((t) => Object.keys(t))]).toEqual([no(0), []])
    const was = team.world!.all
    // a photo that was still being made smaller as they stopped
    const f = new File(['x'], 'late.jpg', { type: 'image/jpeg' })
    await addFile({ full: f, small: f, name: 'late.jpg' }, { job_id: no(99) }, 'during')
    add('notes', { job_id: no(99), text: 'Written too late' })
    await new Promise((done) => setTimeout(done, 60))
    expect(team.world!.all).toBe(was)
    await expect(send({ id: '1', do: 'add', t: 'notes', key: no(98), row: { job_id: no(99), text: 'Later still' } })).rejects.toThrow('You have stopped being them')
  })
  it('is put by while everything is gone through, and is there again afterwards as it was left', async () => {
    await enterTeam('employee')
    await does('employee/out')
    const left = team.world
    await leaveTeam()
    const back = putBy()
    await enterTeam('employee')
    expect(team.world).not.toBe(left)
    expect(lacks('employee/out')).toBe('You are still clocked in.')
    await leaveTeam()
    back()
    await enterTeam('employee')
    expect(team.world).toBe(left)
    expect(lacks('employee/out')).toBeUndefined()
  })
  it('begins again as it was at first', async () => {
    await enterTeam('employee')
    add('leave', { staff_id: SAM, kind: 'holiday', from_on: '2027-06-07', to_on: '2027-06-07', from_half: false, to_half: false, note: '', file_id: null, state: 'asked' })
    await leaveTeam()
    expect(lacks('employee/leave')).toBeUndefined()
    forget()
    await enterTeam('employee')
    expect(lacks('employee/leave')).toBe('No time off has been asked for.')
  })
  it('never lets the real company be opened in the same page: that is loaded again first', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    await enterTeam('employee')
    watch()
    await leaveTeam()
    const kim = real()
    await start(kim.host)
    await vi.waitFor(() => expect(reload).toHaveBeenCalled())
    expect([kim.asked.n, useCp.getState().me.id]).toEqual([0, no(0)])
    vi.unstubAllGlobals()
  })
})

describe('what it brings with it', () => {
  const sources = import.meta.glob('./*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('is fetched only when somebody goes in: the list of what there is to try is small', () => {
    const brings = [...sources['./tasks.ts'].matchAll(/^import (?!type )[^\n]*from '([^']+)'/gm)].map((m) => m[1])
    expect(brings.sort()).toEqual(['../../certiphase/model/when', './now'])
    expect([...sources['./now.ts'].matchAll(/^import (?!type )[^\n]*from '([^']+)'/gm)].map((m) => m[1])).toEqual(['../../account/state'])
  })
  it('has no way to the account in it', () => {
    for (const [file, text] of Object.entries(sources)) if (!file.endsWith('.test.ts')) expect(text, file).not.toMatch(/account\/(api|certiphaseLink|Certiphase')|fetch\(|supabase/)
  })
})

// last, as it begins with everything loaded afresh
describe('with nobody made up there', () => {
  it('is never the real company that anything is done to by itself, whatever it is and whoever asks', async () => {
    vi.resetModules()
    const store = await import('../../certiphase/data/store')
    const kim = real()
    await store.start(kim.host)
    await vi.waitFor(() => expect(store.useCp.getState()).toMatchObject({ phase: 'ready', busy: false }))
    const { all } = store.useCp.getState()
    const n = kim.asked.n
    for (const t of TEAM_TASKS) if (t.run) await expect(t.run(), t.id).rejects.toThrow('The one who does that is not there.')
    expect([store.theHost() === kim.host, store.useCp.getState().all === all, store.useCp.getState().queue, kim.asked.n]).toEqual([true, true, [], n])
    await store.stop()
  })
  it('is let go of as soon as no more of it can be sent: what is left is on the device, and goes when it is next opened', async () => {
    vi.resetModules()
    const [store, visit] = await Promise.all([import('../../certiphase/data/store'), import('./visit')])
    const { host } = real()
    await store.start({ ...host, backend: { ...host.backend, send: () => Promise.reject(new Error('There is no signal.')) } })
    store.add('notes', { job_id: no(99), text: 'Own', hidden: false })
    await vi.waitFor(() => expect([store.useCp.getState().online, store.useCp.getState().busy, store.useCp.getState().queue.length]).toEqual([false, false, 1]))
    const from = Date.now()
    await visit.enterTeam('employee')
    expect(Date.now() - from).toBeLessThan(5000)
    expect([store.useCp.getState().me.id, store.useCp.getState().queue]).toEqual([SAM, []])
    await visit.leaveTeam()
  })
  it('is not let go of while photos are still being added to it one after another, with a signal or without', async () => {
    for (const signal of [true, false]) {
      vi.resetModules()
      const [store, visit] = await Promise.all([import('../../certiphase/data/store'), import('./visit')])
      const { host } = real()
      // one that keeps what it is sent, as theirs does
      const keeps = backendFor({ all: nothing(), there: new Map(), waiting: new Set(), files: new Map(), feedback: [] }, host.me, () => false)
      await store.start({ ...host, backend: { ...keeps, demo: false, ...(signal ? {} : { send: () => Promise.reject(new Error('There is no signal.')) }) } })
      const photo = (n: number) => store.add('files', { id: no(n), kind: 'photo', path: `company/${n}.jpg`, name: `Own ${n}.jpg`, type: 'image/jpeg', size: 10 })
      const whose: (string | undefined)[] = []
      vi.useFakeTimers()
      try {
        photo(1)
        const going = visit.enterTeam('employee')
        for (const n of [2, 3, 4]) {
          // each of them takes a slow phone this long
          await vi.advanceTimersByTimeAsync(2500)
          whose.push(store.theHost()?.me.name)
          expect(store.useCp.getState().all.files[no(n - 1)]).toMatchObject({ by_id: host.me.id })
          photo(n)
        }
        await vi.advanceTimersByTimeAsync(4000)
        await going
      } finally {
        vi.useRealTimers()
      }
      expect(whose).toEqual(['Kim', 'Kim', 'Kim'])
      expect([store.useCp.getState().me.id, [1, 2, 3, 4].filter((n) => store.useCp.getState().all.files[no(n)])]).toEqual([SAM, []])
      await visit.leaveTeam()
    }
  })
  it('is not gone from at all while there is no end to them, and says so', async () => {
    vi.resetModules()
    const [store, visit] = await Promise.all([import('../../certiphase/data/store'), import('./visit')])
    const { host } = real()
    await store.start({ ...host, backend: { ...host.backend, send: () => Promise.reject(new Error('There is no signal.')) } })
    vi.useFakeTimers()
    try {
      const said = visit.enterTeam('employee').then(() => 'in', (e: Error) => e.message)
      for (let n = 1; n <= 31; n++) {
        store.add('files', { id: no(n), kind: 'photo', path: `company/${n}.jpg`, name: `Own ${n}.jpg`, type: 'image/jpeg', size: 10 })
        await vi.advanceTimersByTimeAsync(2000)
      }
      expect(await said).toBe('Your own photos are still being added. Try again in a moment.')
    } finally {
      vi.useRealTimers()
    }
    expect([store.theHost()?.me.name, Object.keys(store.useCp.getState().all.files).length]).toEqual(['Kim', 31])
    await store.stop()
  })
})
