// Opening and shutting a door. Whoever may change the job changes it there, and can take that back. For anybody else, and for whoever is
// working the switches or only looking, it is on the screen only: how a door stands there is no more a part of the drawing than how a switch does.
// And what the tools for doors and windows have in hand.

import { asStyle, howOpen, isGarageDoor, sizesOf } from './openstyles'
import { findOpening } from './ops'
import { readOnly, useStore, type UI } from './store'
import type { Building, ID, Level, Opening, OpeningStyle, Project } from './types'

/** What the next tap on a wall puts in there, with the tool in hand: a door or a window, of which style if one has been chosen, and which of its sizes. */
export function inHand(ui: Pick<UI, 'tool' | 'doorStyle' | 'garageStyle' | 'windowStyle' | 'openingSize' | 'openingLike'>): { kind: 'door' | 'window'; style?: OpeningStyle; made?: OpeningMade; alone?: true } | undefined {
  if (ui.tool !== 'door' && ui.tool !== 'garage' && ui.tool !== 'window') return undefined
  const kind = ui.tool === 'window' ? 'window' : 'door'
  const style = ui.tool === 'window' ? ui.windowStyle : ui.tool === 'garage' ? (ui.garageStyle ?? 'upover') : ui.doorStyle
  if (ui.openingLike) return { kind, style, made: ui.openingLike, alone: true }
  const size = style && ui.openingSize?.style === style ? sizesOf(style)[ui.openingSize.at] : undefined
  // one from the floor to the ceiling is as wide as the last, or as those usually are
  return { kind, style, ...(size && { made: { ...(!size.full && { width: size.w }), height: size.h, sill: size.sill, ...(size.panels && { panels: size.panels }) } }) }
}

/**
 * What the list of sizes has to say of the next one of a style. `first`: what it is if none is chosen, which is as the last one of those on the
 * job was made, or the usual size where there is none yet. `usual`: which of its sizes that is, to be chosen for one that is not to be like the last.
 */
export function sizesSaid(p: Pick<Project, 'buildings'>, kind: 'door' | 'window', style: OpeningStyle): { first: string; usual: number } {
  const last = p.buildings.some((b) => b.levels.some((l) => l.openings.some((o) => o.kind === kind && o.style === style)))
  const of = asStyle(style)
  return last ? { first: 'The same as the last', usual: sizesOf(style).findIndex((s) => s.w === of.width && s.h === of.height && s.sill === of.sill) } : { first: 'Usual size', usual: -1 }
}

/** What there is to say of how a door or a window is made, besides what style it is. How it was left standing is no part of that, nor is which way it is hung in the wall that it is in. */
const MADE = ['width', 'height', 'sill', 'panels', 'bars', 'out', 'colour', 'frosted', 'lib', 'arch'] as const
export type OpeningMade = Partial<Pick<Opening, (typeof MADE)[number]>>
/** What makes the next one just like this one: of its style and its size, painted and glazed the same, and the same thing out of the library. */
export const takesLike = (o: Opening): Partial<UI> => ({
  openingSize: undefined,
  openingLike: Object.fromEntries(MADE.flatMap((k) => (o[k] === undefined ? [] : [[k, o[k]]]))),
  [o.kind === 'window' ? 'windowStyle' : isGarageDoor(o) ? 'garageStyle' : 'doorStyle']: o.style,
})

type Doors = Record<ID, number>
/** The doors that have been opened or shut on the screen, while that is what counts. */
const onScreen = (s: Parameters<typeof readOnly>[0] & { ui: { operate?: boolean; calm?: unknown; doors?: Doors } }): boolean => !!s.ui.operate || !!s.ui.calm || readOnly(s)
export const useDoors = (): Doors | undefined => useStore((s) => (onScreen(s) ? s.ui.doors : undefined))

const levels = new WeakMap<Level, { as: string; to: Level }>()
/** A storey with its doors as they stand on the screen. With none of them on it, it is the very same one. */
export function levelAsItStands(l: Level, doors: Doors | undefined): Level {
  const moved = doors ? l.openings.filter((o) => o.kind === 'door' && typeof doors[o.id] === 'number' && doors[o.id] !== o.open) : []
  if (!doors || !moved.length) return l
  const as = moved.map((o) => `${o.id}:${doors[o.id]}`).join()
  const had = levels.get(l)
  if (had?.as === as) return had.to
  const to = { ...l, openings: l.openings.map((o) => (moved.includes(o) ? { ...o, open: doors[o.id] } : o)) }
  levels.set(l, { as, to })
  return to
}
const buildings = new WeakMap<Building, Building>()
/** The whole job so. What is as it was is the very same: nothing that goes by it is worked out again for a door that is somewhere else. */
export function asItStands(p: Project, doors: Doors | undefined): Project {
  if (!doors) return p
  const all = p.buildings.map((b) => {
    const ls = b.levels.map((l) => levelAsItStands(l, doors))
    if (ls.every((l, i) => l === b.levels[i])) return b
    const had = buildings.get(b)
    if (had && had.levels.every((l, i) => l === ls[i])) return had
    const to = { ...b, levels: ls }
    buildings.set(b, to)
    return to
  })
  return all.every((b, i) => b === p.buildings[i]) ? p : { ...p, buildings: all }
}

/** Open a door that is shut, and shut one that is at all open; or put it as far open as it is told. Says whether it was a door. */
export function workDoor(id: ID, to?: number): boolean {
  const st = useStore.getState()
  const o = st.project && findOpening(st.project, id)?.o
  if (o?.kind !== 'door') return false
  const screen = onScreen(st)
  const now = howOpen({ open: (screen ? st.ui.doors?.[id] : undefined) ?? o.open })
  const next = to ?? (now > 0 ? 0 : 1)
  if (screen) st.setUi({ doors: { ...st.ui.doors, [id]: next } })
  else
    st.mutate((d) => {
      const x = findOpening(d, id)?.o
      if (x) x.open = next
    }, `open${id}`)
  return true
}

let tapped: { id: ID; when: number } | undefined
/** The same for one that has been tapped where it stands: the second tap of a double tap is not meant to undo the first. */
export function tapDoor(id: ID): boolean {
  const now = performance.now()
  if (tapped?.id === id && now - tapped.when < 400) return true
  if (!workDoor(id)) return false
  tapped = { id, when: now }
  return true
}
