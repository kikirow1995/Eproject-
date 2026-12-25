// The testers there are, and which of them whoever has this device carries. A firm has one list and several vans: a new
// certificate starts with the tester that was used last on this device, and the others are a tap away.

import type { Settings } from '../model/types'
import { keepSmall, readSmall } from '../platform/small'
import { remember, saved, TESTERS_KEY } from './phrases'

const HERE = 'eproject-tester'
type Held = Pick<Settings, 'instruments' | 'phrases'>

/** Every tester written down so far: the ones in Settings, and those kept from a certificate. */
export function testersKnown(s: Held): string[] {
  const all = [...Object.values(s.instruments), ...saved(s, TESTERS_KEY)].map((x) => x.trim()).filter(Boolean)
  return all.filter((x, i) => all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i)
}

/** The one a new certificate starts with. */
export function testerHere(s: Held): string {
  const last = readSmall(HERE)
  return last && testersKnown(s).includes(last) ? last : s.instruments.mft
}
export const carries = (tester: string): void => keepSmall(HERE, tester.trim() || undefined)

/** What goes in the boxes for the testers. Where one does everything, that is whichever is carried here. */
export function testersFor(s: Held): Record<string, string> {
  const i = s.instruments
  const here = testerHere(s)
  const each = (v: string) => (v && v === i.mft ? here : v)
  return { instMft: here, instContinuity: each(i.continuity), instInsulation: each(i.insulation), instLoop: each(i.loop), instRcd: each(i.rcd), instElectrode: each(i.electrode) }
}

/** Keep one that was typed on a certificate: as the one there is or, beside another, as one more to pick from. */
export function keepTester(s: Settings, tester: string): void {
  const v = tester.trim()
  if (!s.instruments.mft.trim()) s.instruments.mft = v
  else remember(s, TESTERS_KEY, v, 1)
}
