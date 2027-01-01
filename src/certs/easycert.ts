// Certificates made in Tysoft EasyCert: how the PDF of one is known, and what comes of reading it. What reads them is in
// theirsRead.ts. That has every one of their forms in it, and all of ours, so it is only fetched once there is one to read.

import type { CertFrom, Settings } from '../model/types'
import type { Page } from './sheet'

/** What one of them says, in this app's boxes. */
export interface Copied {
  formId: string
  number: string
  issued?: string
  data: Record<string, unknown>
  /** Who issued it, as they were on the day. */
  company: Pick<Settings['company'], 'name' | 'address' | 'postcode' | 'phone' | 'registration'>
  /**
   * `without`: the parts and the signatures of ours that theirs has not got. `says`: what stood over a signature there ("sig:customer"),
   * or in place of the words that a part has here, where that is anything else than ours: '' where there was nothing. Where none are
   * listed and it does not say that there are none, "obs:none" is what stands there instead of ours.
   */
  from: Omit<CertFrom, 'pdf' | 'at'> & { without?: string[]; says?: Record<string, string> }
  photos: { data: string; caption: string }[]
  /** Whose name it went out under: who signed for the whole of it. */
  by: { name: string; position: string }
  /** What was put right while it was read, in words. */
  right: string[]
  /** What whoever brings it in should look at besides. */
  see: string[]
}

export const EASYCERT = 'Tysoft EasyCert'
/** The forms here that one of theirs can become, for whatever has to know that without loading what reads them. (A test checks it against that.) */
export const MADE_THERE = ['eic', 'eicr', 'meiwc', 'meiwc-many', 'visual', 'danger', 'isolation', 'fire-design', 'fire-install', 'fire-commission', 'fire-accept', 'fire-verify', 'fire-modify', 'fire-devices', 'fire-service', 'fire-domestic', 'fire-domestic-service', 'extinguishers', 'el-completion', 'el-small', 'el-existing', 'el-periodic', 'el-monthly', 'el-devices', 'pv', 'pv-array', 'pv-inspect', 'pv-check', 'pv-handover', 'sseg', 'sheet-board', 'sheet-deviations', 'sheet-comments', 'sheet-observations']
/** Whether a PDF is one of theirs, by its words alone. Which of their forms it is, and whether it can be read, takes what is drawn on it as well. */
export function isEasyCert(words: readonly (readonly { s: string }[])[]): boolean {
  const all = words.map((p) => p.map((w) => w.s).join(' '))
  const front = all[0] ?? ''
  // only some of its pages say what made it. The rest go by how the front page is numbered, and what it says at its foot
  const theirs = all.some((s) => /tysoft|easycert/i.test(s)) || (/this form is based on/i.test(front) && /\bpage: 1 of \d/i.test(front))
  // the sheets that go on from a certificate have no number
  return theirs && /certificate number\b|continuation for|distribution board details/i.test(front)
}
/** Whether two numbers are of two certificates of theirs. Whoever filed one may have called it something of their own, which says nothing. */
export function isAnother(a: string, b: string): boolean {
  const [x, y] = [a.trim(), b.trim()]
  return x !== y && [x, y].every((n) => /^\d{9,}$/.test(n))
}

/** A day as it is kept here, or what it says instead: a box that nobody filled in may say 00/00/0000, and there is no 31st of February. */
export function dayOf(s: string): string {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s.trim())
  const day = m && new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]))
  return m && day?.getUTCMonth() === +m[2] - 1 && day.getUTCDate() === +m[1] ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s.trim()
}

/** Why one of theirs stays the PDF it is: it is of no kind that is known here, too little of what is on it is where it was looked for, or there are more than one in it. */
export type Stays = 'kind' | 'laid' | 'several'
export const STAYS: Record<Stays, string> = {
  kind: 'It is not one of the kinds of certificate that can be read, so it stays a PDF.',
  laid: 'It is not laid out in a way that can be read in full, so it stays a PDF.',
  several: 'There are several certificates in it, so it stays a PDF. Save each of them as a PDF by itself, and each can be read.',
}
export class StaysPdf extends Error {
  readonly why: Stays
  constructor(why: Stays) {
    super(STAYS[why])
    this.why = why
  }
}

/** All of one, by what is drawn on its pages. It fails, saying why, where it has to stay a PDF. */
export const copyEasyCert = async (pages: readonly Page[]): Promise<Copied> => (await import('./theirsRead')).readTheirs(pages)
