// For the tests only: a device to save on, with just enough of a browser's database for the app to
// run against, which can be told that it is full or will not open. `openApp` opens the app on it — twice, for two windows.

import { vi } from 'vitest'

type Req = { result?: unknown; error?: unknown; onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void }
/** How many times anything has been asked of the device. */
let asked = 0
const soon = (fn: () => void) => {
  asked++
  setTimeout(fn, 0)
}
type Range = { from: string; to: string }

export function fakeDevice() {
  const kept = new Map<string, unknown>()
  const words = new Map<string, string>()
  const d = {
    kept,
    /** What is in the browser's simple store: `eproject:` keys, as text. */
    words,
    /** Nothing bigger than this may be written, in characters. */
    room: Infinity,
    /** The database refuses to open. */
    shut: false,
  }
  const names = (r?: Range) => [...kept.keys()].filter((k) => !r || (k >= r.from && k <= r.to)).sort()
  const size = () => [...kept].reduce((n, [k, v]) => n + k.length + JSON.stringify(v).length, 0)
  const db = {
    close() {},
    transaction() {
      const tx: { error?: unknown; commit(): void; abort(): void; oncomplete?: () => void; onabort?: () => void; onerror?: () => void; objectStore(): unknown } = {
        commit() {},
        abort() {},
        objectStore: () => ({
          get: (k: string) => read(() => structuredClone(kept.get(k))),
          count: () => read(() => kept.size),
          getAllKeys: (r?: Range) => read(() => names(r)),
          getAll: (r?: Range) => read(() => names(r).map((k) => structuredClone(kept.get(k)))),
          put: (v: unknown, k: string) => write(() => void kept.set(k, structuredClone(v))),
          delete: (k: string) => write(() => void kept.delete(k)),
        }),
      }
      let reading = 0
      const read = (fn: () => unknown) => {
        const q: Req = {}
        reading++
        soon(() => {
          q.result = fn()
          answering = true
          q.onsuccess?.()
          answering = false
          reading--
          // what is written on hearing the answer is part of the same go: nobody else gets in between
          if (jobs.length) finish()
          // with nothing to write it is over once the last of them has been answered
          else if (!reading) tx.oncomplete?.()
        })
        return q
      }
      let answering = false
      const jobs: (() => void)[] = []
      const finish = () => {
        const before = new Map(kept)
        const was = size()
        for (const j of jobs) j()
        // over the limit, and bigger than it was: none of it is kept
        if (size() > d.room && size() > was) {
          kept.clear()
          for (const [k, v] of before) kept.set(k, v)
          tx.error = new Error('QuotaExceededError')
          tx.onabort?.()
        } else tx.oncomplete?.()
      }
      const write = (fn: () => void) => {
        if (!jobs.length && !answering) soon(finish)
        jobs.push(fn)
        return {} as Req
      }
      return tx
    },
  }
  vi.stubGlobal('indexedDB', {
    open() {
      const q: Req = {}
      soon(() => {
        if (d.shut) {
          q.error = new Error('will not open')
          q.onerror?.()
        } else {
          q.result = db
          q.onsuccess?.()
        }
      })
      return q
    },
  })
  vi.stubGlobal('IDBKeyRange', { bound: (from: string, to: string) => ({ from, to }) })
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => words.get(k) ?? null,
    setItem: (k: string, v: string) => void words.set(k, String(v)),
    removeItem: (k: string) => void words.delete(k),
    key: (i: number) => [...words.keys()][i] ?? null,
    get length() {
      return words.size
    },
  })
  const w = { addEventListener() {}, removeEventListener() {} } as Record<string, unknown>
  w.top = w.self = w
  vi.stubGlobal('window', w)
  vi.stubGlobal('document', { getElementById: () => null, documentElement: { dataset: {}, classList: { contains: () => false } }, visibilityState: 'visible', addEventListener() {} })
  return d
}

/** The app as a window of its own on that device: nothing in its memory is shared with any other. */
export async function openApp() {
  vi.resetModules()
  const { useStore } = await import('../model/store')
  await useStore.getState().init()
  return useStore
}

/** Until nothing more is being asked of the device. A flat wait is too short on a busy computer. */
export async function settle(ms = 40) {
  for (let was = -1; was !== asked; ) {
    was = asked
    await new Promise((res) => setTimeout(res, ms))
  }
}
