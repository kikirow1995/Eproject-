// An address as people type it: on one line or on several, with the postcode in its own box, on the end of the address, or
// very often in both. Wherever one is shown, printed or compared it goes through here, so that nothing in it is said twice.

import type { Project } from './types'

export interface Place {
  address?: string
  postcode?: string
}

const tidy = (x: string) => x.trim().replace(/[\s,]+$/, '')
/** Only the letters and figures of it, so that a comma or a capital makes no difference. A space at each end, to look for whole words. */
export const bare = (x: string): string => ` ${x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
const squash = (x: string) => bare(x).replace(/ /g, '')

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i
const LAST = /(?:^|[\s,.])([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})[\s,.]*$/i
/** A postcode as it is written, in capitals and with its space. Anything else is left as it was typed. */
export const neatCode = (code: string): string => (POSTCODE.test(code.trim()) ? code.replace(/\s+/g, '').toUpperCase().replace(/(.{3})$/, ' $1') : code.trim())

/** What comes before this postcode on a line that ends in it, however it was spaced. Undefined where the line does not. */
function before(line: string, code: string): string | undefined {
  const want = squash(code)
  if (!want) return undefined
  let at = line.length
  let left = want.length
  while (left && at) {
    const x = squash(line[--at])
    if (x && x !== want[--left]) return undefined
  }
  // the whole of it, and not the end of a longer word
  return left || (at && squash(line[at - 1])) ? undefined : tidy(line.slice(0, at))
}

/** An address typed in one box or in two, as the address and its postcode. A postcode by itself in the one box stays where it is. */
export function splitAddress(text: string, postcode = ''): { address: string; postcode: string } {
  const lines = text.split('\n').map((x) => x.trim()).filter(Boolean)
  const last = () => lines[lines.length - 1]
  let code = neatCode(postcode)
  if (!code && lines.length) {
    const found = LAST.exec(last())?.[1]
    if (found && (lines.length > 1 || before(last(), found))) code = neatCode(found)
  }
  // it is taken off the end as often as it is there
  while (code && lines.length) {
    const rest = before(last(), code)
    if (rest === undefined) break
    lines.pop()
    if (rest) lines.push(rest)
  }
  return { address: lines.join('\n'), postcode: code }
}

/** Whether some words have this postcode in them already: an address with the county after it, or the name of a job. A town put in the box for one is not looked for: it may be the name of the road. */
export const hasCode = (words: string, code: string): boolean => squash(code).length > 3 && /\d/.test(code) && [bare(neatCode(code)), ` ${squash(code)} `].some((x) => bare(words).includes(x))

/** The lines of an address with its postcode last, and only once. `under`: the name it is printed below, which is often typed as the first line of it as well. */
export function addressLines(address = '', postcode = '', under = ''): string[] {
  const at = splitAddress(address, postcode)
  const lines = at.address.split('\n').map(tidy).filter(Boolean)
  if (lines.length > 1 && bare(lines[0]) === bare(under)) lines.shift()
  return at.postcode && !hasCode(lines.join(' '), at.postcode) ? [...lines, at.postcode] : lines
}

/** An address as one line, with its postcode. */
export const inOneLine = (address = '', postcode = ''): string => addressLines(address, postcode).join(', ')

/** An address with its postcode under it, just as they were typed, unless the postcode would be there twice. */
export function inLines(address = '', postcode = ''): string {
  const typed = [address, postcode].map((x) => x.trim()).filter(Boolean).join('\n')
  const lines = addressLines(address, postcode)
  return squash(typed) === squash(lines.join(' ')) ? typed : lines.join('\n')
}

/** Whether two addresses say the same, postcode and all, however each was typed. */
export const sameAddress = (a: Place, b: Place): boolean => bare(inOneLine(a.address, a.postcode)) === bare(inOneLine(b.address, b.postcode))

/** Whether they are the same place: one that has no postcode yet may still be. */
export function isSamePlace(a: Place, b: Place): boolean {
  const [x, y] = [a, b].map((v) => splitAddress(v.address ?? '', v.postcode))
  if (bare(x.address) !== bare(y.address)) return false
  return squash(x.postcode) === squash(y.postcode) || (!!x.address && !(x.postcode && y.postcode))
}

/** Whether a name says nothing but where it is. Most jobs are called after their address, and that is not said over again beside it. */
export function isOnlyWhere(name: string, address: string): boolean {
  const at = bare(inOneLine(address))
  return !name.trim() || inOneLine(name).split(',').every((x, i) => (i ? at.includes(bare(x)) : at.startsWith(bare(x))))
}

/**
 * For a job from before all of this. The page of a quote asked where the work is with no box for its postcode: an address
 * typed there with its own on the end was left with the client's after it. And the certificates still being written may have
 * been given a postcode twice.
 */
export function settleAddresses(p: Project): void {
  const said = squash(`${p.siteAddress ?? ''} ${p.sitePostcode ?? ''}`)
  const own = splitAddress(p.siteAddress ?? '')
  const left = squash(p.sitePostcode ?? '')
  if (own.postcode && left && left !== squash(own.postcode) && left === squash(p.client?.postcode ?? '') && !isSamePlace(own, p.client)) {
    p.siteAddress = own.address
    p.sitePostcode = own.postcode
  }
  for (const c of p.certificates) {
    // what has gone out stays as it went, and an amendment starts from that
    if (c.status === 'issued' || c.file || c.rev) continue
    for (const on of [c.data, c.pulled?.got])
      for (const id of ['siteAddress', 'clientAddress']) {
        const was = on?.[id]
        if (!on || typeof was !== 'string' || !was.trim()) continue
        // one that says what the job said says what it says now
        const now = id === 'siteAddress' && squash(was) === said ? inLines(p.siteAddress, p.sitePostcode) : inLines(was)
        if (squash(now) !== squash(was)) on[id] = now
      }
  }
}
