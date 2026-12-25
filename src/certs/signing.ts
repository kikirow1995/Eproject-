// Who signs, and with what: one press puts a person's name, position, signature and the day on every declaration that is
// theirs, and somebody who has signed by hand can be kept so that the next time it is one press for them too.

import { uid } from '../model/ops'
import type { Engineer, Settings } from '../model/types'
import { sigKey, str } from './schema'

type Data = Record<string, unknown>

const plain = (v: unknown) => str(v).trim().replace(/\s+/g, ' ').toLowerCase()

/** The declarations somebody could sign now: nobody has signed them, and nobody else is named on them. */
export const waitingFor = (d: Data, roles: readonly string[], e: Pick<Engineer, 'name'>): string[] =>
  roles.filter((r) => !str(d[sigKey(r, 'signature')]) && (!plain(d[sigKey(r, 'name')]) || plain(d[sigKey(r, 'name')]) === plain(e.name)))

/** Signed by this person. A date that is there already is the day they said, and stays. */
export function signAs(d: Data, roles: readonly string[], e: Engineer, company: string, day: string): void {
  for (const r of roles) {
    d[sigKey(r, 'name')] = e.name
    d[sigKey(r, 'position')] = e.position
    d[sigKey(r, 'signature')] = e.signature
    d[sigKey(r, 'company')] = company
    if (!d[sigKey(r, 'date')]) d[sigKey(r, 'date')] = day
  }
}

/** Whether there is anything about whoever signed this that is not kept yet: that there is such a person, or how they sign. */
export function worthKeeping(s: Pick<Settings, 'engineers'>, name: string, signature: string): 'person' | 'signature' | undefined {
  if (!plain(name)) return undefined
  const e = s.engineers.find((x) => plain(x.name) === plain(name))
  if (!e) return 'person'
  return signature && !e.signature ? 'signature' : undefined
}

export function keepPerson(s: Settings, name: string, position: string, signature: string): void {
  const e = s.engineers.find((x) => plain(x.name) === plain(name))
  if (e) e.signature ||= signature
  else s.engineers.push({ id: uid(), name: name.trim(), position: position.trim(), signature })
}
