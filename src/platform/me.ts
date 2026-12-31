// Who is holding it. A firm has one list of engineers and several phones: signatures, notes and the daily log start with the name
// of whoever this one belongs to, so that nobody has to pick themselves out of the list again.

import type { Engineer, Settings } from '../model/types'
import { keepSmall, readSmall } from './small'

const KEEP = 'eproject-me'
let account = ''

/** The name on the account that is signed in, once that is known. */
export const signedInAs = (name: string | undefined): void => void (account = name?.trim() ?? '')

const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()
const chosen = () => readSmall(KEEP)

/** One of the engineers has said that this device is theirs. */
export const iAm = (e: Pick<Engineer, 'name'> | undefined): void => keepSmall(KEEP, e?.name.trim() || undefined)

/** Whether it is known whose this is, or the first in the list is only being taken for them. */
export const knownHere = (s: Pick<Settings, 'engineers'>): boolean => s.engineers.length === 1 || s.engineers.some((e) => [chosen(), account].some((n) => n && same(e.name, n)))

/** The engineer this device belongs to: who they said they are, or the person signed in, or else the first in the list. */
export function whoIsHere(s: Pick<Settings, 'engineers'>): Engineer | undefined {
  for (const n of [chosen(), account]) {
    const e = n ? s.engineers.find((x) => same(x.name, n)) : undefined
    if (e) return e
  }
  return s.engineers[0]
}

/** Whose note it is, where that is known. On a phone that nobody in the firm has said is theirs, nobody is guessed at. */
export const writer = (s: Pick<Settings, 'engineers'>): string | undefined => (knownHere(s) ? whoIsHere(s)?.name : undefined)
