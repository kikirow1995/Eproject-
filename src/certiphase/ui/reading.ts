// What somebody was asked to read, and says that they have.

import { sawIt } from '../data/acts'
import { useCp } from '../data/store'
import type { ID } from '../model/types'
import { say } from './nav'

/** They have read it, with the way back for one that was pressed by mistake. In an account that has not been brought up to date it stays as it is. */
export function haveRead(what: ID): void {
  const act = sawIt(what)
  say('Marked as read', useCp.getState().latest ? { name: 'Undo', act } : undefined)
}
