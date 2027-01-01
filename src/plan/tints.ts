// On the plan a floor and a piece of the ground take the colour of what they are finished in, as quietly as any room has the colour of the
// kind of room it is. Nothing of its pattern: that is what the 3D is for, and here it would be in the way of the wiring.

import { useMemo } from 'react'
import { useOwnShelf } from '../features/useShelf'
import { libOf } from '../model/library'
import type { ID, Project } from '../model/types'

/** The colour of a finish by its id. */
export type Tints = (id: ID | undefined) => string | undefined

/**
 * The same colour, as light as those that rooms have by themselves and no stronger. A black floor would otherwise look like none at all on
 * a dark page, a white one the same on a light page, and names and cables have to be read on every one of them.
 */
export function quiet(hex: string): string | undefined {
  if (!/^#[\da-f]{6}$/i.test(hex)) return undefined
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)]
  const [d, l] = [most - least, (most + least) / 2]
  const hue = !d ? 0 : most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4
  const light = Math.max(0.62, Math.min(0.8, l))
  const strong = Math.min(0.45, d && d / (1 - Math.abs(2 * l - 1))) * (1 - light)
  const part = (n: number) => {
    const k = (n + hue * 2) % 12
    return Math.round((light - strong * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0')
  }
  return `#${part(0)}${part(8)}${part(4)}`
}

/** Whether anything that the plan is drawn in has a finish of its own. */
export const anyLaid = (p: Project): boolean => p.buildings.some((b) => b.levels.some((l) => l.rooms.some((r) => r.floor))) || !!p.ground?.some((g) => g.look) || !!p.roads?.some((r) => r.look)

/** The shelf has to have come, or there is nothing known of what is on it. */
export function tintsOf(p: Pick<Project, 'lib'>): Tints {
  const known = new Map<ID, string | undefined>()
  return (id) => {
    if (!id) return undefined
    if (!known.has(id)) {
      const spec = libOf(p, id)?.spec
      known.set(id, spec?.t === 'texture' ? quiet(spec.base) : undefined)
    }
    return known.get(id)
  }
}

/** Nothing where there is none to show, and then nothing has been fetched for it either. */
export function useTints(p: Project, on: boolean): Tints | undefined {
  const wanted = on && anyLaid(p)
  const shelf = useOwnShelf(wanted)
  const lib = p.lib
  // one function for as long as it would say the same, so that nothing is drawn again for it: `shelf` is there for when they have come
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (wanted ? tintsOf({ lib }) : undefined), [wanted, shelf, lib])
}
