// The testers there are, and which of them whoever has this device carries. A firm has one list and several vans: a new
// certificate starts with the tester that was used last on this device, and the others are a tap away.

import { useStore } from '../model/store'
import type { Settings } from '../model/types'
import { keepSmall, readSmall } from '../platform/small'
import { listed } from '../model/testerlist'
import { namesIt, notFor } from './listed'
import { remember, saved, TESTERS_KEY } from './phrases'

const HERE = 'eproject-tester'
/** Appliances are tested with a tester of their own, so which of those was used last is kept apart. */
const kept = (pat: boolean) => (pat ? `${HERE}-pat` : HERE)
type Held = Pick<Settings, 'instruments' | 'phrases'>

/** Every tester written down so far: the ones in Settings, those kept from a certificate, and those on the company's list of equipment. */
export function testersKnown(s: Held): string[] {
  const own = [...Object.values(s.instruments), ...saved(s, TESTERS_KEY)].map((x) => x.trim()).filter(Boolean)
  const all = [...own, ...listed().filter((t) => !own.some((x) => namesIt(x, t))).map((t) => t.ident)]
  return all.filter((x, i) => all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i)
}

/** The one a new certificate starts with. `pat`: one for appliances, which starts with none until one has been used. */
export function testerHere(s: Held, pat = false): string {
  const last = readSmall(kept(pat))
  return last && testersKnown(s).includes(last) ? last : pat ? '' : s.instruments.mft
}
/** The next certificate on this device starts with it. What an example was tested with says nothing of the real ones. */
export const carries = (tester: string, pat = false): void => {
  if (!useStore.getState().project?.example) keepSmall(kept(pat), tester.trim() || undefined)
}

const ofKey = (tester: string) => `${TESTERS_KEY}:${tester.trim()}`
const isDay = (x: string) => /^\d{4}-\d{2}-\d{2}$/.test(x)
/** What a certificate asks of a tester besides its number: its make, and the day it was last checked. Written down once, it goes with the number from then on. */
export function aboutTester(s: Pick<Settings, 'phrases'>, tester: string): { instMake?: string; instCal?: string } {
  const list = tester.trim() ? saved(s, ofKey(tester)) : []
  return { instMake: list.find((x) => !isDay(x)), instCal: list.find(isDay) }
}
/** The ones there are to pick from beside `v`. Appliances have a tester of their own: those that Settings has for the wiring are not offered for them, nor those on the list whose name says that they are for something else. */
export function testersToPick(s: Held, v = '', pat = false): string[] {
  const wiring = Object.values(s.instruments).map((x) => x.trim().toLowerCase())
  const others = notFor(pat).map((t) => t.ident)
  return testersKnown(s).filter((x) => x !== v.trim() && !(pat && wiring.includes(x.toLowerCase())) && !others.includes(x))
}
/** Another one is picked. Its make and the day it was checked were said of the one before it, so they go with that one, and what is known of this one is there instead. */
export function pickTester(s: Pick<Settings, 'phrases'>, d: Record<string, unknown>, tester: string, pat = false): void {
  const [was, now] = [aboutTester(s, String(d.instMft ?? '')), aboutTester(s, tester)]
  if (pat) for (const k of ['instMake', 'instCal'] as const) if (!d[k] || d[k] === was[k]) d[k] = now[k] ?? ''
  d.instMft = tester
}
/** The box is one of those. */
export const isAboutTester = (box: string): boolean => box === 'instMake' || box === 'instCal'
export const keepAboutTester = (s: Settings, tester: string, v: string): void => void (tester.trim() && remember(s, ofKey(tester), v, 2))

/**
 * The tester for a certificate of appliances: the one that the records of the round name, whoever makes it out, or else the one that is
 * carried here. One for the wiring, in Settings or carried here, is not taken from a record unless it is carried for appliances as well: it
 * was put there by itself, and nobody said so.
 */
function patTester(s: Held, used: readonly string[]): Record<string, string | undefined> {
  const [here, wiring] = [testerHere(s, true), [...Object.values(s.instruments), testerHere(s)].map((x) => x.trim().toLowerCase())]
  const all = new Map<string, ReturnType<typeof aboutTester>>()
  for (const x of used) {
    // what a certificate put on a record has the make before the number
    const is = testersKnown(s).find((k) => x === k || x.endsWith(` ${k}`)) ?? x
    const { instMake, instCal } = aboutTester(s, is)
    if (is === here || !wiring.includes(is.toLowerCase())) all.set(is, { instMake: instMake ?? x.slice(0, -is.length).trim(), instCal })
  }
  if (!all.size) return { ...aboutTester(s, here), instMft: here }
  const each = [...all.values()]
  // of several, the make of one would read as that of them all
  return { instMft: [...all.keys()].join(', '), instMake: each.every((a) => a.instMake) ? [...new Set(each.map((a) => a.instMake))].join(', ') : undefined, instCal: all.size === 1 ? each[0].instCal : undefined }
}

/** What goes in the boxes for the testers. Where one does everything, that is whichever is carried here. `used`: what the records of a round of appliances say that they were tested with. */
export function testersFor(s: Held, pat = false, used: readonly string[] = []): Record<string, string | undefined> {
  if (pat) return patTester(s, used)
  const i = s.instruments
  const here = testerHere(s)
  const each = (v: string) => (v && v === i.mft ? here : v)
  return { ...aboutTester(s, here), instMft: here, instContinuity: each(i.continuity), instInsulation: each(i.insulation), instLoop: each(i.loop), instRcd: each(i.rcd), instElectrode: each(i.electrode) }
}

/**
 * A certificate for appliances has gone out: the next one on this device starts with the tester that it names, its make and the day it was
 * checked. Settings has no box for one, so there is nowhere else it would come from. `got`: what the job gave the certificate. A tester that
 * is on it because the records of the round name it may be in another van, so this device goes on with the one that it has.
 */
export function patTesterUsed(s: Settings, d: Readonly<Record<string, unknown>>, got: Readonly<Record<string, unknown>> = {}): void {
  const [tester, ...about] = ['instMft', 'instMake', 'instCal'].map((k) => String(d[k] ?? '').trim())
  const [given, known, each] = [tester === String(got.instMft ?? '').trim(), testersKnown(s), tester.split(', ')]
  // two that were used on one round are not one more
  if (!tester || (each.length > 1 && !known.includes(tester) && (given || each.some((x) => known.includes(x))))) return
  if (!given) {
    carries(tester, true)
    keepTester(s, tester, true)
  }
  // the first of each is the one that is offered, and the last to be kept comes first
  for (const x of about) if (x) keepAboutTester(s, tester, x)
}

/** Keep one that was typed on a certificate: as the one there is or, beside another, as one more to pick from. */
export function keepTester(s: Settings, tester: string, pat = false): void {
  const v = tester.trim()
  if (!pat && !s.instruments.mft.trim()) s.instruments.mft = v
  else remember(s, TESTERS_KEY, v, 1)
}
