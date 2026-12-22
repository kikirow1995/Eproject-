// What one cable is. A circuit has a cable type and size; any cable on it can
// be something else — a bigger size on a long leg, a flex to a fan, a 3-core to
// a switch — and says so in its `spec`.

import type { Cable, CableSpec, CableTypeId, Circuit } from '../model/types'
import { CABLE_TYPE } from './bs7671'

export interface CableSize {
  type: CableTypeId
  csa: number
  cpc: number
}

/** The earth that comes with a cable of this type and size, unless something else is said. */
export const usualCpc = (type: CableTypeId, csa: number): number => CABLE_TYPE[type]?.cpc?.[csa] ?? csa

/** Type and size of a cable: its own where it has been given one, the circuit's otherwise. */
export function cableSize(c: Circuit, k: Pick<Cable, 'spec'> | undefined): CableSize {
  const s = k?.spec
  if (!s || (s.type === undefined && s.csa === undefined && s.cpc === undefined)) return { type: c.cable, csa: c.csa, cpc: c.cpc }
  const type = s.type ?? c.cable
  const csa = s.csa ?? c.csa
  return { type, csa, cpc: s.cpc ?? (type === c.cable && csa === c.csa ? c.cpc : usualCpc(type, csa)) }
}

/** Whether a cable is a different type or size from the rest of its circuit. */
export function ownSize(c: Circuit, k: Pick<Cable, 'spec'>): boolean {
  const z = cableSize(c, k)
  return z.type !== c.cable || z.csa !== c.csa || z.cpc !== c.cpc
}

/** Change what a cable is. Anything that comes out the same as its circuit is not kept as a difference. */
export function mergeSpec(c: Circuit, spec: CableSpec | undefined, patch: CableSpec): CableSpec | undefined {
  const s: CableSpec = { ...spec, ...patch }
  const type = s.type ?? c.cable
  const sizes = CABLE_TYPE[type].sizes
  let csa = s.csa ?? c.csa
  // a type that is not made in this size takes the next one up
  if (!sizes.includes(csa)) csa = sizes.find((x) => x >= csa) ?? sizes[sizes.length - 1]
  if ('type' in patch || 'csa' in patch) delete s.cpc
  const same = type === c.cable && csa === c.csa
  if (type === c.cable) delete s.type
  if (csa === c.csa) delete s.csa
  else s.csa = csa
  const cpc = s.cpc ?? (same ? c.cpc : usualCpc(type, csa))
  if (s.cpc !== undefined && s.cpc === (same ? c.cpc : usualCpc(type, csa))) delete s.cpc
  else if (s.cpc !== undefined) s.cpc = cpc
  if (!s.name) delete s.name
  if (s.cores === undefined) delete s.cores
  return Object.keys(s).length ? s : undefined
}

export const mm2 = (n: number) => `${n} mm²`

/** "1.5/1 mm²" — the live conductors and the earth. */
export const sizeText = (z: CableSize) => (z.csa === z.cpc ? mm2(z.csa) : `${z.csa}/${z.cpc} mm²`)
