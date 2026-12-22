// Small async key-value store. IndexedDB where available, falling back to
// localStorage and finally to memory so the app always runs.

export interface KV {
  kind: string
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  /** Several at once: all of them are written, or none. */
  setMany(entries: [string, unknown][]): Promise<void>
  del(key: string): Promise<void>
  keys(prefix: string): Promise<string[]>
  /** Stop using the device's storage for this visit: it cannot be read. Nothing stored is touched again. */
  giveUp?(): void
}

const DB_NAME = 'eproject'
const STORE = 'kv'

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

function openDb(): Promise<IDBDatabase> {
  return within(
    5000,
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

  const attempt = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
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
            if (mode === 'readwrite') tx.commit?.()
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
  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    attempt(mode, fn).catch(() => {
      conn = null
      return attempt(mode, fn)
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
    keys: (prefix) => run('readonly', (s) => s.getAllKeys()).then((ks) => (ks as string[]).filter((k) => String(k).startsWith(prefix))),
  }
}

function localKV(): KV {
  const P = 'eproject:'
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
  }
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
  const write = async () => {
    const entries = [...unsaved]
    if (entries.length) await inner.setMany(entries)
    for (const [key, value] of entries) if (unsaved.get(key) === value) unsaved.delete(key)
    for (const key of [...removed]) {
      await inner.del(key)
      removed.delete(key)
    }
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
    giveUp() {
      dead = true
    },
  } as KV
}

let kvPromise: Promise<KV> | null = null

export function storage(): Promise<KV> {
  if (!kvPromise) {
    kvPromise = (async () => {
      try {
        if (typeof indexedDB !== 'undefined') {
          const kv = idbKV(await openDb())
          await kv.get('__probe')
          return guarded(kv)
        }
      } catch {
        /* fall through */
      }
      try {
        localStorage.setItem('eproject:__probe', '1')
        localStorage.removeItem('eproject:__probe')
        return guarded(localKV())
      } catch {
        return memoryKV()
      }
    })()
  }
  return kvPromise
}

/** Ask the browser to keep our data when storage runs low. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
