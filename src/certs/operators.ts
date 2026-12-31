// Whose network a supply is on. The supply number says so itself.

/** Whose it is by the first two figures of the supply number: each area has its own, and what is beyond those belongs to an independent one. */
const AREAS: [area: string, is: RegExp][] = [['10 12 19', /^UK Power/], ['11 14 21 22', /^National Grid/], ['13 18', /^SP Energy/], ['15 23', /^Northern Powergrid/], ['16', /North West$/], ['17 20', /^Scottish and Southern/]]
/** The two figures of a whole supply number that say it. The long number on a bill has it at the end. */
export const areaOf = (mpan: string): string => {
  const n = mpan.replace(/\D/g, '')
  return n.length === 13 || n.length === 21 ? n.slice(-13, -11) : ''
}
/** The operator that a whole supply number is under, out of `names`. */
export function operatorOf(mpan: string, names: readonly string[]): string {
  const two = areaOf(mpan)
  const is = Number(two) > 23 ? /^Independent/ : AREAS.find(([area]) => two && area.split(' ').includes(two))?.[1]
  return (is && names.find((x) => is.test(x))) ?? ''
}
