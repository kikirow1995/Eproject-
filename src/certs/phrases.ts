// Wording worth keeping: what was typed in the long boxes of a certificate is
// remembered in Settings and offered again, and a short library of common
// coded observations can be searched and dropped in. Nothing here loads the
// forms, so Settings can show and tidy the saved wording.

import { useStore } from '../model/store'
import type { Settings } from '../model/types'

/** How many pieces of wording are kept for one box, and how long one may be. */
export const KEEP = 12
const MAX_LEN = 600
const MIN_LEN = 12

/** Wording typed in a form's box is kept under the form and the box, so that one form's wording is not offered in another's. */
export const phraseKey = (formId: string, fieldId: string): string => `${formId}:${fieldId}`
/** Observation wording is shared by every form that has observations. */
export const OBS_KEY = 'obs'
/** Testers kept from a certificate, beside the ones in Settings. */
export const TESTERS_KEY = 'tester'
/** The last values used in a column of a schedule. */
export const colKey = (colId: string): string => `col:${colId}`

/** One empty list, not a new one each time: screens watch this for changes. */
const NONE: string[] = []
export const saved = (s: Pick<Settings, 'phrases'>, key: string): string[] => s.phrases?.[key] ?? NONE

/** Put a piece of wording at the front of its list, once, dropping the oldest beyond the cap. Returns false when there was nothing worth keeping. */
export function remember(s: Settings, key: string, text: string, minLen = MIN_LEN): boolean {
  // what is typed on an example is as made up as the rest of it, and is not to be offered on a real one
  if (useStore.getState().project?.example) return false
  const t = text.trim().replace(/\s+\n/g, '\n')
  if (t.length < minLen || t.length > MAX_LEN) return false
  const cur = s.phrases?.[key] ?? []
  if (cur[0] === t) return false
  s.phrases = { ...(s.phrases ?? {}), [key]: [t, ...cur.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, KEEP) }
  return true
}

export function forget(s: Settings, key: string, text?: string): void {
  if (!s.phrases?.[key]) return
  const next = { ...s.phrases }
  const left = text === undefined ? [] : next[key].filter((x) => x !== text)
  if (left.length) next[key] = left
  else delete next[key]
  s.phrases = next
}

/** Saved wording to offer under a box: all of it while the box is empty, then whatever contains what has been typed. */
export function suggest(list: readonly string[], typed: string, max = 4): string[] {
  const t = typed.trim().toLowerCase()
  if (!t) return list.slice(0, max)
  return list.filter((x) => x.toLowerCase().includes(t) && x.toLowerCase() !== t).slice(0, max)
}

/** A name for a saved-wording list, for Settings. Box ids are written like "agreedLimitations". */
export function keyLabel(key: string, formName: (id: string) => string): string {
  if (key === OBS_KEY) return 'Observations'
  if (key === TESTERS_KEY) return 'Test instruments'
  if (key.startsWith(`${TESTERS_KEY}:`)) return `Test instrument ${key.slice(TESTERS_KEY.length + 1)}`
  if (key.startsWith('col:')) return `Schedule column: ${words(key.slice(4))}`
  const [form, field] = key.split(':')
  return field ? `${formName(form)} — ${words(field)}` : words(key)
}
const words = (id: string) => id.replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase()

// ───────── Common coded observations ─────────

export interface LibraryObs {
  /** The code such a finding is usually given. The inspector decides: it depends on what was found. */
  code: 'C1' | 'C2' | 'C3' | 'FI'
  text: string
  /** BS 7671 regulation the finding goes against. */
  reg: string
  /** The item of a condition report's inspection schedule it stands against, where there is only the one it could be. */
  item?: string
}

export const OBS_LIBRARY: LibraryObs[] = [
  { code: 'C1', text: 'Exposed live parts accessible to touch', reg: '416.2' },
  { code: 'C1', text: 'Accessory damaged so that live parts can be touched', reg: '416.2.1', item: '5.25' },
  { code: 'C1', text: 'Opening in an enclosure, such as a blank that is missing, through which live parts can be touched', reg: '416.2.1', item: '4.3' },
  { code: 'C1', text: 'Incorrect polarity: line and neutral conductors transposed', reg: '643.6' },
  { code: 'C2', text: 'No effective means of earthing for the installation', reg: '411.3.1.1', item: '3.1' },
  { code: 'C2', text: 'Circuit protective conductor missing or not continuous', reg: '411.3.1.1', item: '5.8' },
  { code: 'C2', text: 'No main protective bonding to the water installation pipes', reg: '411.3.1.2', item: '3.6' },
  { code: 'C2', text: 'No main protective bonding to the gas installation pipes', reg: '411.3.1.2', item: '3.6' },
  { code: 'C2', text: 'Earth fault loop impedance exceeds the maximum for the protective device, so disconnection in the required time is not assured', reg: '411.4.4', item: '5.7' },
  { code: 'C2', text: 'No RCD protection for socket-outlets likely to supply portable equipment used outdoors', reg: '411.3.3', item: '5.13' },
  { code: 'C2', text: 'Protective device rating exceeds the current-carrying capacity of the circuit conductors', reg: '433.1.1', item: '5.6' },
  { code: 'C2', text: 'Ring final circuit conductors not continuous', reg: '433.1.204' },
  { code: 'C2', text: 'Insulation resistance below the minimum of 1 MΩ', reg: '643.3.2' },
  { code: 'C2', text: 'Evidence of overheating at a termination', reg: '526.1' },
  { code: 'C2', text: 'Enclosure does not give the required degree of protection: there is an opening in it, though no live part can be reached', reg: '416.2.1', item: '4.3' },
  { code: 'C2', text: 'Single-pole switching or protective device in the neutral conductor only', reg: '132.14.1' },
  { code: 'C2', text: 'Neutral shared between circuits (borrowed neutral)', reg: '314.4' },
  { code: 'C2', text: 'Wiring penetration through fire-resisting construction not sealed', reg: '527.2', item: '5.17' },
  { code: 'C2', text: 'No supplementary protective bonding in a room containing a bath or shower, where it is required', reg: '701.415.2', item: '6.4' },
  { code: 'C3', text: 'No RCD protection for socket-outlets rated up to 32 A', reg: '411.3.3', item: '5.12' },
  { code: 'C3', text: 'No RCD protection for cables concealed in walls at a depth of less than 50 mm', reg: '522.6.202', item: '5.14' },
  { code: 'C3', text: 'No RCD protection for the circuits of a room containing a bath or shower', reg: '701.411.3.3', item: '6.1' },
  { code: 'C3', text: 'No RCD protection for lighting circuits in domestic premises', reg: '411.3.4', item: '5.16' },
  { code: 'C3', text: 'Consumer unit enclosure is not of non-combustible material; no sign of thermal damage', reg: '421.1.201', item: '4.4' },
  { code: 'C3', text: 'No surge protective device fitted', reg: '443.4' },
  { code: 'C3', text: 'Cables not supported against premature collapse in the event of fire', reg: '521.10.202', item: '5.2' },
  { code: 'C3', text: 'Main protective bonding conductor smaller than now required', reg: '544.1.1', item: '3.6' },
  { code: 'C3', text: 'No earthing and bonding warning label at the connection', reg: '514.13.1', item: '3.3' },
  { code: 'C3', text: 'No circuit chart or schedule at the distribution board', reg: '514.9.1', item: '4.9' },
  { code: 'C3', text: 'No notice advising regular testing of the RCD', reg: '514.12.2', item: '4.10' },
  { code: 'C3', text: 'RCD type not suited to the equipment connected (Type AC where d.c. components may be present)', reg: '531.3.3' },
  { code: 'FI', text: 'Circuit could not be traced or identified; what it supplies is not known', reg: '514.9.1', item: '4.9' },
  { code: 'FI', text: 'Low insulation resistance with equipment connected; the cause is to be established', reg: '643.3.2' },
  { code: 'FI', text: 'Earth fault loop impedance could not be measured at all points of the circuit', reg: '643.7.3' },
]

/** What a library entry puts in the observation box. */
export const libraryText = (o: LibraryObs): string => `${o.text} (Regulation ${o.reg}).`

export function searchLibrary(q: string, code?: string): LibraryObs[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return OBS_LIBRARY.filter((o) => (!code || o.code === code) && words.every((w) => `${o.text} ${o.reg} ${o.code}`.toLowerCase().includes(w)))
}
