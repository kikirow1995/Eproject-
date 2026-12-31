// What a certificate makes of the testers on the company's own list of equipment: which of them are for what is being tested, and
// which were out of calibration on the day.

import { listed, type Listed } from '../model/testerlist'
import { testedOn } from './front'

/** A serial number however it is spaced, and in whatever else is written with it. */
const bare = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '')
export const namesIt = (words: string, t: Listed): boolean => bare(t.ident).length > 2 && bare(words).includes(bare(t.ident))

/** The ones that go by their name for the other sort of testing: a loop tester for appliances, or one for appliances on an installation. One that does not say is offered for both. */
export const notFor = (pat: boolean): Listed[] =>
  listed().filter(({ name }) => {
    const appliances = /\bpat\b|\bappliance/i.test(name)
    return pat ? !appliances && /multi-?\s?function|\bmft\b|\bloop\b|\brcd\b|\belectrode\b|\bcontinuity\b|\binsulation\b/i.test(name) : appliances
  })

const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
/** The day of the test: the last one there is among the results, or else that of the inspection or the visit. One that is written up later was not tested today. */
export const dayTested = (data: Record<string, unknown>, today: string): string => testedOn(data)?.[1] ?? [data.inspDateTo, data.inspDateFrom, data.visitDate].find(isDay) ?? today

/** The ones a certificate names whose calibration was due before the day of the test, each with the first box that names it. */
export function ranOut(data: Record<string, unknown>, day: string): { t: Listed; box: string }[] {
  const boxes = Object.keys(data).filter((k) => /^inst[A-Z]/.test(k) && typeof data[k] === 'string')
  return listed().flatMap((t) => {
    const box = t.until && t.until < day ? boxes.find((k) => namesIt(data[k] as string, t)) : undefined
    return box ? [{ t, box }] : []
  })
}
