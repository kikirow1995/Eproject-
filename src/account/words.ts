// Words to send somebody, ready made: with their link to join, or to let them know that there is something new for them.
// The sheet they come up on is over every page, so that anything that sends something can offer them.

import { useStore } from '../model/store'
import type { ID } from '../model/types'
import { ask, here } from './api'
import { tidy } from './contacts'
import type { Handed, LinkTo } from './SendLink'
import { useAccount } from './state'

export const sayTo = (words: LinkTo): void => useAccount.setState({ words })

/** A button for the message that something has gone to somebody who can see it already: the words to let them know. */
export const letThemKnow = (to: Pick<LinkTo, 'name' | 'role'>, about: string): { label: string; run: () => void } => ({ label: 'Let them know', run: () => sayTo({ ...to, kind: 'look', link: here(), free: true, about }) })

export const offerWords = (said: string, to: Pick<LinkTo, 'name' | 'role'>, about: string): void => useStore.getState().toastWith(said, letThemKnow(to, about))

export interface Somebody extends Pick<LinkTo, 'name' | 'role' | 'free' | 'about' | 'see'> {
  /** Where they have an account already. */
  id?: ID | null
  email: string
  company?: string
}

/** For the creator: a link for somebody to join with, or once they have, to choose a new password with. With no account yet, theirs is made. */
export async function linkFor({ id, email, company, ...x }: Somebody): Promise<LinkTo> {
  const who = { do: 'invite', role: x.role, email: tidy(email), name: x.name, company: company ?? '', free: x.free }
  const handed = await ask<Handed>('people', id ? { do: 'link', id } : { ...who, link: true })
  // what sort of link it is comes from the server, and goes over anything of that name which came with the person
  return { ...x, ...handed, email: () => ask('people', who) }
}
