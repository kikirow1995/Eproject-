// Small async key-value store. IndexedDB where available, falling back to
// localStorage and finally to memory so the app always runs.

import { pretendSmall } from './small'
import { setWho } from './who'

export interface KV {
  kind: string
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  /** Several at once: all of them are written, or none. */
  setMany(entries: [string, unknown][]): Promise<void>
  del(key: string): Promise<void>
  keys(prefix: string): Promise<string[]>
  /** Everything kept under names that start like this, in one go: asked for one at a time, a long list keeps the first page waiting. */
  all<T>(prefix: string): Promise<Map<string, T>>
  /** Change one thing, going by what is there at that moment: no other window can write in between. `fn` may be run more than once. */
  change?<T>(key: string, fn: (now: T | undefined) => T): Promise<void>
  /** Write one thing now, or fail: unlike the others, nothing is held back to be tried again. For pictures, which are too big to hold on to. */
  put?(key: string, value: unknown): Promise<void>
  /** Whether anything written is still waiting for the device to take it. */
  held?(): boolean
  /** The device's own store would not open, so this is a stand-in: what was saved before is still there, and cannot be seen from here. */
  standIn?: boolean
  /** Stop using the device's storage for this visit: it cannot be read. Nothing stored is touched again. */
  giveUp?(): void
}

let DB_NAME = 'eproject'
const STORE = 'kv'

/**
 * Keep what is saved on this device apart for each person who signs in on it. Said once, before
 * anything is read: whoever signs in next starts the page again.
 */
export function setSpaceOf(who: string): void {
  setWho(who)
  DB_NAME = `eproject-${who}`
  P = `eproject-${who}:`
  USED = `eproject-database-${who}`
}

/** Reject if the browser never answers — some mobile browsers leave a storage request hanging. */
function within<T>(ms: number, work: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} timed out`)), ms)
    work.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

function openDb(ms = 5000): Promise<IDBDatabase> {
  return within(
    ms,
    new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new Error('blocked'))
    }),
    'Opening storage',
  )
}

function idbKV(first: IDBDatabase): KV {
  // Browsers (iOS in particular) can drop the connection while the page is in
  // the background. Every call therefore gets one retry on a fresh connection.
  let conn: Promise<IDBDatabase> | null = null
  const adopt = (db: IDBDatabase) => {
    const forget = () => {
      if (conn === mine) conn = null
    }
    db.onclose = forget
    db.onversionchange = () => {
      db.close()
      forget()
    }
    const mine = Promise.resolve(db)
    conn = mine
    return mine
  }
  adopt(first)
  const connect = () => conn ?? (conn = openDb().then(adopt))

  /** `more`: something else is written once the first answer is in, so the end of it is left to the browser. */
  const attempt = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, more = false): Promise<T> =>
    within(
      8000,
      connect().then(
        (db) =>
          new Promise<T>((resolve, reject) => {
            const tx = db.transaction(STORE, mode)
            let req: IDBRequest<T>
            try {
              req = fn(tx.objectStore(STORE))
            } catch (e) {
              tx.abort()
              throw e
            }
            const fail = () => reject(tx.error ?? req.error ?? new Error('Storage request failed'))
            // Without this a write waits to hear back from the page before it is kept, and one made as the page is closed is lost.
            if (mode === 'readwrite' && !more) tx.commit?.()
            // A write only counts once the whole transaction has been committed.
            if (mode === 'readonly') req.onsuccess = () => resolve(req.result)
            else tx.oncomplete = () => resolve(req.result)
            req.onerror = fail
            tx.onerror = fail
            tx.onabort = fail
          }),
      ),
      'Storage',
    )
  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, more = false): Promise<T> =>
    attempt(mode, fn, more).catch(() => {
      conn = null
      return attempt(mode, fn, more)
    })
  return {
    kind: 'indexeddb',
    get: (key) => run('readonly', (s) => s.get(key)) as Promise<never>,
    set: (key, value) => run('readwrite', (s) => s.put(value, key)).then(() => undefined),
    setMany: (entries) =>
      run<unknown>('readwrite', (s) => {
        let last: IDBRequest | undefined
        for (const [key, value] of entries) last = s.put(value, key)
        return (last ?? s.count()) as IDBRequest<unknown>
      }).then(() => undefined),
    del: (key) => run('readwrite', (s) => s.delete(key)).then(() => undefined),
    change: (key, fn) =>
      run<unknown>(
        'readwrite',
        (s) => {
          const now = s.get(key)
          now.onsuccess = () => void s.put(fn(now.result), key)
          return now
        },
        true,
      ).then(() => undefined),
    keys: (prefix) => run('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, `${prefix}\uffff`))).then((ks) => ks as string[]),
    async all(prefix) {
      const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`)
      let names: IDBRequest<IDBValidKey[]> | undefined
      // the names are asked for first, so they are here by the time that what is kept under them is
      const got = await run('readonly', (s) => {
        names = s.getAllKeys(range)
        return s.getAll(range)
      })
      return new Map(names!.result.map((k, i) => [k as string, got[i]]))
    },
  }
}

let P = 'eproject:'

function localKV(): KV {
  return {
    kind: 'localstorage',
    async get(key) {
      const raw = localStorage.getItem(P + key)
      return raw === null ? undefined : JSON.parse(raw)
    },
    async set(key, value) {
      localStorage.setItem(P + key, JSON.stringify(value))
    },
    async setMany(entries) {
      for (const [key, value] of entries) localStorage.setItem(P + key, JSON.stringify(value))
    },
    async del(key) {
      localStorage.removeItem(P + key)
    },
    async keys(prefix) {
      const out: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k && k.startsWith(P + prefix)) out.push(k.slice(P.length))
      }
      return out
    },
    all: (prefix) => oneByOne(localKV(), prefix),
  }
}

const oneByOne = async <T>(kv: Pick<KV, 'keys' | 'get'>, prefix: string): Promise<Map<string, T>> => {
  const out = new Map<string, T>()
  for (const k of await kv.keys(prefix)) out.set(k, (await kv.get<T>(k)) as T)
  return out
}

function memoryKV(): KV {
  const m = new Map<string, unknown>()
  return {
    kind: 'memory',
    async get(key) {
      return m.get(key) as never
    },
    async set(key, value) {
      m.set(key, value)
    },
    async setMany(entries) {
      for (const [key, value] of entries) m.set(key, value)
    },
    async del(key) {
      m.delete(key)
    },
    async keys(prefix) {
      return [...m.keys()].filter((k) => k.startsWith(prefix))
    },
    async all(prefix) {
      return new Map([...m].filter(([k]) => k.startsWith(prefix))) as never
    },
  }
}

let onProblem: (error: unknown) => void = () => {}
let onBack: () => void = () => {}

/** Be told when something could not be written to the device, and when it has been after all. */
export function onStorageProblem(problem: (error: unknown) => void, back: () => void = () => {}): void {
  onProblem = problem
  onBack = back
}

/**
 * Never let a failed write stop the app. What could not be written is kept in
 * memory, so the page carries on working, and is tried again every so often
 * until it has been.
 */
export function guarded(inner: KV): KV {
  const unsaved = new Map<string, unknown>()
  const removed = new Set<string>()
  let dead = false
  let failedAt = 0
  /** How long to leave it before the next try, longer each time. */
  let pause = 4000
  let again: ReturnType<typeof setTimeout> | undefined
  const take = async (entries: [string, unknown][]) => {
    await inner.setMany(entries)
    for (const [key, value] of entries) if (unsaved.get(key) === value) unsaved.delete(key)
  }
  const write = async () => {
    let failed: unknown
    // What has been deleted goes first: on a full device that is what makes room for the rest.
    for (const key of [...removed]) {
      try {
        await inner.del(key)
        removed.delete(key)
      } catch (e) {
        failed ??= e
      }
    }
    const entries = [...unsaved]
    if (entries.length) {
      try {
        await take(entries)
      } catch (e) {
        // One build too big for the room that is left must not keep the others out. A build and its line in the list still go together.
        const sets = new Map<string, [string, unknown][]>()
        for (const x of entries) {
          const id = x[0].slice(x[0].indexOf(':') + 1)
          sets.set(id, [...(sets.get(id) ?? []), x])
        }
        if (sets.size < 2) throw e
        for (const set of sets.values()) await take(set).catch((x: unknown) => void (failed ??= x))
      }
    }
    if (failed) throw failed
  }
  /** Write everything outstanding. After a failure, wait a few seconds before trying the device again — but do try, whether or not anything else is changed. */
  const flush = async (force = false) => {
    if (dead || (!force && Date.now() - failedAt < 4000)) return
    clearTimeout(again)
    try {
      await write()
      if (failedAt) onBack()
      failedAt = 0
      pause = 4000
    } catch (e) {
      failedAt = Date.now()
      onProblem(e)
      clearTimeout(again)
      again = setTimeout(() => void flush(true), pause)
      pause = Math.min(60_000, pause * 2)
    }
  }
  if (typeof window !== 'undefined') {
    const now = () => {
      if (unsaved.size || removed.size) void flush(true)
    }
    // back on the page, or on the way out of it: the time to try
    document.addEventListener('visibilitychange', now)
    window.addEventListener('pagehide', now)
    // work that is only in this page is worth a word before the page is closed
    window.addEventListener('beforeunload', (e) => {
      if (failedAt && unsaved.size && !dead) e.preventDefault()
    })
  }
  return {
    get kind() {
      return dead ? 'memory' : inner.kind
    },
    async get(key) {
      if (unsaved.has(key)) return unsaved.get(key) as never
      if (removed.has(key) || dead) return undefined
      return inner.get(key)
    },
    async set(key, value) {
      removed.delete(key)
      unsaved.set(key, value)
      await flush()
    },
    async setMany(entries) {
      for (const [key, value] of entries) {
        removed.delete(key)
        unsaved.set(key, value)
      }
      await flush()
    },
    async del(key) {
      unsaved.delete(key)
      removed.add(key)
      await flush()
    },
    async keys(prefix) {
      const own = [...unsaved.keys()].filter((k) => k.startsWith(prefix))
      if (dead) return own
      const stored = await inner.keys(prefix)
      return [...new Set([...stored.filter((k) => !removed.has(k)), ...own])]
    },
    async all(prefix) {
      const out = dead ? new Map<string, unknown>() : await inner.all<unknown>(prefix)
      for (const k of removed) out.delete(k)
      for (const [k, v] of unsaved) if (k.startsWith(prefix)) out.set(k, v)
      return out as never
    },
    async change<T>(key: string, fn: (now: T | undefined) => T) {
      if (!dead && inner.change && !unsaved.has(key) && !removed.has(key)) {
        try {
          return await inner.change(key, fn)
        } catch {
          // held like anything else the device will not take
        }
      }
      await this.set(key, fn(await this.get<T>(key).catch(() => undefined)))
    },
    async put(key, value) {
      if (dead) unsaved.set(key, value)
      else {
        await inner.set(key, value)
        removed.delete(key)
        unsaved.delete(key)
      }
    },
    held: () => !dead && unsaved.size + removed.size > 0,
    giveUp() {
      dead = true
    },
  } as KV
}

let kvPromise: Promise<KV> | null = null

/** Marks that builds have been kept in the browser's database here before. Outside the prefix the stand-in store uses. */
let USED = 'eproject-database'

/** The database, given a few chances: a phone coming back from sleep often refuses the first time. */
async function database(): Promise<KV> {
  for (let go = 1; ; go++) {
    try {
      const kv = idbKV(await openDb(go === 1 ? 5000 : 2500))
      await kv.get('__probe')
      return kv
    } catch (e) {
      if (go === 3) throw e
      await new Promise((res) => setTimeout(res, 300 * go))
    }
  }
}

const local = <T>(fn: () => T): T | undefined => {
  try {
    return fn()
  } catch {
    return undefined
  }
}

export function storage(): Promise<KV> {
  if (!kvPromise) {
    kvPromise = (async () => {
      let standIn = false
      if (typeof indexedDB !== 'undefined') {
        try {
          const kv = await database()
          local(() => localStorage.setItem(USED, '1'))
          return guarded(kv)
        } catch {
          // there are builds in there that cannot be seen just now
          standIn = local(() => localStorage.getItem(USED)) === '1'
        }
      }
      try {
        localStorage.setItem(`${P}__probe`, '1')
        localStorage.removeItem(`${P}__probe`)
        return Object.assign(guarded(localKV()), { standIn })
      } catch {
        return { ...memoryKV(), standIn }
      }
    })()
  }
  return kvPromise
}

/**
 * For a while nothing is read from the device or written to it: what is kept is kept in this page only, and is
 * gone when it ends. For the demos that play on jobs and people that were made up for them. Gives back the way out.
 */
export function pretendStorage(): () => void {
  const real = kvPromise
  kvPromise = Promise.resolve(memoryKV())
  pretendSmall(true)
  return () => {
    kvPromise = real
    pretendSmall(false)
  }
}

/** Anything saved in the stand-in store on a day the database would not open, to be brought back in with the rest. */
export async function leftBehind(): Promise<KV | undefined> {
  if ((await storage()).kind !== 'indexeddb') return undefined
  return local(() => {
    for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i)?.startsWith(P)) return localKV()
    return undefined
  })
}

/** Ask the browser to keep our data when storage runs low. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
