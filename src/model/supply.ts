// What is known about the supply, and about a board. A new job starts with figures for the sums to run on (Ze 0.35 Ω, 1.6 kA,
// a 100 A fuse, a 100 A main switch): nobody has found those, so they are told apart from what somebody has put in, or has
// said is what is there. No certificate gives one as a finding until then.

import { defaultSupply } from './ops'
import type { Board, Supply, SupplyBox } from './types'

const START = defaultSupply()

/** What there is to find out. The three boxes of the supplier's fuse are one thing. */
const OF: Record<SupplyBox, (keyof Supply)[]> = {
  earthing: ['earthing'],
  phases: ['phases'],
  ze: ['ze'],
  pfc: ['pfc'],
  fuse: ['fuseBs', 'fuseType', 'fuseRating'],
  tailsCsa: ['tailsCsa'],
  earthCsa: ['earthCsa'],
  bondCsa: ['bondCsa'],
}
export const SUPPLY_BOXES = Object.keys(OF) as SupplyBox[]

const REST: (keyof Supply)[] = ['u0', 'frequency', 'bondOil', 'bondSteel', 'bondOther', 'electrodeType', 'electrodeRa']
const moved = (s: Supply, keys: readonly (keyof Supply)[]) => keys.some((k) => s[k] !== START[k])

/** Jobs from before each box was kept count: anything changed at all meant that somebody had been through the whole sheet. */
function gone(s: Supply): boolean {
  // no ticks, or all three, as jobs once started
  const ticks = [s.polarityConfirmed, s.bondWater, s.bondGas]
  return moved(s, [...SUPPLY_BOXES.flatMap((k) => OF[k]), ...REST]) || !(ticks.every((t) => !t) || ticks.every(Boolean))
}

/** Whether somebody has found this out, or it is only what the sums start with. */
export function saidOf(s: Supply, k: SupplyBox): boolean {
  if (moved(s, OF[k])) return true
  if (s.said) return s.said.includes(k)
  // on an old job Ze and Ipf still at the figures they start with were never taken as readings
  return k !== 'ze' && k !== 'pfc' && gone(s)
}

/** Whether anything at all has been put in for the supply. */
export const anySaid = (s: Supply): boolean =>
  s.said ? s.said.length > 0 || moved(s, [...SUPPLY_BOXES.flatMap((k) => OF[k]), ...REST]) || s.polarityConfirmed || s.bondWater || s.bondGas : gone(s)

/** A tick on the supply sheet that is somebody's. On an old job that nobody has touched, three of them were on to start with. */
export const ticked = (s: Supply, k: 'polarityConfirmed' | 'bondWater' | 'bondGas' | 'bondOil' | 'bondSteel' | 'earthChecked' | 'bondChecked'): boolean => !!s[k] && anySaid(s)

/** Whether anything has been read, or looked at, where it comes in. */
export const isRead = (s: Supply): boolean => saidOf(s, 'ze') || saidOf(s, 'pfc') || s.electrodeRa !== undefined || (['polarityConfirmed', 'earthChecked', 'bondChecked'] as const).some((k) => ticked(s, k))

/** What is still only a starting figure. */
export const unsaid = (s: Supply): SupplyBox[] => SUPPLY_BOXES.filter((k) => !saidOf(s, k))

/** Somebody has put these in, or says that they are what is there. */
export function say(s: Supply, ...boxes: SupplyBox[]): void {
  if (boxes.every((k) => s.said?.includes(k))) return
  s.said = SUPPLY_BOXES.filter((k) => boxes.includes(k) || saidOf(s, k))
}

/** Not known after all: back to what the sums start with. */
export function unsay(s: Supply, k: SupplyBox): void {
  s.said = SUPPLY_BOXES.filter((x) => x !== k && saidOf(s, x))
  for (const x of OF[k]) (s as unknown as Record<string, unknown>)[x] = START[x]
}

/** What the sums start with, to show in grey where nothing has been put in. */
export const startOf = <K extends keyof Supply>(k: K): Supply[K] => START[k]

/** Whether the main switch and the surge protection of a board are what is there, or only what a new board starts with. Boards from before this was kept are taken as they stand. */
export const boardSaid = (b: Board): boolean => b.said !== false
