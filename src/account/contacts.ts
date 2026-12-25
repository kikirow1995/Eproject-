// The people a job can be sent to, to be picked from a list.

import type { ID } from '../model/types'

export interface Contact {
  email: string
  name: string
  company: string
  kind: 'customer' | 'engineer'
  /** Whether they have an account and have been into it. Null: it is not for the person looking to know. */
  joined: boolean | null
  can_see: boolean | null
  free: boolean | null
  /** Only the creator is told, to be able to make them a link. */
  id: ID | null
  /** In the same company: they have every job already. */
  ours: boolean
  /** Where they have given it to whoever is looking. */
  phone?: string
}
export type Which = 'all' | Contact['kind']

const isEmail = (x: string) => /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(x)
export const tidy = (x: string) => x.trim().toLowerCase()

/** What was typed in the search box, as the start of somebody who is not in the list. The two may come together, as they do out of an email: Ann Lee <ann@example.com>. */
export const startOf = (typed: string): { email: string; name: string } => {
  const words = wordsOf(typed)
  const at = words.findIndex((w) => w.includes('@'))
  return { email: tidy(words[at] ?? ''), name: words.filter((_, i) => i !== at).join(' ') }
}
const wordsOf = (typed: string) =>
  typed
    .split(/[\s<>,;"]+/)
    .filter(Boolean)
export const goodEmail = (x: string) => isEmail(tidy(x))

/** Everybody who matches all of what was typed, with whoever the job is for at the top and then by name. */
export function findPeople(list: Contact[], typed: string, which: Which, client?: string): Contact[] {
  const words = wordsOf(typed.toLowerCase())
  const first = tidy(client ?? '')
  const by = (c: Contact) => c.name || c.email
  return list
    .filter((c) => {
      if (which !== 'all' && c.kind !== which) return false
      const all = `${c.name} ${c.email} ${c.company}`.toLowerCase()
      return words.every((w) => all.includes(w))
    })
    .sort((a, b) => Number(b.email === first) - Number(a.email === first) || by(a).localeCompare(by(b), 'en', { sensitivity: 'base' }))
}

/** The list, with the client of the job in hand put in if they are not there yet: it may not have reached the account. */
export function withClient(list: Contact[], client: { name: string; email: string }): Contact[] {
  const email = tidy(client.email)
  if (!isEmail(email) || list.some((c) => c.email === email)) return list
  return [...list, { email, name: client.name.trim(), company: '', kind: 'customer', joined: null, can_see: null, free: null, id: null, ours: false }]
}
