// Trying the app out, gone through as its page does it: everything there is to try goes through, anybody can be followed by anybody,
// and whoever was signed in has all that is theirs exactly as it was, whatever happens on the way. Their own account is a stand-in
// here as well (account/fakeServer.ts), so that it can be told what it was asked, and that it was asked for nothing meanwhile.

import 'jspdf'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { A, addPicture, type Device, newDevice, page, type Page, signIn } from '../account/devices'
import { fakeServer, person } from '../account/fakeServer'
import { onlyLooks } from '../account/state'
import { STANDING } from '../platform/been'
import type { Project } from '../model/types'
import type { Row, Tables } from '../tour/server'
import { COPIES, FIRMS, JOBS, PEOPLE, somebody, WHO } from './people'
import type { PersonId } from './state'
import type { Task } from './tasks'

const OWN = vi.hoisted(() => 'http://server.test')
vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: OWN, key: 'anon-key' } }))
/** For a test to have something wrong with the made-up lists. */
let made: ((x: { tables: Tables }) => void) | undefined
vi.mock('./made', async (real) => {
  const was = await real<typeof import('./made')>()
  return {
    ...was,
    madeWorld: async () => {
      const x = await was.madeWorld()
      made?.(x)
      return x
    },
  }
})

/** The smallest picture that there is. */
const PIC = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z'), (c) => c.charCodeAt(0))
const JPEG = { type: 'image/jpeg' }

let s: ReturnType<typeof fakeServer>
let d: Device
/** Whether somebody made up is in the creator's place: from then on their own account is to be asked for nothing. */
let away: () => boolean = () => false
let asked: string[] = []
/** What has been put in the lists of their own company, over the link that the app keeps by itself. */
let put: Record<string, unknown>[] = []
/** What is asked of their own account waits for this, where it is about such a thing. `begun`: the beginning of the answer comes at once, and it is the rest of it that is waited for. */
let slow: { about: RegExp; until: Promise<void>; begun?: boolean } | undefined
/** What is still waited for, to be over with the test. */
const waits: (() => void)[] = []

/** What the app asks of a page, on top of what the device has: a canvas and a picture that work, though nothing can be seen on them. */
function aPage() {
  const own = globalThis.fetch
  vi.stubGlobal('fetch', async (u: string | URL, o?: RequestInit) => {
    const at = String(u)
    // these come with the app: the photos on the builds, and the letters that a PDF is written in, which it does without
    if (at.startsWith('demos/')) return new Response(PIC, { headers: { 'content-type': JPEG.type } })
    if (at.endsWith('.ttf')) {
      if (slow?.about.test(at)) await slow.until
      return new Response(null, { status: 404 })
    }
    if (at.startsWith(OWN)) {
      if (away()) asked.push(`${o?.method ?? 'GET'} ${at}`)
      const late = slow?.about.test(at) ? slow : undefined
      if (late?.begun) {
        const r = await own(at, o)
        const rest = async (to: ReadableStreamDefaultController) => (await late.until, to.enqueue(new Uint8Array(await r.arrayBuffer())), to.close())
        return new Response(new ReadableStream({ start: rest }), { status: r.status, headers: r.headers })
      }
      await late?.until
      if (at.includes('/rest/v1/cp_') && o?.method === 'POST') put.push(...[JSON.parse(String(o.body))].flat())
    }
    return own(at, o)
  })
  const canvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), toBlob: (done: (b: Blob) => void) => done(new Blob([PIC], JPEG)), toDataURL: () => `data:image/jpeg;base64,${btoa(String.fromCharCode(...PIC))}` })
  const all = globalThis as unknown as { window: Record<string, unknown>; document: Record<string, unknown> }
  const wide = { innerWidth: 1280, innerHeight: 800, matchMedia: () => ({ matches: true }) }
  Object.assign(all.window, { setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a), clearTimeout, ...wide })
  Object.assign(all.document, { hidden: false, activeElement: null, querySelector: () => null, removeEventListener: () => {}, createElement: canvas })
  for (const [k, v] of Object.entries(wide)) vi.stubGlobal(k, v)
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 1
      naturalHeight = 1
      onload = () => {}
      set src(_: string) {
        queueMicrotask(() => this.onload())
      }
    },
  )
}

/** The creator on this device, with jobs, a photo, a customer and settings of their own, one of the jobs open, and all of it in their account. */
async function creator() {
  person(s, A, 'creator', 'Own Person')
  signIn(s, A, d)
  const one = await page()
  const { db } = one.api
  away = () => one.api.db !== db
  one.st().setSettings((x) => {
    x.company.name = 'Own firm'
    x.certSeq = 7
  })
  await one.st().createProject('Own job')
  one.st().mutate((p) => void Object.assign(p.client, { name: 'Own Customer', email: 'customer@own.test' }))
  await addPicture(one, 'own-photo')
  await one.st().createProject('Another of their own')
  one.st().mutate((p) => void (p.notes = 'As it was left'))
  one.sync.startSync()
  await one.sync.syncNow()
  await one.st().save()
  const [world, { useTry }, { who }, { whoIsHere }, { TASKS }, { usePapers }, tour, { pace }] = await Promise.all([
    import('./world'),
    import('./state'),
    import('../platform/who'),
    import('../platform/me'),
    import('./tasks'),
    import('../account/papers'),
    import('../tour/tour'),
    import('../ai/pretend'),
  ])
  // the AI takes its time over an answer, for it to be read
  Object.assign(pace, { thinks: 0, words: 0 })
  const engineers = ['Own Person', ...PEOPLE.map((p) => p.name)].map((name) => ({ id: name, name }))
  /** All that is theirs: on the screen, on the device and in their account. */
  const theirs = () => {
    const { index, bin, settings, project, own, past, future, undone, locked, ui } = one.st()
    const { me, phase, asks, told, shown, prices } = one.who()
    return structuredClone({
      page: { index, bin, settings, project, own, past, future, undone, locked, ui },
      account: { me, phase, asks, told, shown, prices, papers: usePapers.getState().list, who: who(), signs: whoIsHere({ engineers } as never)?.name },
      // what they have ticked is kept with the rest of theirs, and so is what the app last heard from their company
      device: [...d.kept].filter(([k]) => k !== 'tried' && k !== 'link').sort(([a], [b]) => (a < b ? -1 : 1)),
      // when the account was last asked is nothing of theirs: it is asked by itself every so often
      small: [...d.words].map(([k, v]) => [k, k === STANDING ? v.replace(/"at":\d+/, '') : v]).sort(([a], [b]) => (a < b ? -1 : 1)),
      server: [s.firms, s.jobs, s.settings, s.files].map((x) => [...x]),
    })
  }
  return { ...world, one, db, useTry, usePapers, TASKS, tour, theirs }
}
let c: Awaited<ReturnType<typeof creator>>
let was: ReturnType<typeof c.theirs>
let one: Page

beforeAll(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  s = fakeServer()
  // the company has its lists, with nothing in them yet, one at a time or all in one go
  const none = { at: '2026-12-28T00:00:00Z', rows: {}, counts: Object.fromEntries(['clients', 'links', 'jobs', 'certs', 'files', 'visits'].map((t) => [t, 0])) }
  s.refuse = (method, path) => (path.startsWith('/rest/v1/rpc/cp_pull') ? { status: 200, body: none } : path.startsWith('/rest/v1/cp_') ? { status: method === 'POST' ? 201 : 200, body: method === 'GET' ? [] : null } : undefined)
  d = newDevice()
  aPage()
  c = await creator()
  one = c.one
  // their customers go to their own company by themselves, once all that is theirs is in the account. That takes its time the first time, and is over before anybody is tried out
  const { useTheirs } = await import('../account/theirs')
  await vi.waitFor(() => expect([put.some((x) => x.name), useTheirs.getState().at.busy]).toEqual([true, false]), 120000)
}, 240000)
afterAll(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
beforeEach(async () => {
  await one.sync.syncNow()
  await one.st().save()
  asked = []
  was = c.theirs()
})
afterEach(async () => {
  made = slow = undefined
  for (const over of waits.splice(0)) over()
  await c.stopTrying()
  c.useTry.setState({ done: {} })
  vi.mocked(console.error).mockRestore?.()
})

/** Everything is as it was, and it is their own account that is asked again. */
function same() {
  expect(asked).toEqual([])
  expect(c.theirs()).toEqual(was)
  const { on, busy, pay, card } = c.useTry.getState()
  expect([on, busy, pay, card]).toEqual([undefined, undefined, undefined, undefined])
  expect(one.store.isAside()).toBe(false)
  expect(one.api.db).toBe(c.db)
}
const app = (id: PersonId): id is keyof typeof WHO => !somebody(id).team
const task = (id: string): Task => c.TASKS.find((t) => t.id === id)!

describe('the people, and what there is to try', () => {
  it('has everybody once, by the names and for the prices that they have there', async () => {
    const { tables: t } = await (await import('./made')).madeWorld()
    expect(PEOPLE.map((p) => p.id).sort()).toEqual([...Object.keys(WHO), 'employee', 'certiphase'].sort())
    const [{ engineer_first: first, customer }] = t.prices
    for (const p of PEOPLE) {
      if (!app(p.id)) continue
      const me = t.profiles.find((x) => x.id === WHO[p.id as keyof typeof WHO])!
      expect(me.name).toBe(p.name)
      const firm = t.firms.find((f) => f.id === me.firm_id)
      const pays = t.memberships.find((m) => (firm ? m.firm_id === firm.id && firm.owner_id === me.id : m.customer_id === me.id))?.monthly_pence
      const nothing = me.role === 'creator' || (firm ? firm.free || firm.owner_id !== me.id : me.free)
      const pounds = (pays ?? (nothing ? 0 : firm ? first : customer)) / 100
      expect([p.id, /£(\d+)/.exec(p.pays)?.[1] ?? '0', p.pays.startsWith('Nothing')]).toEqual([p.id, String(pounds), !pays])
    }
  }, 120000)

  it('has nobody real in it: every address and every number is one that is kept for examples', async () => {
    const { tables } = await (await import('./made')).madeWorld()
    const all = JSON.stringify(tables)
    const addresses = new Set(all.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g))
    expect(addresses.size).toBeGreaterThan(20)
    expect([...addresses].filter((x) => !/[@.]example(\.com)?$/.test(x))).toEqual([])
    expect((all.match(/\b0\d{4} ?\d{3} ?\d{3}\b/g) ?? []).filter((x) => !x.startsWith('01632 960'))).toEqual([])
  })

  it('asks for nothing that could not be there: what Pat shows is on a wall of the house, in no window or door and on nothing else, and Dee’s light is on her own build', async () => {
    const { tables: t } = await (await import('./made')).madeWorld()
    const { openingAt } = await import('../model/openings')
    const { closestOnSeg } = await import('../geom/geom')
    const { p } = t.jobs.map((j) => ({ p: j.data })).find((x) => x.p.id === JOBS.home)!
    const [shown] = t.requests.filter((r) => r.customer_id === WHO.home && r.wants)
    expect(shown.wants).toHaveLength(2)
    for (const w of shown.wants) {
      const l = p.buildings.find((b: { id: string }) => b.id === w.buildingId)!.levels.find((x: { id: string }) => x.id === w.levelId)!
      const walls = l.rooms.flatMap((r: { poly: { x: number; y: number }[] }) => r.poly.map((a, i) => closestOnSeg(w, a, r.poly[(i + 1) % r.poly.length]).d))
      expect([w.kind, Math.min(...walls) < 0.01]).toEqual([w.kind, true])
      expect([w.kind, openingAt(l, w)]).toEqual([w.kind, undefined])
      const near = p.points.filter((x: typeof w) => x.buildingId === w.buildingId && x.levelId === w.levelId && Math.hypot(x.x - w.x, x.y - w.y) < 0.3)
      expect([w.kind, near.map((x: { kind: string }) => x.kind)]).toEqual([w.kind, []])
    }
    // and it is not what the quote that is on the house already is for
    expect(t.papers.filter((x) => x.customer_email === t.profiles.find((x) => x.id === WHO.home)!.email && x.kind === 'quote').map((x) => x.title)).not.toContain(shown.title)
    const porch = t.requests.find((r) => r.customer_id === WHO.customer && r.place === 'Porch')!
    expect([porch.job_id, t.copies.find((x) => x.id === porch.copy_id)?.job_id]).toEqual([JOBS.mill, JOBS.mill])
  })

  it('has every job of theirs as it should be: a copy is from no earlier day than what is on it, and the app says nothing against the wiring or a certificate but what is meant', async () => {
    const { tables: t } = await (await import('./made')).madeWorld()
    const { checkCertificate } = await import('../certs/check')
    const { formOf } = await import('../certs/forms')
    const { siteFaults } = await import('../elec/faults')
    const { roomForItem } = await import('../geom/geom')
    const today = new Date().toISOString().slice(0, 10)
    const out: string[] = []
    for (const c of t.copies) {
      const p: Project = c.data
      const newest = [...p.certificates.map((x) => x.issued), ...p.circuits.map((x) => x.test.date), ...(p.notebook ?? []).map((x) => x.doneAt)].map((x) => x?.slice(0, 10) ?? '').sort().at(-1)!
      if (newest > c.shared_at.slice(0, 10)) out.push(`${c.name} is from ${c.shared_at.slice(0, 10)}, and has something of ${newest} on it`)
    }
    for (const j of t.jobs) {
      const p: Project = j.data
      // the tasks speak of it by its name, and here it is a job and no example
      if (p.example || /^Example/.test(p.name)) out.push(`${p.name} is still called an example`)
      const meant = p.id === JOBS.half ? /^Kitchen worktop 2/ : p.id === JOBS.una ? /Workbench socket|Garage sockets/ : /^$/
      if (!p.only) for (const f of siteFaults(p)) if (f.level !== 'info' && !meant.test(f.title)) out.push(`${p.name}: ${f.title}, ${f.text}`)
      for (const c of p.certificates) if (c.status === 'issued') for (const x of checkCertificate(formOf(c)!, c, p, today)) if (!meant.test(x.text) && !(p.id === JOBS.work && /^Something in the build has changed|: one has been tested since it was filled in\.$/.test(x.text))) out.push(`${p.name}: ${c.number} ${x.text}`)
      // where a note says that a board is, there it is
      for (const n of p.notebook ?? []) {
        const [, room] = /board is in the (.*?)\./.exec(n.text) ?? []
        const b = room && n.on.t === 'board' && p.boards.find((x) => x.id === n.on.id)
        const l = b && p.buildings.find((x) => x.id === b.buildingId)!.levels.find((x) => x.id === b.levelId)!
        const its = l && roomForItem(l, b)?.name.toLowerCase()
        if (b && !(its && room.includes(its))) out.push(`${p.name}: “${n.text}”, and it is in the ${its}`)
      }
    }
    expect(out).toEqual([])
  }, 120000)

  it('has none of it done before anybody has done anything', async () => {
    const { tables } = await (await import('./made')).madeWorld()
    const was = structuredClone(tables)
    // the made-up company in the other part of the app has a world of its own (src/try/team)
    for (const t of c.TASKS) if (t.worked && t.who !== 'employee' && t.who !== 'certiphase') expect([t.id, t.worked(tables, was)]).toEqual([t.id, expect.stringMatching(/^[A-Z].*[.]$/)])
  })

  it('has those who pay for the AI just short of £10, whatever day it is, and has had it taken from them before', async () => {
    const { madeWorld } = await import('./made')
    const today = Date.now()
    try {
      for (let d = 0; d < 7; d++) {
        vi.useFakeTimers({ toFake: ['Date'], now: today + d * 864e5 })
        const { tables: t } = await madeWorld()
        const all = (whose: (x: Row) => unknown) => {
          const lines = t.ai_credit.filter(whose)
          const sum = (list: Row[]) => list.reduce((n, x) => n + x.pence, 0)
          const paid = t.ai_payments.filter(whose)
          return { owed: Math.round(-sum(lines)), week: -sum(lines.filter((x) => x.what === 'used' && Date.now() - +new Date(x.at) < 7 * 864e5)), paid: paid.length, bought: lines.filter((x) => x.what === 'bought').length, most: Math.max(...lines.map((x) => x.cents)) }
        }
        for (const [whose, limit] of [[(x: Row) => x.firm_id === FIRMS.reed, 2000], [(x: Row) => x.customer_id === WHO.site, 1000]] as const) {
          const x = all(whose)
          expect([d, x]).toEqual([d, { ...x, owed: 998, bought: x.paid }])
          expect([d, x.paid > 0, x.week < limit - 300, x.most < 400]).toEqual([d, true, true, true])
        }
        // whoever runs the app pays nothing into it, and sees what it came to
        expect(t.ai_credit.filter((x) => x.firm_id === FIRMS.carter).every((x) => x.what === 'used' && !x.pence && x.cents > 0)).toBe(true)
        expect(t.ai_credit.map((x) => x.id)).toEqual(t.ai_credit.map((_, i) => i + 1))
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('is told of each in a few plain words, in an order that works, and never of too much at once', () => {
    const { TASKS } = c
    expect(new Set(TASKS.map((t) => t.id)).size).toBe(TASKS.length)
    for (const t of TASKS) {
      expect(t.id).toMatch(new RegExp(`^${t.who}/[a-z-]+$`))
      expect([t.id, /^[A-Z]/.test(t.name), /[.!]$/.test(t.name), t.name.length < 70]).toEqual([t.id, true, false, true])
      expect([t.id, /^[A-Z].*[.]$/.test(t.say), t.say.length < 330]).toEqual([t.id, true, true])
      expect(`${t.name} ${t.say}`).not.toMatch(/sandbox|mock|dummy|fixture|\bplease\b|!|'/i)
      // what comes first can be done for them, and it can be told whether it has been
      if (t.after) expect([t.id, TASKS.filter((x) => x.id === t.after && x.run && x.worked).length]).toEqual([t.id, 1])
      // where it cannot be done without the page there is a page to do it on
      expect([t.id, !!(t.run || t.go || t.after)]).toEqual([t.id, true])
    }
    const order = c.inOrder(TASKS).map((t) => t.id)
    for (const t of TASKS) if (t.after) expect([t.id, order.indexOf(t.after) < order.indexOf(t.id)]).toEqual([t.id, true])
    for (const p of PEOPLE) if (!p.team) expect([p.id, TASKS.filter((t) => t.who === p.id).length <= 26]).toEqual([p.id, true])
  })

  it('has none of it fetched before it is wanted: the door to the app has only who they are', () => {
    // the AI's part of it is with the rest of the AI, and is fetched with the list
    const all = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.|^try|^ai.(team.)?(tries|pretend)/.test(f))
    const taken = all.flatMap((f) => [...readFileSync(join('src', f), 'utf8').matchAll(/^import (type )?.* from '[./]*\/try\/([\w/]+)'/gm)].filter(([, words]) => !words).map(([, , what]) => what))
    expect(new Set(taken)).toEqual(new Set(['state']))
    expect(readFileSync('src/try/state.ts', 'utf8').match(/^import (?!type ).*/gm)).toEqual(["import { create } from 'zustand'"])
  })
})

describe('being somebody', () => {
  it('can be anybody, after anybody, each with what is theirs and nothing of the one before', async () => {
    const { tables: t } = await (await import('./made')).madeWorld()
    const ids = PEOPLE.map((p) => p.id)
    // one after another as they are listed, and then by sevens, which puts each of them after somebody else
    for (const id of [...ids, ...ids.map((_, i) => ids[(i * 7) % ids.length])]) {
      await c.beSomebody(id)
      const { index, project, locked, settings } = one.st()
      expect([id, c.useTry.getState().on, project]).toEqual([id, id, null])
      if (!app(id)) {
        expect([id, index.map((m) => m.name)]).toEqual([id, []])
        continue
      }
      const me = t.profiles.find((p) => p.id === WHO[id])!
      const now = one.who().me!
      expect(now).toMatchObject({ id: me.id, name: me.name, email: me.email, madeUp: true })
      const theirs = me.role === 'customer' ? (now.may ? t.copies.filter((x) => x.customer_email === me.email) : []) : t.jobs.filter((j) => j.firm_id === me.firm_id && !j.deleted_at)
      expect([id, index.map((m) => m.name).sort()]).toEqual([id, theirs.map((x) => x.data.name as string).sort()])
      expect([id, locked]).toEqual([id, onlyLooks(now)])
      if (me.role === 'customer') expect([id, (c.usePapers.getState().list ?? []).filter((x) => t.papers.find((y) => y.id === x.id)?.customer_email !== me.email)]).toEqual([id, []])
      else expect(settings.company.name).toBe(t.firms.find((f) => f.id === me.firm_id)!.name)
    }
    // to have been there is not to have done anything
    expect(c.useTry.getState().done).toEqual({})
    await c.stopTrying()
    same()
  }, 240000)

  it('has what one of them does there for the next, and all of it again as it was at first when that is asked for', async () => {
    await c.beSomebody('customer')
    await task('customer/ask').run!()
    await c.beSomebody('boss')
    expect(c.useTry.getState().done).toEqual({ 'customer/ask': true })
    const { useRequests, lookForRequests } = await import('../account/requests')
    const theirs = async () => {
      await lookForRequests()
      return useRequests.getState().list!.filter((r) => r.customer_id === WHO.customer).length
    }
    const n = await theirs()
    await c.startAgain()
    expect(c.useTry.getState()).toMatchObject({ on: 'boss', done: { 'customer/ask': true } })
    expect(await theirs()).toBe(n - 1)
  }, 60000)

  it('opens on where a thing is done, as whoever it is for', async () => {
    await c.takeMeTo('staff/assets')
    expect(c.useTry.getState().on).toBe('staff')
    await vi.waitFor(() => expect([one.st().project?.id, one.st().ui.tab]).toEqual([JOBS.park, 'assets']))
    await c.takeMeTo('customer/invoice')
    expect([c.useTry.getState().on, one.st().ui.screen, one.st().project]).toEqual(['customer', 'papers', null])
  }, 60000)

  it('does what comes first by itself where nobody has since they went in, though it is ticked from another day', async () => {
    let all!: Tables
    made = (x) => void (all = x.tables)
    c.useTry.setState({ done: { 'boss/days': true } })
    // it waits for what Dee does, twice, and that waits for the creator
    await c.takeMeTo('trade/keep')
    expect([c.useTry.getState().on, one.st().ui.screen]).toEqual(['trade', 'requests'])
    const lights = all.requests.find((r) => r.customer_id === WHO.customer && r.kind === 'fault')!
    expect(lights).toMatchObject({ day: expect.any(String), move_at: expect.any(String) })
    expect(one.st().said?.text).toBe('“Offer somebody a choice of days” and 2 more come first, so they have been done for you.')
    const done = () => all.did!.flatMap((x) => (/^(move_request|choose_day|other_days)$/.test(x.did) ? [x.did] : []))
    expect(done()).toEqual(['move_request', 'choose_day', 'other_days'])
    // once is enough
    await c.takeMeTo('customer/other-days')
    expect([c.useTry.getState().on, done().length]).toEqual(['customer', 3])
    // nobody has tried any of it, so none of it is ticked
    c.lookAtTasks()
    await c.beSomebody('package')
    expect(c.useTry.getState().done).toEqual({ 'boss/days': true })
    // and it is all to be done again once everything is as it was at first
    await c.startAgain()
    await c.takeMeTo('package/date')
    expect(one.st().said?.text).toBe('“Say that a place has been tested” comes first, so it has been done for you, as Alex Carter.')
    // what somebody asked for is on the job already where the creator has been to see where it goes, and can be priced all the same
    await c.beSomebody('boss')
    const pats = all.requests.find((r) => r.customer_id === WHO.home && r.wants && r.status === 'sent')!
    await (await import('../account/sync')).openTheirs({ id: FIRMS.carter, name: 'Carter Electrical' }, pats.job_id)
    const { bringWants, readWants } = await import('../model/wishes')
    one.st().mutate((p) => void bringWants(p, pats.id, readWants(pats.wants)))
    expect(one.st().project?.wishes?.length).toBeGreaterThan(0)
    await c.takeMeTo('home/accept')
    expect(one.st().said?.text).toBe('“Price what somebody asked for, and send it” comes first, so it has been done for you, as Alex Carter.')
    await c.stopTrying()
    same()
  }, 120000)

  it('ticks what it has done by itself only once somebody has done it as well', async () => {
    const done = () => c.useTry.getState().done
    // what Dee asks for comes before the creator can say that it needs a visit
    await c.takeMeTo('boss/visit')
    expect(one.st().said?.text).toBe('“Ask for work by another firm to go on your build” comes first, so it has been done for you, as Dee Walsh.')
    await c.beSomebody('customer')
    expect(done()).toEqual({})
    await task('customer/by-others').run!()
    await c.beSomebody('boss')
    expect(done()).toEqual({ 'customer/by-others': true })
    // what Robin adds to a job that is explained is for Jo to look at, so it has a proper picture
    await c.takeMeTo('free/steps')
    const { lookForShown, openShown, useShown } = await import('../account/shown')
    await lookForShown()
    await openShown(useShown.getState().mine!.find((x) => x.kind === 'steps')!, false)
    const { steps } = one.st().project!.explains![0]
    expect([steps.length, steps.at(-1)!.w, steps.at(-1)!.h]).toEqual([3, steps[0].w, steps[0].h])
    expect(steps[0].w).toBeGreaterThan(300)
    // that a quote has been accepted can be seen, but not that it was somebody who tried it
    await c.takeMeTo('trade/invoice')
    await c.beSomebody('let-in')
    await c.beSomebody('boss')
    expect(done()).toEqual({ 'customer/by-others': true, 'free/steps': true })
    // a quote is answered once: whoever comes to answer it is told why it has been, and how they can do it themselves
    await c.takeMeTo('let-in/accept')
    expect(one.st().said?.text).toBe('This was done for you before. If there is nothing left to press here, Start again puts everything back.')
    await c.startAgain()
    await c.takeMeTo('let-in/accept')
    expect(one.st().said).toBeUndefined()
    await task('let-in/accept').run!()
    await c.beSomebody('boss')
    expect(done()).toEqual({ 'customer/by-others': true, 'free/steps': true, 'let-in/quote': true, 'let-in/accept': true })
    await c.stopTrying()
    same()
  }, 120000)

  it('can all be done in the order that it is on the page, one person after another, and is ticked as it is', async () => {
    const wrong: string[] = []
    // Sam sees what has come back before Alex has gone in, so that is answered by itself, and is there to be answered all the same
    for (const t of PEOPLE.flatMap((p) => c.TASKS.filter((t) => t.who === p.id && t.run && t.worked))) {
      await c.takeMeTo(t.id)
      const how = await t.run!().then(() => undefined, (e: Error) => e.message)
      if (how) wrong.push(`${t.id}: ${how}`)
      c.lookAtTasks()
      await vi.waitFor(() => expect(c.useTry.getState().done[t.id]).toBe(true)).catch(() => wrong.push(`${t.id}: it is not ticked`))
    }
    expect(wrong).toEqual([])
    await c.stopTrying()
    same()
  }, 600000)

  it('takes them there all the same where what comes first cannot be done', async () => {
    const had = [...c.TASKS]
    c.TASKS.splice(0, c.TASKS.length, { ...task('boss/days'), run: () => Promise.reject(new Error('That request has gone.')) }, task('customer/day'))
    try {
      await c.takeMeTo('customer/day')
      expect([c.useTry.getState().on, one.st().ui.screen]).toEqual(['customer', 'requests'])
      expect(one.st().said?.text ?? '').not.toMatch('done for you')
    } finally {
      c.TASKS.splice(0, c.TASKS.length, ...had)
    }
    await c.stopTrying()
    same()
  }, 60000)
})

describe('all that there is to try', () => {
  it('is done to nothing of the creator’s own: with nobody made up there, or somebody else, none of it is done by itself', async () => {
    const { settings, project, index } = one.st()
    const not = async (of: Task[]) => {
      for (const t of of) expect([t.id, await t.run!().then(() => 'It was done.', (e: Error) => e.message)]).toEqual([t.id, 'The one who does that is not there.'])
    }
    const can = c.TASKS.filter((t) => t.run)
    await not(can)
    expect([one.st().settings === settings, one.st().project === project, one.st().index === index]).toEqual([true, true, true])
    expect(c.theirs()).toEqual(was)
    await c.beSomebody('let-in')
    await not(can.filter((t) => t.who !== 'let-in'))
    await c.stopTrying()
    same()
  }, 120000)

  it('goes through, and leaves everything of the creator’s own as it was', async () => {
    const wrong: string[] = []
    let n = 0
    let now!: Tables
    let first!: Tables
    made = (x) => {
      now = x.tables
      first = structuredClone(now)
    }
    /** What would be ticked by now, and whatever was ticked by something else than what is done for it. */
    const ticked = new Set<string>()
    const early: string[] = []
    const gone = (t: Task) => {
      try {
        return !t.worked!(now, first)
      } catch {
        return false
      }
    }
    await c.checkAll((t, how) => {
      n++
      if (how) wrong.push(`${t.id}: ${how}`)
      for (const x of c.TASKS)
        if (x.worked && !somebody(x.who).team && !ticked.has(x.id) && gone(x)) {
          ticked.add(x.id)
          if (x.id !== t.id) early.push(`${x.id}, by ${t.id}`)
        }
    })
    expect(wrong).toEqual([])
    // a yes to a quote is on the job by itself once whoever wrote it is there, and that is all that there is to see
    expect(early.map((x) => x.split(',')[0])).toEqual(['trade/answer'])
    expect(n).toBe(c.TASKS.filter((t) => t.run).length)
    // their own ticks are for what they have tried themselves
    expect(c.useTry.getState().done).toEqual({})
    same()
  }, 600000)

  it('can be left half way, and whoever they were being is as they had left them', async () => {
    await c.beSomebody('free')
    await task('free/note').run!()
    const names = one.st().index.map((m) => m.name)
    let n = 0
    await expect(
      c.checkAll(() => {
        if (++n === 3) throw new Error('That is enough.')
      }),
    ).rejects.toThrow('That is enough.')
    expect(n).toBe(3)
    expect(c.useTry.getState()).toMatchObject({ on: 'free', done: { 'free/note': true } })
    expect(one.who().me).toMatchObject({ id: WHO.free })
    expect(one.st().index.map((m) => m.name)).toEqual(names)
    await c.stopTrying()
    same()
  }, 120000)
})

describe('whatever happens on the way', () => {
  const quietly = () => vi.spyOn(console, 'error').mockImplementation(() => {})

  it('leaves them where they were if the made-up people cannot be got ready', async () => {
    made = () => {
      throw new Error('There is no room for them.')
    }
    await expect(c.beSomebody('home')).rejects.toThrow('There is no room for them.')
    same()
    await expect(c.checkAll(() => {})).rejects.toThrow('There is no room for them.')
    same()
  }, 60000)

  it('puts them back if somebody can only be got half way in', async () => {
    quietly()
    // signed in, with one of their two jobs on the device, and then something that is no job at all
    made = ({ tables: t }) => void (t.jobs.find((j) => j.id === JOBS.flat)!.data = undefined)
    await expect(c.beSomebody('free')).rejects.toThrow()
    same()
    // the same from somebody else, who is let go of as well
    await c.beSomebody('home')
    await expect(c.beSomebody('free')).rejects.toThrow()
    same()
  }, 60000)

  it('goes on to the next one when something there is to try goes wrong, and says so of that one and of what waits for it', async () => {
    const had = [...c.TASKS]
    const [invite, accept] = [task('boss/quote'), task('home/accept')]
    c.TASKS.splice(0, c.TASKS.length, { ...invite, run: () => Promise.reject(new Error('The quote has gone.')) }, accept, task('boss/theirs'))
    try {
      const came: Record<string, string | undefined> = {}
      await c.checkAll((t, how) => void (came[t.id] = how))
      expect(came).toEqual({ 'boss/quote': 'The quote has gone.', 'home/accept': `“${invite.name}” comes first, and did not go through.`, 'boss/theirs': undefined })
      same()
    } finally {
      c.TASKS.splice(0, c.TASKS.length, ...had)
    }
  }, 60000)

  it('does not begin a demo while they are somebody else, and has them be nobody else while one is on', async () => {
    await c.beSomebody('home')
    const jobs = one.st().index
    await c.tour.startTour('customer')
    await c.tour.startAt('job', 3)
    const { useTour } = await import('../tour/state')
    expect(useTour.getState()).toMatchObject({ on: false, busy: false })
    expect(c.useTry.getState().on).toBe('home')
    expect(one.who().me).toMatchObject({ id: WHO.home })
    expect(one.st().index).toBe(jobs)
    await c.stopTrying()
    same()

    await c.tour.startAt('job', 3)
    expect(useTour.getState().on).toBe(true)
    await expect(c.beSomebody('home')).rejects.toThrow('Leave the demo first.')
    expect(useTour.getState().on).toBe(true)
    expect(c.useTry.getState().on).toBeUndefined()
    await c.tour.leaveTour(false)
    // where they got to in a demo is remembered, and that they have been shown round: the rest is as it was
    const { account, server, page } = c.theirs()
    expect({ account, server, index: page.index, project: page.project }).toEqual({ account: was.account, server: was.server, index: was.page.index, project: was.page.project })
  }, 120000)
})

describe('what was going on as they went in, or came out', () => {
  /** Something that is waited for until it is said that it is over. */
  const until = () => {
    let over!: () => void
    const p = new Promise<void>((done) => (over = done))
    waits.push(over)
    return { p, over }
  }
  const soon = (ms = 300) => new Promise((r) => setTimeout(r, ms))

  it('is over before anybody else is there: the customers that go to their own company by themselves are only ever their own', async () => {
    const { link } = await import('../account/certiphaseLink')
    const { useTheirs } = await import('../account/theirs')
    await vi.waitFor(() => expect(useTheirs.getState().at.busy).toBe(false), 20000)
    expect(put.filter((x) => x.name).map((x) => x.name)).toEqual(['Own Customer'])
    put = []
    // it has asked what is there, and has not been told yet
    const wait = until()
    slow = { about: /cp_(links|pull)/, until: wait.p }
    link.go()
    await vi.waitFor(() => expect(useTheirs.getState().at.busy).toBe(true))
    const going = c.beSomebody('boss')
    await soon()
    expect([c.useTry.getState().on, one.who().me?.id]).toEqual([undefined, A])
    wait.over()
    await going
    expect(c.useTry.getState().on).toBe('boss')
    expect(useTheirs.getState().at.busy).toBe(false)
    link.go()
    await c.beSomebody('owner')
    await c.stopTrying()
    same()
    link.go()
    await vi.waitFor(() => expect(useTheirs.getState().at.busy).toBe(false), 20000)
    expect([...new Set(put.filter((x) => x.name).map((x) => x.name))]).toEqual(['Own Customer'])
  }, 120000)

  it.each([
    ['in a list', /\/rest\/v1\/papers/, () => one.api.db.from('papers').update({ note: 'Own' }).eq('id', 'own-paper')],
    ['by one of its functions', /\/rpc\/answer_request/, () => one.api.db.rpc('answer_request', { request: 'own-request', outcome: 'declined', words: '' })],
  ])('has whatever is being sent to their own account get there first, %s, or lets nobody in', async (_, about, send) => {
    const { usePapers } = c
    const wait = until()
    slow = { about, until: wait.p }
    let answered = false
    const sent = Promise.resolve(send()).then(() => (answered = true))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      let how: string | undefined
      void c.beSomebody('home').then(() => (how = 'They were let in.'), (e: Error) => (how = e.message))
      // what is fetched on the way takes as long as it takes, whatever the clock says
      for (; !how; await new Promise((r) => setImmediate(r))) await vi.advanceTimersByTimeAsync(500)
      expect(how).toMatch('Your work is still being saved to your account.')
    } finally {
      vi.useRealTimers()
    }
    expect(answered).toBe(false)
    same()
    const going = c.beSomebody('home')
    await soon()
    expect(c.useTry.getState().on).toBeUndefined()
    wait.over()
    await going
    expect([answered, c.useTry.getState().on]).toEqual([true, 'home'])
    await sent
    expect(usePapers.getState().list?.map((x) => x.id)).not.toContain('own-paper')
  }, 120000)

  it.each([
    ['all of it', false],
    ['the rest of it', true],
  ])('is not put before somebody made up when %s comes late, and neither of them is taken for the other', async (_, begun) => {
    const { lookForRequests, useRequests } = await import('../account/requests')
    const { db } = one.api
    // how they stand, and what has been asked of them, is not answered before somebody else is there
    const wait = until()
    slow = { about: /\/rest\/v1\/(requests|rpc\/standing)/, until: wait.p, begun }
    const asking = [one.api.check(), lookForRequests()]
    await c.beSomebody('free')
    await lookForRequests()
    const [{ me }, { list }] = [one.who(), useRequests.getState()]
    expect([me!.id, list?.length]).toEqual([WHO.free, expect.any(Number)])
    wait.over()
    await Promise.all(asking)
    await soon()
    expect([one.who().me === me, useRequests.getState().list === list]).toEqual([true, true])
    // nor is anything looked up for them from then on, by what was half way through or by what looks by itself every so often: the lists of their own company
    const looked = () => Promise.all([db.from('requests').select('*'), db.rpc('cp_pull', { since: null, only_these: null }), db.from('cp_jobs').select('*')])
    expect((await looked()).map((x) => x.error?.message)).toEqual([1, 2, 3].map(() => expect.stringMatching('Failed to fetch')))
    await c.stopTrying()
    same()
    expect((await looked()).map((x) => x.error)).toEqual([null, null, null])
    // their sign-in was being renewed as somebody else came in: how that one stands is not put down as how they do
    const renewed = until()
    const session = db.auth.getSession.bind(db.auth)
    vi.spyOn(db.auth, 'getSession').mockImplementationOnce(async () => (await renewed.p, session()))
    const going = one.api.check()
    await c.beSomebody('owner')
    renewed.over()
    expect(await going).toBeUndefined()
    expect(one.who().me).toMatchObject({ id: WHO.owner, madeUp: true })
    await c.stopTrying()
    same()
  }, 120000)

  it('brings up no PDF over the creator’s own page that was asked for as somebody made up, and is only ready once they have come out', async () => {
    const [{ usePdf }, { lookAtPdf }, { showDoorChart }] = await Promise.all([import('../ui/pdf'), import('../certs/actions'), import('../print/doorChart')])
    const { st } = one
    const open = async () => {
      await c.beSomebody('boss')
      await st().openProject(JOBS.home)
      return st().project!.certificates.find((x) => x.status === 'issued')!
    }
    // the letters that it is written in are a while in coming
    const wait = until()
    slow = { about: /\.ttf$/, until: wait.p }
    const making = [lookAtPdf(await open()), showDoorChart()]
    await c.stopTrying()
    wait.over()
    await Promise.all(making)
    expect(usePdf.getState().shown).toBeUndefined()
    same()
    // for as long as whoever asked is there it comes up as it always has
    await lookAtPdf(await open())
    expect(usePdf.getState().shown?.name).toMatch(/\.pdf$/)
    await c.stopTrying()
    expect(usePdf.getState().shown).toBeUndefined()
    same()
  }, 120000)

  it('goes no further once they have come out: nothing about anybody made up is asked of the real account', async () => {
    await c.beSomebody('boss')
    const theirs = one.api.db
    const id = one.st().index[0].id
    await c.stopTrying()
    const before = s.log.length
    // what was still at work on something there has nobody to ask
    expect((await theirs.from('jobs').update({ data: {} }).eq('id', id).select('rev')).error?.message).toBe('That has been left.')
    // and what asks afresh is asking their own account, for somebody who is not in it
    await expect(one.api.ask('people', { do: 'remove', id: WHO.home })).rejects.toThrow('has not been sent')
    await expect(one.api.ask('people', { do: 'invite', email: 'pat.lowe@example.com', name: 'Pat Lowe', role: 'customer' })).rejects.toThrow('nothing has been sent')
    expect((await one.api.db.from('copies').update({ show: {} }).eq('id', COPIES.home)).error?.message).toMatch('has not been sent')
    expect((await one.api.db.from('jobs').insert({ firm_id: FIRMS.carter, id: 'x', data: {} })).error?.message).toMatch('has not been sent')
    expect(s.log.slice(before)).toEqual([])
    same()
  }, 60000)
})
