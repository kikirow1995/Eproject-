// Small async key-value store. IndexedDB where available, falling back to
// localStorage and finally to memory so the app always runs.

export interface KV {
  kind: string
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
  keys(prefix: string): Promise<string[]>
}

const DB_NAME = 'eproject'
const STORE = 'kv'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('blocked'))
  })
}

function idbKV(db: IDBDatabase): KV {
  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  return {
    kind: 'indexeddb',
    get: (key) => run('readonly', (s) => s.get(key)) as Promise<never>,
    set: (key, value) => run('readwrite', (s) => s.put(value, key)).then(() => undefined),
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
    async del(key) {
      m.delete(key)
    },
    async keys(prefix) {
      return [...m.keys()].filter((k) => k.startsWith(prefix))
    },
  }
}

let kvPromise: Promise<KV> | null = null

export function storage(): Promise<KV> {
  if (!kvPromise) {
    kvPromise = (async () => {
      try {
        if (typeof indexedDB !== 'undefined') {
          const db = await openDb()
          const kv = idbKV(db)
          await kv.get('__probe')
          return kv
        }
      } catch {
        /* fall through */
      }
      try {
        localStorage.setItem('eproject:__probe', '1')
        localStorage.removeItem('eproject:__probe')
        return localKV()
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
