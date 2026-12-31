// Keeping the customers and the certificates the same on both sides: what is asked for, how often, and what is said of the ones
// that cannot be. (What there is to do is worked out in certiphasePlan.ts, and tested beside it.)

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inMemory } from '../certiphase/data/kv'
import type { Certificate } from '../model/types'
import { A, newDevice, type Page, page, signIn } from './devices'
import { fakeServer, person } from './fakeServer'

type Row = { id: string } & Record<string, unknown>
const TABLES = ['clients', 'links', 'jobs', 'certs', 'files', 'visits'] as const
type Table = (typeof TABLES)[number]

/** Enough of the database of that part: what is in it, when each was last written, and what is put in from here. */
function theirs(s: ReturnType<typeof fakeServer>) {
  const db = {
    rows: Object.fromEntries(TABLES.map((t) => [t, new Map<string, Row>()])) as Record<Table, Map<string, Row>>,
    clock: 0,
    asked: [] as { since: string | null; only: string[] }[],
    /** Things it will not take, by the table, and tables that it has not got. */
    no: new Set<string>(),
    without: new Set<Table>(),
    put(t: Table, row: Row) {
      db.rows[t].set(row.id, { ...db.rows[t].get(row.id), ...row, updated_at: db.now() })
    },
    now: () => new Date(Date.UTC(2027, 0, 4, 9, 0, ++db.clock)).toISOString(),
  }
  s.refuse = (method, path, q, body) => {
    if (path === '/rest/v1/rpc/cp_pull') {
      db.asked.push({ since: body.since, only: body.only_these })
      const only = TABLES.filter((t) => body.only_these.includes(t) && !db.without.has(t))
      const rows = Object.fromEntries(only.map((t) => [t, [...db.rows[t].values()].filter((r) => !body.since || String(r.updated_at) > body.since)]).filter(([, list]) => list!.length))
      return { status: 200, body: { at: db.now(), me: A, boss: true, rows, counts: Object.fromEntries(only.map((t) => [t, db.rows[t].size])) } }
    }
    if (['/rest/v1/packages', '/rest/v1/invites', '/rest/v1/profiles', '/rest/v1/cp_staff'].includes(path)) return { status: 200, body: [] }
    const t = /^\/rest\/v1\/cp_(\w+)$/.exec(path)?.[1] as Table | undefined
    if (!t || !db.rows[t]) return undefined
    const ids = /^(?:eq\.|in\.\()(.*?)\)?$/.exec(q.get('id') ?? '')?.[1].split(',').map((x) => x.replace(/"/g, ''))
    if (method === 'GET') return { status: 200, body: [...db.rows[t].values()].filter((r) => !ids || ids.includes(r.id)) }
    if (db.no.has(t)) return { status: 400, body: { message: `new row for relation "cp_${t}" is not taken` } }
    if (method === 'POST')
      for (const r of (Array.isArray(body) ? body : [body]) as Row[]) {
        const same = t === 'links' && [...db.rows.links.values()].find((l) => l.kind === r.kind && l.eproject === r.eproject)
        if (same) db.rows.links.delete(same.id)
        if (!(t === 'clients' && db.rows.clients.has(r.id))) db.put(t, r)
      }
    if (method === 'PATCH') for (const id of ids ?? []) db.put(t, { ...body, id })
    if (method === 'DELETE') for (const id of ids ?? []) db.rows[t].delete(id)
    return { status: 201, body: [] }
  }
  return db
}

describe('keeping the two the same', () => {
  let s: ReturnType<typeof fakeServer>
  let db: ReturnType<typeof theirs>
  let one: Page
  let link: typeof import('./certiphaseLink')
  let useTheirs: typeof import('./theirs').useTheirs
  const at = () => useTheirs.getState().at
  const cert = (id: string, x: Partial<Certificate> = {}): Certificate => ({ id, formId: 'eicr', number: `N-${id}`, status: 'issued', created: '2026-12-10T09:00:00.000Z', updated: '2026-12-10T09:00:00.000Z', issued: '2026-12-10', data: {}, ...x }) as Certificate
  /** A job here for somebody, with these on it. */
  async function job(name: string, client: string, ...certs: Certificate[]) {
    await one.st().createProject(name)
    one.st().mutate((p) => void Object.assign(p, { certificates: certs, client: { ...p.client, name: client } }))
    const id = one.st().project!.id
    await one.st().closeProject()
    return id
  }
  /** The app opened: everything is gone through once. */
  async function open() {
    one = await page()
    link = await import('./certiphaseLink')
    ;({ useTheirs } = await import('./theirs'))
  }
  const go = async () => {
    await vi.waitFor(() => expect(at().busy).toBe(false))
    await link.linkUp(true)
    await vi.waitFor(() => expect(at().busy).toBe(false))
  }
  beforeEach(async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://server.test')
    vi.stubEnv('VITE_SUPABASE_KEY', 'anon-key')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    // what is kept on the device, from one time the app is opened to the next
    const kept = inMemory()
    vi.doMock('../certiphase/data/kv', async () => ({ ...(await vi.importActual<object>('../certiphase/data/kv')), onDevice: () => kept }))
    vi.doMock('../certs/issuedPdf', () => ({ issuedPdf: async (c: Certificate) => ({ blob: new Blob(['%PDF'], { type: 'application/pdf' }), name: `${c.number}.pdf` }) }))
    s = fakeServer()
    db = theirs(s)
    person(s, A, 'creator', 'Alan')
    signIn(s, A, newDevice())
    await open()
  })
  afterEach(() => {
    // whatever is still to be gone through is left
    one.useAccount.setState({ phase: 'out' })
    vi.doUnmock('../certs/issuedPdf')
    vi.doUnmock('../certiphase/data/kv')
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('asks for all of it once, and after that only for what has changed, however often the app is opened', async () => {
    await job('Rewire', 'Mrs Bell', cert('a'))
    await go()
    expect(db.asked).toEqual([{ since: null, only: ['clients', 'links', 'jobs', 'certs', 'files', 'visits'] }])
    expect([...db.rows.clients.values()].map((c) => c.name)).toEqual(['Mrs Bell'])
    expect([...db.rows.certs.values()].map((c) => c.number)).toEqual(['N-a'])
    expect(at()).toMatchObject({ clients: 1, certs: 1, left: 0, stuck: [] })
    await go()
    expect(db.asked.length).toBe(2)
    expect(db.asked[1].since).toBeTruthy()
    // the next day the app is opened, what was kept on the device is gone on from
    one.useAccount.setState({ phase: 'out' })
    await open()
    await go()
    expect(db.asked.length).toBe(3)
    expect(db.asked[2].since! > db.asked[1].since!).toBe(true)
    expect(at()).toMatchObject({ clients: 1, certs: 1, left: 0 })
    // and nothing has been put there twice
    expect([db.rows.clients.size, db.rows.certs.size, db.rows.files.size]).toEqual([1, 1, 1])
  })
  it('takes in what was put right there in the meantime', async () => {
    const id = await job('Rewire', 'Mrs Bell')
    await go()
    await go()
    const [c] = db.rows.clients.values()
    db.put('clients', { id: c.id, phone: '01632 960111' })
    await go()
    await one.st().openProject(id)
    expect(one.st().project!.client.phone).toBe('01632 960111')
  })
  it('does not write what is put right for one customer on another of the same name, whichever side it is done on', async () => {
    const [his, other] = [await job('Rewire', 'Mr Smith'), await job('Lights', 'Mr Smith')]
    await go()
    const [c] = db.rows.clients.values()
    // the second is for somebody else, who is a client of their own there by now
    db.put('clients', { id: 'smith-2', name: 'Mr Smith', kind: 'home', phone: '', phone2: '', email: '', address: '99 Low Road', postcode: 'YO1 7HH', archived: false })
    db.put('jobs', { id: 'j2', number: 'J-2', title: 'Lights', status: 'new', client_id: 'smith-2', eproject: other, site: '', address: '', postcode: '' })
    await go()
    db.put('clients', { id: c.id, phone: '01632 960111' })
    await go()
    const phone = async (id: string) => (await one.st().openProject(id), one.st().project!.client.phone)
    expect([await phone(his), await phone(other)]).toEqual(['01632 960111', ''])
    one.st().mutate((p) => void (p.client.phone = '01904 960555'))
    await one.st().closeProject()
    await go()
    expect([c.id, 'smith-2'].map((id) => db.rows.clients.get(id)!.phone)).toEqual(['01632 960111', ''])
  })
  it('sees that something has been deleted there, and does not put it back', async () => {
    await job('Rewire', 'Mrs Bell')
    await job('Lights', 'Mr Field')
    await go()
    await go()
    const gone = [...db.rows.clients.values()].find((c) => c.name === 'Mr Field')!
    db.rows.clients.delete(gone.id)
    const l = [...db.rows.links.values()].find((x) => x.client_id === gone.id)!
    db.put('links', { id: l.id, client_id: null })
    db.asked.length = 0
    await go()
    // it is only the clients that are asked for again
    expect(db.asked.map((x) => [!!x.since, x.only.length])).toEqual([[true, 6], [false, 1]])
    expect(at()).toMatchObject({ clients: 1, gone: 1 })
    expect([...db.rows.clients.values()].map((c) => c.name)).toEqual(['Mrs Bell'])
  })
  it('asks for all of it again once a day', async () => {
    await go()
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 25 * 60 * 60_000 })
    await go()
    expect(db.asked.map((x) => x.since)).toEqual([null, null])
  })

  it('says which certificates are only in one of the two, and why', async () => {
    await job('Garage', '', cert('nobody'))
    const id = await job('Rewire', 'Mrs Bell')
    db.put('jobs', { id: 'job-1', number: 'CP-27-0001', title: 'Rewire', status: 'booked', client_id: 'client-1', eproject: id, created_at: '', site: '', address: '', postcode: '', finished_at: null })
    db.put('clients', { id: 'client-1', name: 'Mrs Bell', kind: 'home', phone: '', phone2: '', email: '', address: '', postcode: '', archived: false, created_at: '' })
    db.put('certs', { id: 'cert-1', job_id: 'job-1', client_id: null, kind: 'PAT test report', number: 'P-7', outcome: null, issued_on: '2026-12-01', next_on: null, file_id: null, eproject: null, superseded: false })
    await go()
    expect(at().stuck).toEqual([
      { id: 'nobody', name: 'EICR N-nobody, Garage', why: 'unnamed', there: 'nobody' },
      { id: 'cert-1', name: 'PAT test report P-7, Mrs Bell', why: 'bare', here: 'cert-1' },
    ])
    // and which of the jobs here is there, for the page of it to say so
    expect(useTheirs.getState().jobs).toEqual([{ id: 'job-1', number: 'CP-27-0001', title: 'Rewire', eproject: id, says: 'Scheduled' }])
  })
  it('names one that could not be copied, leaves it for an hour, and then tries again', async () => {
    await job('Rewire', 'Mrs Bell', cert('a'))
    db.no.add('certs')
    await go()
    expect(at()).toMatchObject({ left: 0, stuck: [{ id: 'a', name: 'EICR N-a, Mrs Bell', why: 'failed', there: 'a' }] })
    const tries = () => s.log.filter((x) => x.includes('POST /rest/v1/cp_certs')).length
    expect(tries()).toBe(1)
    db.no.clear()
    await go()
    expect([tries(), at().stuck.length]).toEqual([1, 1])
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 61 * 60_000 })
    await go()
    expect([tries(), at().stuck, at().certs]).toEqual([2, [], 1])
  })
  it('tries one again as soon as something about it has been put right', async () => {
    const id = await job('Rewire', 'Mrs Bell', cert('a'))
    db.no.add('certs')
    await go()
    db.no.clear()
    await one.store.putIn(id, (p) => void (p.certificates[0].number = 'N-1'))
    await go()
    expect(at().stuck).toEqual([])
    expect([...db.rows.certs.values()].map((c) => c.number)).toEqual(['N-1'])
  })

  it('keeps nothing of theirs on the device once they have signed out in the middle of it', async () => {
    await job('Rewire', 'Mrs Bell')
    const { onDevice } = await import('../certiphase/data/kv')
    const usual = s.refuse!
    s.refuse = (...x) => {
      if (x[1] === '/rest/v1/rpc/cp_pull') one.useAccount.setState({ phase: 'out' })
      return usual(...x)
    }
    await link.linkUp(true)
    expect(db.asked.length).toBeGreaterThan(0)
    expect(await onDevice(A).keys('')).toEqual([])
  })
  it('waits for an account that has not got the links yet, and says so', async () => {
    db.without.add('links')
    await link.linkUp(true)
    expect(at().wrong).toBe('An account update is required before customers and certificates can be linked.')
    // it is not asked again and again
    db.asked.length = 0
    await link.linkUp()
    expect(db.asked).toEqual([])
  })
  it('goes on as before with no signal, and is not taken for an account with nothing in it', async () => {
    await job('Rewire', 'Mrs Bell')
    await go()
    const usual = s.refuse
    s.refuse = () => 'drop'
    await link.linkUp(true)
    expect(at().wrong).toBe('No connection. This will continue when you are back online.')
    s.refuse = usual
    await go()
    expect(at().wrong).toBeUndefined()
    expect(db.rows.clients.size).toBe(1)
  })
})
