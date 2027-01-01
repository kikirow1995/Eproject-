// A whole turn of the chat, with a stand-in for the server: what is asked for is done on the job that it was asked about and on no
// other, in front of nobody who is in the middle of something, and leaves everybody where they were.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '../model/types'

type Line = Record<string, unknown>
const h = vi.hoisted(() => ({ next: [] as (Record<string, unknown>[] | Error)[], sent: [] as Record<string, unknown>[], idle: 1e9, shelf: undefined as Promise<void> | undefined, kv: new Map<string, unknown>(), rows: {} as Record<string, Record<string, unknown>[]> }))

vi.mock('../account/config', () => ({ accountsOn: true, CONTACT: '', SERVER: { url: 'https://own.invalid', key: 'own' } }))
vi.mock('../features/camera', async (real) => ({ ...(await real<typeof import('../features/camera')>()), pictureOf: async () => ({ data: 'data:image/jpeg;base64,AAAA', w: 4, h: 3 }), lookingFrom: () => undefined }))
vi.mock('../features/explaining', async (real) => ({ ...(await real<typeof import('../features/explaining')>()), lookFrom: () => {} }))
vi.mock('../platform/beside', async (real) => ({ ...(await real<object>()), idleFor: () => h.idle }))
vi.mock('../platform/storage', async (real) => ({ ...(await real<object>()), storage: async () => ({ get: async (k: string) => h.kv.get(k), set: async (k: string, v: unknown) => void h.kv.set(k, v), del: async (k: string) => void h.kv.delete(k), setMany: async (all: [string, unknown][]) => all.forEach(([k, v]) => h.kv.set(k, v)) }) }))
vi.mock('../model/library', async (real) => {
  const lib = await real<typeof import('../model/library')>()
  return { ...lib, loadShelf: async () => (await h.shelf, lib.loadShelf()) }
})
vi.mock('../account/api', async (real) => {
  /** Enough of the account's lists to read a chat back from: the lines of one, in the order that is asked for. */
  const from = (table: string) => {
    let rows = [...(h.rows[table] ?? [])]
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
      gt: (k: string, v: number) => ((rows = rows.filter((r) => Number(r[k]) > v)), q),
      order: (k: string, o?: { ascending?: boolean }) => (rows.sort((a, b) => (Number(a[k]) - Number(b[k])) * (o?.ascending === false ? -1 : 1)), q),
      limit: (n: number) => ((rows = rows.slice(0, n)), q),
      maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
      then: (ok: (x: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
    }
    return q
  }
  return {
    ...(await real<object>()),
    db: { from },
    ask: async (_fn: string, body: Record<string, unknown>) => (h.sent.push(body), {}),
    askLive: async (_fn: string, body: Record<string, unknown>, hear: (x: Record<string, unknown>) => void) => {
      h.sent.push(body)
      const got = h.next.shift() ?? [{ t: 'end', why: 'done', pence: 1 }]
      if (got instanceof Error) throw got
      for (const x of got) hear(x)
    },
  }
})

import { Refused } from '../account/api'
import { useAccount } from '../account/state'
import { buildDemo } from '../model/demo'
import { newProject } from '../model/ops'
import { useStore } from '../model/store'
import * as chat from './chat'
import { useAi } from './state'
import { runTool } from './tools'

const S = () => useStore.getState()
const now = () => S().project!
const open = (p: Project) => useStore.setState({ project: p, own: null, past: [], future: [], index: [] })
const until = async (is: () => unknown) => {
  for (let i = 0; i < 600 && !is(); i++) await new Promise((ok) => setTimeout(ok, 10))
  expect(is()).toBeTruthy()
}
const hall = [{ name: 'House', floors: [{ name: 'Ground floor', rooms: [{ name: 'Kitchen', box: [0, 0, 4, 3] }] }] }]
let call = 0
/** What comes back once something has been said: what it wants done, one after another. */
const wants = (...cs: [string, unknown][]) => [{ t: 'chat', chat: { id: 'c1', title: 'A chat' } }, { t: 'said', m: { id: 1, at: '', who: 'you', words: 'please' } }, { t: 'calls', calls: cs.map(([name, input]) => ({ id: `k${call++}`, name, input })) }]
const told = () => h.sent.filter((b) => b.do === 'results').flatMap((b) => b.results as { name: string; text: string; wrong: boolean; did: string }[])
/** Say something, and go through with it to the end. */
async function say(...cs: [string, unknown][]): Promise<void> {
  h.next = [wants(...cs), ...h.next]
  await chat.send()
  await until(() => !useAi.getState().busy)
  await new Promise((ok) => setTimeout(ok, 20))
}
const doc = { documentElement: { dataset: {}, style: { setProperty: () => {} }, classList: { toggle: () => {}, add: () => {}, remove: () => {} } }, querySelector: () => null, hidden: false, activeElement: null as unknown, addEventListener: () => {}, removeEventListener: () => {} }
/** They are in the middle of writing something. */
const typing = (on: boolean) => {
  doc.activeElement = on ? { tagName: 'TEXTAREA', type: '', closest: () => null } : null
  h.idle = on ? 100 : 1e9
}

beforeEach(() => {
  vi.stubGlobal('window', { setTimeout: () => 0, matchMedia: () => ({ matches: true }), innerWidth: 1366, innerHeight: 768 })
  vi.stubGlobal('document', doc)
  typing(false)
  Object.assign(h, { next: [], sent: [], shelf: undefined, rows: {} })
  h.kv.clear()
  open(buildDemo())
  const b = now().buildings[0]
  S().setUi({ screen: 'project', tab: 'model', mode: '2d', buildingId: b.id, levelId: b.levels[0].id, certId: undefined })
  useAccount.setState({ me: { id: 'e1', email: 'jo@example.com', name: 'Jo', role: 'engineer', may: true } as never })
  useAi.setState({ draft: { words: 'please', pics: [] }, chat: undefined, title: '', said: [], up: 'open', busy: undefined, turn: undefined, trouble: undefined })
})

describe('what is asked for is done on the job that it was asked about', () => {
  const other = () => newProject('Mrs Other’s house')
  it('and not on another that was opened while it waited for them to stop typing', async () => {
    for (const [name, input] of [['build', { buildings: hall }], ['certificate', { do: 'start', form: 'eicr' }]] as const) {
      open(buildDemo())
      h.sent = []
      typing(true)
      useAi.setState({ draft: { words: 'please', pics: [] } })
      const going = say([name, input])
      await until(() => useAi.getState().busy === 'doing')
      const hers = other()
      open(hers)
      typing(false)
      await going
      expect(now(), name).toBe(hers)
      expect(told()[0], name).toMatchObject({ wrong: true, did: '', text: expect.stringContaining('NOT done: they have opened another build') })
    }
  })
  it('nor on one that was opened while the library was fetched', async () => {
    for (const [name, input] of [
      ['build', { buildings: [{ ...hall[0], floors: [{ ...hall[0].floors[0], assets: [{ what: 'fridge freezer', room: 'Kitchen' }] }] }] }],
      // one that is to be of another sort may be out of the library
      ['change', { changes: [{ id: 'job', set: { client: { name: 'Mr First' } } }, { id: 'supply', set: { ze: 0.2 } }, { id: 'o:none', set: { type: 'x' } }] }],
    ] as const) {
      open(buildDemo())
      let come = () => {}
      h.shelf = new Promise((ok) => (come = ok))
      const going = runTool(name, input)
      const hers = other()
      open(hers)
      come()
      const r = await going
      expect(now(), name).toBe(hers)
      expect(r, name).toMatchObject({ wrong: true, text: expect.stringContaining('NOT done: they have opened another build') })
      expect([r.did, r.changed]).toEqual([undefined, undefined])
    }
  })
  it('nor is another furnished that was opened when the walls were up', async () => {
    open(newProject('Mr First’s house'))
    const hers = other()
    const stop = useStore.subscribe((s) => {
      if (s.project === hers || !s.project?.buildings.some((b) => b.levels.some((l) => l.rooms.length))) return
      stop()
      setTimeout(() => open(hers))
    })
    const r = await runTool('build', { buildings: [{ ...hall[0], floors: [{ ...hall[0].floors[0], rooms: [{ name: 'Kitchen', box: [0, 0, 8, 6] }, { name: 'Lounge', box: [8, 0, 8, 6] }, { name: 'Bedroom', box: [0, 6, 8, 6] }], furnish: 'all' }] }] })
    expect(now()).toBe(hers)
    expect(hers.assets).toHaveLength(0)
    expect(r).toMatchObject({ changed: true, text: expect.stringContaining('They have opened another build since, so the furniture did not go in') })
    expect(r.pics).toBeUndefined()
  })
  it('and whoever has gone to another job by the end of it is left where they are on that', async () => {
    const going = say(['build', { buildings: hall }])
    await until(() => useAi.getState().turn?.steps)
    open(other())
    S().setUi({ screen: 'project', tab: 'notes' })
    await going
    expect(S().ui).toMatchObject({ screen: 'project', tab: 'notes' })
  })
})

describe('where whoever asks is', () => {
  it('stays the page they are writing on: a certificate waits until they have stopped', async () => {
    S().setUi({ screen: 'project', tab: 'notes' })
    typing(true)
    const n = now().certificates.length
    const going = say(['certificate', { do: 'start', form: 'eicr' }])
    await until(() => useAi.getState().busy === 'doing')
    await new Promise((ok) => setTimeout(ok, 700))
    expect(S().ui.tab).toBe('notes')
    expect(now().certificates).toHaveLength(n)
    typing(false)
    await going
    expect(now().certificates).toHaveLength(n + 1)
  })
  it('is the certificate or the quote that was begun, though the drawing was looked at before it', async () => {
    for (const [name, input, at] of [['certificate', { do: 'start', form: 'eicr' }, { tab: 'certs' }], ['quote', { do: 'start' }, { tab: 'more', moreView: 'prices' }]] as const) {
      S().setUi({ screen: 'project', tab: 'model', mode: '2d' })
      useAi.setState({ draft: { words: 'please', pics: [] } })
      await say(['look', { view: '3d', whole: true }], [name, input])
      expect(S().ui, name).toMatchObject({ screen: 'project', ...at })
    }
  })
  it('is where they were last taken on purpose, whatever is looked at after it, and the floors that they had on are on again', async () => {
    const look: [string, unknown] = ['look', { view: '3d', whole: true }]
    const [cert, quote, photos] = [['certificate', { do: 'start', form: 'eicr' }], ['quote', { do: 'start' }], ['open_page', { page: 'photos' }]] as [string, unknown][]
    const layers = { roof: false, allLevels: false }
    for (const [what, calls, at] of [
      ['a certificate', [look, cert, look], { tab: 'certs' }],
      ['a quote', [look, quote, look, look], { tab: 'more', moreView: 'prices' }],
      ['a page', [look, photos, look], { tab: 'more', moreView: 'photos' }],
      ['a certificate for what was built', [['build', { buildings: hall }], cert, look], { tab: 'certs' }],
      ['what was built last', [look, cert, ['build', { buildings: hall }]], { tab: 'model', mode: '2d' }],
      ['the drawing, where it was only looked at', [look, look], { tab: 'model', mode: '2d' }],
    ] as [string, [string, unknown][], Record<string, unknown>][]) {
      open(buildDemo())
      S().setUi({ screen: 'project', tab: 'model', mode: '2d', certId: undefined, moreView: undefined })
      S().setLayers(layers)
      useAi.setState({ draft: { words: 'please', pics: [] } })
      await say(...calls)
      expect(S().ui, what).toMatchObject({ screen: 'project', ...at, layers })
      if (at.tab === 'certs') expect(S().ui.certId, what).toBe(now().certificates.at(-1)!.id)
    }
  })
  it('is what it was before a look, where it is cut short as well', async () => {
    const layers = { roof: false, allLevels: false }
    S().setLayers(layers)
    h.next = [new Refused('There is no credit left.', 402)]
    await say(['look', { view: '3d', whole: true }])
    expect(useAi.getState().trouble).toBe('There is no credit left.')
    expect(S().ui).toMatchObject({ screen: 'project', tab: 'model', mode: '2d', layers })
  })
})

describe('what is said', () => {
  it('is not sent where the end of it would be lost, and is there to be cut down', async () => {
    const words = 'word '.repeat(5000)
    useAi.setState({ draft: { words, pics: [] } })
    await chat.send()
    expect(h.sent).toEqual([])
    expect(useAi.getState()).toMatchObject({ busy: undefined, draft: { words }, trouble: expect.stringMatching(/^That is 24,999 letters, and 20,000 is the most/) })
  })
  it('is gone back to at the last of it, however long it is', async () => {
    const lines: Line[] = Array.from({ length: 1200 }, (_, i) => ({ id: i + 1, chat_id: 'c9', at: '', who: i % 2 ? 'ai' : 'you', words: `Line ${i + 1}` }))
    h.rows = { ai_chats: [{ id: 'c9', title: 'A long one', status: 'idle', pence: 5 }], ai_said: lines }
    await chat.openChat('c9')
    const { said } = useAi.getState()
    expect([said.length, said[0].words, said.at(-1)!.words]).toEqual([1000, 'Line 201', 'Line 1200'])
  })
})
