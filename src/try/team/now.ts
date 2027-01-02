// The made-up company while somebody is in it, for whoever only has to look at it: what there is to try is ticked by what has come to
// be different there. It is small, so that the list of what there is to try does not bring the company itself with it.

import { MADE_UP } from '../../account/state'
import type { ID } from '../../certiphase/model/types'
import type { Tables } from '../../tour/server'
import type { World } from './backend'

/** Everything in it is numbered as whatever is made up is, so that the account itself would have none of it. */
export const no = (n: number): ID => `${MADE_UP}ce${n.toString(16).padStart(10, '0')}`
/** Who runs it, and who works there. */
export const [ALEX, SAM, PRIYA, TOM, JESS] = [1, 2, 3, 4, 5].map(no)

export const team: {
  world?: World
  /** How it was when it was made, before anybody had done anything in it. */
  was?: Pick<World, 'all' | 'there' | 'feedback'>
  /** What the made-up account last would not have, in its own words. */
  no?: string
  /** When the page was put on the screen, for as long as it is there. */
  shown?: number
  /** The lists of the made-up account, for what the two have in common, which is the lessons. */
  account?: Tables
  /** The same as they are for whoever is in the company, who only has the AI from there (account.ts). */
  ai?: Tables
} = {}

/** As it is at this moment. What is in it is only ever put in place of what was there, so this stays as it is. */
export const asItIs = (): typeof team.was => team.world && { all: team.world.all, there: new Map(team.world.there), feedback: team.world.feedback }
/** Something that is told by what has come to be different: since then, and not since the start. */
export function since<T>(was: typeof team.was, told: () => T): T {
  const first = team.was
  if (was) team.was = was
  try {
    return told()
  } finally {
    team.was = first
  }
}

/** All of it as it was at first, the next time that anybody goes in. */
export function forget(): void {
  team.world = team.was = team.no = team.account = team.ai = undefined
}
/** The same, but the one that there is now can be gone back to: for as long as everything there is to try is gone through by itself. Not while anybody is in it. */
export function putBy(): () => void {
  const { world, was, ai } = team
  forget()
  return () => void Object.assign(team, { world, was, ai, no: undefined })
}
