// What a room or a floor is most likely called.

import type { PicKind } from './state'

const ROOMS = ['Front of the house', 'Back of the house', 'Hall', 'Living room', 'Kitchen', 'Dining room', 'Utility', 'WC', 'Stairs', 'Landing', 'Bedroom 1', 'Bedroom 2', 'Bedroom 3', 'Bathroom', 'Ensuite', 'Loft', 'Garage', 'Garden', 'Fuse board']
export const FLOORS = ['Ground floor', 'First floor', 'Second floor', 'Loft', 'Basement', 'Garage', 'Whole site']

/** What it might well be, the likeliest first: what others here have been called, the rooms that are drawn already, then the usual ones. */
export function namesFor(kind: PicKind, used: readonly string[], drawn: readonly string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const n of [...used, ...(kind === 'photo' ? [...drawn, ...ROOMS] : FLOORS)]) {
    const k = n.trim().toLowerCase()
    if (!k || seen.has(k)) continue
    seen.add(k)
    out.push(n.trim())
  }
  return out.slice(0, 24)
}
