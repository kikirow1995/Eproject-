// The testers the company has, for a certificate to name: what each is, its serial number, and until when its calibration
// holds.

import type { Day, ID, Kit } from './types'

export interface Tester {
  name: string
  /** Its serial number. A certificate has to say which it was, so one without is left out. */
  ident: string
  /** The day its calibration is due, where that has been put in. */
  until?: Day
}

/** One in use that a certificate cannot name yet: two of a kind are told apart by nothing else. */
export const noNumber = (k: Pick<Kit, 'kind' | 'retired' | 'ident'>): boolean => k.kind === 'tester' && !k.retired && !k.ident.trim()

/** The ones in use. What whoever is asking carries comes first. */
export const testersOf = (kit: Kit[], me?: ID): Tester[] =>
  kit
    .filter((k) => k.kind === 'tester' && !k.retired && !noNumber(k))
    .sort((a, b) => Number(b.staff_id === me) - Number(a.staff_id === me) || a.name.localeCompare(b.name) || a.ident.localeCompare(b.ident))
    .map((k) => ({ name: k.name.trim(), ident: k.ident.trim(), until: k.dates.filter((d) => d.on && /calib/i.test(d.name)).map((d) => d.on).sort()[0] }))
