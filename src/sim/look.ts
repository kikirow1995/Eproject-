// What a part looks like at one moment, and where its name goes. Kept apart from the drawings
// themselves so that the file of symbols holds nothing but symbols.

import { PART_SPEC } from './parts'
import type { Part, SimResult } from './types'

export interface Look {
  /** Made, pulled in, lit or giving an output. */
  on: boolean
  /** How brightly a lamp burns, or how hard a load is driven, 0 to 1. */
  level: number
  tripped: boolean
  /** Counting down: a run-on timer, a detector holding, a valve on its way open. */
  timing: boolean
}

export function lookOf(p: Part, r: SimResult | undefined): Look {
  return {
    on: !!r?.on[p.id],
    level: r?.level[p.id] ?? 0,
    tripped: !!r?.state.tripped[p.id],
    timing: r?.state.until[p.id] !== undefined && r.state.until[p.id] > 0,
  }
}

/** Where a part's name is written, clear of its body whichever way it is turned. */
export function labelPlace(p: Part): { x: number; y: number; anchor: 'start' | 'middle' } {
  const s = PART_SPEC[p.kind]
  const upright = (p.rot ?? 0) % 2 === 1
  if (upright) return { x: p.x + s.h / 2 + 0.28, y: p.y, anchor: 'start' }
  return { x: p.x, y: p.y + s.h / 2 + 0.5, anchor: 'middle' }
}
