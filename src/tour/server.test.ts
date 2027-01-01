// The account server that the demos are played in, and that everything is tried out in, held to the real one: it knows all that the
// app asks of an account, by the app's own source; what may be written is what the database grants, by its migrations; and what it
// says no with is what the database says, or the server's own functions. Then who may see and do what, as one of them after another.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))

import { LOOKS } from '../account/api'
import { paidUp } from '../account/state'
import type { ID } from '../model/types'
import { madeAccount } from './account'
import { CARDS } from './cards'
import { NEVER, openServer, READS, RULES, type Row, shutServer, type Table, type Tables, type Files, aiUsed, type Ways } from './server'

const read = (path: string) => readFileSync(path, 'utf8')
const filesIn = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? filesIn(join(dir, f.name)) : [join(dir, f.name)]))
/** The other half of the app has an account server of its own, and nobody made up is on that side of this one. What stands in for a server is not asked, but answers. */
const APART = /certiphase|\.test\.|fakeServer|devices|[\\/]pretend|^src[\\/](tour|try)/i
const APP = filesIn('src')
  .filter((f) => /\.tsx?$/.test(f) && !APART.test(f))
  .map(read)
const SQL = filesIn('supabase/migrations').sort().map(read).join('\n')
const FUNCTIONS = filesIn('supabase/functions').map(read).join('\n')
const SERVER = read('src/tour/server.ts')
/** Everything of one kind in the app, once each. */
const found = (what: RegExp, of = APP): string[] => [...new Set(of.flatMap((s) => [...s.matchAll(what)].map((m) => m[1])))].sort()

let t: Tables
let files: Files
/** What is there where everything is tried out, and is not in a demo. */
const ways = (x: Partial<Ways> = {}): Ways => ({ up: async () => {}, pay: async () => true, card: async () => undefined, give: async () => undefined, back: () => {}, ai: { ask: () => ({}), live: async () => {} }, leave: async () => {}, ...x })
const idOf = (name: string): ID => t.profiles.find((p) => p.name === name)!.id
const firmOf = (name: string): ID => t.firms.find((f) => f.name === name)!.id
/** Be one of them, where everything is tried out. */
const be = (name: string, x?: Partial<Ways>) => openServer(t, files, idOf(name), ways(x))
beforeEach(() => void ({ tables: t, files } = madeAccount('creator')))

const NEW_HERE = 'Not in the try-out yet'
const refused = (p: unknown): Promise<string> => Promise.resolve(p).then(() => 'It was done.', (e: Error) => e.message)

describe('what the app asks of an account', () => {
  it('is all in the lists', async () => {
    const lists = found(/\bdb\s*\.from\('(\w+)'\)/g).filter((x) => !x.startsWith('cp_'))
    expect(lists.length).toBeGreaterThan(15)
    const { db } = be('Alex Carter')
    for (const list of lists) expect([list, (await db.from(list).select(READS[list as Table] ?? '*')).error]).toEqual([list, null])
  })

  it('is all done, where the database does it', async () => {
    // some are asked for by a name that is handed on, so any word in the app that is the name of one is taken for it
    const all = new Set(found(/create (?:or replace )?function public\.(\w+)/g, [SQL]))
    const calls = [...new Set([...found(/\.rpc\('(\w+)'/g), ...found(/\('(\w+)'/g).filter((x) => all.has(x))])].filter((x) => !x.startsWith('cp_'))
    expect(calls.length).toBeGreaterThan(30)
    const { db } = be('Alex Carter')
    for (const fn of calls) expect([fn, (await db.rpc(fn, {})).error?.message ?? '']).toEqual([fn, expect.not.stringContaining(NEW_HERE)])
  })

  it('is all done, where the server does it', async () => {
    // what is to be done is put down as `do: 'free'`, or as `do: off ? 'restore' : 'remove'`
    const account = filesIn('src/account').filter((f) => /\.tsx?$/.test(f) && !APART.test(f)).map(read)
    const asked = found(/'([\w-]+)'/g, account.flatMap((s) => [...s.matchAll(/\bdo: ([^,}\n]+)/g)].map((m) => m[1])))
    expect(asked.length).toBeGreaterThan(20)
    for (const what of asked) {
      const { ask } = be('Alex Carter')
      const said = await Promise.all(['people', 'billing', 'board'].map((fn) => refused(ask(fn, { do: what }))))
      expect([what, said.some((x) => !x.startsWith(NEW_HERE))]).toEqual([what, true])
    }
  })

  it('is all there to be asked for of the files, and of whoever is signed in', () => {
    const { db } = be('Alex Carter')
    const [bucket, auth] = [db.storage.from('files'), db.auth] as unknown as Record<string, unknown>[]
    for (const what of found(/\bstorage\s*\.from\(\w+\)\s*\.(\w+)/g)) expect([what, typeof bucket[what]]).toEqual([what, 'function'])
    // who has signed in is only watched for on the real one, once, as the page is opened
    for (const what of found(/\bauth\.(\w+)/g)) if (what !== 'onAuthStateChange') expect([what, typeof auth[what]]).toEqual([what, 'function'])
  })

  it('is known for something that is only looked up, or that may change something, as the database has it', () => {
    // the last word on each is the one that counts, and most have been put down more than once
    const how = new Map([...SQL.matchAll(/create (?:or replace )?function public\.(\w+)\s*\([\s\S]*?\)\s*returns\s([\s\S]*?)\bas\s*\$/gi)].map((m) => [m[1], /\bstable\b/i.test(m[2])]))
    const all = filesIn('src').filter((f) => /\.tsx?$/.test(f) && !/\.test\.|fakeServer|devices|[\\/]pretend|^src[\\/](tour|try)/.test(f)).map(read)
    const calls = found(/['`](\w+)['`]/g, all).filter((x) => how.has(x))
    expect(calls.length).toBeGreaterThan(30)
    expect(calls.filter((x) => LOOKS.test(`/rest/v1/rpc/${x}`))).toEqual(calls.filter((x) => how.get(x)))
  })

  it('is said to be missing where everything is tried out, and lets a demo go on', async () => {
    const { db, ask } = be('Alex Carter')
    expect((await db.from('nothing_like_it').select('*')).error?.message).toBe(`${NEW_HERE}: the list nothing_like_it`)
    expect((await db.rpc('nothing_like_it')).error?.message).toBe(`${NEW_HERE}: nothing_like_it`)
    await expect(ask('people', { do: 'nothing-like-it' })).rejects.toThrow(`${NEW_HERE}: people/nothing-like-it`)
    const demo = openServer(t, files, idOf('Alex Carter'))
    expect((await demo.db.rpc('nothing_like_it')).error).toBeNull()
    expect(await demo.ask('people', { do: 'nothing-like-it' })).toEqual({ done: true })
  })
})

describe('what it goes by', () => {
  it('lets be written what the database does, list by list, and nothing else', () => {
    /** What anybody signed in has been given to write, all the migrations together. */
    const given: Record<string, { add: Set<string>; change: Set<string>; drops: boolean }> = {}
    for (const [, what, lists] of SQL.matchAll(/^grant ([^;]+?) on (public\.\w+(?:, public\.\w+)*) to [^;]*\bauthenticated\b/gim))
      for (const [, list] of lists.matchAll(/\.(\w+)/g)) {
        const it = (given[list] ??= { add: new Set(), change: new Set(), drops: false })
        for (const [, verb, cols] of what.matchAll(/\b(select|insert|update|delete)\b(?: \(([^)]*)\))?/gi)) {
          if (verb === 'delete') it.drops = true
          const to = verb === 'insert' ? it.add : verb === 'update' ? it.change : undefined
          for (const c of (cols ?? '*').split(',')) to?.add(c.trim())
        }
      }
    const cols = (x: string | undefined) => (x ?? '').split(',').filter(Boolean).sort()
    for (const list of Object.keys(t) as Table[]) {
      const { add = new Set<string>(), change = new Set<string>(), drops = false } = given[list] ?? {}
      const rule = RULES[list]
      expect([list, cols(rule?.add), cols(rule?.change), !!rule?.drops]).toEqual([list, [...add].sort(), [...change].sort(), drops])
    }
  })

  it('lets be read what the database does: all of a line, or the parts of it that have been given', async () => {
    const some: Record<string, string[]> = {}
    for (const [, cols, list] of SQL.matchAll(/^grant select \(([^)]*)\)[^;]*? on public\.(\w+) to authenticated/gim))
      // what Certiphase keeps is not in the demos
      if (list in t) some[list] = [...(some[list] ?? []), ...cols.split(',').map((c) => c.trim())].sort()
    expect(Object.fromEntries(Object.entries(READS).map(([list, cols]) => [list, cols.split(',').sort()]))).toEqual(some)
    // what the AI really cost is the creator's to know, and is not to be had by looking for it either
    const { db } = be('Alex Carter')
    const code = async (p: PromiseLike<{ error: { code: string } | null }>) => (await p).error?.code
    expect([await code(db.from('ai_credit').select('*')), await code(db.from('ai_credit').select('id,cents')), await code(db.from('ai_credit').select('id').gt('cents', 5)), await code(db.from('ai_credit').select('id').order('cents'))]).toEqual(['42501', '42501', '42501', '42501'])
    expect(await code(db.from('ai_credit').select('id,pence').order('id'))).toBeUndefined()
  })

  it('will not have the prices of a job in what is sent of it, nor anything but the drawing in what is shown of it', async () => {
    const words = (s: string) => [...s.matchAll(/'(\w+)'/g)].map((m) => m[1])
    const last = Object.fromEntries([...SQL.matchAll(/alter table public\.(\w+) drop constraint no_prices, add constraint (no_prices) check \((.*)\);/g)].map((m) => [m[1], [m[2], words(m[3])]]))
    const [, name, keys] = /constraint (only_the_drawing) check \(not \(data \?\| array\[([^\]]*)\]/.exec(SQL)!
    expect(NEVER).toEqual({ ...last, shown: [name, words(keys)] })
    const { db } = be('Robin Shaw')
    const [{ firm_id, job_id, name: job }] = t.copies
    const to = 'somebody@new.example'
    const sends = async (table: Table, x: Row) => (await db.from(table).insert(x)).error?.code
    const copy = { firm_id, job_id, customer_email: to, name: job }
    expect([await sends('copies', { ...copy, data: { name: job, quotes: [] } }), await sends('copies', { ...copy, data: { name: job } })]).toEqual(['23514', undefined])
    // nor can they be put in afterwards
    expect((await db.from('copies').update({ data: { quote: {} } }).eq('customer_email', to)).error?.code).toBe('23514')
    const shown = { kind: 'note', from_firm: firm_id, job_id, item_id: 'one', to_email: to }
    expect([await sends('shown', { ...shown, data: { client: {} } }), await sends('shown', { ...shown, data: { buildings: [] } })]).toEqual(['23514', undefined])
  })

  it('says no in the words of the real one', () => {
    /** Said by nobody but this one: that there is nothing here to pay with, or nobody left to answer. */
    const ITS_OWN = ['That has been left.', 'Nothing has been paid.', 'Not in the try-out yet: ', 'In your own account this opens the card company’s page']
    const plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    /** What the real one says, with anything at all where it fills something in. */
    const real = [...[...SQL.matchAll(/(?:raise exception|return) '((?:[^']|'')*)'/g)].map((m) => plain(m[1].replaceAll("''", "'")).replace(/%/g, '.+')), ...[...FUNCTIONS.matchAll(/new (?:Fail|Error)\((['`])((?:(?!\1)[^\\]|\\.)*)\1/g)].map((m) => m[2].split(/\$\{[^}]*\}/).map(plain).join('.+'))].map((x) => new RegExp(`^${x}$`))
    const said = [...SERVER.matchAll(/\bno\((['`])((?:(?!\1)[^\\]|\\.)*)\1/g)].map((m) => m[2].replace(/\$\{[^}]*\}/g, 'x')).filter((x) => !ITS_OWN.some((y) => x.startsWith(y)))
    expect(said.length).toBeGreaterThan(70)
    expect([...new Set(said)].filter((x) => !real.some((r) => r.test(x)))).toEqual([])
  })

  it('takes the same people as having paid', () => {
    const [, those] = /function private\.paid[^$]*\$\$\s*select status in \(([^)]*)\)/.exec(SQL)!
    expect(['active', 'trialing', 'past_due', 'canceled', 'unpaid', 'incomplete', '', undefined].filter(paidUp)).toEqual([...those.matchAll(/'(\w+)'/g)].map((m) => m[1]))
  })
})

describe('who can see what', () => {
  const sees = async (name: string, list: Table) => ((await be(name).db.from(list).select(READS[list] ?? '*')).data as unknown as Row[]).length
  it('is what is theirs, and only the creator sees everything', async () => {
    const [marsh, reed] = [firmOf('Marsh & Co'), firmOf('Reed Electrical')]
    const n = (list: Table, is: (r: Row) => unknown = () => true) => t[list].filter(is).length
    const [jo, sam, dee, ali] = ['Jo Marsh', 'Sam Reed', 'Dee Walsh', 'Ali Khan'].map((x) => t.profiles.find((p) => p.name === x)!)
    const LISTS = Object.keys(t) as Table[]
    for (const list of LISTS) if (list !== 'settings' && list !== 'feedback_key' && !list.startsWith('ai_') && list !== 'board_reads') expect([list, await sees('Alex Carter', list)]).toEqual([list, n(list)])
    const theirs: [string, Partial<Record<Table, number>>][] = [
      ['Jo Marsh', { firms: 1, profiles: 1, jobs: n('jobs', (r) => r.firm_id === marsh), handed: 1, shown: 1, feedback: n('feedback', (r) => r.user_id === jo.id) }],
      // whoever owns the company sees what it pays, and those who only work there do not
      ['Sam Reed', { firms: 1, profiles: 2, jobs: n('jobs', (r) => r.firm_id === reed), memberships: 1 }],
      ['Lee Novak', { firms: 1, profiles: 2, jobs: n('jobs', (r) => r.firm_id === reed) }],
      ['Dee Walsh', { profiles: 1, memberships: 1, papers: n('papers', (r) => r.customer_email === dee.email), requests: n('requests', (r) => r.customer_id === dee.id), feedback: n('feedback', (r) => r.user_id === dee.id) }],
      ['Ali Khan', { profiles: 1, memberships: 1, packages: 1, requests: n('requests', (r) => r.customer_id === ali.id) }],
    ]
    expect(sam.firm_id).toBe(reed)
    for (const [name, has] of theirs) for (const list of LISTS) expect([name, list, await sees(name, list)]).toEqual([name, list, has[list] ?? (list === 'prices' ? 1 : 0)])
  })

  it('is a quote but no build until a customer has paid, and neither once the job has gone', async () => {
    const pat = t.profiles.find((p) => p.name === 'Pat Lowe')!
    expect([await sees(pat.name, 'copies'), await sees(pat.name, 'papers')]).toEqual([1, 2])
    pat.free = false
    expect([await sees(pat.name, 'copies'), await sees(pat.name, 'papers')]).toEqual([0, 2])
    pat.free = true
    for (const j of t.jobs) j.deleted_at = '2026-01-01T00:00:00Z'
    expect([await sees(pat.name, 'copies'), await sees(pat.name, 'papers')]).toEqual([0, 0])
  })

  it('is only the names of what is waiting for a customer who has not paid, the newest first', async () => {
    const pat = t.profiles.find((p) => p.name === 'Pat Lowe')!
    const [workshop] = t.copies
    for (const [i, name] of ['Newest', 'Gone', 'Oldest'].entries()) t.copies.push({ ...workshop, id: `x${i}`, job_id: ['made-mill', 'made-high', 'made-cafe'][i], name, shared_at: `202${[7, 6, 1][i]}-01-01T00:00:00Z` })
    const jobs = t.jobs.filter((j) => t.copies.some((c) => c.firm_id === j.firm_id && c.job_id === j.id)).length
    expect(jobs).toBe(4)
    t.jobs.find((j) => j.id === 'made-high')!.deleted_at = '2026-01-01T00:00:00Z'
    pat.free = false
    const { db } = be('Pat Lowe')
    expect((await db.from('copies').select('*')).data).toEqual([])
    const { data } = await db.rpc('waiting')
    expect((data as Row[]).map((x) => x.name)).toEqual(['Newest', workshop.name, 'Oldest'])
    expect(Object.keys((data as Row[])[0]).sort()).toEqual(['by_name', 'id', 'name', 'shared_at'])
  })

  it('is nothing that was put in the account of another, whoever they are', async () => {
    const [copy] = t.copies
    // an electrician whose own address was given something as a customer's would be
    copy.customer_email = 'jo@marsh.example'
    expect(t.firms.find((f) => f.name === 'Marsh & Co')!.free).toBe(true)
    expect([await sees('Jo Marsh', 'copies'), await sees('Pat Lowe', 'copies'), await sees('Dee Walsh', 'copies')]).toEqual([0, 0, 0])
    // a job that was sent is there for the one that it was sent to, once all of it is there
    const [sent] = t.handed
    expect([await sees('Alex Carter', 'handed'), await sees('Robin Shaw', 'handed'), await sees('Sam Reed', 'handed'), await sees('Dee Walsh', 'handed')]).toEqual([1, 0, 0, 0])
    sent.to_email = 'sam@reed.example'
    expect([await sees('Sam Reed', 'handed'), await sees('Lee Novak', 'handed')]).toEqual([1, 0])
    sent.ready = false
    expect(await sees('Sam Reed', 'handed')).toBe(0)
    // a package, a quote that is not ready, and somebody else's request
    expect([await sees('Ali Khan', 'packages'), await sees('Dee Walsh', 'packages'), await sees('Jo Marsh', 'packages')]).toEqual([1, 0, 0])
    const n = await sees('Dee Walsh', 'papers')
    t.papers.find((x) => x.customer_email === 'dee.walsh@example.com')!.ready = false
    expect(await sees('Dee Walsh', 'papers')).toBe(n - 1)
    t.requests.find((r) => r.customer_id === idOf('Dee Walsh'))!.status = 'draft'
    expect([await sees('Robin Shaw', 'requests'), await sees('Alex Carter', 'requests')]).toEqual([t.requests.length - 1, t.requests.length])
  })

  it('is never the settings of another, nor what they have said to the AI: not even for the creator', async () => {
    t.settings.push({ user_id: idOf('Jo Marsh'), data: { name: 'Hers' }, updated_at: '2026-01-01T00:00:00Z' })
    t.ai_chats.push({ id: 'chat', owner_id: idOf('Jo Marsh'), title: 'Hers', last_at: '2026-01-01T00:00:00Z' })
    t.ai_said.push({ id: 1, chat_id: 'chat', who: 'them', said: 'Hello.' })
    const all = async (name: string) => [await sees(name, 'settings'), await sees(name, 'ai_chats'), await sees(name, 'ai_said')]
    expect([await all('Jo Marsh'), await all('Alex Carter'), await all('Robin Shaw')]).toEqual([[1, 1, 1], [0, 0, 0], [0, 0, 0]])
  })

  it('is nothing at all for somebody who has been taken off', async () => {
    const jo = t.profiles.find((p) => p.name === 'Jo Marsh')!
    jo.status = 'removed'
    for (const list of ['jobs', 'copies', 'papers', 'requests', 'handed', 'shown', 'packages'] as Table[]) expect([list, await sees('Jo Marsh', list)]).toEqual([list, 0])
    expect((await be('Jo Marsh').db.rpc('standing')).data).toMatchObject({ status: 'removed', may: false })
    expect(await refused(be('Jo Marsh').ask('billing', { do: 'start' }))).toBe('This account has been closed.')
  })

  it('has another mark for every other badge of the company, which is only fetched then', async () => {
    const firm = t.firms.find((f) => f.name === 'Reed Electrical')!
    const mark = async () => ((await be('Lee Novak').db.rpc('standing')).data as Row).firm as Row
    const was = await mark()
    expect([was.company.logo, was.badge]).toEqual([undefined, expect.any(String)])
    firm.company = { ...firm.company, logo: 'data:image/png;base64,AAAB' }
    const now = await mark()
    expect([now.company.logo, now.badge === was.badge]).toEqual([undefined, false])
    firm.company = { ...firm.company, logo: 'data:image/png;base64,AABA' }
    expect((await mark()).badge).not.toBe(now.badge)
    expect(await mark()).toEqual(await mark())
  })

  it('is the same of the photos and the PDFs that go with it', async () => {
    const copy = t.copies[0]
    const [mine, theirs] = [`copies/${copy.id}/a`, `jobs/${copy.firm_id}/a`]
    for (const at of [mine, theirs]) files.set(at, new Blob(['x']))
    const gets = async (name: string, at: string) => !!(await be(name).db.storage.from('files').download(at)).data
    expect(await Promise.all([gets('Alex Carter', theirs)])).toEqual([true])
    expect([await gets('Robin Shaw', theirs), await gets('Pat Lowe', mine), await gets('Pat Lowe', theirs), await gets('Dee Walsh', mine), await gets('Jo Marsh', theirs)]).toEqual([true, true, false, false, false])
    const puts = async (name: string, at: string) => !(await be(name).db.storage.from('files').upload(at, new Blob(['y']))).error
    expect([await puts('Pat Lowe', mine), await puts('Robin Shaw', mine), await puts('Jo Marsh', theirs), await puts('Robin Shaw', theirs)]).toEqual([false, true, false, true])
  })
})

describe('who can write what', () => {
  const REED = () => ({ firm_id: firmOf('Reed Electrical'), id: 'new-job', meta: {}, data: {}, updated: '2026-01-01T00:00:00Z' })
  const no = async (p: PromiseLike<{ error: { code: string } | null }>) => (await p).error?.code
  it('has a job changed by anybody in the company, from what it was last known as', async () => {
    const { db } = be('Lee Novak')
    const job = t.jobs.find((j) => j.firm_id === firmOf('Reed Electrical'))!
    const change = async (rev: number) => (await db.from('jobs').update({ data: { name: 'Theirs' }, updated: 'now' }).eq('firm_id', job.firm_id).eq('id', job.id).eq('rev', rev).select('rev')).data
    expect(await change(1)).toEqual([{ rev: 2 }])
    expect(job).toMatchObject({ rev: 2, saved_by: idOf('Lee Novak'), data: { name: 'Theirs' } })
    // somebody else has saved it since
    expect(await change(1)).toEqual([])
    expect((await db.from('jobs').insert(REED()).select('rev')).data).toEqual([{ rev: 1 }])
    expect(await no(db.from('jobs').insert(REED()))).toBe('23505')
  })

  it('has nobody write for another company, nor fill in what is not theirs to say', async () => {
    const { db } = be('Jo Marsh')
    expect(await no(db.from('jobs').insert(REED()))).toBe('42501')
    expect(await no(db.from('jobs').update({ rev: 9 }).eq('id', 'made-flat'))).toBe('42501')
    expect(await no(db.from('profiles').update({ role: 'creator' }).eq('id', idOf('Jo Marsh')))).toBe('42501')
    expect(await no(db.from('memberships').insert({ firm_id: firmOf('Marsh & Co') }))).toBe('42501')
    // what is not theirs is not there to be changed
    expect((await db.from('jobs').update({ data: {} }).eq('firm_id', firmOf('Reed Electrical')).select('id')).data).toEqual([])
    expect((await be('Lee Novak').db.from('firms').update({ name: 'Mine now' }).eq('id', firmOf('Reed Electrical')).select('id')).data).toEqual([])
    expect((await be('Sam Reed').db.from('prices').update({ customer: 1 }).eq('only_row', true).select('customer')).data).toEqual([])
  })

  it('stops with the membership, and goes on with it', async () => {
    const m = t.memberships.find((x) => x.firm_id === firmOf('Reed Electrical'))!
    m.status = 'canceled'
    expect(await no(be('Sam Reed').db.from('jobs').insert(REED()))).toBe('42501')
    m.status = 'active'
    m.seats = 1
    // there is room for one, and that is whoever set the company up
    expect((await be('Sam Reed').db.rpc('standing')).data).toMatchObject({ may: true })
    expect((await be('Lee Novak').db.rpc('standing')).data).toMatchObject({ may: false })
    expect(await no(be('Lee Novak').db.from('jobs').insert(REED()))).toBe('42501')
    expect(await no(be('Sam Reed').db.from('jobs').insert(REED()))).toBeUndefined()
  })

  it('lets an engineer who has stopped paying look at it all and take back what they have shared, and nothing more', async () => {
    const reed = firmOf('Reed Electrical')
    const copy = { ...t.copies[0], id: 'theirs', firm_id: reed, job_id: 'made-site', name: 'The site' }
    t.copies.push(copy)
    t.memberships.find((x) => x.firm_id === reed)!.status = 'canceled'
    const { db } = be('Sam Reed')
    expect((await db.from('jobs').select('id')).data).toHaveLength(t.jobs.filter((j) => j.firm_id === reed).length)
    expect((await db.from('jobs').update({ data: {} }).eq('id', 'made-site').select('id')).data).toEqual([])
    expect((await db.from('copies').update({ name: 'Another name' }).eq('id', 'theirs').select('id')).data).toEqual([])
    expect(await no(db.from('handed').insert({ from_firm: reed, job_id: 'made-site', to_email: 'jo@marsh.example', name: 'The site', data: {} }))).toBe('42501')
    expect((await db.from('copies').delete().eq('id', 'theirs').select('id')).data).toEqual([{ id: 'theirs' }])
  })

  it('has a job taken by somebody who has a place in a company, and turned down by anybody it was sent to', async () => {
    const [sent] = t.handed
    const reed = firmOf('Reed Electrical')
    sent.to_email = 'sam@reed.example'
    t.memberships.find((x) => x.firm_id === reed)!.status = 'canceled'
    const takes = async (yes: boolean) => (await be('Sam Reed').db.rpc('answer_handed', { sent: sent.id, take: yes })).error?.message
    expect([await takes(true), sent.status]).toEqual([expect.stringMatching(/membership/), 'waiting'])
    expect([await takes(false), sent.status]).toEqual([undefined, 'declined'])
  })

  it('has nobody but the creator do anything to people, or set what anything costs', async () => {
    for (const name of ['Robin Shaw', 'Sam Reed', 'Dee Walsh'])
      for (const what of ['invite', 'free', 'remove', 'restore', 'access', 'package', 'change', 'waive', 'tested', 'end-package', 'link']) expect([name, what, await refused(be(name).ask('people', { do: what, id: idOf('Jo Marsh') }))]).toEqual([name, what, 'Only the creator can do that.'])
    const { db } = be('Sam Reed')
    expect((await db.from('ai_settings').update({ fee: 0 }).eq('one', true).select('fee')).data).toEqual([])
    expect((await db.rpc('give_ai_credit', { firm: firmOf('Reed Electrical'), customer: null, pence: 1000, how: 'given', note: '' })).error?.message).toBe('That is for whoever runs the app.')
    expect((await db.rpc('ai_money')).data).toBeNull()
    // their own name and number are theirs, and what they are is not
    expect((await db.from('profiles').update({ name: 'Sam R Reed', phone: '01632 960 149' }).eq('id', idOf('Sam Reed')).select('name')).data).toEqual([{ name: 'Sam R Reed' }])
    for (const x of [{ role: 'creator' }, { free: true }, { status: 'active' }, { firm_id: firmOf('Carter Electrical') }, { email: 'boss@reed.example' }]) expect([x, await no(db.from('profiles').update(x).eq('id', idOf('Sam R Reed')))]).toEqual([x, '42501'])
  })

  it('has what somebody is changed with the AI credit that they have, and not where something of theirs would go with their company', async () => {
    const { ask } = be('Alex Carter')
    const [jo, credit] = [idOf('Jo Marsh'), (id: ID) => t.ai_credit.filter((x) => (x.customer_id ?? t.firms.find((f) => f.id === x.firm_id)?.owner_id) === id).reduce((n, x) => n + x.pence, 0)]
    const into = (id: ID, role: string) => ask('people', { do: 'change', id, name: 'Somebody', phone: '', email: t.profiles.find((p) => p.id === id)!.email, company: '', role })
    // the ones who are free and have nothing: made a company, and a customer again
    const dee = t.profiles.find((p) => p.role === 'customer' && !t.memberships.some((m) => m.customer_id === p.id))!.id
    t.ai_credit.push({ id: 900, at: '2026-12-01T09:00:00Z', firm_id: null, customer_id: dee, what: 'paid', pence: 1000, by_id: null, said: '', chat_id: null, board_id: null, cents: 0 })
    const had = credit(dee)
    await into(dee, 'engineer')
    expect(t.ai_credit.find((x) => x.id === 900)).toMatchObject({ firm_id: t.profiles.find((p) => p.id === dee)!.firm_id, customer_id: null })
    await into(dee, 'customer')
    expect([t.ai_credit.find((x) => x.id === 900)!.customer_id, credit(dee)]).toEqual([dee, had])
    // what they have shown another engineer, or made for the library, would be gone
    const firm = t.profiles.find((p) => p.id === jo)!.firm_id
    for (const x of ['jobs', 'requests', 'copies', 'papers', 'shown', 'library'] as const) t[x] = t[x].filter((r) => (r.firm_id ?? r.from_firm) !== firm)
    t.handed = t.handed.filter((r) => r.from_firm !== firm)
    for (const [list, line, why] of [['shown', { id: 'x', from_firm: firm }, 'shared notes'], ['library', { id: 'x', firm_id: firm, by_id: jo }, 'things for the library']] as const) {
      t[list].push(line)
      expect(await refused(into(jo, 'customer'))).toContain(why)
      t[list].pop()
    }
    expect(await refused(into(jo, 'customer'))).toBe('It was done.')
  })

  it('has nobody asked again as the other kind where credit has been put in for them since', async () => {
    const { ask, db } = be('Alex Carter')
    await ask('people', { do: 'invite', email: 'new@tess.example', role: 'engineer', free: true, name: 'Tess', company: 'Tess Electrical' })
    await db.rpc('give_ai_credit', { firm: firmOf('Tess Electrical'), customer: null, pence: 500, how: 'given', note: '' })
    expect(await refused(ask('people', { do: 'invite', email: 'new@tess.example', role: 'customer', free: true, name: 'Tess' }))).toContain('they keep it')
    expect(t.firms.some((f) => f.name === 'Tess Electrical')).toBe(true)
  })

  it('has a customer who has not paid answer a quote and ask for work, but not have the work of others put on a build', async () => {
    const pat = t.profiles.find((p) => p.name === 'Pat Lowe')!
    pat.free = false
    const { db } = be('Pat Lowe')
    const [copy] = t.copies
    const asks = async (x: Row) => (await db.from('requests').insert({ title: 'A light', ...x })).error?.code
    expect([await asks({ kind: 'work', copy_id: copy.id }), await asks({ kind: 'fault', firm_id: firmOf('Carter Electrical') }), await asks({ kind: 'add', copy_id: copy.id })]).toEqual([undefined, undefined, '42501'])
    const quote = t.papers.find((x) => x.kind === 'quote' && x.customer_email === pat.email)!
    expect([(await db.rpc('answer_paper', { paper: quote.id, said: 'yes' })).error, quote.answer]).toEqual([null, 'yes'])
    // it is theirs to answer, and nobody else's
    expect([(await be('Dee Walsh').db.rpc('answer_paper', { paper: quote.id, said: 'no' })).error?.message, quote.answer]).toEqual([expect.any(String), 'yes'])
  })

  it('has a customer ask those that they know, change it until it is answered, and pay for a check of somebody else’s work', async () => {
    const { db, ask } = be('Dee Walsh', { pay: async () => false })
    const asks = (x: Row) => db.from('requests').insert({ kind: 'work', title: 'A light', ...x }).select('*').single()
    expect((await asks({ firm_id: firmOf('Reed Electrical') })).error?.message).toBe('Choose which electrician to ask.')
    const { data: r } = await asks({ firm_id: firmOf('Carter Electrical') })
    expect(r).toMatchObject({ status: 'draft', fee_pence: 0, customer_id: idOf('Dee Walsh') })
    expect((await db.rpc('send_request', { request: (r as Row).id })).error).toBeNull()
    expect((await db.from('requests').update({ title: 'Two lights' }).eq('id', (r as Row).id).select('title,changed_at')).data).toEqual([{ title: 'Two lights', changed_at: expect.any(String) }])
    await be('Alex Carter').db.rpc('answer_request', { request: (r as Row).id, outcome: 'declined', words: 'No.', visit: null, visited: null })
    expect((await be('Dee Walsh').db.from('requests').update({ title: 'Three' }).eq('id', (r as Row).id).select('id')).data).toEqual([])
    // about a build of theirs, by somebody else: it is not sent until it is paid for
    t.copies[0].customer_email = t.profiles.find((p) => p.name === 'Dee Walsh')!.email
    const pays = be('Dee Walsh', { pay: async () => false })
    const { data: other } = await pays.db.from('requests').insert({ copy_id: t.copies[0].id, kind: 'add', title: 'A new shower', done_by: 'Somebody' }).select('*').single()
    expect(other).toMatchObject({ status: 'draft', fee_pence: 500 })
    await expect(pays.ask('billing', { do: 'request', id: (other as Row).id })).rejects.toThrow('Nothing has been paid.')
    expect(t.requests.find((x) => x.id === (other as Row).id)!.status).toBe('draft')
    await be('Dee Walsh').ask('billing', { do: 'request', id: (other as Row).id })
    expect(t.requests.find((x) => x.id === (other as Row).id)!.status).toBe('sent')
    expect(ask).toBeTypeOf('function')
  })

  it('takes an answer back when the price it was given to is changed', async () => {
    const quote = t.papers.find((x) => x.kind === 'quote' && x.customer_email === 'pat.lowe@example.com')!
    expect((await be('Pat Lowe').db.rpc('answer_paper', { paper: quote.id, said: 'yes' })).error).toBeNull()
    expect(quote.answer).toBe('yes')
    await be('Alex Carter').db.from('papers').update({ title: 'The same price' }).eq('id', quote.id)
    expect(quote.answer).toBe('yes')
    await be('Alex Carter').db.from('papers').update({ total_pence: quote.total_pence + 100 }).eq('id', quote.id)
    expect(quote).toMatchObject({ answer: null, answered_at: null })
  })
})

describe('paying', () => {
  const m = () => t.memberships.find((x) => x.firm_id === firmOf('Reed Electrical'))!
  it('is on a page that stands in for the card company’s, and nothing comes of going back from it', async () => {
    t.memberships = t.memberships.filter((x) => x !== m())
    const asked: unknown[] = []
    const pay = (yes: boolean) => ({ pay: async (x: unknown) => (asked.push(x), yes) })
    await expect(be('Sam Reed', pay(false)).ask('billing', { do: 'start' })).rejects.toThrow('Nothing has been paid.')
    expect(m()).toBeUndefined()
    await be('Sam Reed', pay(true)).ask('billing', { do: 'start' })
    // two of them in the company: £15 for the first and £5 for each one more
    expect(asked).toEqual([1, 2].map(() => ({ what: 'The membership', pounds: 20, monthly: true })))
    expect(m()).toMatchObject({ status: 'active', seats: 2, monthly_pence: 2000 })
    await expect(be('Lee Novak').ask('billing', { do: 'start' })).rejects.toThrow('Your membership is paid by whoever set up your company’s account.')
  })

  it('starts with as many free days as the creator has said, for an engineer who has never paid', async () => {
    const was = m()
    t.memberships = t.memberships.filter((x) => x !== was)
    t.prices[0].trial_days = 14
    const asked: unknown[] = []
    const pay = async (x: unknown) => (asked.push(x), true)
    await be('Sam Reed', { pay }).ask('billing', { do: 'start' })
    expect(asked).toEqual([{ what: 'The membership', pounds: 20, monthly: true, free: 14 }])
    expect(m()).toMatchObject({ status: 'trialing', seats: 2, monthly_pence: 2000 })
    expect(Math.round((Date.parse(m().period_end) - Date.now()) / 864e5)).toBe(14)
    expect((await be('Sam Reed').db.rpc('standing')).data).toMatchObject({ may: true, membership: { status: 'trialing' } })
    // whoever stops and starts again has had theirs, and a customer has none
    m().status = 'canceled'
    await be('Sam Reed', { pay }).ask('billing', { do: 'start' })
    t.memberships = t.memberships.filter((x) => x.customer_id !== idOf('Dee Walsh'))
    await be('Dee Walsh', { pay }).ask('billing', { do: 'start' })
    expect(asked.slice(1)).toEqual([20, 10].map((pounds) => ({ what: 'The membership', pounds, monthly: true })))
    expect(m().status).toBe('active')
  })

  it('goes by how many there are in the company', async () => {
    const { ask } = be('Sam Reed')
    await ask('billing', { do: 'add-engineer', name: 'Kit Snow', email: 'kit@reed.example' })
    expect(m()).toMatchObject({ seats: 3, monthly_pence: 2500 })
    await ask('billing', { do: 'engineer', id: idOf('Kit Snow'), on: false })
    expect(m()).toMatchObject({ seats: 2, monthly_pence: 2000 })
    await expect(ask('billing', { do: 'engineer', id: idOf('Sam Reed'), on: false })).rejects.toThrow('who cannot be taken off it')
  })

  it('is seen to where the card is, and whoever went there finds the app as that has left it', async () => {
    const back = vi.fn()
    /** The app is left for that page, so nothing waits for an answer: it is over when they are back. */
    const there = async (name: string, how: Awaited<ReturnType<Ways['card']>>) => {
      const n = back.mock.calls.length
      void be(name, { card: async () => how, back }).ask('billing', { do: 'portal' })
      await vi.waitFor(() => expect(back.mock.calls.length).toBe(n + 1))
    }
    await there('Sam Reed', 'refused')
    expect(m().status).toBe('past_due')
    // it is tried again for a while before anything stops
    expect((await be('Sam Reed').db.rpc('standing')).data).toMatchObject({ may: true, membership: { status: 'past_due' } })
    // another card is what puts that right
    await be('Sam Reed', { give: async () => ({ ...CARDS.another }) }).ask('billing', { do: 'card' })
    expect(m()).toMatchObject({ status: 'active', card: CARDS.another })
    await there('Sam Reed', 'stop')
    expect(m()).toMatchObject({ status: 'active', ending: true })
    await there('Sam Reed', 'stopped')
    expect((await be('Lee Novak').db.rpc('standing')).data).toMatchObject({ may: false })
    // a package goes with what was paid for it
    await there('Ali Khan', 'stopped')
    expect(t.packages.find((x) => x.customer_email === t.profiles.find((p) => p.name === 'Ali Khan')!.email)!.status).toBe('ended')
    await expect(be('Lee Novak').ask('billing', { do: 'portal' })).rejects.toThrow('Only whoever set up your company’s account can do that.')
    // in a demo it is only said what it would open
    await expect(openServer(t, files, idOf('Sam Reed')).ask('billing', { do: 'portal' })).rejects.toThrow('In your own account this opens the card company’s page')
  })
})

describe('the AI', () => {
  const at = (name: string, side?: string) => be(name).ask('chat', { do: 'state', ...(side && { side }) }) as Promise<Row>
  const rpc = async (name: string, fn: string, body: Row = {}) => (await be(name).db.rpc(fn, body)) as unknown as { data: Row; error: { message: string } | null }
  const say = (name: string, x: Row) => be('Alex Carter').db.from('ai_people').upsert({ id: idOf(name), ...x })
  const rules = (x: Row) => be('Alex Carter').db.from('ai_settings').update(x).eq('one', true)
  const reed = () => firmOf('Reed Electrical')
  const tab = () => t.ai_tabs.find((x) => x.firm_id === reed())
  const left = () => Math.round(t.ai_credit.filter((x) => x.firm_id === reed()).reduce((n, x) => n + x.pence, 0) * 100) / 100
  /** They have used this much of it, in US cents. */
  const uses = (name: string, cents: number) => {
    be(name)
    return aiUsed({ id: 'chat', pence: 0 }, cents)
  }

  it('is there as the creator has said it for each kind of person, or for one of them by name', async () => {
    const who = ['Alex Carter', 'Robin Shaw', 'Sam Reed', 'Dee Walsh', 'Pat Lowe']
    const may = async () => {
      const all: Row = {}
      for (const n of who) all[n] = (await at(n)).may
      return all
    }
    expect(await may()).toEqual({ 'Alex Carter': true, 'Robin Shaw': true, 'Sam Reed': false, 'Dee Walsh': false, 'Pat Lowe': false })
    await rules({ engineers: true, company: false })
    await say('Dee Walsh', { eproject: true })
    expect(await may()).toEqual({ 'Alex Carter': true, 'Robin Shaw': false, 'Sam Reed': true, 'Dee Walsh': true, 'Pat Lowe': false })
    await say('Sam Reed', { eproject: false })
    expect([(await at('Sam Reed')).may, (await at('Lee Novak')).may]).toEqual([false, true])
    // it is known where they stand, and that it has changed
    const stands = async (n: string) => (await rpc(n, 'standing')).data.ai as Row
    const was = await stands('Lee Novak')
    expect(was).toMatchObject({ eproject: true, certiphase: false })
    await say('Lee Novak', { off: ['quotes'] })
    expect((await stands('Lee Novak')).mark).not.toBe(was.mark)
    expect(await at('Lee Novak')).toMatchObject({ off: ['quotes'] })
    // one who has stopped paying has not got it, whatever has been said of them
    t.memberships.find((x) => x.firm_id === reed())!.status = 'canceled'
    expect(await stands('Lee Novak')).toMatchObject({ eproject: false })
    // nobody but the creator says so
    expect((await be('Sam Reed').db.from('ai_people').select('*')).data).toEqual([])
    expect((await be('Sam Reed').db.from('ai_people').upsert({ id: idOf('Sam Reed'), eproject: true })).error?.code).toBe('42501')
    const list = (await rpc('Alex Carter', 'access_list')).data as unknown as Row[]
    expect(list.find((x) => x.id === idOf('Lee Novak'))).toMatchObject({ ai_eproject: true, ai_certiphase: false, ai_own: true })
    expect(list.find((x) => x.id === idOf('Robin Shaw'))).toMatchObject({ ai_eproject: false, ai_own: false })
  })

  it('is only the ones that have been left open, for everybody or for one of them', async () => {
    const opus = 'claude-opus-5-6'
    await rules({ open: { [opus]: ['low', 'medium'], 'claude-haiku-5-5': ['high'] } })
    expect(await at('Robin Shaw')).toMatchObject({ models: [opus, 'claude-haiku-5-5'], efforts: ['low', 'medium', 'high'], open: { [opus]: ['low', 'medium'], 'claude-haiku-5-5': ['high'] } })
    // an app from before this is told the nearest to it, and can still say it its own way
    expect(t.ai_settings[0]).toMatchObject({ models: ['claude-haiku-5-5', opus], effort: 'high' })
    await rules({ models: [opus], effort: 'medium' })
    expect(t.ai_settings[0].open).toEqual({ [opus]: ['low', 'medium'] })
    await say('Robin Shaw', { open: { [opus]: ['low', 'medium', 'high', 'xhigh', 'max'] } })
    expect((await at('Robin Shaw')).efforts).toEqual(['low', 'medium', 'high', 'xhigh', 'max'])
    await say('Robin Shaw', { open: {} })
    expect((await at('Robin Shaw')).may).toBe(false)
    // the creator has all of them
    expect((await at('Alex Carter')).open[opus]).toContain('max')
  })

  it('is paid for by the card, £10 each time that £10 is owed, and up to what they have said for a week', async () => {
    await rules({ engineers: true })
    expect(await at('Sam Reed')).toMatchObject({ pays: true, owner: true, card: false, why: 'credit', pence: 0, week: 0, limit: 1000 })
    expect((await at('Sam Reed')).said).toContain('Add one on the Account page')
    // the card that pays for the membership pays for it once they have said yes
    await expect(be('Lee Novak').ask('billing', { do: 'ai-yes' })).rejects.toThrow('pays for the AI')
    await be('Sam Reed').ask('billing', { do: 'ai-yes' })
    expect(await at('Sam Reed')).toMatchObject({ card: true, why: null })
    expect(await at('Lee Novak')).toMatchObject({ owner: false, card: true, why: null })
    await rpc('Sam Reed', 'set_ai_week', { pence: 2500 })
    // with a fifth on top, and what the card company keep of that: 0.8 x 1.2 / 0.965
    expect(uses('Lee Novak', 1000)).toEqual({ pence: 994.82, say: [] })
    expect([left(), t.ai_payments.length]).toEqual([-994.82, 0])
    expect(uses('Sam Reed', 10).say).toEqual(['You have used £10 of the AI, so £10 has been taken from your card. The receipt is on its way to your email.'])
    expect(left()).toBe(-4.77)
    expect(t.ai_payments).toMatchObject([{ status: 'paid', pence: 1000, fee: 35, card: '4242' }])
    // more than twice as much at once is paid for at once
    expect(uses('Lee Novak', 1500).say[0]).toBe('Your company has used another £10 of the AI. It has been paid for with the company’s card.')
    const now = await at('Sam Reed')
    expect(now).toMatchObject({ why: 'week', limit: 2500 })
    expect(now.said).toContain('You have used the £25 of AI that you set as the most for a week')
    expect((await at('Lee Novak')).said).toContain('whoever set up its account can raise it')
    await rpc('Sam Reed', 'set_ai_week', { pence: 5000 })
    expect((await at('Lee Novak')).why).toBe(null)
    expect((await rpc('Lee Novak', 'set_ai_week', { pence: 90000 })).error?.message).toBe('Only whoever pays for it can say that.')
    expect((await rpc('Sam Reed', 'set_ai_week', { pence: 99 })).error?.message).toBe('Say between £1 and £1,000 a week.')
    // the creator's own company pays nothing, and can use as much in a month as the creator says
    expect(uses('Robin Shaw', 4998)).toEqual({ pence: 3998.4, say: ['You have used the AI as much as you can this month.'] })
    expect(t.ai_credit.at(-1)).toMatchObject({ pence: 0, cents: 4998, firm_id: firmOf('Carter Electrical') })
    await say('Robin Shaw', { month_cents: 9000 })
    expect((await at('Robin Shaw')).why).toBe(null)
    // and so it is for one whom the creator has said they will pay for
    await say('Lee Novak', { free: true })
    expect(await at('Lee Novak')).toMatchObject({ pays: false, why: null })
    expect((await at('Sam Reed')).pays).toBe(true)
  })

  it('stops where the card will not pay, and goes on once another has', async () => {
    await rules({ engineers: true })
    const give = (card?: Row) => ({ give: async () => card as never })
    await expect(be('Sam Reed', give()).ask('billing', { do: 'card' })).rejects.toThrow('Your card has not been changed.')
    await be('Sam Reed', give(CARDS.refused)).ask('billing', { do: 'card' })
    await be('Sam Reed').ask('billing', { do: 'ai-yes' })
    const { say: said } = uses('Sam Reed', 1100)
    expect(said).toEqual(['You have used £10 of the AI, and it could not be taken from your card: your card was declined. You can put that right on the Account page.'])
    expect(await at('Sam Reed')).toMatchObject({ why: 'card' })
    expect((await at('Lee Novak')).said).toContain('until your company’s card has been put right')
    const spent = async (n: string) => (await rpc(n, 'ai_spending')).data
    expect(await spent('Sam Reed')).toMatchObject({ kind: 'pays', owner: true, why: 'card', stuck: { why: 'Your card was declined.', bank: false }, paid: [] })
    expect(await spent('Lee Novak')).not.toHaveProperty('stuck')
    expect((await rpc('Alex Carter', 'ai_money')).data.purses).toMatchObject([{ name: 'Reed Electrical', card: true, stuck: 'Your card was declined.' }])
    // the same one is not asked again by itself, but is when they ask for it. Another is, as it is given
    await be('Sam Reed').ask('billing', { do: 'ai-yes' })
    expect(t.ai_payments).toHaveLength(1)
    await expect(be('Sam Reed').ask('billing', { do: 'ai-no' })).rejects.toThrow('What has been used up to now has to be paid for first.')
    expect(t.ai_payments).toHaveLength(2)
    await be('Sam Reed', give(CARDS.another)).ask('billing', { do: 'card' })
    expect(t.ai_payments.at(-1)).toMatchObject({ status: 'paid', pence: 1000, card: '4444' })
    expect(left()).toBeGreaterThan(-1000)
    expect((await at('Sam Reed')).why).toBe('week')
  })

  it('has what is left of it paid for as they stop, and no card taken away from what it pays for', async () => {
    await rules({ engineers: true })
    await be('Sam Reed').ask('billing', { do: 'ai-yes' })
    await expect(be('Sam Reed').ask('billing', { do: 'no-card' })).rejects.toThrow('Your membership is paid by this card.')
    uses('Sam Reed', 300)
    await be('Sam Reed').ask('billing', { do: 'ai-no' })
    expect(t.ai_payments).toMatchObject([{ status: 'paid', pence: 299 }])
    expect([tab()!.agreed_at, (await at('Sam Reed')).card]).toEqual([null, false])
    // and by itself as the membership stops
    await be('Sam Reed').ask('billing', { do: 'ai-yes' })
    uses('Lee Novak', 300)
    void be('Sam Reed', { card: async () => 'stopped' }).ask('billing', { do: 'portal' })
    await vi.waitFor(() => expect(t.ai_payments).toHaveLength(2))
    // what the card company keep of so little is more of it, and that is in the price from then on
    expect([t.ai_payments[1].pence, tab()!.agreed_at, (await at('Sam Reed')).may]).toEqual([299, null, false])
    // with nothing paid by it any more, it can go
    await be('Sam Reed').ask('billing', { do: 'no-card' })
    expect(t.memberships.find((x) => x.firm_id === reed())!.card).toBeNull()
    // and whoever then starts again but goes back without giving one has said yes to nothing
    Object.assign(t.memberships.find((x) => x.firm_id === reed())!, { status: 'active' })
    await expect(be('Sam Reed').ask('billing', { do: 'ai-yes' })).rejects.toThrow('No card has been added.')
    expect([tab()!.agreed_at, (await at('Sam Reed')).card]).toEqual([null, false])
    Object.assign(t.memberships.find((x) => x.firm_id === reed())!, { status: 'canceled' })
    // from under £1 on, it is not worth what the card company would keep
    expect(await be('Sam Reed').ask('billing', { do: 'ai-pay' })).toEqual({ done: true })
  })

  it('is told of by the day and by the week: what it cost to the creator, and what was charged to whoever pays', async () => {
    await rules({ engineers: true })
    await be('Sam Reed').ask('billing', { do: 'ai-yes' })
    uses('Alex Carter', 100)
    uses('Robin Shaw', 50)
    uses('Lee Novak', 200)
    uses('Sam Reed', 20)
    const spent = async (n: string) => (await rpc(n, 'ai_spending')).data
    const boss = await spent('Alex Carter')
    expect([boss.kind, boss.days.length, boss.weeks.length]).toEqual(['creator', 14, 12])
    // their own, and that of whoever they pay for. That of the others is beside it, with what they were charged
    expect(boss.weeks.at(-1)).toMatchObject({ d: boss.monday, p: 120, me: 80, others: 176, charged: 218.86 })
    expect(boss.who).toEqual([{ name: 'Alex Carter', p: 80 }, { name: 'Robin Shaw', p: 40 }])
    const sam = await spent('Sam Reed')
    expect(sam).toMatchObject({ kind: 'pays', owner: true, used: 218.86, limit: 1000, card_on: true, agreed: true, stuck: null, card: { last4: '4242' } })
    expect([sam.weeks.at(-1).p, sam.weeks.at(-1).me]).toEqual([218.86, 19.9])
    expect(sam.who.map((x: Row) => x.name)).toEqual(['Lee Novak', 'Sam Reed'])
    const lee = await spent('Lee Novak')
    expect(lee).toMatchObject({ kind: 'pays', owner: false, used: 218.86 })
    for (const mine of ['card', 'paid', 'stuck']) expect(lee).not.toHaveProperty(mine)
    expect(await spent('Robin Shaw')).toEqual({ kind: 'ours', part: 0.01 })
    expect(await spent('Dee Walsh')).toBeNull()
  })

  it('goes with somebody who is made the other kind, all but what was agreed', async () => {
    const pays = { customer_id: idOf('Dee Walsh'), firm_id: null }
    t.ai_tabs.push({ id: 'tab', ...pays, agreed_at: '2026-12-01T09:00:00Z', agreed_by: idOf('Dee Walsh'), week_pence: 1000 })
    t.ai_payments.push({ id: 'paid', ...pays, pence: 1000, status: 'paid', fee: 35, asked_at: '2026-12-01T09:00:00Z', ended_at: '2026-12-01T09:00:00Z' })
    t.memberships = t.memberships.filter((m) => m.customer_id !== idOf('Dee Walsh'))
    await be('Alex Carter').ask('people', { do: 'change', id: idOf('Dee Walsh'), name: 'Dee Walsh', phone: '', email: t.profiles.find((p) => p.name === 'Dee Walsh')!.email, company: 'Walsh Electrical', role: 'engineer' })
    expect(t.ai_payments[0]).toMatchObject({ customer_id: null, firm_id: firmOf('Walsh Electrical') })
    expect(t.ai_tabs).toEqual([])
  })

  it('reads no board for whoever it is off for, and says why in the words of the database', async () => {
    const begin = async (name: string) => (await rpc(name, 'begin_board_read', { board: 'DB1', photos: 1, about: {}, parts: 1 })).error?.message
    expect(await begin('Sam Reed')).toBe('Reading a board from a photo has not been switched on for you.')
    await rules({ engineers: true })
    expect(await begin('Sam Reed')).toBe('There is no AI credit left. Add a card on the Account page, then try again.')
    expect(await begin('Lee Novak')).toBe('There is no AI credit left. Ask whoever set up your company’s account to add a card.')
    await be('Sam Reed').ask('billing', { do: 'ai-yes' })
    await rpc('Sam Reed', 'set_ai_week', { pence: 100 })
    uses('Sam Reed', 80)
    // there is some left, but not enough for a board
    expect(await begin('Sam Reed')).toBe('That is as much of the AI as you said could be used in a week. You can raise it on the Account page.')
    await rpc('Sam Reed', 'set_ai_week', { pence: 1000 })
    expect(await begin('Sam Reed')).toBeUndefined()
    await say('Sam Reed', { off: ['board'] })
    expect(await begin('Sam Reed')).toBe('Reading a board from a photo has not been switched on for you.')
    // every word of why is the database's own
    const words = [...SERVER.matchAll(/^ {2}(?:month|week|card|busy|credit): \['([^']+)', '([^']+)'\]/gm)].flatMap((m) => [m[1], m[2]])
    expect(words).toHaveLength(10)
    for (const x of words) expect([x, SQL.includes(x)]).toEqual([x, true])
  })
})

describe('somebody who has gone', () => {
  it('gets no answer, and has nothing more done for them, whoever is there by then', async () => {
    let over!: () => void
    const slow = new Promise<void>((done) => (over = done))
    const { db, ask } = be('Sam Reed', { up: () => slow, pay: async () => true })
    const jobs = db.from('jobs').select('*').then((x) => x.error?.message)
    const did = refused(ask('billing', { do: 'add-engineer', name: 'Kit Snow', email: 'kit@reed.example' }))
    // both are on their way, and what was done on the device is still being put down
    await new Promise((go) => setTimeout(go, 20))
    be('Jo Marsh')
    over()
    expect(await jobs).toBe('That has been left.')
    expect(await did).toBe('That has been left.')
    expect(t.profiles.some((p) => p.name === 'Kit Snow')).toBe(false)
  })

  it('finds nobody there to ask once it has been shut', async () => {
    const was = be('Sam Reed')
    const { db, ask, live } = shutServer()
    expect(db).toBe(was.db)
    expect((await db.from('jobs').select('*')).error?.message).toBe('That has been left.')
    expect((await db.storage.from('files').download('jobs/x/y')).error?.message).toBe('That has been left.')
    expect((await db.auth.getSession()).data.session).toBeNull()
    await expect(ask('people', { do: 'free' })).rejects.toThrow('That has been left.')
    await expect(live!('chat', {}, () => {}, new AbortController())).rejects.toThrow('That has been left.')
  })
})
