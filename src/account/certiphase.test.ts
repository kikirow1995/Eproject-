// Where the Certiphase part meets the rest of the app: who may go in, and what goes from one side to the other.
// (What it does by itself is tested in the repository it is made in.)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FORM } from '../certs/forms'
import { FORM_NAME } from '../certs/names'
import { CERT_KINDS } from '../certiphase/model/choices'
import type { Client, Job } from '../certiphase/model/types'
import { DEMO_ID } from '../model/demoid'
import { newProject } from '../model/ops'
import type { Certificate, PaperLine, ProjectMeta } from '../model/types'
import { issuedOn } from './certiphaseCerts'
import { drawnFrom, jobsThere, papersFrom, papersOn, projectFor, putRight } from './certiphaseJobs'
import { A, newDevice, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'
import { inEProject, onTeam, type Standing } from './state'

const line = (x: Partial<ProjectMeta>): ProjectMeta => ({ id: 'j1', name: 'Rewire', ref: 'CP-1', siteAddress: '12 High Street\nLeeds', postcode: 'LS1 4DY', clientName: 'Mrs Bell', updated: '2026-12-01T09:00:00.000Z', ...x }) as ProjectMeta
const job = (x: Partial<Job>): Job => ({ id: 'cp1', number: 'CP-26-0412', title: 'Kitchen rewire', site: '', address: '', postcode: '', contact: '', contact_phone: '', ...x }) as Job
const client = (x: Partial<Client>): Client => ({ id: 'c1', name: 'Mrs J. Bell', kind: 'home', contact: '', phone: '', phone2: '', email: 'bell@example.com', address: '4 Mill Lane\nOtley', postcode: 'LS21 1AA', ...x }) as Client
const cert = (id: string, x: Partial<Certificate>): Certificate => ({ id, formId: 'eic', number: `N-${id}`, status: 'issued', created: '', updated: '', issued: '2026-12-10', data: {}, ...x }) as Certificate

describe('who may go into it', () => {
  const who = (role: string, team?: boolean) => onTeam({ role, team } as Standing)
  it('is the creator, whoever works for them, and nobody else', () => {
    expect([who('creator'), who('employee'), who('engineer', true)]).toEqual([true, true, true])
    expect([who('engineer', false), who('engineer'), who('customer'), onTeam(undefined)]).toEqual([false, false, false, false])
  })
  it('has nothing to do with whether EProject is theirs', () => {
    const goes = (role: string, may = true) => inEProject({ role, may } as Standing)
    expect([goes('creator'), goes('engineer'), goes('engineer', false), goes('customer')]).toEqual([true, true, true, true])
    // an employee has only Certiphase, and a customer who has not paid only the page that says so
    expect([goes('employee'), goes('customer', false), inEProject(undefined)]).toEqual([false, false, false])
  })
})

describe('jobs that are here, listed there', () => {
  it('are the company’s own, and not what somebody else has shared', () => {
    const all = drawnFrom([line({}), line({ id: 'j2', sharedBy: 'Bob' }), line({ id: 'j3', from: { firm: 'f', id: 'x', name: 'Bob Ltd' } }), line({ id: DEMO_ID }), line({ id: 'j4', postcode: undefined })])
    expect(all.map((d) => [d.id, !!d.sample])).toEqual([['j1', false], [DEMO_ID, true], ['j4', false]])
    expect(all[0]).toEqual({ id: 'j1', name: 'Rewire', ref: 'CP-1', client: 'Mrs Bell', address: '12 High Street\nLeeds', postcode: 'LS1 4DY', updated: Date.parse('2026-12-01T09:00:00.000Z') })
    expect(all[2].postcode).toBe('')
  })
})

describe('what is said there of a job here', () => {
  const one = (x: Partial<ProjectMeta>, boss = true) => drawnFrom([line(x)], boss)[0]
  const certLine = (id: string, x: object) => ({ id, formId: 'eicr', no: `N-${id}`, status: 'issued', updated: '', ...x })
  const paper = (x: Partial<PaperLine>): PaperLine => ({ id: 'q1', title: 'Rewire', no: 'Q0031', date: '2026-11-20', until: '2026-12-20', total: 1488, net: 1240, step: 'accepted', sent: '2026-11-21', answer: '2026-11-25', ...x })

  it('is what has been issued, what is still to be, how far on it is and what is to be dealt with', () => {
    const certs = [certLine('a', { issued: '2026-11-02' }), certLine('b', { formId: 'eic', issued: '2026-12-03' }), certLine('c', { issued: '2025-01-01', old: true }), certLine('d', { status: 'draft' })] as ProjectMeta['certs']
    expect(one({ certs, open: 4, look: 3, progress: 60 }).has).toEqual({ certs: [{ kind: 'Electrical Installation Certificate (EIC)', on: '2026-12-03' }, { kind: 'Condition Report (EICR)', on: '2026-11-02' }], drafts: 1, open: 4, look: 3, progress: 60 })
    // of what looks out of place it has only how many, and nothing at all where there are none
    expect(one({ look: 3 }, false).has).toEqual({ look: 3 })
    expect(one({ look: 0 }).has).toBeUndefined()
  })
  it('has how the quotes and the invoices stand for the creator, and for nobody else', () => {
    expect(one({ papers: [paper({})] }).has).toEqual({ paper: { kind: 'quote', number: 'Q0031', step: 'accepted' } })
    expect(one({ papers: [paper({})] }, false).has).toBeUndefined()
    expect(one({ papers: [paper({ step: 'draft', answer: undefined })] }).has).toBeUndefined()
    // an invoice that has gone says more than the quote it is for, and one that is owed more than one that is paid
    const bill = (no: string, date: string, step: 'draft' | 'sent' | 'paid') => ({ no, date, due: date, step, paid: 0 })
    expect(one({ papers: [paper({ invoice: bill('INV1', '2026-12-01', 'draft') })] }).has?.paper).toEqual({ kind: 'quote', number: 'Q0031', step: 'accepted' })
    expect(one({ papers: [paper({ invoice: bill('INV1', '2026-12-01', 'sent') }), paper({ id: 'q2', no: 'Q0032', invoice: bill('INV2', '2026-12-08', 'paid') })] }).has?.paper).toEqual({ kind: 'invoice', number: 'INV1', step: 'sent' })
  })
  it('is that it is finished, and the last day that anything was done on it', () => {
    expect(one({ status: 'on' }).done).toBeUndefined()
    expect(one({ status: 'finished' }).done).toBe('2026-12-01')
    expect(one({ status: 'paid', logged: '2026-10-05', certs: [certLine('a', { issued: '2026-10-09' })] as ProjectMeta['certs'] }).done).toBe('2026-10-09')
    // the day it is booked in for is still to come
    expect(one({ status: 'invoiced', logged: '2026-10-05', booked: { day: '2999-01-01' } as ProjectMeta['booked'] }).done).toBe('2026-10-05')
  })
})

describe('quotes and invoices, taken over to a job there', () => {
  const quote: PaperLine = { id: 'q1', title: 'Rewire', no: 'Q0031', date: '2026-11-20', until: '2026-12-20', total: 1488.01, net: 1240.01, step: 'accepted', sent: '2026-11-21', answer: '2026-11-25T10:00:00.000Z' }
  it('are in pence, before VAT and with it', () => {
    expect(papersFrom([quote])).toEqual([{ id: 'q1', kind: 'quote', number: 'Q0031', title: 'Rewire', step: 'accepted', on: '2026-11-25', net: 124001, vat: 24800 }])
  })
  it('have an invoice for all of a quote, for some of it and for the rest', () => {
    const deposit: PaperLine = { id: 'q2', title: 'Deposit', no: '', date: '2026-11-26', until: '', total: 480, net: 400, direct: true, step: 'accepted', of: 'q1', invoice: { no: 'INV1', date: '2026-11-26', due: '2026-12-10', step: 'paid', paid: 480 } }
    const rest: PaperLine = { ...quote, invoice: { no: 'INV2', date: '2026-12-04', due: '2026-12-18', step: 'sent', paid: 100, total: 1008.01, net: 840.01 } }
    // however they are kept here, the first made comes first
    expect(papersFrom([deposit, rest]).map((x) => [x.kind, x.number, x.net, x.vat, x.paid, x.of])).toEqual([
      ['quote', 'Q0031', 124001, 24800, undefined, undefined],
      ['invoice', 'INV2', 84001, 16800, 10000, undefined],
      ['invoice', 'INV1', 40000, 8000, 48000, 'q1'],
    ])
  })
  it('have no VAT where there is none on them', () => {
    expect(papersFrom([{ ...quote, total: 1240.01 }])[0]).toMatchObject({ net: 124001, vat: 0 })
  })
  it('are worked out from the job itself where an older version left the figures without VAT off its line, and are never guessed at', async () => {
    const { net: _n, ...old } = quote
    const whole = vi.fn(async (): Promise<PaperLine[] | undefined> => [quote])
    expect((await papersOn([quote], whole)).map((x) => x.net)).toEqual([124001])
    expect(whole).not.toHaveBeenCalled()
    expect((await papersOn([old], whole)).map((x) => [x.net, x.vat])).toEqual([[124001, 24800]])
    // the job is not to be had on this device: there is nothing to offer, as what is with VAT is no price without it
    expect(await papersOn([quote, old], async () => undefined)).toEqual([])
  })
})

describe('jobs that are there, said here', () => {
  const NOW = '2027-01-04T12:00:00.000Z'
  const there = (x: Partial<Job>) => job({ id: 'a', status: 'booked', eproject: 'p1', created_at: '2026-12-01T09:00:00.000Z', finished_at: null, ...x })
  const visit = (job_id: string, day: string, id = day) => ({ id, job_id, starts: `${day}T08:00:00.000Z`, ends: `${day}T16:00:00.000Z` })
  const says = (x: Partial<Job>, ...visits: ReturnType<typeof visit>[]) => jobsThere([there(x)], visits, NOW)[0]?.says
  it('are the ones drawn up here, with how each stands', () => {
    expect(jobsThere([there({}), there({ id: 'b', eproject: null })], [visit('a', '2027-01-07'), visit('a', '2027-01-05'), visit('a', '2026-12-20'), visit('b', '2027-01-04')], NOW)).toEqual([{ id: 'a', number: 'CP-26-0412', title: 'Kitchen rewire', eproject: 'p1', says: 'Scheduled Tue 5 Jan' }])
    expect([says({}), says({ status: 'new' }), says({ status: 'going' }, visit('a', '2027-01-05')), says({ status: 'cancelled' }, visit('a', '2027-01-05'))]).toEqual(['Scheduled', 'Unscheduled', 'In progress, next visit Tue 5 Jan', 'Cancelled'])
    expect([says({ status: 'finished', finished_at: '2026-12-29T15:00:00.000Z' }), says({ status: 'closed', finished_at: '2026-12-29T15:00:00.000Z' })]).toEqual(['Completed 29 Dec', 'Archived'])
  })
  it('has the last that was made first, where one here is several there', () => {
    expect(jobsThere([there({}), there({ id: 'b', number: 'CP-27-0001', created_at: '2027-01-02T09:00:00.000Z' })], [], NOW).map((j) => j.number)).toEqual(['CP-27-0001', 'CP-26-0412'])
  })
  it('say which of the jobs on the build each was made for, and whether there is anything more to do', () => {
    const more = (x: Partial<Job>) => { const { explain, done, away, cancelled } = jobsThere([there(x)], [], NOW)[0]; return [explain, done, away, cancelled] }
    expect([more({ explain: 'e1' }), more({ explain: null, status: 'finished' }), more({ status: 'closed' }), more({ status: 'cancelled' })]).toEqual([['e1', undefined, undefined, undefined], [undefined, true, undefined, undefined], [undefined, true, true, undefined], [undefined, undefined, undefined, true]])
  })
})

describe('a job there that has been changed since', () => {
  const was = { job: job({ about: 'Rewire the kitchen' }), client: client({}) }
  const p = projectFor(was.job, was.client)
  it('puts right only what was changed', () => {
    expect(putRight(p, was, was)).toEqual({})
    expect(putRight(p, was, { ...was, job: { ...was.job, title: 'Kitchen and utility rewire' } })).toEqual({ name: 'Kitchen and utility rewire' })
    expect(putRight(p, was, { ...was, job: { ...was.job, address: '9 New Road', postcode: 'LS1 1AA' } })).toEqual({ siteAddress: '9 New Road', sitePostcode: 'LS1 1AA' })
    const other = client({ id: 'c2', name: 'Mr T. Field', phone: '01632 960123', email: '', address: '2 Elm Close', postcode: 'LS6 2BB' })
    // where it is goes with the client, as it has no address of its own
    expect(putRight(p, was, { ...was, client: other })).toEqual({ client: { name: 'Mr T. Field', address: '2 Elm Close', postcode: 'LS6 2BB', phone: '01632 960123', email: '' }, siteAddress: '2 Elm Close', sitePostcode: 'LS6 2BB' })
  })
  it('leaves alone what has been written here since, and what is the same already', () => {
    const mine = { ...p, notes: 'Rewire the kitchen. Ring first.' }
    expect(putRight(mine, was, { ...was, job: { ...was.job, about: 'Rewire the kitchen and the utility' } })).toEqual({})
    expect(putRight(p, was, { ...was, job: { ...was.job, about: 'Rewire the kitchen and the utility' } })).toEqual({ notes: 'Rewire the kitchen and the utility' })
    expect(putRight({ ...p, name: 'Kitchen and utility rewire' }, was, { ...was, job: { ...was.job, title: 'Kitchen and utility rewire' } })).toEqual({})
  })
  it('does not lose who it is for, where the job there has nobody down', () => {
    expect(putRight(p, was, { ...was, client: undefined }).client).toBeUndefined()
  })
})

describe('a job that is there, drawn up here', () => {
  it('has its number, and everything about who it is for', () => {
    const p = projectFor(job({}), client({ phone2: '07700 900123' }))
    expect(p).toMatchObject({ name: 'Kitchen rewire', ref: 'CP-26-0412', premises: 'domestic', client: { name: 'Mrs J. Bell', address: '4 Mill Lane\nOtley', postcode: 'LS21 1AA', phone: '07700 900123', email: 'bell@example.com' } })
    // at the client's own address, as it has none of its own
    expect([p.siteAddress, p.sitePostcode]).toEqual(['4 Mill Lane\nOtley', 'LS21 1AA'])
  })
  it('is where the job is, where that is somewhere else', () => {
    const p = projectFor(job({ site: 'Unit 4', address: 'Mill Business Park', postcode: 'LS27 0AB' }), client({ kind: 'business' }))
    expect([p.siteAddress, p.sitePostcode, p.premises, p.client.address]).toEqual(['Unit 4\nMill Business Park', 'LS27 0AB', 'commercial', '4 Mill Lane\nOtley'])
  })
  it('can be made with next to nothing to go on', () => {
    expect(projectFor(job({ title: ' ' })).name).toBe('CP-26-0412')
    expect(projectFor(job({ title: '' }), client({})).name).toBe('Mrs J. Bell, CP-26-0412')
  })
})

describe('certificates, taken over to a job there', () => {
  it('are the ones that have gone out, and as they stand now', () => {
    const p = { ...newProject('x'), certificates: [cert('a', { rev: 1, data: { overall: 'SATISFACTORY' } }), cert('b', { status: 'draft' }), cert('c', { replacedBy: 'a' }), cert('d', { formId: 'eicr', data: { overall: 'UNSATISFACTORY', nextInspectionDate: '2027-06-10' } })] }
    expect(issuedOn(p)).toEqual([
      { id: 'a', kind: 'Electrical Installation Certificate (EIC)', number: 'N-a Rev A', issued: '2026-12-10', next: null, outcome: 'satisfactory' },
      { id: 'd', kind: 'Condition Report (EICR)', number: 'N-d', issued: '2026-12-10', next: '2027-06-10', outcome: 'unsatisfactory' },
    ])
  })
  it('go by a name that is on the list there, or their own', () => {
    const p = { ...newProject('x'), certificates: Object.keys(FORM).map((id) => cert(id, { formId: id })) }
    // the short one is what the automatic link says of the same certificate
    for (const x of issuedOn(p)) expect([...CERT_KINDS, FORM_NAME[x.id].short, FORM_NAME[x.id].title]).toContain(x.kind)
  })
})

describe('the look of one', () => {
  // the test runner hands styles over empty, so they are read from where they are kept
  const read = async (names: Record<string, unknown>) => {
    const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(file: URL, how: 'utf8'): string }
    return Object.fromEntries(Object.keys(names).map((f) => [f, readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '')]))
  }
  /** Every selector there is, on its own. What is inside @keyframes is not one. */
  const selectors = (text: string) => [...text.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '').matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((x) => !x.startsWith('@')).flatMap((x) => x.split(/,(?![^(]*\))/)).map((x) => x.trim())
  const classes = (x: string) => [...x.matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1])

  it('does not reach into the other', async () => {
    const css = await read(import.meta.glob('../**/*.css'))
    const pages = await read(import.meta.glob('../certiphase/**/*.tsx'))
    const [own, others] = [true, false].map((mine) => Object.keys(css).filter((f) => f.startsWith('../certiphase/') === mine).map((f) => css[f]))
    for (const text of [...own, ...others, ...Object.values(pages)]) expect(text.length).toBeGreaterThan(100)
    // every word that is put on something there: from its own styles, and from its pages
    const words = new Set(own.flatMap(selectors).flatMap(classes))
    for (const text of Object.values(pages))
      for (const m of text.matchAll(/className=(?:("[^"]*")|\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\})|\bas=("[^"]*")/g))
        for (const q of (m[1] ?? m[2] ?? m[3]).matchAll(/'([^']*)'|"([^"]*)"/g)) for (const w of (q[1] ?? q[2]).split(/\s+/)) if (w) words.add(w)
    expect(words.has('lead')).toBe(true)
    // a style of EProject's that names nothing but those would change something there
    expect(others.flatMap(selectors).filter((x) => classes(x).length && classes(x).every((w) => words.has(w)))).toEqual([])
    // and all of its own say that they are
    expect(own.flatMap(selectors).filter((x) => !classes(x).some((w) => /^cp(-|$)/.test(w)))).toEqual([])
  })
})

describe('the rest of the app', () => {
  let s: ReturnType<typeof fakeServer>
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
    vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
    s = fakeServer()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('goes on saving, and says nothing is wrong, when that part does not answer', async () => {
    const a = person(s, A, 'creator', 'Alan')
    signIn(s, A, newDevice())
    const one = await page()
    await one.st().createProject('12 High Street')
    s.refuse = (_method, path) => (path.includes('/cp_') ? 'drop' : undefined)
    const start = Date.now()
    await one.sync.syncNow()
    expect(Date.now() - start).toBeLessThan(900)
    expect([...s.jobs.values()].filter((r) => r.firm_id === a.firm).map((r) => r.data.name)).toEqual(['12 High Street'])
    expect(one.who().stuck ?? []).toEqual([])
  })
  it('knows what has become of a job that one there is linked to, where it is not here', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    person(s, A, 'creator', 'Alan')
    const phone = newDevice()
    signIn(s, A, phone)
    const two = await page()
    const { lostJob } = await import('./certiphaseDb')
    await two.sync.syncNow()
    // made at the desk, and the link to it has got to the phone before the job has
    const desk = newDevice()
    signIn(s, A, desk)
    const one = await page()
    await one.st().createProject('Rewire')
    const { id } = one.st().project!
    phone.pick()
    expect(await lostJob(id)).toBe('unsent')
    desk.pick()
    await one.sync.syncNow()
    phone.pick()
    expect(await lostJob(id)).toBe('coming')
    // it is fetched there and then
    expect(two.st().index.map((m) => m.id)).toEqual([id])
    // deleted on the phone, which has not told the account yet
    await two.st().deleteProject(id)
    expect([...s.jobs.values()].map((r) => !!r.deleted_at)).toEqual([false])
    expect(await lostJob(id)).toBe('deleted')
    // without a signal there is no telling
    s.refuse = () => 'drop'
    await expect(lostJob(id)).rejects.toThrow()
  })
  it('asks nothing about it for somebody who is not on the team', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, newDevice())
    const one = await page()
    await one.sync.syncNow()
    expect(s.log.filter((x) => x.includes('/cp_'))).toEqual([])
  })
})

describe('a demo', () => {
  // all of it is made for this, which takes a while on a busy machine
  it('has no Certiphase part in it, though somebody made up is the creator', { timeout: 60_000 }, async () => {
    const { madeAccount } = await import('../tour/account')
    const { openServer } = await import('../tour/server')
    const { me, tables, files } = madeAccount('creator')
    const { data } = await openServer(tables, files, me).db.rpc('standing')
    expect((data as { role: string }).role).toBe('creator')
    expect(onTeam(data as never)).toBe(false)
    expect(onTeam({ ...(data as object), madeUp: undefined } as never)).toBe(true)
  })
})
