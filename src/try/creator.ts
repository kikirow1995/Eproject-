// For the tests only: the creator on a device of their own with jobs, a photo and customers, ready to try out being somebody made up, and
// what is to be as it was once they have. Their own account is a stand-in here as well (account/fakeServer.ts), so that it can be told what
// it was asked, and that it was asked for nothing meanwhile. Each file of tests that brings this in has one to itself.

import 'jspdf'
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest'
import { A, addPicture, type Device, newDevice, page, type Page, signIn } from '../account/devices'
import { fakeServer, person } from '../account/fakeServer'
import { STANDING } from '../platform/been'
import type { Tables } from '../tour/server'
import { PEOPLE, somebody, WHO } from './people'
import type { PersonId } from './state'
import type { Task } from './tasks'

const OWN = 'http://server.test'
vi.doMock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: OWN, key: 'anon-key' } }))
vi.doMock('./made', async (real) => {
  const was = await real<typeof import('./made')>()
  return {
    ...was,
    madeWorld: async () => {
      const x = await was.madeWorld()
      at.made?.(x)
      return x
    },
  }
})

/** The smallest picture that there is. */
const PIC = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z'), (c) => c.charCodeAt(0))
const JPEG = { type: 'image/jpeg' }

export let s: ReturnType<typeof fakeServer>
let d: Device
/** Whether somebody made up is in the creator's place: from then on their own account is to be asked for nothing. */
let away: () => boolean = () => false
let asked: string[] = []
/** What a test can have otherwise. */
export const at = {
  /** To have something wrong with the made-up lists, or to have them to look at. */
  made: undefined as ((x: { tables: Tables }) => void) | undefined,
  /** What has been put in the lists of their own company, over the link that the app keeps by itself. */
  put: [] as Record<string, unknown>[],
  /** What is asked of their own account waits for this, where it is about such a thing. `begun`: the beginning of the answer comes at once, and it is the rest of it that is waited for. */
  slow: undefined as { about: RegExp; until: Promise<void>; begun?: boolean } | undefined,
}
/** What is still waited for, to be over with the test. */
export const waits: (() => void)[] = []

/** What the app asks of a page, on top of what the device has: a canvas and a picture that work, though nothing can be seen on them. */
function aPage() {
  const own = globalThis.fetch
  vi.stubGlobal('fetch', async (u: string | URL, o?: RequestInit) => {
    const url = String(u)
    // these come with the app: the photos on the builds, and the letters that a PDF is written in, which it does without
    if (url.startsWith('demos/')) return new Response(PIC, { headers: { 'content-type': JPEG.type } })
    if (url.endsWith('.ttf')) {
      if (at.slow?.about.test(url)) await at.slow.until
      return new Response(null, { status: 404 })
    }
    if (url.startsWith(OWN)) {
      if (away()) asked.push(`${o?.method ?? 'GET'} ${url}`)
      const late = at.slow?.about.test(url) ? at.slow : undefined
      if (late?.begun) {
        const r = await own(url, o)
        const rest = async (to: ReadableStreamDefaultController) => (await late.until, to.enqueue(new Uint8Array(await r.arrayBuffer())), to.close())
        return new Response(new ReadableStream({ start: rest }), { status: r.status, headers: r.headers })
      }
      await late?.until
      if (url.includes('/rest/v1/cp_') && o?.method === 'POST') at.put.push(...[JSON.parse(String(o.body))].flat())
    }
    return own(url, o)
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
export let c: Awaited<ReturnType<typeof creator>>
export let was: ReturnType<typeof c.theirs>
export let one: Page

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
  await vi.waitFor(() => expect([at.put.some((x) => x.name), useTheirs.getState().at.busy]).toEqual([true, false]), 120000)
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
  at.made = at.slow = undefined
  for (const over of waits.splice(0)) over()
  await c.stopTrying()
  c.useTry.setState({ done: {} })
  vi.mocked(console.error).mockRestore?.()
})

/** Everything is as it was, and it is their own account that is asked again. */
export function same() {
  expect(asked).toEqual([])
  expect(c.theirs()).toEqual(was)
  const { on, busy, pay, card } = c.useTry.getState()
  expect([on, busy, pay, card]).toEqual([undefined, undefined, undefined, undefined])
  expect(one.store.isAside()).toBe(false)
  expect(one.api.db).toBe(c.db)
}
export const app = (id: PersonId): id is keyof typeof WHO => !somebody(id).team
export const task = (id: string): Task => c.TASKS.find((t) => t.id === id)!
/** It is done by itself as the page does it, which says that it is busy meanwhile: with the page put away there is no drawing for the AI to wait for a picture of. */
export async function doIt(t: Task): Promise<void> {
  c.useTry.setState({ busy: t.name })
  try {
    await t.run!()
  } finally {
    c.useTry.setState({ busy: undefined })
  }
}
