// Remembering what has been worked out from a storey or a building.
//
// A saved state of a job never changes, so anything worked out from it can be
// kept for good. A job still being put together does change — but not while a
// sum is being done on it, so for the length of that sum it can be kept too.

type Store = WeakMap<object, unknown>

let during: Map<Store, Store> | null = null

/** Where to remember something about `of`: undefined when it may change before it is asked for again. */
export function keptFor<K extends object, V>(store: WeakMap<K, V>, of: K): WeakMap<K, V> | undefined {
  if (Object.isFrozen(of)) return store
  if (!during) return undefined
  let s = during.get(store as unknown as Store)
  if (!s) during.set(store as unknown as Store, (s = new WeakMap()))
  return s as unknown as WeakMap<K, V>
}

/** Look it up, or work it out and remember it where that is safe. */
export function kept<K extends object, V>(store: WeakMap<K, V>, of: K, make: () => V): V {
  const s = keptFor(store, of)
  if (!s) return make()
  if (s.has(of)) return s.get(of)!
  const out = make()
  s.set(of, out)
  return out
}

/** Do a sum that changes nothing on the job: what it works out on the way is remembered until it is done. */
export function whileStill<T>(sum: () => T): T {
  if (during) return sum()
  during = new Map()
  try {
    return sum()
  } finally {
    during = null
  }
}
