// Who signs, and with what: one press puts a person's name, position, signature and the day on every declaration that is
// theirs, somebody who has signed by hand can be kept so that the next time it is one press for them too, and another firm
// can sign for a part of it.

import { uid } from '../model/ops'
import { useStore } from '../model/store'
import type { Engineer, Settings } from '../model/types'
import { blank, FIRM_PARTS, mayBeUnsigned, rolesOn, sigKey, str, WHO_PARTS, type SectionDef, type SignRole } from './schema'

type Data = Record<string, unknown>
type Signs = Extract<SectionDef, { kind: 'signatures' }>
/** All there is to a signature. */
const ALL_OF_IT = [...WHO_PARTS, 'date', 'signature']

const plain = (v: unknown) => str(v).trim().replace(/\s+/g, ' ').toLowerCase()

/** The declarations somebody could sign now: nobody has signed them, and nobody else is named on them. */
export const waitingFor = (d: Data, roles: readonly string[], e: Pick<Engineer, 'name'>): string[] =>
  roles.filter((r) => !str(d[sigKey(r, 'signature')]) && (!plain(d[sigKey(r, 'name')]) || plain(d[sigKey(r, 'name')]) === plain(e.name)))

/** What they have signed with here by hand, where they are the one named on it or nobody is yet. */
const byHand = (d: Data, role: string, e: Pick<Engineer, 'name'>): string => (!plain(d[sigKey(role, 'name')]) || plain(d[sigKey(role, 'name')]) === plain(e.name) ? str(d[sigKey(role, 'signature')]) : '')
/** Whether all of these are signed once `signAs` has been done, and not only named. */
export const willSign = (d: Data, roles: readonly string[], e: Engineer): boolean => roles.every((r) => !!e.signature || !!byHand(d, r, e))

/**
 * Signed by this person, or only named where how they sign is not kept: the day is put in when they do. One who has signed by
 * hand and then says who they are has signed. A date that is there already is the day they said, and stays, but for the day
 * that somebody else signed: that goes with their signature.
 */
export function signAs(d: Data, roles: readonly string[], e: Engineer, company: string, day: string): void {
  for (const r of roles) {
    const mine = byHand(d, r, e)
    if (str(d[sigKey(r, 'signature')]) && !mine) d[sigKey(r, 'date')] = ''
    const signature = e.signature || mine
    d[sigKey(r, 'name')] = e.name
    d[sigKey(r, 'position')] = e.position
    d[sigKey(r, 'signature')] = signature
    d[sigKey(r, 'company')] = company
    if (signature && !d[sigKey(r, 'date')]) d[sigKey(r, 'date')] = day
  }
}

/** Whether there is anything about whoever signed this that is not kept yet: that there is such a person, or how they sign. */
export function worthKeeping(s: Pick<Settings, 'engineers'>, name: string, signature: string): 'person' | 'signature' | undefined {
  // whoever signs on an example is as made up as the rest of it, and is not to be offered on a real one
  if (!plain(name) || useStore.getState().project?.example) return undefined
  const e = s.engineers.find((x) => plain(x.name) === plain(name))
  if (!e) return 'person'
  return signature && !e.signature ? 'signature' : undefined
}

export function keepPerson(s: Settings, name: string, position: string, signature: string): void {
  const e = s.engineers.find((x) => plain(x.name) === plain(name))
  if (e) e.signature ||= signature
  else s.engineers.push({ id: uid(), name: name.trim(), position: position.trim(), signature })
}

/** Nobody has put anything in for this one yet. */
export const nobodyYet = (d: Data, role: string): boolean => ALL_OF_IT.every((k) => blank(d[sigKey(role, k)]))

/** One person signs for all that has to be signed, and does so once: what that says, and the declarations it stands for. Whoever may sign besides them, as the customer does, has a place of their own. */
export function asOne(sec: Signs, d: Data): { role: SignRole; ids: string[] } | undefined {
  const must = rolesOn(sec, d).filter((r) => !mayBeUnsigned(r))
  if (!sec.one || must.length < 2) return undefined
  const [first, ...others] = must
  const same = str(d[sigKey(first.id, 'name')]).trim() && others.every((r) => ALL_OF_IT.every((k) => str(d[sigKey(r.id, k)]) === str(d[sigKey(first.id, k)])))
  return same ? { role: sec.one, ids: must.map((r) => r.id) } : undefined
}

/** Another firm signs for this part: it is named, or something of it is put in. */
export const firmSigns = (d: Data, role: string, ours: string): boolean => {
  const by = plain(d[sigKey(role, 'company')])
  return (!!by && by !== plain(ours)) || FIRM_PARTS.some(([part]) => !blank(d[sigKey(role, part)]))
}
/** It is one of ours who signs for it after all. */
export function firmOff(d: Data, roles: readonly string[]): void {
  for (const r of roles) for (const part of ['company', ...FIRM_PARTS.map(([x]) => x)]) if (d[sigKey(r, part)]) d[sigKey(r, part)] = ''
}

/** What one person put on the declaration they have signed, on these as well. */
export function signToo(d: Data, from: string, roles: readonly string[]): void {
  for (const r of roles) for (const k of ALL_OF_IT) if (d[sigKey(from, k)] || d[sigKey(r, k)]) d[sigKey(r, k)] = d[sigKey(from, k)] ?? ''
}
