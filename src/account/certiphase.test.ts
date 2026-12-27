// Where the Certiphase part meets the rest of the app: who may go in, and what goes from one side to the other.
// (What it does by itself is tested in the repository it is made in.)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FORM } from '../certs/forms'
import { FORM_NAME } from '../certs/names'
import { CERT_KINDS } from '../certiphase/model/choices'
import type { Client, Job } from '../certiphase/model/types'
import { DEMO_ID } from '../model/demoid'
import { newProject } from '../model/ops'
import type { Certificate, ProjectMeta } from '../model/types'
import { issuedOn } from './certiphaseCerts'
import { drawnFrom, projectFor } from './certiphaseJobs'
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
    for (const x of issuedOn(p)) expect([...CERT_KINDS, FORM_NAME[x.id].title]).toContain(x.kind)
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
  it('asks nothing about it for somebody who is not on the team', async () => {
    person(s, A, 'engineer', 'Alan')
    signIn(s, A, newDevice())
    const one = await page()
    await one.sync.syncNow()
    expect(s.log.filter((x) => x.includes('/cp_'))).toEqual([])
  })
})

describe('a demo', () => {
  it('has no Certiphase part in it, though somebody made up is the creator', async () => {
    const { madeAccount } = await import('../tour/account')
    const { openServer } = await import('../tour/server')
    const { me, tables, files } = madeAccount('creator')
    const { data } = await openServer(tables, files, me).db.rpc('standing')
    expect((data as { role: string }).role).toBe('creator')
    expect(onTeam(data as never)).toBe(false)
    expect(onTeam({ ...(data as object), madeUp: undefined } as never)).toBe(true)
  })
})
