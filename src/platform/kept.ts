// Small choices about how something is shown: which order a list is in, rows or cards. They are kept on
// this device from one visit to the next, and go nowhere else: a phone and a laptop may want different ones.

import { useState } from 'react'

const KEEP = 'eproject-looks'
const all = (): Record<string, unknown> => {
  try {
    return (JSON.parse(localStorage.getItem(KEEP) ?? '{}') as Record<string, unknown>) ?? {}
  } catch {
    return {}
  }
}

/** One of a few ways of showing something. `of`: the ones there are; anything else that was kept is left alone. */
export function useKept<T extends string>(key: string, first: T, of: readonly T[]): [T, (v: T) => void] {
  const [v, set] = useState<T>(() => {
    const had = all()[key] as T
    return of.includes(had) ? had : first
  })
  return [
    v,
    (x) => {
      set(x)
      try {
        localStorage.setItem(KEEP, JSON.stringify({ ...all(), [key]: x }))
      } catch {
        // not kept for next time, but it still changes
      }
    },
  ]
}
