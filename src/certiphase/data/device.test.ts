// What is left on the device: when the app is closed and opened again, when there is no room, and once somebody has signed out.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import { LATEST, SINCE, type Table } from '../model/types'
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

/** The account that they are signed in to. `away`: there is no signal. `shut`: they do not work there any more. `from`: since when it was last asked what is new. `deaf`: it takes a file, and never says so. `off`: they are not on this job any more. `noFiles`: it takes no file, whatever it is for. `lacks`: tables that it has not been given yet. `whole`: what is in the ones that are asked for from the beginning, where that is something else. */
function account() {
  const at = { shut: false, off: '', noFiles: false, from: undefined as string | undefined, lacks: [] as Table[], has: [...SINCE] as Pulled['has'], whole: undefined as Pulled['rows'] | undefined, wholes: [] as string[], ops: [] as Op[], away: false, deaf: false, sent: [] as string[], asked: 0, up: [] as string[], rows: {} as Pulled['rows'], counts: {} as Pulled['counts'], tidied: 0, answer: undefined as ((b: Blob) => void) | undefined }
  const reach = () => {
    if (at.away) throw new Error('No connection')
  }
  const not = async (job: string, file = false) => {
    if ((at.off && job === at.off) || (file && at.noFiles)) throw new (await import('./backend')).Refused('You do not have permission to make that change, so it has been undone.')
  }
  const backend = {
    pull: async (from?: string, only?: Table[]) => {
      reach()
      if (at.shut) throw new (await import('./backend')).NotOnTeam()
      at.from = from
      at.asked++
      if (only) at.wholes.push(only.join(' '))
      // it has everything that this version of the app knows of
      return { at: `2027-02-08T09:00:0${at.asked}Z`, rows: (only && at.whole) ?? at.rows, counts: new Proxy(at.counts, { get: (c, t) => (at.lacks.includes(t as Table) ? undefined : (c[t as keyof typeof c] ?? 0)) }), has: at.has }
    },
    send: async (o: Op) => {
      reach()
      await not(o.do === 'del' ? '' : String(o.row.job_id ?? ''))
      at.ops.push(o)
      at.sent.push(`${o.do} ${o.t} ${Object.values(o.do === 'del' ? {} : o.row)[0]}`)
    },
    putFile: async (path: string) => {
      reach()
      await not(path.split('/')[1], true)
      if (at.deaf) return new Promise<void>(() => {})
      at.up.push(path)
    },
    getFile: () => new Promise<Blob>((done) => (at.answer = done)),
    tidy: async () => void at.tidied++,
  } as unknown as Backend
  const host = (id = 'sam', boss = false): Host => ({ me: { id, name: id, email: `${id}@carter.example`, boss }, backend }) as unknown as Host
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

describe('taken off the staff while it is open, and let in again', () => {
  it('has all of it as on a new phone, and keeps what is done after that', async () => {
    acc.at.rows = { clients: [{ id: 'c', name: 'Mrs Patel', updated_at: '' }] } as unknown as Pulled['rows']
    acc.at.counts = { clients: 1 }
    const said: string[] = []
    await app.start(acc.host())
    acc.at.shut = true
    await app.sync()
    expect([app.useCp.getState().phase, app.useCp.getState().all.clients, device.in('sam').size]).toEqual(['closed', {}, 0])
    acc.at.shut = false
    await app.sync()
    expect([app.useCp.getState().phase, acc.at.from]).toEqual(['ready', undefined])
    // something done with no signal, and the app opened again before it has gone
    acc.at.away = true
    app.add('dones', { todo_id: 't', staff_id: 'sam', due_on: '2027-02-08', said: 'done', note: '' })
    await soon()
    app = await opened()
    app.onTrouble((w) => said.push(w))
    await app.start(acc.host())
    expect(Object.keys(app.useCp.getState().all.clients)).toEqual(['c'])
    acc.at.away = false
    await app.sync()
    expect([acc.at.ops.map((o) => `${o.do} ${o.t}`), said]).toEqual([['add dones'], []])
    app.onTrouble(() => {})
  })
})

describe('a note and a photo from a cellar, for a job that they have been taken off since', () => {
  it('are off the screen and still on the device, until whoever they are from has done with them', async () => {
    acc.at.rows = { jobs: [{ id: 'j', number: 'CP-27-0004', title: 'New consumer unit', status: 'booked', staff: ['sam'], updated_at: '' }] } as unknown as Pulled['rows']
    acc.at.counts = { jobs: 1 }
    const told: [string, true?][] = []
    app.onTrouble((...x) => void told.push(x))
    await app.start(acc.host())
    await soon()
    acc.at.away = true
    app.add('notes', { job_id: 'j', text: 'No earth at the shed' })
    const path = await app.putBlob('jobs/j', new Blob(['a photo'], { type: 'image/jpeg' }))
    app.add('files', { job_id: 'j', kind: 'photo', path, type: 'image/jpeg' })
    app.add('notes', { job_id: 'k', text: 'Back on Tuesday' })
    await soon()
    Object.assign(acc.at, { away: false, off: 'j' })
    app.wake()
    await soon()
    const at = () => app.useCp.getState()
    expect([acc.at.sent, at().queue, Object.keys(at().all.notes).length, at().all.files]).toEqual([['add notes k'], [], 0, {}])
    // told once, whatever else of theirs was for that job
    expect(told).toEqual([['A note for CP-27-0004 New consumer unit could not be added. It is still on this device.', true]])
    app = await opened()
    await app.start(acc.host())
    const [note, photo] = at().notAdded
    expect([note, photo]).toMatchObject([{ on: 'CP-27-0004 New consumer unit', text: 'No earth at the shed' }, { on: 'CP-27-0004 New consumer unit', path }])
    // there is nowhere to fetch that photo from again, however short of room the device is
    await app.clearOut(true)
    expect(device.in('sam').has(`file:${path}`)).toBe(true)
    app.doneWith(note)
    const undo = app.doneWith(photo)
    expect(at().notAdded).toEqual([])
    undo()
    expect(at().notAdded).toEqual([photo])
    // signed out in the meantime, it is there when they are next in
    await app.putAway('sam')
    app = await opened()
    await app.start(acc.host())
    expect(at().notAdded).toEqual([photo])
    app.doneWith(photo)
    await app.clearOut(true)
    expect([device.in('sam').has(`file:${path}`), device.in('sam').get('notAdded')]).toEqual([false, []])
  })
  it('are kept as well where it is only the photo itself that is refused, and they are told once', async () => {
    const told: [string, true?][] = []
    app.onTrouble((...x) => void told.push(x))
    await app.start(acc.host())
    await soon()
    acc.at.noFiles = true
    const [path, thumb] = [await app.putBlob('staff/sam', new Blob(['a photo'], { type: 'image/jpeg' })), await app.putBlob('staff/sam', new Blob(['small'], { type: 'image/jpeg' }))]
    app.add('files', { staff_id: 'sam', kind: 'receipt', path, thumb, type: 'image/jpeg' })
    await soon()
    expect(acc.at.sent).toEqual(['add files sam'])
    expect(told).toEqual([['A photo could not be added. It is still on this device.', true]])
    expect(app.useCp.getState().notAdded).toMatchObject([{ on: undefined, path, thumb, kind: 'receipt' }])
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

describe('an account that has not been brought up to date yet', () => {
  const NOT_YET = 'This needs the Certiphase account update, which has not been applied yet.'
  const rows = { costs: [{ id: 'e', staff_id: 'sam', pence: 2400, state: 'paid', updated_at: '' }], bonuses: [{ id: 'b', name: 'Jobs', active: true, updated_at: '' }] } as unknown as Pulled['rows']
  const sent = () => acc.at.ops.splice(0).map((o) => [o.t, Object.fromEntries(Object.entries(o.do === 'del' ? {} : o.row).filter(([k]) => k !== 'id' && k !== 'created_at'))])
  it('is sent nothing that it has no place for, and all of it once it says that it has', async () => {
    Object.assign(acc.at, { rows, counts: { costs: 1, bonuses: 1 }, lacks: LATEST })
    const said: string[] = []
    app.onTrouble((w) => said.push(w))
    await app.start(acc.host('boss', true))
    const all = async () => {
      app.add('costs', { id: 'x', staff_id: 'sam', pence: 1200, vat_pence: 200 })
      app.set('bonuses', 'b', { active: false, off_on: '2026-12-01' })
      app.set('costs', 'e', { paid_on: '2026-12-30' })
      app.add('rates', { id: 'r', staff_id: 'sam', from_on: '2027-02-01', hour_pence: 2000 })
      await soon()
      return sent()
    }
    expect(app.useCp.getState().latest).toBe(false)
    expect(await all()).toEqual([['costs', { staff_id: 'sam', pence: 1200 }], ['bonuses', { active: false }]])
    // what was refused is taken back off the screen, and nothing is left waiting
    expect([said, app.useCp.getState().all.rates, app.useCp.getState().queue]).toEqual([[NOT_YET], {}, []])
    acc.at.lacks = []
    await app.sync()
    expect(app.useCp.getState().latest).toBe(true)
    expect(await all()).toEqual([['costs', { staff_id: 'sam', pence: 1200, vat_pence: 200 }], ['bonuses', { active: false, off_on: '2026-12-01' }], ['costs', { paid_on: '2026-12-30' }], ['rates', { staff_id: 'sam', from_on: '2027-02-01', hour_pence: 2000 }]])
    expect(said).toEqual([NOT_YET])
    app.onTrouble(() => {})
  })
  it('is remembered to have been, when the app is opened with no signal', async () => {
    await app.start(acc.host())
    await soon()
    acc.at.away = true
    app = await opened()
    await app.start(acc.host())
    expect([app.useCp.getState().phase, app.useCp.getState().latest, app.useCp.getState().has]).toEqual(['ready', true, ['record_only']])
  })
  it('is not told that a receipt is only kept with a job until it says by name that it has a place for that', async () => {
    acc.at.has = undefined
    await app.start(acc.host('boss', true))
    const all = async () => {
      app.add('bills', { id: 'x', supplier: 'Wholesaler', record_only: true })
      app.set('costs', 'e', { record_only: true })
      await soon()
      return sent()
    }
    expect(app.useCp.getState().has).toEqual([])
    expect(await all()).toEqual([['bills', { supplier: 'Wholesaler' }]])
    acc.at.has = ['record_only']
    await app.sync()
    expect(app.useCp.getState().has).toEqual(['record_only'])
    expect(await all()).toEqual([['bills', { supplier: 'Wholesaler', record_only: true }], ['costs', { record_only: true }]])
  })
  it('says to an employee, once it has been, which prices they are not told of: that is asked for once, and the creator has them all', async () => {
    const line = { id: 'm', job_id: 'j', name: 'Cable', updated_at: '' }
    for (const [who, boss] of [['sam', false], ['boss', true]] as const) {
      Object.assign(acc.at, { rows: { materials: [{ ...line, pence: 250 }] }, whole: undefined, counts: { materials: 1 }, lacks: LATEST, wholes: [], asked: 0 })
      app = await opened()
      await app.start(acc.host(who, boss))
      expect(app.useCp.getState().all.materials.m).toMatchObject({ pence: 250 })
      // nothing has been changed since
      Object.assign(acc.at, { rows: {}, whole: { materials: [line] }, lacks: [] })
      await app.sync()
      await app.sync()
      const m = app.useCp.getState().all.materials.m
      expect([acc.at.wholes, m.pence, !!m.untold]).toEqual(boss ? [[], 250, false] : [['bills materials'], null, true])
    }
  })
  it('is never sent what is only said to the page', async () => {
    Object.assign(acc.at, { rows: { materials: [{ id: 'm', job_id: 'j', name: 'Cable', updated_at: '' }] }, counts: { materials: 1 } })
    await app.start(acc.host())
    const { m } = app.useCp.getState().all.materials
    expect(m.untold).toBe(true)
    app.set('materials', 'm', { name: 'Cable, 2.5', untold: m.untold })
    await soon()
    expect(sent()).toEqual([['materials', { name: 'Cable, 2.5' }]])
  })
})
