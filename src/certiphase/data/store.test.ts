import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Host } from '../host'
import type { Backend, Pulled } from './backend'
import { blobOf, putBlob } from './files'
import { carry } from './rules'
import { act, add, del, getReady, onTrouble, set, start, stop, sync, theKept, useCp, used } from './store'

/** Somebody signed in, and how often the account was asked for what there is. `slow`: an answer that is waited for. */
function somebody(id: string, boss = true) {
  const at = { asked: 0, answer: undefined as (() => void) | undefined, slow: false }
  const pulled: Pulled = { at: '2026-12-28T00:00:00Z', rows: { clients: [{ id: 'c1', name: 'Mrs Patel', updated_at: '' }] }, counts: { clients: 1 } } as unknown as Pulled
  const backend = {
    pull: () => {
      at.asked++
      return at.slow ? new Promise<Pulled>((done) => (at.answer = () => done(pulled))) : Promise.resolve(pulled)
    },
    tidy: async () => {},
  } as unknown as Backend
  return { at, host: { me: { id, name: id, email: `${id}@example.com`, boss }, backend } as unknown as Host }
}
/** Everything that the page would have shown on the way. */
function watching() {
  const seen: string[] = []
  const off = useCp.subscribe((s, was) => s.phase !== was.phase && seen.push(s.phase))
  return { seen, off }
}

describe('going over to Certiphase', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(async () => {
    await stop()
    vi.useRealTimers()
  })
  it('has everything there at once when it is come back to, and fetches what has changed behind it', async () => {
    const jo = somebody('jo')
    await start(jo.host)
    expect([useCp.getState().phase, jo.at.asked]).toEqual(['ready', 1])
    const w = watching()
    await start(jo.host)
    expect([useCp.getState().phase, Object.keys(useCp.getState().all.clients), jo.at.asked]).toEqual(['ready', ['c1'], 1])
    await vi.advanceTimersByTimeAsync(300)
    expect([jo.at.asked, w.seen]).toEqual([2, []])
    w.off()
  })
  it('never shows one person what was another’s', async () => {
    await start(somebody('jo').host)
    const sam = somebody('sam')
    sam.at.slow = true
    const going = start(sam.host)
    expect([useCp.getState().phase, useCp.getState().all.clients]).toEqual(['loading', {}])
    await vi.advanceTimersByTimeAsync(0)
    sam.at.answer!()
    await going
    expect([useCp.getState().phase, useCp.getState().me.id]).toEqual(['ready', 'sam'])
  })
  it('is got ready for the creator before it is opened, and opened meanwhile is not begun again', async () => {
    const boss = somebody('boss')
    boss.at.slow = true
    const early = getReady(boss.host)
    await vi.advanceTimersByTimeAsync(0)
    await start(boss.host)
    expect(boss.at.asked).toBe(1)
    boss.at.answer!()
    await early
    expect(useCp.getState().phase).toBe('ready')
  })
  it('asks the account for nothing for somebody who has never opened it', async () => {
    const ali = somebody('ali', false)
    await getReady(ali.host)
    expect([ali.at.asked, useCp.getState().phase]).toEqual([0, 'loading'])
    await start(ali.host)
    expect([ali.at.asked, useCp.getState().phase]).toEqual([1, 'ready'])
  })
  it('goes on asking from the start for whoever has the builds as well, though it has never been opened', async () => {
    const ali = somebody('ali', false)
    vi.setSystemTime(Date.now() + 600_000)
    await getReady(ali.host, true)
    expect([ali.at.asked, useCp.getState().phase]).toEqual([1, 'ready'])
    await vi.advanceTimersByTimeAsync(61_000)
    expect(ali.at.asked).toBe(2)
    // and sooner while the app is in use
    used()
    await vi.advanceTimersByTimeAsync(0)
    expect(ali.at.asked).toBe(3)
    await vi.advanceTimersByTimeAsync(31_000)
    expect(ali.at.asked).toBe(5)
    // opened at last, it is all there, and it is not begun again
    const { seen, off } = watching()
    await start(ali.host)
    off()
    expect([seen, useCp.getState().phase]).toEqual([[], 'ready'])
  })
  it('asks for nothing once they have signed out', async () => {
    const ali = somebody('ali')
    await getReady(ali.host, true)
    await stop()
    const { asked } = ali.at
    used()
    await sync()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(ali.at.asked).toBe(asked)
  })
  it('does not wait for ever for an answer that is not coming', async () => {
    const jo = somebody('jo')
    await start(jo.host)
    jo.at.slow = true
    await vi.advanceTimersByTimeAsync(20_000)
    expect(jo.at.asked).toBe(2)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(jo.at.asked).toBeGreaterThan(2)
    expect(useCp.getState().phase).toBe('ready')
  })
})

describe('sending what was done', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }))
  afterEach(async () => {
    await stop()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  it('asks the browser not to clear the device of it, once, and not before there is anything', async () => {
    const persist = vi.fn(async () => true)
    vi.stubGlobal('navigator', { onLine: true, storage: { persist } })
    const jo = somebody('jo')
    Object.assign(jo.host.backend, { send: async () => {} } satisfies Partial<Backend>)
    await start(jo.host)
    expect(persist).not.toHaveBeenCalled()
    add('notes', { job_id: 'j', text: 'Isolated at the board' })
    add('notes', { job_id: 'j', text: 'Back on Tuesday' })
    expect(persist).toHaveBeenCalledTimes(1)
  })
  it('sends again what was never answered, be it a change or a photo, so that nothing after it is held up for good', async () => {
    const jo = somebody('jo')
    const asked: string[] = []
    // the phone was put away as it was being sent
    let deaf = true
    const ask = (what: string) => (asked.push(what), deaf ? new Promise<void>(() => {}) : Promise.resolve())
    Object.assign(jo.host.backend, { send: (o: { t: string }) => ask(o.t), putFile: () => ask('photo') } satisfies Partial<Backend>)
    await start(jo.host)
    for (const [what, go] of [['notes', () => void add('notes', { job_id: 'j', text: 'Isolated at the board' })], ['photo', () => void putBlob('jobs/j', new Blob(['a photo'], { type: 'image/jpeg' }))]] as const) {
      asked.length = 0
      deaf = true
      go()
      await vi.advanceTimersByTimeAsync(62_000)
      expect([asked, useCp.getState().online]).toEqual([[what], false])
      deaf = false
      await vi.advanceTimersByTimeAsync(5000)
      expect([asked, useCp.getState().online, useCp.getState().queue]).toEqual([[what, what], true, []])
    }
  })
  it('is no longer offline as soon as one thing has got through, and not only once all of it has', async () => {
    const jo = somebody('jo')
    let away = true
    Object.assign(jo.host.backend, { send: async () => { if (away) throw new Error('No connection') }, putFile: () => new Promise<void>(() => {}) } satisfies Partial<Backend>)
    await start(jo.host)
    add('notes', { job_id: 'j', text: 'Isolated at the board' })
    await putBlob('jobs/j', new Blob(['a photo'], { type: 'image/jpeg' }))
    await vi.advanceTimersByTimeAsync(1000)
    expect(useCp.getState().online).toBe(false)
    away = false
    await vi.advanceTimersByTimeAsync(5000)
    expect([useCp.getState().online, useCp.getState().busy, useCp.getState().queue.map((o) => !!o.sent)]).toEqual([true, true, [true, false]])
  })
  it('says once that the app has to be left open, when the device has no room for what is waiting and there is no signal', async () => {
    const jo = somebody('jo')
    let away = false
    const said: string[] = []
    onTrouble((words) => said.push(words))
    Object.assign(jo.host.backend, { send: async () => { if (away) throw new Error('No connection') } } satisfies Partial<Backend>)
    await start(jo.host)
    const kept = theKept()
    const set = kept.set
    kept.set = async (k, v) => {
      if (k === 'queue' && (v as unknown[]).length) throw new Error('QuotaExceededError')
      return set(k, v)
    }
    // with a signal it is gone before anybody need be told
    add('notes', { job_id: 'j', text: 'Isolated at the board' })
    await vi.advanceTimersByTimeAsync(20_000)
    expect([useCp.getState().queue, said]).toEqual([[], []])
    away = true
    add('notes', { job_id: 'j', text: 'Back on Tuesday' })
    add('notes', { job_id: 'j', text: 'Key is with the neighbour' })
    await vi.advanceTimersByTimeAsync(120_000)
    expect([useCp.getState().queue.length, said]).toEqual([2, ['This device has no storage left. Keep the app open until you have a connection, or what has not been uploaded will be lost.']])
    onTrouble(() => {})
  })
})

describe('what has been fetched, on the device', () => {
  it('is not said to be up to a time until all of it is there, so that what there was no room for is asked for again', async () => {
    const jo = somebody('jo')
    const from: (string | undefined)[] = []
    const got = (n: number) => ({ at: `t${n}`, rows: n === 3 ? { notes: [{ id: 'n1', text: 'Isolated at the board' }] } : { clients: [{ id: 'c1', name: `Mrs Patel ${n}` }] }, counts: { clients: 1, notes: n < 3 ? 0 : 1 } }) as unknown as Pulled
    Object.assign(jo.host.backend, { pull: async (since?: string) => (from.push(since), got(from.length)) } satisfies Partial<Backend>)
    await start(jo.host)
    const kept = theKept()
    const [put, name] = [kept.set, async () => Object.values((await kept.get<Record<string, { name: string }>>('base:clients')) ?? {}).map((c) => c.name)]
    let full = true
    kept.set = async (k, v) => {
      if (full && k === 'base:clients') throw new Error('QuotaExceededError')
      return put(k, v)
    }
    await sync()
    expect([await kept.get('since'), await name()]).toEqual(['t1', ['Mrs Patel 1']])
    // something else is changed after that: what is still missing is written with it, or the time is left as it was
    await sync()
    expect([await kept.get('since'), await name()]).toEqual(['t1', ['Mrs Patel 1']])
    full = false
    await sync()
    expect([from, await kept.get('since'), await name()]).toEqual([[undefined, 't1', 't2', 't3'], 't4', ['Mrs Patel 4']])
    await stop()
  })
})

describe('what is shown with no signal', () => {
  it('is the same after each thing that is done as with all of them done again from the beginning', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const jo = somebody('jo')
    Object.assign(jo.host.backend, { send: () => Promise.reject(new Error('No connection')) } satisfies Partial<Backend>)
    await start(jo.host)
    const { all: before, me } = useCp.getState()
    const again = () => useCp.getState().queue.reduce((all, o) => (o.do === 'up' ? all : carry(all, o, me, false, o.at)), before)
    const things = [
      () => add('jobs', { id: 'j1', title: 'EICR', number: 'CP-26-0001' }),
      () => add('notes', { id: 'n1', job_id: 'j1', text: 'Isolated at the board' }),
      () => void putBlob('jobs/j1', new Blob(['a photo'], { type: 'image/jpeg' })),
      () => set('jobs', 'j1', { status: 'finished' }),
      // changed again at once, which is sent as one
      () => set('jobs', 'j1', { status: 'unfinished' }),
      () => set('jobs', 'j1', { title: 'EICR and repairs', access: 'Key is with the neighbour' }),
      () => act({ id: 'a', do: 'set', t: 'notes', key: 'n1', row: { text: 'Isolated' } }, { id: 'b', do: 'set', t: 'notes', key: 'n1', row: { hidden: true } }, { id: 'c', do: 'add', t: 'tasks', key: 't1', row: { job_id: 'j1', text: 'Label the board' } }),
      () => del('notes', 'n1'),
    ]
    for (const go of things) {
      await vi.advanceTimersByTimeAsync(1000)
      go()
      expect(useCp.getState().all).toEqual(again())
    }
    expect([useCp.getState().all.jobs.j1.returns, useCp.getState().queue.length]).toEqual([1, 7])
    await stop()
    vi.useRealTimers()
  })
})

describe('photos and papers on the device', () => {
  const DAY = 86_400_000
  const OLD = 'jobs/old/drawing.pdf'
  const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString()
  /** Somebody with a job that was finished long ago, and one that is still going on. `away`: there is no signal. */
  function onSite() {
    const jo = somebody('jo')
    const at = { away: false, fetched: 0 }
    const rows = {
      jobs: [{ id: 'old', status: 'closed', updated_at: '' }, { id: 'open', status: 'going', updated_at: '' }],
      files: [{ id: 'f1', job_id: 'old', path: OLD, thumb: null, size: 4_000_000, created_at: ago(200), updated_at: '' }, { id: 'f2', job_id: 'open', path: 'jobs/open/drawing.pdf', thumb: null, size: 4_000_000, created_at: ago(90), updated_at: '' }],
    } as unknown as Pulled['rows']
    Object.assign(jo.host.backend, {
      pull: async () => ({ at: new Date().toISOString(), rows, counts: { jobs: 2, files: 2 } }),
      putFile: async () => { if (at.away) throw new Error('No connection') },
      getFile: async () => {
        if (at.away) throw new Error('No connection')
        at.fetched++
        return new Blob([new Uint8Array(4_000_000)], { type: 'application/pdf' })
      },
    } satisfies Partial<Backend>)
    return { host: jo.host, at }
  }
  /** The app is left open, or opened again, that many days later. */
  const later = async (days: number) => {
    vi.setSystemTime(Date.now() + days * DAY)
    await sync()
    await vi.advanceTimersByTimeAsync(1000)
  }
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }))
  afterEach(async () => {
    await stop()
    vi.useRealTimers()
  })
  it('still has a big drawing from an old job with no signal, the week after it was opened', async () => {
    const { host, at } = onSite()
    await start(host)
    await blobOf(OLD)
    await vi.advanceTimersByTimeAsync(1000)
    for (let day = 0; day < 7; day++) await later(1)
    at.away = true
    expect((await blobOf(OLD)).size).toBe(4_000_000)
    expect(at.fetched).toBe(1)
  })
  it('takes it off a month after it was last opened, and leaves the one for the job that is going on', async () => {
    const { host } = onSite()
    await start(host)
    await blobOf(OLD)
    await blobOf('jobs/open/drawing.pdf')
    await vi.advanceTimersByTimeAsync(1000)
    await later(20)
    await blobOf(OLD)
    await vi.advanceTimersByTimeAsync(1000)
    await later(20)
    expect((await theKept().keys('file:')).sort()).toEqual([`file:jobs/open/drawing.pdf`, `file:${OLD}`].sort())
    await later(15)
    expect(await theKept().keys('file:')).toEqual(['file:jobs/open/drawing.pdf'])
    // and what was written down about it goes with it
    expect(Object.keys((await theKept().get<object>('opened')) ?? {})).toEqual(['jobs/open/drawing.pdf'])
  })
  it('does not keep what only went into a job file', async () => {
    const { host } = onSite()
    await start(host)
    await blobOf(OLD, false)
    expect(await theKept().keys('file:')).toEqual([])
  })
  it('makes room for a new photo out of what can be fetched again', async () => {
    const { host, at } = onSite()
    await start(host)
    await blobOf(OLD)
    await blobOf('jobs/open/drawing.pdf')
    at.away = true
    const kept = theKept()
    const set = kept.set
    // a phone with room for two of them and no more
    kept.set = async (k, v) => {
      if (k.startsWith('file:') && (await kept.keys('file:')).length > 1) throw new Error('QuotaExceededError')
      return set(k, v)
    }
    const path = await putBlob('jobs/open', new Blob(['a photo'], { type: 'image/jpeg' }))
    expect((await kept.keys('file:')).sort()).toEqual([`file:${path}`, 'file:jobs/open/drawing.pdf'].sort())
    await expect(putBlob('jobs/open', new Blob(['one more'], { type: 'image/jpeg' }))).rejects.toThrow('could not store that file')
    expect((await kept.keys('file:')).sort()).toEqual([`file:${path}`, 'file:jobs/open/drawing.pdf'].sort())
  })
})
