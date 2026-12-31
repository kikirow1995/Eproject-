// What is left on the device: when the app is closed and opened again, when there is no room, and once somebody has signed out.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import type { Backend, Pulled } from './backend'
import type { Op } from './rules'

type App = typeof import('./store') & Pick<typeof import('./files'), 'blobOf' | 'putBlob'>
const DAY = 86_400_000

/** As much of a phone's own storage as is used here. It is still there when the app has been closed. `no`: there is no room for these. */
function phone() {
  const places = new Map<string, Map<string, unknown>>()
  const at = { no: (() => false) as (key: string) => boolean, in: (who: string) => places.get(`certiphase-${who}`) ?? new Map<string, unknown>() }
  const transaction = (m: Map<string, unknown>) => () => {
    const tx: { oncomplete?: () => void; onabort?: () => void; error?: Error } = {}
    const done = (result?: unknown) => (queueMicrotask(() => tx.oncomplete?.()), { result })
    return Object.assign(tx, {
      objectStore: () => ({
        get: (k: string) => done(m.get(k)),
        put: (v: unknown, k: string) => {
          if (!at.no(k)) return m.set(k, v instanceof Blob ? v : structuredClone(v)), done()
          tx.error = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
          queueMicrotask(() => tx.onabort?.())
          return {}
        },
        delete: (k: string) => (m.delete(k), done()),
        clear: () => (m.clear(), done()),
        getAllKeys: (p?: { from: string }) => done([...m.keys()].filter((k) => k.startsWith(p?.from ?? ''))),
      }),
    })
  }
  vi.stubGlobal('IDBKeyRange', { bound: (from: string) => ({ from }) })
  vi.stubGlobal('indexedDB', {
    open: (name: string) => {
      if (!places.has(name)) places.set(name, new Map())
      const r: { result: unknown; onsuccess?: () => void } = { result: { transaction: transaction(places.get(name)!), close: () => {} } }
      queueMicrotask(() => r.onsuccess?.())
      return r
    },
  })
  return at
}

/** The account that they are signed in to. `away`: there is no signal. `deaf`: it takes a file, and never says so. */
function account() {
  const at = { away: false, deaf: false, sent: [] as string[], asked: 0, up: [] as string[], rows: {} as Pulled['rows'], counts: {} as Pulled['counts'], tidied: 0, answer: undefined as ((b: Blob) => void) | undefined }
  const reach = () => {
    if (at.away) throw new Error('No connection')
  }
  const backend = {
    pull: async () => {
      reach()
      at.asked++
      // it has everything that this version of the app knows of
      return { at: `2027-02-08T09:00:0${at.asked}Z`, rows: at.rows, counts: new Proxy(at.counts, { get: (c, t) => c[t as keyof typeof c] ?? 0 }) }
    },
    send: async (o: Op) => (reach(), void at.sent.push(`${o.do} ${o.t} ${Object.values(o.do === 'del' ? {} : o.row)[0]}`)),
    putFile: async (path: string) => {
      reach()
      if (at.deaf) return new Promise<void>(() => {})
      at.up.push(path)
    },
    getFile: () => new Promise<Blob>((done) => (at.answer = done)),
    tidy: async () => void at.tidied++,
  } as unknown as Backend
  const host = (id = 'sam'): Host => ({ me: { id, name: id, email: `${id}@carter.example`, boss: false }, backend }) as unknown as Host
  return { at, host }
}
/** The app, as it is when it has just been opened. Whatever it was doing before has stopped. */
async function opened(): Promise<App> {
  vi.clearAllTimers()
  vi.resetModules()
  const store = await import('./store')
  const { blobOf, putBlob } = await import('./files')
  return { ...store, blobOf, putBlob }
}
const soon = () => vi.advanceTimersByTimeAsync(1000)

let device: ReturnType<typeof phone>
let acc: ReturnType<typeof account>
let app: App
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: Date.parse('2027-02-08T09:00:00Z') })
  device = phone()
  acc = account()
  app = await opened()
})
afterEach(async () => {
  await app.stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('closed and opened again', () => {
  it('still has what was done with no signal, where there was no room for the rest', async () => {
    device.no = (k) => k.startsWith('base:')
    acc.at.rows = { clients: [{ id: 'c', name: 'Mrs Patel', updated_at: '' }] } as unknown as Pulled['rows']
    acc.at.counts = { clients: 1 }
    await app.start(acc.host())
    acc.at.away = true
    app.add('notes', { text: 'Isolated at the board' })
    await soon()
    app = await opened()
    await app.start(acc.host())
    app.add('notes', { text: 'Back on Tuesday' })
    await soon()
    app = await opened()
    // read before it is opened, as it is for somebody who has EProject as well
    acc.at.away = false
    await app.getReady(acc.host())
    await soon()
    expect([acc.at.sent, app.useCp.getState().queue, app.useCp.getState().phase]).toEqual([['add notes Isolated at the board', 'add notes Back on Tuesday'], [], 'ready'])
  })
  it('does not send again what had gone already, over what somebody else has done since', async () => {
    await app.start(acc.host())
    acc.at.deaf = true
    await app.theKept().set('file:jobs/j/a.jpg', new Blob(['a photo'], { type: 'image/jpeg' }))
    app.act({ id: 'a', do: 'set', t: 'jobs', key: 'j', row: { status: 'finished' } }, { id: 'b', do: 'up', path: 'jobs/j/a.jpg' }, { id: 'c', do: 'set', t: 'jobs', key: 'j', row: { title: 'EICR' } })
    await soon()
    expect(acc.at.sent).toEqual(['set jobs finished'])
    // put away while the photo was still going up, and opened again the next morning
    app = await opened()
    acc.at.deaf = false
    await app.start(acc.host())
    await soon()
    expect([acc.at.sent, acc.at.up.length, app.useCp.getState().queue]).toEqual([['set jobs finished', 'set jobs EICR'], 1, []])
  })
})

describe('something typed that is longer than the account takes', () => {
  it('is saved without the end of it, and they are told at once, with a signal or without', async () => {
    const told: string[] = []
    app.onTrouble((words) => told.push(words))
    await app.start(acc.host())
    acc.at.away = true
    const id = app.add('clients', { name: 'Mrs Patel', postcode: 'LS22 6LT, the key is with the neighbour' })
    expect([app.useCp.getState().all.clients[id].postcode, told]).toEqual(['LS22 6LT, the key is', ['Some of what was typed is longer than can be kept, so the end of it was left out.']])
    app.set('clients', id, { phone: '07700 900123' })
    await soon()
    acc.at.away = false
    app.wake()
    await soon()
    expect([acc.at.sent, told.length]).toEqual([['add clients Mrs Patel', 'set clients 07700 900123'], 1])
  })
})

describe('with no room on the device', () => {
  it('still takes off what need not be on it, day after day, though the day cannot be written down', async () => {
    acc.at.rows = { files: [{ id: 'f', job_id: 'old', path: 'jobs/old/a.pdf', thumb: null, size: 4000, created_at: '2026-06-01T09:00:00Z', updated_at: '' }] } as unknown as Pulled['rows']
    acc.at.counts = { files: 1 }
    await app.start(acc.host())
    void app.blobOf('jobs/old/a.pdf')
    await soon()
    acc.at.answer!(new Blob(['a drawing']))
    await soon()
    expect(device.in('sam').has('file:jobs/old/a.pdf')).toBe(true)
    device.no = () => true
    vi.setSystemTime(Date.now() + 40 * DAY)
    await app.sync()
    await soon()
    expect(device.in('sam').has('file:jobs/old/a.pdf')).toBe(false)
  })
  it('makes room for what has been fetched, too, so that it is up to date the next time there is no signal', async () => {
    await app.start(acc.host())
    void app.blobOf('jobs/old/a.pdf')
    await soon()
    acc.at.answer!(new Blob(['a drawing']))
    await soon()
    device.no = (k) => k.startsWith('base:') && [...device.in('sam').keys()].some((x) => x.startsWith('file:'))
    acc.at.rows = { clients: [{ id: 'c', name: 'Mrs Patel', updated_at: '' }] } as unknown as Pulled['rows']
    acc.at.counts = { clients: 1 }
    await app.sync()
    expect([Object.keys(device.in('sam').get('base:clients') ?? {}), device.in('sam').get('since')]).toEqual([['c'], app.upTo()])
  })
  it('makes room for a new photo, though what was opened when cannot be written down', async () => {
    await app.start(acc.host())
    void app.blobOf('jobs/old/a.pdf')
    await soon()
    acc.at.answer!(new Blob(['a drawing']))
    await soon()
    device.no = (k) => k === 'opened' || (k.startsWith('file:') && [...device.in('sam').keys()].some((x) => x.startsWith('file:')))
    const path = await app.putBlob('jobs/j', new Blob(['a photo'], { type: 'image/jpeg' }))
    expect([...device.in('sam').keys()].filter((k) => k.startsWith('file:'))).toEqual([`file:${path}`])
  })
})

describe('once somebody has signed out', () => {
  it('has nothing of what was still coming in', async () => {
    await app.start(acc.host())
    void app.blobOf('jobs/j/a.pdf')
    await soon()
    await app.stop()
    acc.at.answer!(new Blob(['a drawing']))
    await soon()
    expect([...device.in('sam').keys()]).toEqual([])
  })
  it('gives none of it to whoever is next', async () => {
    await app.start(acc.host())
    void app.blobOf('jobs/j/a.pdf')
    await soon()
    await app.start(acc.host('priya'))
    await soon()
    acc.at.answer!(new Blob(['a drawing']))
    await soon()
    expect([...device.in('priya').keys()].filter((k) => k.startsWith('file:'))).toEqual([])
  })
  it('has nothing of it either when it is EProject that they sign out of, and this is behind it', async () => {
    acc.at.rows = { clients: [{ id: 'c', name: 'Mrs Patel', updated_at: '' }] } as unknown as Pulled['rows']
    acc.at.counts = { clients: 1 }
    await app.start(acc.host())
    const again = app.sync()
    await app.putAway('sam')
    await again
    await soon()
    expect([...device.in('sam').keys()]).toEqual([])
  })
  it('never writes what one of them has waiting over what another has, however long it took to make room', async () => {
    acc.at.away = true
    await app.start(acc.host())
    await app.start(acc.host('priya'))
    app.add('notes', { text: 'Isolated at the board' })
    await soon()
    // it is tried twice, and then room is made for it. They change over at that moment
    let tries = 0
    device.no = (k) => k === 'queue' && ++tries < 3
    app.add('notes', { text: 'Back on Tuesday' })
    void app.start(acc.host())
    await soon()
    expect((device.in('priya').get('queue') as { row: object }[]).map((o) => o.row)).toEqual([expect.objectContaining({ text: 'Isolated at the board' })])
    expect(device.in('sam').get('queue') ?? []).toEqual([])
  })
})
