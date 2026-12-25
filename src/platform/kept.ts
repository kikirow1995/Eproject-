// Small choices about how something is shown: which order a list is in, rows or cards. They are kept on
// this device from one visit to the next, and go nowhere else: a phone and a laptop may want different ones.

import { useState } from 'react'
import { keepSmall, readSome } from './small'

const KEEP = 'eproject-looks'
const all = () => readSome<unknown>(KEEP)

/** Something small to remember on this device, by name: when a page was last looked at. */
export const kept = <T>(key: string): T | undefined => all()[key] as T | undefined
export const keep = (key: string, v: unknown): void => keepSmall(KEEP, JSON.stringify({ ...all(), [key]: v }))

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
      keep(key, x)
    },
  ]
}
