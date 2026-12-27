// Telling a PDF that this app made, before the page of circuits was laid out anew, from every other PDF, and which
// certificate it is of. One that was saved then, and put somewhere by hand since, is only a file to whatever it is in:
// all there is to go by is what is printed on it. That is enough. Along the foot of every page are its number, where it
// is for and the day it was issued, and under the circuits was a line of what each heading stood for, which nobody
// else's forms have and which the page as it is now does without.

import type { Bit } from '../platform/pdf'
import type { Certificate, Project } from '../model/types'
import { dateText, str } from './schema'
import { formShort } from './names'
import { certNo } from './numbering'

/** The forms that have a page of circuits. */
export const LAID_ANEW = new Set(['eic', 'eicr'])

/** What is said along the foot of it. */
export interface OldCopy {
  /** "EICR · EICR-0001 · 4 Mill Lane", cut short with dots where there was no room for all of it. */
  foot: string
  issued: string
}

const HEADINGS = /No\. = Circuit number · Description = /
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Undefined: it is somebody else's, or drawn since, or was never issued. */
export function oldCopyIn(pages: readonly (readonly Bit[])[]): OldCopy | undefined {
  const page = pages.find((bits) => HEADINGS.test(bits.map((b) => b.s).join('')))
  if (!page) return undefined
  const low = Math.max(...page.map((b) => b.y))
  // what is along the foot is all on one line: the two ends of it and the middle
  const foot = page.filter((b) => low - b.y < 3).sort((a, b) => a.x - b.x)
  const mid = foot.findIndex((b) => /^Issued \d/.test(b.s.trim()))
  if (mid < 1) return undefined
  return { foot: foot.slice(0, mid).map((b) => b.s).join('').trim(), issued: foot[mid].s.trim() }
}

/** Whether it is of this one: the same form, number, address and day. */
export function isCopyOf(x: OldCopy, c: Certificate, p: Pick<Project, 'siteAddress'>): boolean {
  if (c.file || c.status !== 'issued' || !c.issued) return false
  // the day it was issued, and not one that starts the same way
  if (!new RegExp(`^Issued ${dateText(c.issued)}(?!\\d)`).test(x.issued)) return false
  const head = plain(formShort(c.formId) + certNo(c))
  const said = plain(x.foot)
  const whole = head + plain((str(c.data.siteAddress) || p.siteAddress).split('\n')[0])
  return said === whole || (/(…|\.\.\.)$/.test(x.foot) && said.length > head.length && whole.startsWith(said))
}
