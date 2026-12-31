// What is kept on the device: the last of everything that was fetched, what is waiting to be sent, and
// photos. In a place of its own for each person, which is emptied when they sign out.

export interface Kept {
  get<T>(key: string): Promise<T | undefined>
  /** Several in one go, in that order: asked for one at a time, they each wait their turn behind whatever else the device is doing. Not for files. */
  many(keys: string[]): Promise<unknown[]>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
  keys(prefix: string): Promise<string[]>
  /** Everything, gone. */
  clear(): Promise<void>
}

/** A small choice remembered in this browser. Where it will not have it, it is forgotten, and nothing else goes wrong. */
export const remembered = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export const remember = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // only a preference
  }
}

/** A browser clears what is on the device when it runs short of space, unless it has been asked not to. */
export async function keepForGood(): Promise<void> {
  try {
    await navigator.storage?.persist?.()
  } catch {
    // it is kept for as long as there is room for it
  }
}

export function inMemory(): Kept {
  const m = new Map<string, unknown>()
  return {
    get: async <T>(k: string) => m.get(k) as T | undefined,
    many: async (ks) => ks.map((k) => m.get(k)),
    set: async (k, v) => void m.set(k, v),
    del: async (k) => void m.delete(k),
    keys: async (p) => [...m.keys()].filter((k) => k.startsWith(p)),
    clear: async () => m.clear(),
  }
}

/** How a file is kept where it cannot be kept as one. */
interface Bare {
  bytes: ArrayBuffer
  type: string
}
const bare = (v: unknown): v is Bare => typeof v === 'object' && v !== null && (v as Bare).bytes instanceof ArrayBuffer

const NAME = 'certiphase'
const STORE = 'kept'

export function onDevice(who: string): Kept {
  if (typeof indexedDB === 'undefined') return inMemory()
  let open: Promise<IDBDatabase> | undefined
  const connect = () =>
    (open ??= new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(`${NAME}-${who}`, 1)
      // a phone that never answers must not leave the page waiting for ever
      const slow = setTimeout(() => reject(new Error('The device did not answer')), 6000)
      r.onupgradeneeded = () => r.result.createObjectStore(STORE)
      r.onsuccess = () => {
        clearTimeout(slow)
        const db = r.result
        // phones drop the connection while the page is in the background: the next one asked for opens it again
        db.onclose = () => (open = undefined)
        db.onversionchange = () => {
          db.close()
          open = undefined
        }
        resolve(db)
      }
      r.onerror = () => {
        clearTimeout(slow)
        reject(r.error)
      }
    }).catch((e) => {
      open = undefined
      throw e
    }))
  const once = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    connect().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(STORE, mode)
          const r = fn(tx.objectStore(STORE))
          tx.oncomplete = () => resolve(r.result)
          tx.onerror = tx.onabort = () => reject(tx.error ?? r.error ?? new Error('It could not be saved'))
        }),
    )
  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    once(mode, fn).catch(() => {
      open = undefined
      return once(mode, fn)
    })
  const all = (ks: string[], ms: number) =>
    Promise.race([
      connect().then(
        (db) =>
          new Promise<unknown[]>((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly')
            const got = ks.map((k) => tx.objectStore(STORE).get(k) as IDBRequest<unknown>)
            tx.oncomplete = () => resolve(got.map((r) => r.result))
            tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('It could not be read'))
          }),
      ),
      // a phone can leave this unanswered as well, after a while in the background: asked again by a way in of its own, it is not
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('The device did not answer')), ms)),
    ])
  return {
    many: (ks) =>
      all(ks, 3500).catch(() => {
        open = undefined
        return all(ks, 9000)
      }),
    get: async <T>(k: string) => {
      const v = await run('readonly', (s) => s.get(k) as IDBRequest<unknown>)
      return (bare(v) ? new Blob([v.bytes], { type: v.type }) : v) as T | undefined
    },
    set: async (k, v) => {
      const put = (x: unknown) => run('readwrite', (s) => s.put(x, k))
      // an iPhone will not keep a file in a private window, but it will keep what is in one
      await put(v).catch(async (e) => {
        if (!(v instanceof Blob)) throw e
        await put({ bytes: await v.arrayBuffer(), type: v.type } satisfies Bare)
      })
    },
    del: async (k) => void (await run('readwrite', (s) => s.delete(k))),
    keys: async (p) => (await run('readonly', (s) => s.getAllKeys(p ? IDBKeyRange.bound(p, `${p}￿`) : undefined))).map(String),
    clear: async () => void (await run('readwrite', (s) => s.clear())),
  }
}
